---
id: PLAN-022
spec: SPEC-022
status: done
updated_at: 2026-12-21
---

# Kế Hoạch Triển Khai: PLAN-022 — Chuẩn Hóa Bước 1 (Mua Hàng) & Bước 2 (Giao Nhận Theo Số Lượng Từng Sản Phẩm)

## 1. Phân rã Chức năng & Task (TDD)

- [x] **F1: Domain & Unit Test Giao Nhận Theo Số Lượng Từng Sản Phẩm & Kho Tạm**
  - **File test:** `frontend/src/domain/fulfillment-delivery.test.js`
  - **File code:** `frontend/src/domain/fulfillment-delivery.js` (hằng số `TEMP_TRANSFER_STATUSES`, helper `normalizeItemSplits`, `validateItemSplits`, `summarizeItemSplits`)
  - **Kiểm chứng:** `vitest run --run src/domain/fulfillment-delivery.test.js`

- [x] **F2: Chuẩn Hóa Bước 1 (`Step1OrderFormModal.jsx`, `Step1ProcurementPanel.jsx`, Backend `FulfillmentService`)**
  - Bỏ chọn 3 trường hợp NCC bàn giao & bỏ trường người nhận bên ngoài ("bác bảo vệ") ở Bước 1.
  - Đổi thành **"Địa điểm lắp đặt của đơn hàng"** (chọn từ Cây địa điểm của dự án).
  - Backend `createProcurement` / `updateProcurement`: không bắt buộc `destinationContactName`/`deliveryDestinationType`, lưu `destinationLocationNodeId` làm địa điểm lắp đặt.

- [x] **F3: Chuẩn Hóa Bước 2 (`Step2DeliveryPanel.jsx`, Backend `FulfillmentService`)**
  - Bỏ khối **"Lô hàng từ Bước 1 đã về Điểm tập kết — Phân phát lô này"**.
  - Cho phép tạo/cập nhật đợt giao nhận trực tiếp từ từng đơn Bước 1, điền **Người phụ trách nhận** (nhân sự công ty), chọn **3 trường hợp bàn giao (TH1 / TH2 / TH3)**.
  - Nhập trực tiếp **SL nhận tại điểm**, **SL gửi kho tạm**, **Tên kho tạm** và **Trạng thái kho tạm** (`IN_TEMP_WAREHOUSE` / `TRANSFERRED_TO_SITE`) cho **từng sản phẩm** (áp dụng cả TH1, TH2, TH3; bỏ `%`).
  - Hỗ trợ cập nhật chuyển hàng từ kho tạm về điểm lắp đặt ngay trên từng dòng sản phẩm của đợt giao nhận.

- [x] **F4: Kiểm chứng End-to-End (Frontend Build + Docker Compose Backend)**
  - Chạy `vitest run`, `npm run build`, và `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`.
  - Cập nhật `PLAN-022`, `SPEC-022`, `docs/INDEX.md` sang `done`.
