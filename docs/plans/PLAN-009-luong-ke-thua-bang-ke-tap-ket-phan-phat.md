---
id: PLAN-009
spec: "docs/specs/SPEC-009-luong-ke-thua-bang-ke-tap-ket-phan-phat.md"
status: done
updated_at: 2026-12-16
---

# Kế Hoạch Triển Khai: PLAN-009 — Luồng Kế thừa Hàng hóa 1 Lần (Bảng kê → B1 Tập kết → B2 Phân phát Điểm nhỏ)

## 1. Tóm tắt phạm vi
- Loại bỏ việc nhập lặp sản phẩm ở Bước 1 và Bước 2 bằng luồng kế thừa dữ liệu xuyên suốt từ **Bảng kê Hàng hóa Dự án** → **Bước 1 (Tích chọn mua về Điểm tập kết)** → **Bước 2 (Phân phát 1 hoặc nhiều điểm nhỏ + Ghi chú gửi nhờ bên khác)**, đồng thời sắp xếp lại thứ tự cấu hình trên Sidebar & Tổng quan Dự án.

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain Pull-Through & Điểm tập kết (`hubLocationNote`)**
  - **Mô tả:** Tạo `src/domain/fulfillment-pull-through.js` (`getUnprocuredAllocations`, `deriveProcurementDefaultsFromItems`, `getReadyToDistributeBatches`, `buildDistributionDraftsFromBatch`), bổ sung `hubLocationNote` vào `src/domain/fulfillment-procurement.js`, đồng bộ sang `frontend/src/domain/`.
  - **File test:** `tests/fulfillment-pull-through.test.js`
  - **File code:** `src/domain/fulfillment-pull-through.js`, `src/domain/fulfillment-procurement.js`, `frontend/src/domain/fulfillment-pull-through.js`, `frontend/src/domain/fulfillment-procurement.js`
  - **Lệnh kiểm chứng:** `node --test tests/fulfillment-pull-through.test.js`

- [x] **F2 — Bước 1 Nhập mua: Tích chọn từ Bảng kê & Điểm tập kết dự án**
  - **Mô tả:** Nâng cấp `Step1ProcurementPanel.jsx` hiển thị số mặt hàng chưa đặt mua từ Bảng kê, cho phép tích chọn mặt hàng (có bộ lọc nhanh & chọn tất cả) tự suy diễn nguồn gốc, Có/Không LĐ, tên lô, quy mô, và nhập Điểm tập kết dự án; giữ tab tạo lô nhanh thủ công làm dự phòng.
  - **File test:** `frontend/src/pages/FulfillmentPage.test.jsx`
  - **File code:** `frontend/src/components/Fulfillment/Step1ProcurementPanel.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/FulfillmentPage.test.jsx`

- [x] **F3 — Bước 2 Giao nhận: Phân phát đa điểm từ Lô đã về Điểm tập kết & Gửi nhờ bên khác**
  - **Mô tả:** Nâng cấp `Step2DeliveryPanel.jsx` hiển thị danh sách Lô B1 đã nhập về điểm tập kết chờ phân phát, nút 1-click **Phân phát lô này** mở form phân phát cho 1 hoặc nhiều điểm nhỏ (tự kế thừa danh sách hàng, mặc định nhận đủ 100% tại điểm nhỏ, có checkbox "Điểm nhỏ không đáp ứng được → Gửi nhờ bên khác").
  - **File test:** `frontend/src/pages/FulfillmentPage.test.jsx`
  - **File code:** `frontend/src/components/Fulfillment/Step2DeliveryPanel.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/FulfillmentPage.test.jsx`

- [x] **F4 — Thuận hóa Sidebar & Checklist Khởi động Dự án mới**
  - **Mô tả:** Sắp lại thứ tự nhóm `Triển khai Dự án` trên `Sidebar.jsx` (`Tổng quan` → `Cây Địa điểm` → `Bảng kê Hàng hóa` → `Quy trình Cấp hàng 5 Bước`) và thêm khối Checklist khởi động nhanh 3 bước trên `DashboardPage.jsx` cho dự án mới tạo.
  - **File test:** `frontend/src/pages/DashboardPage.test.jsx`, `frontend/src/pages/MasterDataPages.test.jsx`
  - **File code:** `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/pages/DashboardPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm test; npm --prefix frontend test; npm --prefix frontend run build`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-16 | Khởi tạo `SPEC-009` & `PLAN-009` theo xác nhận triển khai của người dùng | Chưa chạy |
| 2026-12-16 | Hoàn tất `F1..F4` luồng Kế thừa 1 lần (Bảng kê → B1 Tập kết → B2 Phân phát đa điểm) & Thuận hóa Sidebar | Core 67/67 PASS · Frontend 23/23 PASS · Vite build OK |
