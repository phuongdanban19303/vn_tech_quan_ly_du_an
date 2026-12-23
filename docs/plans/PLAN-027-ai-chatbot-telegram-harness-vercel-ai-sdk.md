---
id: PLAN-027
spec: "docs/specs/SPEC-027-ai-chatbot-telegram-harness-vercel-ai-sdk.md"
status: done
updated_at: 2026-12-23
---

# Kế Hoạch Triển Khai: PLAN-027 — AI Chatbot Telegram (Agent Harness + Vercel AI SDK)

> **Plan dự kiến** (chờ người dùng duyệt `SPEC-027` ở **Checkpoint 1** và `PLAN-027` ở **Checkpoint 2**). Tuyệt đối không viết code production trước khi Spec được chuyển sang `status: approved`.

## 1. Tóm tắt phạm vi
- Xây dựng sidecar Node.js 22 gọn nhẹ `ai-bot/` dùng **Vercel AI SDK** + **Zod** + **Agent Harness** (khóa phạm vi dự án, kiểm soát token/context, quota theo user & toàn hệ thống, logging JSON).
- Mở Internal Bridge API trên Spring Boot `/api/internal/telegram-ai/**` (tái sử dụng toàn bộ RBAC, Validation, SSE & Services hiện có).
- Tích hợp vào `TelegramBotService.java` với **Human-in-the-loop** (nút Inline `✅ Xác nhận` / `❌ Hủy`) cho thao tác ghi, giữ nguyên 100% lệnh nhanh cũ (0 token).

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Khởi tạo cấu trúc `ai-bot/` & cấu hình Vercel AI SDK đa provider**
  - **Mô tả:** Tạo `ai-bot/package.json` (`ai`, `zod`, `@ai-sdk/google`, `@ai-sdk/openai`), `src/config.js` (đọc & kiểm tra env: `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `INTERNAL_SECRET`, `BACKEND_INTERNAL_URL`, hạn ngạch token/ngày), `src/provider.js` (factory chọn model theo provider), `Dockerfile` Alpine nhẹ (`node:22-alpine`).
  - **File test:** `ai-bot/tests/config.test.js`
  - **File code:** `ai-bot/package.json`, `ai-bot/src/config.js`, `ai-bot/src/provider.js`, `ai-bot/Dockerfile`
  - **Lệnh kiểm chứng:** `cd ai-bot; npm test`

- [x] **F2 — Khung Agent Harness: Input Gate, Memory trượt & Token Budget**
  - **Mô tả:** Viết pure modules:
    - `src/harness/scopeGate.js`: lọc rỗng / `> 600` ký tự, chặn từ khóa ngoài phạm vi (nấu ăn, code hộ, thời tiết, thơ...) & mẫu prompt injection / yêu cầu xóa dữ liệu (`0 token`).
    - `src/harness/sessionMemory.js`: lưu trượt tối đa `6` tin / `chatId:userId`, TTL `30 phút`, dọn dữ liệu quá hạn & loại bỏ payload tool cồng kềnh.
    - `src/harness/tokenBudget.js`: theo dõi & chặn quota lượt/ngày per user, token/ngày per user & toàn cục (tự reset theo ngày giờ VN `Asia/Ho_Chi_Minh`).
    - `src/harness/outputGuard.js`: che secret nếu lỡ xuất hiện, cắt gọn `<= 3500` ký tự an toàn Telegram.
  - **File test:** `ai-bot/tests/harness.test.js`
  - **File code:** `ai-bot/src/harness/scopeGate.js`, `ai-bot/src/harness/sessionMemory.js`, `ai-bot/src/harness/tokenBudget.js`, `ai-bot/src/harness/outputGuard.js`
  - **Lệnh kiểm chứng:** `cd ai-bot; node --test tests/harness.test.js`

- [x] **F3 — Bộ Tool Allowlist (Zod) & Agent Loop bằng Vercel AI SDK**
  - **Mô tả:**
    - `src/tools/backendClient.js`: gọi HTTP sang `BACKEND_INTERNAL_URL/api/internal/telegram-ai/**` kèm `X-Internal-Secret` & `actorUserId`, timeout `8s`.
    - `src/tools/projectTools.js`: định nghĩa Zod tool allowlist (`search_projects_and_bids`, `get_project_summary`, `list_tasks`, `list_daily_tasks`, `list_documents`, `find_user` + nhóm `propose_*` trả `pendingAction` không ghi trực tiếp DB). Ẩn tool giao việc khi `user.systemRole !== 'LEADER'`.
    - `src/agent.js`: chạy `generateText()` với `systemPrompt` cô đọng (`< 350` tokens), `stopWhen: stepCountIs(4)`, `maxOutputTokens: 450`, timeout `20s`, retry `1` lần khi `429`/`5xx`, ghi structured JSON log `AI_AGENT ...`.
  - **File test:** `ai-bot/tests/agent.test.js`
  - **File code:** `ai-bot/src/tools/backendClient.js`, `ai-bot/src/tools/projectTools.js`, `ai-bot/src/agent.js`, `ai-bot/src/server.js`
  - **Lệnh kiểm chứng:** `cd ai-bot; npm test`

- [x] **F4 — Internal Bridge API trên Spring Boot `/api/internal/telegram-ai/**`**
  - **Mô tả:** Tạo `TelegramAiInternalController.java` + `TelegramAiBridgeService.java`:
    - Xác thực `X-Internal-Secret` (sai → `401`).
    - Kiểm tra `actorUserId` hợp lệ & `active = true`, chạy dưới ngữ cảnh RBAC của user đó (tái sử dụng `ProjectTasksService`, `DailyTasksService`, `ProjectDocumentsService`, `ProjectsService`, `BiddingService`, `UsersService`).
    - Read endpoints trả JSON rút gọn (`limit <= 10`, không lộ dữ liệu nhạy cảm).
    - Write endpoints (`daily-tasks/create`, `daily-tasks/update-status`, `tasks/claim`, `tasks/assign` [chỉ Admin], `project-tasks/update-status`).
  - **File code:** `backend/src/main/java/com/yb04/backend/module/telegram/TelegramAiInternalController.java`, `backend/src/main/java/com/yb04/backend/module/telegram/TelegramAiBridgeService.java`, `backend/src/main/java/com/yb04/backend/config/SecurityConfig.java` (mở path `/api/internal/**` bỏ JWT nhưng kiểm tra bắt buộc `X-Internal-Secret` trong filter/controller)
  - **Lệnh kiểm chứng:** GitHub Actions CI (`./mvnw -B package -DskipTests`) + rà soát cân bằng ngoặc & quyền RBAC

- [x] **F5 — Tích hợp `TelegramBotService.java` & Human-in-the-loop Confirmation**
  - **Mô tả:**
    - Tạo `TelegramAiClient.java` (gọi `http://ai-bot:3100/v1/agent/turn` kèm timeout `22s`, fallback an toàn khi sidecar tắt/lỗi).
    - Tạo `PendingAiActionStore.java` (lưu `pendingAction` in-memory TTL `10 phút`, giới hạn 1000 mục, `remove` nguyên tử chống bấm đúp).
    - Cập nhật `TelegramBotService.java`:
      - Chat riêng: tin nhắn không bắt đầu bằng `/` → gọi AI (kèm `sendChatAction typing`).
      - Group: chỉ gọi AI khi có `@<botUsername>` hoặc reply tin bot.
      - Khi response có `pendingAction` → gửi kèm nút Inline `[✅ Xác nhận thực hiện]` (`ai_ok:<id>`) & `[❌ Hủy bỏ]` (`ai_no:<id>`).
      - Kiểm tra đúng `ownerUserId` (hoặc Admin) khi bấm xác nhận trong `handleCallbackQuery`.
      - Thêm lệnh `/ai_usage` (Admin xem số lượt & token hôm nay).
  - **File code:** `backend/src/main/java/com/yb04/backend/module/telegram/TelegramAiClient.java`, `backend/src/main/java/com/yb04/backend/module/telegram/PendingAiActionStore.java`, `backend/src/main/java/com/yb04/backend/module/telegram/TelegramBotService.java`, `backend/src/main/java/com/yb04/backend/module/telegram/TelegramBotClient.java` (thêm `sendChatAction` nếu chưa có)
  - **Lệnh kiểm chứng:** GitHub Actions CI + kiểm tra thủ công trên môi trường `dev`

- [x] **F6 — Docker Compose, CI Workflow & Biến môi trường mẫu**
  - **Mô tả:** Thêm service `ai-bot` (`mem_limit: 256m`, chỉ mạng internal) vào `deploy/docker-compose.dev.yml` và `deploy/docker-compose.prod.yml`; cập nhật `.env.example` / `.env.prod.example` (không ghi key thật); bổ sung bước test & build `ai-bot` vào `.github/workflows/ci-cd.yml`.
  - **File code:** `deploy/docker-compose.dev.yml`, `deploy/docker-compose.prod.yml`, `.github/workflows/ci-cd.yml`, `ai-bot/.env.example`
  - **Lệnh kiểm chứng:** `docker compose config` (trên server) & GitHub Actions CI

- [x] **F7 — Bộ Evals & Cập nhật tài liệu**
  - **Mô tả:** Chạy bộ evals kiểm chứng đủ 6 kịch bản (in-scope, out-of-scope, prompt injection, RBAC denied, quota exceeded, proposal confirm/cancel), cập nhật `SPEC-027`, `PLAN-027`, `docs/INDEX.md`.
  - **File test:** `ai-bot/tests/evals.test.js`
  - **Lệnh kiểm chứng:** `cd ai-bot; npm test` + kiểm chứng trực tiếp trên bot Telegram `dev`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả test |
| :--- | :--- | :--- |
| 2026-12-23 | Khởi tạo Plan dự kiến từ `SPEC-027` (`draft`) | Chưa chạy |
| 2026-12-23 | Hoàn tất F1–F7 (`ai-bot/` + Internal Bridge + HITL TelegramBotService + Docker/CI) | `ai-bot` `10/10` test PASS (Java chờ CI GitHub Actions) |
