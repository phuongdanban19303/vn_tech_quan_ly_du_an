---
name: plan
description: Từ SPEC-### lập kế hoạch PLAN-### trong docs/plans/, phân rã thành các chức năng và task nguyên tử.
---

# Skill: `/plan` — Lập Kế Hoạch & Phân Rã Chức Năng

## Quy trình bắt buộc

1. **Kiểm tra điều kiện tiên quyết (`Spec == Plan`):**
   - Đọc `docs/specs/SPEC-###` mục tiêu và mẫu `docs/templates/T_Plan.md`.
   - Nếu `SPEC-###` chưa có `status: approved`, đánh dấu rõ đây là **Plan dự kiến** và **cấm viết file test hay code production** cho đến khi Spec được duyệt.
2. **Phân rã các chức năng thành các task nguyên tử:**
   - Tách toàn bộ phạm vi trong Spec thành danh sách chức năng (`F1`, `F2`, ...) và các task nhỏ thực thi được ngay.
   - Mỗi chức năng / task phải ghi rõ:
     - **Mô tả chức năng cụ thể** (cấm placeholder chung chung như "implement logic").
     - **File test dự kiến** (`tests/<ten>.test.js`).
     - **File code dự kiến** (`src/<ten>.js`).
     - **Lệnh kiểm chứng** (`npm test` hoặc `node --test tests/<ten>.test.js`).
     - **Trạng thái checklist:** `[ ]` (chưa làm) hoặc `[x]` (hoàn thành).
3. **Rà soát độ khớp phạm vi:**
   - Đối chiếu 1-1 với `SPEC-###` để chắc chắn không bỏ sót chức năng chính hoặc edge case nào.
4. **Lưu & Checkpoint 2:**
   - Lưu kế hoạch vào `docs/plans/PLAN-###-<ten>.md`.
   - Cập nhật bảng theo dõi trong `docs/INDEX.md`.
   - Dừng lại chờ người dùng duyệt Plan trước khi bắt đầu viết test và code.
