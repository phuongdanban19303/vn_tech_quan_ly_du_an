---
id: SPEC-009
title: "Luồng Kế thừa Hàng hóa 1 Lần (Bảng kê → Nhập mua Tập kết B1 → Phân phát Điểm nhỏ B2) & Thuận hóa Cấu hình Dự án"
status: done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-009 — Luồng Kế thừa Hàng hóa 1 Lần (Bảng kê → B1 Tập kết → B2 Phân phát Điểm nhỏ)

## 1. Mục tiêu
- Triệt tiêu tình trạng **nhập lặp thông tin sản phẩm 3 lần** giữa *Bảng kê Hàng hóa Dự án*, *Bước 1 (Nhập mua)* và *Bước 2 (Giao nhận)*.
- Áp dụng đúng mô hình vận hành thực tế **Hub-and-Spoke**:
  1. Import **Bảng kê Hàng hóa Dự án** 1 lần duy nhất từ Excel.
  2. **Bước 1 (Nhập mua về Điểm tập kết):** Tích chọn mặt hàng chưa đặt mua trực tiếp từ Bảng kê → hệ thống tự suy diễn tên lô, tổng quy mô, nguồn gốc (`IMPORTED` / `DOMESTIC_VN` / `MIXED` để bật chứng từ `HĐ vào`, `CO-CQ`, `GTCNXX`), và cờ `Có lắp đặt / Không lắp đặt`; ghi nhận **Điểm tập kết dự án**.
  3. **Bước 2 (Phân phát về các điểm nhỏ):** Lô đã nhập về điểm tập kết ở Bước 1 tự xuất hiện trong danh sách **Chờ phân phát** → bấm 1 click **Phân phát lô này** sang 1 hoặc nhiều điểm nhỏ (từ Cây Địa điểm); mặc định **Nhận đủ 100% tại điểm nhỏ**, chỉ khi điểm nhỏ không đáp ứng được mới tích **Gửi nhờ bên khác** + nhập tỷ lệ & ghi chú nơi gửi nhờ.
- Thuận hóa trình tự cấu hình dự án trên Sidebar (`Tổng quan` → `Cây Địa điểm` → `Bảng kê Hàng hóa` → `Quy trình Cấp hàng 5 Bước`) và hiển thị Checklist khởi động nhanh 3 bước cho dự án mới tạo trên Tổng quan Dự án.

---

## 2. Phạm vi & Danh sách chức năng chính
- **`F1` — Core Domain Pull-Through (`src/domain/fulfillment-pull-through.js`):**
  - `getUnprocuredAllocations(allocations, procurements, products)`: trả về danh sách mặt hàng trong Bảng kê kèm `procuredQty` và `remainingQty` (`> 0`).
  - `deriveProcurementDefaultsFromItems(selectedItems, allocations, products)`: tự suy diễn `batchName`, `originScope`, `requiresInstallation`, `quantitySummary`.
  - `getReadyToDistributeBatches(procurements, deliveries)`: lọc các Lô B1 đã `received` kèm số lượng đợt phân phát đã tạo ở B2 (`distributedCount`, `isDistributed`).
  - `buildDistributionDraftsFromBatch(procBatch, allocations, locations)`: tạo bản nháp phân phát sẵn danh sách điểm nhỏ (nếu Bảng kê đã có `siteAllocations` thì gợi ý tự động theo từng điểm lá, mặc định 100% tại điểm nhận, 0% gửi kho tạm).
  - Bổ sung trường tùy chọn `hubLocationNote` (Điểm tập kết dự án) vào `createProcurementBatch` và `updateProcurementBatch` trong `src/domain/fulfillment-procurement.js`.
- **`F2` — Bước 1 Nhập mua tích chọn từ Bảng kê (`Step1ProcurementPanel.jsx`):**
  - Thanh nhắc số lượng mặt hàng chưa đặt mua từ Bảng kê + nút tạo lô từ Bảng kê.
  - Modal tạo lô hỗ trợ 2 chế độ: **Chọn từ Bảng kê (mặc định khi có hàng chưa mua)** có lọc nhanh (Nhập khẩu / SX VN / Có LĐ / Không LĐ / Chọn tất cả) và **Tạo lô nhanh thủ công** (dự phòng).
  - Ô nhập **Điểm tập kết dự án** (`hubLocationNote`) và tự động điền Nguồn gốc / Phân loại LĐ / Tên lô từ các mặt hàng đã tích.
- **`F3` — Bước 2 Giao nhận phân phát từ Lô tập kết (`Step2DeliveryPanel.jsx`):**
  - Danh sách **Lô đã về Điểm tập kết — Chờ phân phát** với nút 1-click **Phân phát lô này**.
  - Modal phân phát hỗ trợ **phân phát 1 lần cho 1 hoặc nhiều điểm nhỏ** thuộc cùng 1 lô B1: tự kế thừa danh sách hàng từ B1, mặc định **Nhận đủ 100% tại điểm nhỏ**, có checkbox **"Điểm nhỏ không đáp ứng được → Gửi nhờ bên khác"** để mở ô nhập `% gửi nhờ` + `Gửi tại đâu / Ghi chú`.
- **`F4` — Thuận hóa Sidebar & Checklist Khởi động nhanh (`Sidebar.jsx`, `DashboardPage.jsx`):**
  - Sắp thứ tự nhóm **Triển khai Dự án**: `Tổng quan Dự án` → `Cây Địa điểm Triển khai` → `Bảng kê Hàng hóa Dự án` → `Quy trình Cấp hàng (5 Bước)`.
  - Hiển thị khối **Khởi động dự án mới (3 bước cấu hình trước khi chạy 5 bước)** trên `DashboardPage.jsx` khi dự án chưa cấu hình đủ Địa điểm / Bảng kê / Lô B1 (chỉ hiện với Leader).

---

## 3. Hợp đồng Input / Output
- `getUnprocuredAllocations(allocations, procurements, products)` → `Array<{ allocationId, productId, productName, sku, unit, totalQty, procuredQty, remainingQty, originType, requiresInstallation, siteAllocations }>`
- `deriveProcurementDefaultsFromItems(selectedItems, allocations, products)` → `{ batchName, originScope, requiresInstallation, quantitySummary, totalUnits }`
- `getReadyToDistributeBatches(procurements, deliveries)` → `Array<{ batch, distributedCount, isDistributed }>`
- `buildDistributionDraftsFromBatch(procBatch, allocations, locations)` → `Array<{ locationNodeId, locationName, siteReceivedPercent, offsiteStoredPercent, offsiteWarehouseNote, items }>`

---

## 4. Ràng buộc & Edge Cases
- Đầu vào mảng `null` / `undefined` / rỗng trả về mảng rỗng an toàn, không ném lỗi crash UI.
- Không cho chọn số lượng đặt mua `<= 0` hoặc vượt quá `remainingQty` trên Bảng kê (tự chặn/clamp hợp lệ).
- Nếu tất cả mặt hàng trong Bảng kê đã được đặt mua hết, Bước 1 báo trạng thái **Đã đặt mua đủ 100% Bảng kê** và vẫn cho phép chuyển sang chế độ tạo lô bổ sung thủ công nếu phát sinh.
- Khi phân phát đa điểm ở Bước 2, tổng `% tại điểm nhận + % gửi nhờ` trên mỗi điểm luôn bằng `100%`, và nếu bật cờ **Gửi nhờ bên khác** thì bắt buộc ghi chú địa điểm/lý do gửi nhờ để dễ thu hồi lắp đặt.

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Module `src/domain/fulfillment-pull-through.js` có đầy đủ unit test trong `tests/fulfillment-pull-through.test.js` và `npm test` PASS 100%.
- [ ] Bước 1 chọn hàng từ Bảng kê + Điểm tập kết, Bước 2 phân phát đa điểm từ Lô đã về tập kết + cờ gửi nhờ bên khác, Sidebar & Checklist khởi động nhanh hoạt động mượt; `npm --prefix frontend test` và `npm --prefix frontend run build` PASS 100%.
- [ ] Cập nhật `PLAN-009`, `SPEC-009` và `docs/INDEX.md` sang `done`.
