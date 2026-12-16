---
name: spec
description: Tạo hoặc cập nhật file đặc tả kỹ thuật (SPEC-###) trong docs/specs/ ở trạng thái draft.
---

# Skill: `/spec` — Viết Đặc Tả Kỹ Thuật (Spec-First)

## Quy trình bắt buộc

1. **Đọc ngữ cảnh gốc:**
   - Đọc `docs/INDEX.md` và kiểm tra `docs/specs/` để lấy mã `SPEC-###` kế tiếp (hoặc mở đúng file `SPEC-###` cần cập nhật).
   - Đọc mẫu `docs/templates/T_Spec.md`.
   - Nếu tính năng cần đọc dữ liệu đầu vào từ `Document/`, kiểm tra cấu trúc dữ liệu nguồn liên quan.
2. **Soạn thảo đặc tả vào `docs/specs/SPEC-###-<ten>.md`:**
   - Trình bày đủ 5 mục gọn:
     1. **Mục tiêu**
     2. **Phạm vi & Danh sách chức năng chính**
     3. **Hợp đồng Input / Output (Interface / Data shape)**
     4. **Ràng buộc & Edge Cases** (null, undefined, sai kiểu, rỗng, giá trị biên...)
     5. **Tiêu chí hoàn thành (DoD)**
3. **Đặt trạng thái & cập nhật mục lục:**
   - Đặt `status: draft` trong frontmatter (kể cả khi cập nhật Spec đã duyệt do thay đổi yêu cầu).
   - Cập nhật dòng tương ứng vào bảng theo dõi trong `docs/INDEX.md`.
4. **Checkpoint 1 — Dừng chờ duyệt:**
   - Trình bày tóm tắt Spec và dừng lại chờ người dùng rà soát, xác nhận chuyển sang `status: approved` trước khi chạy `/plan` hoặc viết code.
