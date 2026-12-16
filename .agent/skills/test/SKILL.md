---
name: test
description: Quy trình TDD (RED -> GREEN -> REFACTOR) cho từng chức năng trong PLAN-### và cập nhật lại tiến độ.
---

# Skill: `/test` — Viết Test Trước, Code Sau & Cập Nhật Lại

> **Nguyên tắc sắt đá:** Không viết dòng code production nào vào `./src/` nếu chưa có `SPEC-###` ở trạng thái `approved` và chưa có test thất bại (**RED**) trong `./tests/`.

## Quy trình bắt buộc cho từng chức năng

1. **Kiểm tra điều kiện & chọn chức năng:**
   - Xác nhận `docs/specs/SPEC-###` đang ở `status: approved` và `docs/plans/PLAN-###` đã được duyệt.
   - Chọn chức năng tiếp theo đang ở trạng thái `[ ]` trong `PLAN-###`.
2. **Bước 1 — RED (Viết file test trước):**
   - Dựa vào Hợp đồng Input/Output & Edge Cases trong `SPEC-###` và mô tả trong `PLAN-###`, viết test vào `./tests/<ten>.test.js` bằng `node:test` và `node:assert/strict`.
   - Chạy `npm test` (hoặc `node --test tests/<ten>.test.js`) và **xác nhận test FAIL (RED)** đúng với lý do chức năng chưa được cài đặt.
3. **Bước 2 — GREEN (Code chức năng):**
   - Viết code tối thiểu vào `./src/` để toàn bộ test case chuyển sang **PASS (GREEN)**.
   - Tuân thủ Input Validation (kiểm tra `null`, `undefined`, sai kiểu, rỗng, biên) và No-Placeholder.
   - Chạy lại `npm test` và xác nhận PASS 100%.
4. **Bước 3 — REFACTOR (Làm sạch code):**
   - Rà soát theo `AGENTS.md`: Guard Clauses (tối đa 2 tầng `if/else`), không Magic Numbers, đặt tên biến rõ nghĩa, tách pure logic khỏi side-effect.
   - Chạy lại `npm test` lần cuối xác nhận vẫn **GREEN 100%**.
5. **Bước 4 — Cập nhật lại:**
   - Đánh dấu `[x]` cho chức năng vừa hoàn thành trong `docs/plans/PLAN-###-<ten>.md` và ghi một dòng vào **Nhật ký cập nhật**.
   - Cập nhật `status` của `PLAN-###` và `SPEC-###` (`in-progress` hoặc `done` nếu đã xong toàn bộ chức năng).
   - Cập nhật lại trạng thái và ngày cập nhật trong `docs/INDEX.md`.
