---
id: PLAN-029
spec: "docs/specs/SPEC-029-buoc1-tu-dong-tao-buoc2-va-gom-dot-giao-nhan.md"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-29
---

# Kế Hoạch Triển Khai: PLAN-029 — Kiến Trúc 2 Tầng Bước 2 (Thẻ Đơn Cha 1-1 Từ B1 & Phiếu Nhận Con)

## 1. Tóm tắt phạm vi
- Chuyển Bước 2 sang kiến trúc 2 tầng thuần khiết: mỗi đơn Bước 1 tự động có 1 Thẻ Đơn cha ở Bước 2 (không sinh bản ghi `delivery_batches` nháp khi tạo B1), người nhận bấm `+ Tạo phiếu nhận` trực tiếp trên Thẻ Đơn cha để tạo các Phiếu nhận con (`in_delivery` -> `delivered`) bên trong.

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Bỏ sinh phiếu nháp ở Backend, DataStore & SQL Yên Bài 04**
  - **File code:** `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentService.java`, `frontend/src/services/dataStore.js`, `backend/scripts/reseed-yenbai04-orders.sql`
  - **Lệnh kiểm chứng:** `cd backend; .\mvnw.cmd -B package -DskipTests`

- [x] **F2 — Gom toàn bộ đơn Bước 1 (`0..N` phiếu) thành `kind: 'group'` thống nhất**
  - **File test:** `frontend/src/tests/step2GroupedWaves.test.jsx`
  - **File code:** `frontend/src/domain/fulfillment-pull-through.js`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/tests/step2GroupedWaves.test.jsx`

- [x] **F3 — Tối ưu UI 2 tầng Bước 2 & Popup chi tiết đơn + phiếu con**
  - **File test:** `frontend/src/tests/step2GroupedWaves.test.jsx`, `frontend/src/tests/apiEfficiencyAndPersistence.test.jsx`, `frontend/src/tests/fulfillmentPagination.test.jsx`
  - **File code:** `frontend/src/components/Fulfillment/Step2DeliveryPanel.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run`

- [x] **F4 — Kiểm chứng toàn trình, cập nhật tài liệu & đẩy nhánh `dev`**
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run; npx vite build` và `cd backend; .\mvnw.cmd -B package -DskipTests`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả `npm test` |
| :--- | :--- | :--- |
| 2026-12-29 | Hoàn thiện kiến trúc 2 tầng tối ưu Bước 2 (Thẻ Đơn cha `0..N` phiếu con, không sinh phiếu nháp) | PASS 164/164 |
