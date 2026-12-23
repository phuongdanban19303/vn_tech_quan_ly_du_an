function defaultVnDayKey() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(new Date());
}

/**
 * Daily turn & token quota tracker (resets automatically at midnight Vietnam time).
 */
export function createTokenBudgetTracker({
  maxTurnsPerUserDay = 50,
  maxTokensPerUserDay = 60000,
  maxTokensPerDayGlobal = 500000,
  getDayKey = defaultVnDayKey
} = {}) {
  let dayKey = getDayKey();
  let globalTokens = 0;
  let globalTurns = 0;
  const perUser = new Map();

  const ensureToday = () => {
    const today = getDayKey();
    if (today !== dayKey) {
      dayKey = today;
      globalTokens = 0;
      globalTurns = 0;
      perUser.clear();
    }
  };

  return {
    check(userId) {
      ensureToday();
      const safeUser = String(userId || 'anonymous');
      if (globalTokens >= maxTokensPerDayGlobal) {
        return {
          allowed: false,
          reason: 'global_token_limit',
          remainingUserTokens: 0,
          replyText: 'Hệ thống AI đã đạt hạn ngạch token trong ngày hôm nay. Bạn dùng tạm /menu (miễn phí, không tốn token) nhé.'
        };
      }
      const stats = perUser.get(safeUser) || { turns: 0, tokens: 0 };
      if (stats.turns >= maxTurnsPerUserDay) {
        return {
          allowed: false,
          reason: 'user_turn_limit',
          remainingUserTokens: Math.max(0, maxTokensPerUserDay - stats.tokens),
          replyText: `Bạn đã dùng hết ${maxTurnsPerUserDay} lượt hỏi AI hôm nay. Hãy dùng các lệnh nhanh /menu, /viectoi, /homnay nhé.`
        };
      }
      if (stats.tokens >= maxTokensPerUserDay) {
        return {
          allowed: false,
          reason: 'user_token_limit',
          remainingUserTokens: 0,
          replyText: 'Bạn đã dùng hết hạn ngạch token AI hôm nay. Hãy dùng các lệnh nhanh /menu, /viectoi, /homnay nhé.'
        };
      }
      return {
        allowed: true,
        remainingUserTokens: Math.max(0, maxTokensPerUserDay - stats.tokens)
      };
    },

    record(userId, totalTokens) {
      ensureToday();
      const safeUser = String(userId || 'anonymous');
      const tokens = Math.max(0, Math.round(Number(totalTokens) || 0));
      const stats = perUser.get(safeUser) || { turns: 0, tokens: 0 };
      stats.turns += 1;
      stats.tokens += tokens;
      perUser.set(safeUser, stats);
      globalTurns += 1;
      globalTokens += tokens;
    },

    getSnapshot() {
      ensureToday();
      return {
        day: dayKey,
        globalTurns,
        globalTokens,
        maxTokensPerDayGlobal,
        activeUsers: perUser.size
      };
    }
  };
}
