import { generateText, stepCountIs } from 'ai';
import { evaluateInputScope } from './harness/scopeGate.js';
import { createSessionMemory } from './harness/sessionMemory.js';
import { createTokenBudgetTracker } from './harness/tokenBudget.js';
import { sanitizeAgentOutput } from './harness/outputGuard.js';
import { buildProjectTools } from './tools/projectTools.js';

const SYSTEM_PROMPT = [
  'Bạn là trợ lý nội bộ của hệ thống Quản lý Dự án VN Tech (Yên Bài 04).',
  'PHẠM VI DUY NHẤT: đấu thầu (B1–B4), triển khai dự án (B1–B5), tài liệu hồ sơ, đầu việc dự án, công việc hàng ngày và nhân sự.',
  'Từ chối ngắn gọn mọi câu hỏi ngoài phạm vi dự án (nấu ăn, code, thời tiết, giải trí, bí mật hệ thống).',
  'KHÔNG bịa số liệu: luôn gọi tool lấy dữ liệu thật trước khi trả lời.',
  'Thao tác tạo/giao/cập nhật phải dùng tool propose_* để chờ người dùng bấm xác nhận; KHÔNG bao giờ tuyên bố đã xóa hay đã lưu xong khi chưa xác nhận.',
  'Trả lời ngắn gọn bằng tiếng Việt (tối đa 8 gạch đầu dòng).'
].join('\n');

function isRetryableError(err) {
  const msg = String(err?.message || '');
  return /\b(429|500|502|503|504|timeout|overloaded)\b/i.test(msg);
}

/**
 * Create the harnessed Vercel AI SDK agent runner.
 */
export function createTelegramAiAgent({
  config,
  model,
  backendClient,
  generateTextImpl = generateText,
  memory = createSessionMemory({
    maxMessages: config.maxHistoryMessages,
    ttlMs: config.sessionTtlMs
  }),
  budget = createTokenBudgetTracker({
    maxTurnsPerUserDay: config.maxTurnsPerUserDay,
    maxTokensPerUserDay: config.maxTokensPerUserDay,
    maxTokensPerDayGlobal: config.maxTokensPerDayGlobal
  }),
  log = (entry) => console.log(JSON.stringify(entry))
}) {
  const secretsToMask = [config.apiKey, config.internalSecret];

  const emitLog = (meta) => {
    try {
      log({ tag: 'AI_AGENT', provider: config.provider, model: config.model, ...meta });
    } catch {
      // Never break user response due to logging error
    }
  };

  return {
    getUsageSnapshot: () => budget.getSnapshot(),

    async handleTurn(payload) {
      const startedAt = Date.now();
      const userId = payload?.user?.id || 'unknown';
      const role = payload?.user?.systemRole || 'STAFF';
      const chatId = String(payload?.chatId || '');
      const chatType = String(payload?.chatType || 'private');
      const sessionKey = `${chatId}:${userId}`;

      // Layer 1: 0-token scope & safety gate
      const gate = evaluateInputScope(payload?.message, { maxInputChars: config.maxInputChars });
      if (!gate.allowed) {
        emitLog({ userId, role, chatType, decision: 'refuse', reason: gate.reason, totalTokens: 0, toolCalls: 0, latencyMs: Date.now() - startedAt });
        return {
          decision: 'refuse',
          replyText: gate.replyText,
          pendingAction: null,
          usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, toolCalls: 0, latencyMs: Date.now() - startedAt }
        };
      }

      // Layer 2: Daily turn & token quota check
      const quota = budget.check(userId);
      if (!quota.allowed) {
        emitLog({ userId, role, chatType, decision: 'quota_exceeded', reason: quota.reason, totalTokens: 0, toolCalls: 0, latencyMs: Date.now() - startedAt });
        return {
          decision: 'quota_exceeded',
          replyText: quota.replyText,
          pendingAction: null,
          usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, toolCalls: 0, latencyMs: Date.now() - startedAt }
        };
      }

      // Layer 3: Prepare sliding-window messages & role-aware tools
      const history = memory.get(sessionKey);
      const roleLabel = role === 'LEADER' ? 'Admin' : 'Nhân viên';
      const messages = [
        ...history,
        { role: 'user', content: gate.normalized }
      ];

      let stagedAction = null;
      const tools = buildProjectTools({
        backendClient,
        user: payload.user,
        onProposal: (proposal) => {
          stagedAction = proposal;
        }
      });

      const systemWithUser = `${SYSTEM_PROMPT}\nNgười dùng hiện tại: ${payload?.user?.fullName || userId} (vai trò: ${roleLabel}).`;

      const invokeModel = async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
        try {
          return await generateTextImpl({
            model,
            system: systemWithUser,
            messages,
            tools,
            maxOutputTokens: config.maxOutputTokens,
            stopWhen: stepCountIs(config.maxSteps),
            abortSignal: controller.signal
          });
        } finally {
          clearTimeout(timer);
        }
      };

      try {
        let result;
        try {
          result = await invokeModel();
        } catch (firstErr) {
          if (!isRetryableError(firstErr)) throw firstErr;
          result = await invokeModel();
        }

        const inputTokens = Number(result?.usage?.inputTokens || result?.usage?.promptTokens || 0);
        const outputTokens = Number(result?.usage?.outputTokens || result?.usage?.completionTokens || 0);
        const totalTokens = Number(result?.usage?.totalTokens || inputTokens + outputTokens);
        const toolCalls = Array.isArray(result?.steps)
          ? result.steps.reduce((acc, s) => acc + (Array.isArray(s?.toolCalls) ? s.toolCalls.length : 0), 0)
          : 0;

        budget.record(userId, totalTokens);

        const safeReply = sanitizeAgentOutput(result?.text, secretsToMask);
        memory.append(sessionKey, 'user', gate.normalized);
        memory.append(sessionKey, 'assistant', safeReply);

        const latencyMs = Date.now() - startedAt;
        emitLog({ userId, role, chatType, decision: 'allow', inputTokens, outputTokens, totalTokens, toolCalls, latencyMs, hasProposal: Boolean(stagedAction) });

        return {
          decision: 'allow',
          replyText: safeReply,
          pendingAction: stagedAction,
          usage: { inputTokens, outputTokens, totalTokens, toolCalls, latencyMs }
        };
      } catch (err) {
        const latencyMs = Date.now() - startedAt;
        emitLog({ userId, role, chatType, decision: 'error', error: String(err?.message || err).slice(0, 200), totalTokens: 0, toolCalls: 0, latencyMs });
        return {
          decision: 'error',
          replyText: 'Trợ lý AI đang bận hoặc gặp sự cố kết nối. Bạn dùng tạm các nút lệnh /menu nhé.',
          pendingAction: null,
          usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, toolCalls: 0, latencyMs }
        };
      }
    }
  };
}
