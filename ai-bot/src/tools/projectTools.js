import { tool } from 'ai';
import { z } from 'zod';

/**
 * Build role-aware, Zod-validated Vercel AI SDK tool allowlist.
 * - Read tools query Spring Boot internal bridge immediately.
 * - Write tools ONLY stage a `pendingAction` proposal for human confirmation on Telegram.
 * - Delete tools are strictly forbidden in v1.
 */
export function buildProjectTools({ backendClient, user, onProposal }) {
  const actorUserId = user?.id || '';
  const isLeader = String(user?.systemRole || '').toUpperCase() === 'LEADER';

  const stageProposal = (actionType, summaryText, payload) => {
    const proposal = { actionType, summaryText, payload };
    onProposal?.(proposal);
    return {
      stagedForConfirmation: true,
      note: 'Đã tạo đề xuất thao tác — đang chờ người dùng bấm nút Xác nhận trên Telegram (chưa ghi vào hệ thống).',
      summary: summaryText
    };
  };

  const tools = {
    search_projects_and_bids: tool({
      description: 'Tìm kiếm dự án hoặc gói thầu theo tên hoặc mã.',
      inputSchema: z.object({
        query: z.string().max(100).optional(),
        stage: z.enum(['bidding', 'execution', 'completed']).optional()
      }),
      execute: async ({ query, stage }) => backendClient.searchEntities(actorUserId, query, stage)
    }),

    get_project_summary: tool({
      description: 'Xem tóm tắt tiến độ 1 dự án hoặc gói thầu (GĐ1 B1–B4, GĐ2 B1–B5 nếu có).',
      inputSchema: z.object({
        entityKey: z.string().min(2).max(120).describe('Khóa entity từ search_projects_and_bids, VD bid:bid-1 hoặc proj:proj-1')
      }),
      execute: async ({ entityKey }) => backendClient.getEntitySummary(actorUserId, entityKey)
    }),

    list_project_tasks: tool({
      description: 'Liệt kê tối đa 10 đầu việc dự án theo bộ lọc.',
      inputSchema: z.object({
        scope: z.enum(['all', 'mine', 'unclaimed']).default('all'),
        status: z.enum(['pending', 'in_progress', 'completed']).optional(),
        stepCode: z.string().max(20).optional(),
        entityKey: z.string().max(120).optional()
      }),
      execute: async (params) => backendClient.listProjectTasks(actorUserId, params)
    }),

    list_daily_tasks: tool({
      description: 'Liệt kê tối đa 10 công việc hàng ngày (ngoài dự án).',
      inputSchema: z.object({
        scope: z.enum(['all', 'mine', 'unclaimed']).default('all'),
        status: z.enum(['backlog', 'in_progress', 'completed', 'cancelled']).optional(),
        priority: z.enum(['urgent', 'medium']).optional()
      }),
      execute: async (params) => backendClient.listDailyTasks(actorUserId, params)
    }),

    list_documents: tool({
      description: 'Tra cứu tối đa 10 đầu mục tài liệu dự án/đấu thầu.',
      inputSchema: z.object({
        entityKey: z.string().max(120).optional(),
        uploadStatus: z.enum(['uploaded', 'pending']).optional()
      }),
      execute: async (params) => backendClient.listDocuments(actorUserId, params)
    }),

    find_users: tool({
      description: 'Tìm nhân sự theo tên để lấy ID khi cần giao việc.',
      inputSchema: z.object({
        query: z.string().max(80).optional()
      }),
      execute: async ({ query }) => backendClient.findUsers(actorUserId, query)
    }),

    propose_create_daily_task: tool({
      description: 'Đề xuất tạo 1 công việc hàng ngày mới (sẽ hỏi người dùng xác nhận bằng nút bấm, không tự ghi).',
      inputSchema: z.object({
        title: z.string().min(2).max(200),
        description: z.string().max(500).optional(),
        priority: z.enum(['urgent', 'medium']).default('medium'),
        dueDate: z.string().max(20).optional().describe('Định dạng YYYY-MM-DD nếu có'),
        assigneeId: z.string().max(80).optional(),
        assigneeName: z.string().max(120).optional()
      }),
      execute: async (input) => {
        if (!isLeader && input.assigneeId && input.assigneeId !== actorUserId) {
          return { error: 'Nhân viên không có quyền giao việc cho người khác.' };
        }
        const priorityLabel = input.priority === 'urgent' ? 'Khẩn cấp' : 'Trung bình';
        const lines = [
          `Tạo việc hàng ngày: "${input.title}"`,
          `• Mức độ: ${priorityLabel}`
        ];
        if (input.dueDate) lines.push(`• Hạn: ${input.dueDate}`);
        if (input.assigneeName) lines.push(`• Phụ trách: ${input.assigneeName}`);
        return stageProposal('CREATE_DAILY_TASK', lines.join('\n'), {
          title: input.title,
          description: input.description || '',
          priority: input.priority,
          dueDate: input.dueDate || null,
          assigneeId: isLeader ? (input.assigneeId || null) : actorUserId
        });
      }
    }),

    propose_update_daily_task_status: tool({
      description: 'Đề xuất đổi trạng thái 1 công việc hàng ngày (cần xác nhận nút bấm).',
      inputSchema: z.object({
        taskId: z.string().min(2).max(100),
        taskTitle: z.string().max(200).optional(),
        status: z.enum(['backlog', 'in_progress', 'completed', 'cancelled']),
        resultNote: z.string().max(400).optional()
      }),
      execute: async (input) => {
        const summary = `Cập nhật việc hàng ngày "${input.taskTitle || input.taskId}" → trạng thái: ${input.status}`;
        return stageProposal('UPDATE_DAILY_TASK_STATUS', summary, {
          taskId: input.taskId,
          status: input.status,
          resultNote: input.resultNote || null
        });
      }
    }),

    propose_claim_task: tool({
      description: 'Đề xuất nhận 1 đầu việc đang trống (dự án hoặc hàng ngày).',
      inputSchema: z.object({
        taskKind: z.enum(['daily', 'project']),
        taskId: z.string().min(2).max(100),
        taskTitle: z.string().max(200).optional()
      }),
      execute: async (input) => {
        const kindLabel = input.taskKind === 'daily' ? 'việc hàng ngày' : 'đầu việc dự án';
        return stageProposal('CLAIM_TASK', `Nhận ${kindLabel}: "${input.taskTitle || input.taskId}"`, {
          taskKind: input.taskKind,
          taskId: input.taskId
        });
      }
    }),

    propose_update_project_task_status: tool({
      description: 'Đề xuất cập nhật trạng thái 1 đầu việc dự án (cần xác nhận nút bấm).',
      inputSchema: z.object({
        taskId: z.string().min(2).max(100),
        taskTitle: z.string().max(200).optional(),
        status: z.enum(['pending', 'in_progress', 'completed']),
        resultNote: z.string().max(400).optional()
      }),
      execute: async (input) => {
        const summary = `Cập nhật đầu việc dự án "${input.taskTitle || input.taskId}" → trạng thái: ${input.status}`;
        return stageProposal('UPDATE_PROJECT_TASK_STATUS', summary, {
          taskId: input.taskId,
          status: input.status,
          resultNote: input.resultNote || null
        });
      }
    })
  };

  if (isLeader) {
    tools.propose_assign_task = tool({
      description: 'Chỉ Admin: đề xuất giao 1 đầu việc dự án hoặc hàng ngày cho nhân sự.',
      inputSchema: z.object({
        taskKind: z.enum(['daily', 'project']),
        taskId: z.string().min(2).max(100),
        taskTitle: z.string().max(200).optional(),
        assigneeId: z.string().min(2).max(100),
        assigneeName: z.string().max(120).optional()
      }),
      execute: async (input) => {
        const kindLabel = input.taskKind === 'daily' ? 'việc hàng ngày' : 'đầu việc dự án';
        return stageProposal(
          'ASSIGN_TASK',
          `Giao ${kindLabel} "${input.taskTitle || input.taskId}" cho ${input.assigneeName || input.assigneeId}`,
          {
            taskKind: input.taskKind,
            taskId: input.taskId,
            assigneeId: input.assigneeId
          }
        );
      }
    });
  }

  return tools;
}
