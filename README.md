# Quản Lý Dự Án Yên Bài 04

Khung làm việc tinh gọn theo chu trình **Spec → Plan (phân rã chức năng) → Viết Test (TDD) → Code → Cập nhật lại**.

## Cấu trúc thư mục

- `Document/`: Tài liệu và dữ liệu gốc của dự án (chỉ đọc trừ khi có yêu cầu chỉnh sửa).
- `AGENTS.md`: Quy tắc làm việc bắt buộc cho AI Agent và 2 Checkpoint duyệt.
- `.agent/skills/`: Bộ 3 skills chuẩn hóa quy trình (`/spec`, `/plan`, `/test`).
- `docs/`:
  - `INDEX.md`: Bảng điều hướng trung tâm và trạng thái các Spec/Plan.
  - `specs/`: Đặc tả kỹ thuật (`SPEC-###-<ten>.md`).
  - `plans/`: Kế hoạch phân rã chức năng và checklist tiến độ (`PLAN-###-<ten>.md`).
  - `templates/`: Mẫu chuẩn cho Spec và Plan.
- `src/`: Mã nguồn chức năng.
- `tests/`: Bộ kiểm thử viết bằng `node:test` và `node:assert`.

## Quy trình 5 bước thực tế

1. **`/spec`**: Tạo `docs/specs/SPEC-###-<ten>.md` (`status: draft`) → duyệt sang `approved` (**Checkpoint 1**).
2. **`/plan`**: Từ Spec đã duyệt, tạo `docs/plans/PLAN-###-<ten>.md` phân rã thành các chức năng `F1, F2, ...` → duyệt (**Checkpoint 2**).
3. **`/test` (RED)**: Viết file test vào `tests/` cho chức năng tiếp theo, chạy `npm test` xác nhận fail đúng kỳ vọng.
4. **Code (GREEN & REFACTOR)**: Cài đặt chức năng trong `src/` cho `npm test` PASS 100%, dọn sạch code.
5. **Cập nhật lại**: Đánh dấu `[x]` trong `PLAN-###`, cập nhật trạng thái vào `SPEC-###` và `docs/INDEX.md`.
