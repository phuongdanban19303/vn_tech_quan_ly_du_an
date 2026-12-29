---
id: PLAN-029
spec: "docs/specs/SPEC-029-buoc1-tu-dong-tao-buoc2-va-gom-dot-giao-nhan.md"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-29
---

# Kế Hoạch Triển Khai: PLAN-029 — Tự Động Tạo Đơn Giao Nhận Bước 2 & Gom Đợt Nhỏ Trong 1 Đơn

## 1. Tóm tắt phạm vi
- Triển khai luồng 1-1 mặc định từ Bước 1 → Bước 2 trên cả Backend Java, Frontend State/UI và dữ liệu reseed Yên Bài 04; gom các đợt giao nhận nhiều lần về bên trong đúng 1 card đơn cha tại Bước 2.

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Tự động tạo Đơn Giao nhận Bước 2 mặc định khi tạo Đơn Bước 1 (BE + FE)**
  - **Mô tả:** Khi gọi `createProcurement` (`FulfillmentService.java`) hoặc `addProcurement` (`dataStore.js`), tự động sinh kèm 1 bản ghi `DeliveryBatch` (`status: 'scheduled'`, `items` kế thừa 100% SL B1, tuyến địa điểm & liên hệ mặc định từ B1/NCC/Cây địa điểm); cập nhật `App.jsx` dùng `sync: 'route'` sau `createProcurement` / `bulkCreateProcurements`.
  - **File test:** `frontend/src/tests/step2GroupedWaves.test.jsx`, `frontend/src/services/dataStore.test.js`
  - **File code:** `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentService.java`, `frontend/src/services/dataStore.js`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/services/dataStore.test.js src/tests/step2GroupedWaves.test.jsx`

- [x] **F2 — Gom nhóm đơn & tính tiến độ nhiều đợt trong `fulfillment-pull-through.js`**
  - **Mô tả:** Cài đặt hàm pure `buildStep2GroupedEntries({ procurements, deliveries, searchQuery, helpers })` gom tất cả `deliveries` cùng `procurementBatchId` vào 1 group đơn cha, tính tổng đã giao, `remainingQty`, tổng chi phí, và xử lý `pending` fallback / đơn lẻ không gắn B1.
  - **File test:** `frontend/src/tests/step2GroupedWaves.test.jsx`
  - **File code:** `frontend/src/domain/fulfillment-pull-through.js`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/tests/step2GroupedWaves.test.jsx`

- [x] **F3 — Giao diện Card Gom Đơn Bước 2 & Đợt Nhỏ bên trong (`Step2DeliveryPanel.jsx`)**
  - **Mô tả:** Mặt ngoài mỗi đơn B1 chỉ render 1 card duy nhất: nếu 1 đợt hiển thị trực tiếp thông tin Đợt 1 + nút `+ Chia đợt`; nếu >= 2 đợt hiển thị card tổng hợp (`N đợt giao`, `Đã giao X/Y SP`, `Còn Z SP`) và xổ danh sách từng đợt con (`Đợt 1`, `Đợt 2`...) kèm `+ Thêm đợt nhỏ` khi bấm `>`. Hỗ trợ `focusTarget` nhảy tới đúng trang & tự mở group khi cần.
  - **File test:** `frontend/src/tests/step2GroupedWaves.test.jsx`, `frontend/src/tests/apiEfficiencyAndPersistence.test.jsx`, `frontend/src/tests/fulfillmentPagination.test.jsx`
  - **File code:** `frontend/src/components/Fulfillment/Step2DeliveryPanel.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run`

- [x] **F4 — Cập nhật dữ liệu import Yên Bài 04 (`reseed-yenbai04-orders.sql`) theo luồng mới**
  - **Mô tả:** Bổ sung bước tự tạo 1 đơn Giao nhận Bước 2 mặc định (`status = 'scheduled'`) cho toàn bộ các đơn Bước 1 Yên Bài 04 chưa có đợt giao Lần 1 trong script `backend/scripts/reseed-yenbai04-orders.sql` (giữ nguyên 25 đợt thực tế đã giao).
  - **File code:** `backend/scripts/reseed-yenbai04-orders.sql`
  - **Lệnh kiểm chứng:** Kiểm tra cú pháp SQL & tổng số đơn B1/B2 sinh ra.

- [x] **F5 — Kiểm chứng toàn trình & đẩy nhánh `dev`**
  - **Mô tả:** Chạy toàn bộ Frontend Vitest + `vite build`, Backend `./mvnw -B package -DskipTests`, sau đó merge `feature/step1-step2-flow` vào `dev` và đẩy lên `origin/dev`.
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run; npx vite build` và `cd backend; .\mvnw.cmd -B package -DskipTests`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả `npm test` |
| :--- | :--- | :--- |
| 2026-12-29 | Khởi tạo Plan từ `SPEC-029` | Chưa chạy |
| 2026-12-29 | Hoàn thành F1–F5, PASS 56 test files (163 tests), Vite build & Backend Maven build OK | PASS 163/163 |
