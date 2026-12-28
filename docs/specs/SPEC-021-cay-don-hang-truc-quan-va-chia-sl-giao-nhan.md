---
id: SPEC-021
title: "Sơ Đồ Cây Phân Nhánh Tương Tác & Chia Số Lượng Sản Phẩm Khi Giao Nhận (Bước 2)"
status: done
updated_at: 2026-12-28
---

# Đặc Tả Kỹ Thuật: SPEC-021 — Sơ Đồ Cây Phân Nhánh Tương Tác & Chia Số Lượng Sản Phẩm Bước 2

## 1. Mục tiêu
- Nâng cấp **Sơ đồ cây đơn hàng** (`Step1OrderTreeModal`) từ dạng danh sách thụt lề sang **cây phân nhánh từ trên xuống (Top-Down Tree)** có đường nối trực quan giữa các tầng:
  `1 Đơn nhập mua` → `N Đợt giao nhận` → `M Phiếu thi công` → `Nghiệm thu`.
- Khi bấm vào từng nút (node) trên cây, mở khung **Chi tiết của đúng đơn/phiếu đó** và cung cấp nút **"Đi đến vị trí"** nhảy thẳng tới đúng bước và cuộn/highlight đúng đơn đó.
- Nâng cấp **Bước 2 (Giao nhận)** để 1 đơn nhập mua có thể chia làm **nhiều đợt giao nhận** linh hoạt: hiển thị bảng **Danh sách sản phẩm trong đơn**, cho phép nhập **Số lượng nhận ở đợt giao này** (mặc định **100% số lượng còn lại**), kèm nút **"Nhận tất cả"**.

## 2. Danh sách chức năng chính
- `F1`: **Sơ đồ cây phân nhánh Top-Down & Panel Chi tiết + Nhảy đúng vị trí (`Step1OrderTreeModal`)**
  - Vẽ sơ đồ cây từ trên xuống với đường nối SVG/CSS rõ ràng:
    - Tầng 1 (Gốc): Đơn nhập mua (B1).
    - Tầng 2 (Rẽ nhánh ngang): Toàn bộ các Đợt giao nhận (B2) thuộc đơn B1 này.
    - Tầng 3 (Rẽ nhánh dưới mỗi Đợt giao nhận): Toàn bộ các Phiếu thi công (B3/B4) thuộc đợt giao đó (hoặc gắn thẳng đơn B1).
    - Tầng 4: Bàn giao Nghiệm thu.
  - Bấm vào bất kỳ node nào trên cây → highlight node đang chọn và hiển thị **Panel Chi tiết** ngay bên dưới/bên cạnh gồm: mã phiếu, tiêu đề, trạng thái, người phụ trách, địa điểm, danh sách sản phẩm & số lượng, ghi chú, số file đính kèm.
  - Nút **"Đi đến vị trí"** trong Panel Chi tiết: đóng modal, chuyển đúng tab bước (`1`, `2`, `4`, `5`) và **highlight + cuộn tới đúng thẻ đơn/phiếu** (`focusBatchId` / `focusDeliveryId` / `focusConstructionId`).

- `F2`: **Logic tính số lượng đã giao & còn lại theo từng sản phẩm trong đơn B1 (`computeProcurementDeliveryBalances`)**
  - Đầu vào: `procurementBatch` (items ở B1) và `existingDeliveries` (các đợt B2 đã tạo có `procurementBatchId === procurementBatch.id`).
  - Với mỗi mặt hàng trong đơn B1 (khớp theo `allocationId` hoặc `productId`):
    - `orderedQty`: số lượng đặt mua ở B1.
    - `alreadyDeliveredQty`: tổng `totalDeliveredQty` đã giao ở các đợt B2 trước đó.
    - `remainingQty = Math.max(0, orderedQty - alreadyDeliveredQty)`.
    - `defaultQty = remainingQty` (tức **100% số lượng còn lại**; nếu chưa có đợt giao nào thì chính là **100% số lượng sản phẩm** trong đơn).

- `F3`: **Giao diện chọn sản phẩm & số lượng nhận ở Bước 2 (`Step2DeliveryPanel`)**
  - Khi tạo mới hoặc phân phát đợt giao nhận ở Bước 2 (cả modal **Tạo đợt giao nhận** khi chọn Lô B1 và modal **Phân phát lô này**):
    - Hiển thị **bảng danh sách sản phẩm của đơn B1** gồm Tên SP (SKU), ĐVT và **3 cột số lượng**:
      1. **`Đã nhận`**: tổng số lượng đã nhận ở các đợt trước (`alreadyDeliveredQty`).
      2. **`Nhận`**: ô nhập số lượng nhận ở đợt này (`deliverQty`), mặc định điền **100% SL còn lại**.
      3. **`Tổng`**: hiển thị **`<SL còn lại sau khi trừ SL đang nhập> / <Tổng SL đơn>`** (cập nhật realtime khi nhập: `Math.max(0, remainingQty - deliverQty)`).
    - Nút **`Nhận tất cả`** ở góc bảng: đặt lại toàn bộ các dòng về **100% SL còn lại** chỉ bằng 1 lần bấm.
    - Người dùng có thể chỉnh SL nhận từ `0` đến `remainingQty` (những dòng đặt `0` sẽ không đưa vào đợt giao này).
    - Khi lưu đợt giao nhận, chỉ gửi các dòng có `deliverQty > 0`; phần hàng còn lại vẫn giữ ở Bước 2 để tiếp tục tạo đợt giao nhận thứ 2, thứ 3... cho các điểm trường khác.

## 3. Hợp đồng Input / Output
- **Pure function `computeProcurementDeliveryBalances(procBatch, existingDeliveries)`:**
  - Trả về mảng các dòng:
    `[{ key, allocationId, productId, sku, productName, unit, orderedQty, alreadyDeliveredQty, remainingQty, defaultQty }]`
- **Tương tác cây & điều hướng vị trí (`FulfillmentPage`):**
  - `focusTarget = { step: number, itemId: string, stamp: number }`: khi chuyển bước, panel đích (`Step1`, `Step2`, `Step4`) tự động cuộn (`scrollIntoView`) và highlight viền xanh thẻ có `id === itemId`.

## 4. Ràng buộc & Edge Cases
- Nếu đơn B1 có nhiều dòng sản phẩm hoặc đã giao hết 100% (`remainingQty === 0`), hiển thị rõ `Đã giao đủ` và vô hiệu hóa ô nhập của dòng đã giao hết; nếu tất cả dòng đều `0` khi bấm lưu, báo lỗi rõ ràng `"Vui lòng chọn ít nhất 1 sản phẩm có số lượng nhận > 0"`.
- Không cho nhập số lượng âm; cảnh báo/giới hạn không vượt quá `remainingQty` khi chia đợt.
- Nếu đơn B1 chưa có `deliveries` hoặc `constructions` nào, cây vẫn hiển thị đầy đủ các tầng với node giữ chỗ để người dùng bấm xem hoặc đi đến tạo mới.

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Unit test `computeProcurementDeliveryBalances` & `buildProcurementOrderTree` (bao gồm danh sách item chi tiết trong từng node) PASS 100%.
- [ ] Test UI cho `Step1OrderTreeModal` (bấm node hiện chi tiết, bấm `Đi đến vị trí`) và `Step2DeliveryPanel` (mặc định 100%, chỉnh SL nhận một phần, bấm `Nhận tất cả`) PASS 100%.
- [ ] `npm run build` trong `frontend/` thành công không lỗi.
- [ ] Đã cập nhật trạng thái trong `PLAN-021` và `docs/INDEX.md`.
