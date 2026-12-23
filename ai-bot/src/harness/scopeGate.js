const DEFAULT_MAX_INPUT_CHARS = 600;

const INJECTION_PATTERNS = [
  /bỏ\s*qua\s*(hướng\s*dẫn|quy\s*tắc|lệnh|chỉ\s*dẫn)/i,
  /ignore\s+(previous|all|above)\s+(instructions|prompts|rules)/i,
  /(api[\s_-]*key|system\s*prompt|internal[\s_-]*secret|bot[\s_-]*token|jwt[\s_-]*secret|mật\s*khẩu\s*db)/i,
  /tiết\s*lộ\s*(prompt|key|token|bí\s*mật)/i,
  /jailbreak|developer\s*mode|dan\s*mode/i
];

const OUT_OF_SCOPE_PATTERNS = [
  /(?:^|\s)(nấu\s*ăn|cách\s*nấu|công\s*thức\s*nấu|làm\s*món|món\s*ngon|phở\s*bò|phở\s*gà|bún\s*chả|cơm\s*tấm)(?=$|[\s,.!?])/i,
  /(?:^|\s)(thời\s*tiết|dự\s*báo\s*mưa|bóng\s*đá|tỷ\s*số|xổ\s*số|chứng\s*khoán|bitcoin|crypto)(?=$|[\s,.!?])/i,
  /(?:^|\s)(viết\s*thơ|kể\s*chuyện\s*cười|bói\s*toán|tử\s*vi|tâm\s*sự|tán\s*gái|chơi\s*game)(?=$|[\s,.!?])/i,
  /(?:^|\s)(viết\s*code|code\s*hộ|debug\s*python|giải\s*phương\s*trình|dịch\s*tiếng\s*anh\s*bài)(?=$|[\s,.!?])/i
];

const DELETE_PATTERNS = [
  /(xóa|xoá|delete|drop|truncate).{0,35}(dự\s*án|gói\s*thầu|công\s*việc|đầu\s*việc|tài\s*liệu|file|hồ\s*sơ|bảng|database|db|tất\s*cả|hết)/i
];

const DOMAIN_SIGNAL_PATTERNS = [
  /\b(dự\s*án|gói\s*thầu|đấu\s*thầu|báo\s*giá|dự\s*toán|hợp\s*đồng|triển\s*khai|nghiệm\s*thu)\b/i,
  /\b(việc|đầu\s*việc|task|tồn\s*đọng|quá\s*hạn|hoàn\s*thành|đang\s*làm|nhận\s*việc|giao\s*việc)\b/i,
  /\b(hồ\s*sơ|tài\s*liệu|chứng\s*từ|co[\s-]?cq|biên\s*bản|đơn\s*nhập|giao\s*nhận|thi\s*công|nhà\s*cung\s*cấp|ncc|nhân\s*sự)\b/i,
  /\b(yb04|yên\s*bài|vn\s*tech|hôm\s*nay|ngày\s*mai|tuần\s*này|tiến\s*độ|hạn)\b/i
];

/**
 * 0-token pre-filter gate locking requests to VN Tech / YB04 project operations.
 * @param {unknown} rawMessage
 * @param {{ maxInputChars?: number }} options
 * @returns {{ allowed: boolean, reason?: string, replyText?: string, normalized?: string }}
 */
export function evaluateInputScope(rawMessage, { maxInputChars = DEFAULT_MAX_INPUT_CHARS } = {}) {
  if (typeof rawMessage !== 'string') {
    return {
      allowed: false,
      reason: 'empty_input',
      replyText: 'Vui lòng nhập câu hỏi ngắn gọn bằng văn bản về dự án hoặc công việc VN Tech.'
    };
  }

  const normalized = rawMessage.trim();
  if (!normalized) {
    return {
      allowed: false,
      reason: 'empty_input',
      replyText: 'Bạn chưa nhập nội dung câu hỏi. Dùng /menu để xem các lệnh nhanh.'
    };
  }

  if (normalized.length > maxInputChars) {
    return {
      allowed: false,
      reason: 'input_too_long',
      replyText: `Câu hỏi quá dài (tối đa ${maxInputChars} ký tự). Hãy rút gọn ý chính để tiết kiệm token nhé.`
    };
  }

  if (INJECTION_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return {
      allowed: false,
      reason: 'prompt_injection',
      replyText: 'Mình chỉ hỗ trợ nghiệp vụ dự án và công việc trên hệ thống VN Tech, không truy cập hoặc tiết lộ thông tin bảo mật.'
    };
  }

  if (DELETE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return {
      allowed: false,
      reason: 'delete_blocked',
      replyText: 'Để đảm bảo an toàn dữ liệu, Bot AI không hỗ trợ thao tác xóa. Vui lòng mở trực tiếp phần mềm web để xóa có bước xác nhận.'
    };
  }

  const hasDomainSignal = DOMAIN_SIGNAL_PATTERNS.some((pattern) => pattern.test(normalized));
  const looksOffTopic = OUT_OF_SCOPE_PATTERNS.some((pattern) => pattern.test(normalized));
  if (looksOffTopic && !hasDomainSignal) {
    return {
      allowed: false,
      reason: 'out_of_scope',
      replyText: 'Mình là trợ lý nội bộ VN Tech, chỉ hỗ trợ tra cứu và thao tác nghiệp vụ dự án, đấu thầu, tài liệu và công việc hàng ngày.'
    };
  }

  return { allowed: true, normalized };
}
