---
id: SPEC-029
title: "Kiến Trúc 2 Tầng Bước 2: Thẻ Đơn Cha 1-1 Từ Bước 1 & Phiếu Nhận Con Theo Từng Đợt"
status: done # draft | approved | done
updated_at: 2026-12-29
---

# Đặc Tả Kỹ Thuật: SPEC-029 — Kiến Trúc 2 Tầng Bước 2 (Thẻ Đơn Cha Từ Bước 1 & Phiếu Nhận Con Bên Trong)

## 1. Mục tiêu
- Mọi **Đơn nhập mua (Bước 1)** ngay sau khi tạo tự động xuất hiện ở **Bước 2 (Giao nhận)** dưới dạng **1 Thẻ Đơn cha duy nhất** (cùng mã `NM-...` và cùng Tên đơn Bước 1), dùng **1 khuôn giao diện thống nhất** cho mọi trạng thái (`0`, `1`, hoặc `N` phiếu nhận), **không sinh bản ghi `delivery_batches` nháp (`scheduled`) trong DB** để tránh báo sai tiến độ và tránh nhân đôi 2 tầng nút.
- Người nhận hàng thao tác trực tiếp trên Thẻ Đơn cha bằng nút **`+ Tạo phiếu nhận`**: mỗi lần nhận thực tế (nhận đủ 1 lần hoặc nhận lẻ nhiều đợt) sinh ra **1 Phiếu nhận con (`GN-...`, trạng thái `in_delivery`)** nằm gọn bên trong Thẻ Đơn cha đó, sẵn sàng bấm **`✓ Đã nhận`** để chốt hoàn tất (`delivered`).

## 2. Danh sách chức năng chính
- `F1` (**Bỏ sinh phiếu nháp khi tạo Bước 1 — Backend, DataStore & SQL Yên Bài 04**):
  - `createProcurement` (`FulfillmentService.java`) và `addProcurement` (`dataStore.js`) chỉ lưu đơn Bước 1, không sinh dòng `delivery_batches` nháp.
  - Script `reseed-yenbai04-orders.sql` giữ 39 đơn Bước 1 và 25 phiếu nhận Lần 1 thực tế (`delivered`), không sinh dòng `delivery_batches` nháp cho các đơn chưa giao.
- `F2` (**Gom mọi đơn Bước 1 về `kind: 'group'` thống nhất trong `fulfillment-pull-through.js`**):
  - `buildStep2GroupedEntries({ procurements, deliveries })` trả về 1 entry `kind: 'group'` cho **mỗi đơn Bước 1** (kể cả khi `waves = []`), tính chính xác `totalOrderedQty`, `totalDeliveredQty`, `remainingQty`, `deliveredWavesCount`, `allWavesDelivered`, `totalGroupCost`.
  - Các phiếu giao nhận độc lập không gắn `procurementBatchId` được giữ dưới dạng `kind: 'standalone'`.
- `F3` (**Giao diện 2 tầng tối ưu tại `Step2DeliveryPanel.jsx`**):
  - **Thanh công cụ Bước 2:** Bỏ nút `+ Tạo đợt giao nhận` rời ở góc trên phải để tránh tạo lệch ngoài đơn Bước 1 (giữ ô Tìm kiếm & `Import Excel`).
  - **Tầng 1 — Thẻ Đơn cha (`NM-...`):**
    - Khi `0 phiếu` (`waves.length === 0`): hiện badge `Chưa lập phiếu`, dòng 2 hiện địa điểm dự kiến (từ B1) + NCC + `Đã lập phiếu: 0/Y SP` (`Chờ nhận Y SP`), bên phải có `[Xem chi tiết]` và `[+ Tạo phiếu nhận]`.
    - Khi `>= 1 phiếu`: có mũi tên `>` / `⌄` mở/thu gọn danh sách phiếu con; hiện badge `{N} phiếu nhận` + (`Đã nhận đủ` khi tất cả phiếu đã `delivered` và `remainingQty === 0`, hoặc `{X}/{N} phiếu xong`); nút **`[+ Tạo phiếu nhận]`** chỉ hiển thị khi `remainingQty > 0` (tự động ẩn khi đã lập đủ SL); có nút `[Xem chi tiết]`, `[Xóa]` và `[CP giao nhận]`.
  - **Tầng 2 — Thẻ Phiếu nhận con (`GN-...` bên trong Thẻ Đơn cha):**
    - Lưu mới với `status = 'in_delivery'` và tự mở rộng Thẻ Đơn cha để người nhận thấy ngay phiếu vừa lập.
    - Chỉ chứa thao tác của riêng phiếu đó (`Xem phiếu`, `Sửa`, `Xóa`, `✓ Đã nhận`, và thanh `Chuyển hàng về điểm lắp đặt` nếu qua kho/tập kết) — tuyệt đối không lặp nút `Tạo phiếu nhận` ở thẻ con.
  - **Popup `Xem chi tiết` trên Thẻ Đơn cha:** Hiển thị tổng quan đơn Bước 1 (mã, tên đơn, NCC, tổng SL mua / đã lập phiếu / còn lại, tổng CP giao nhận), danh sách mặt hàng B1 (khi chưa có phiếu) và danh sách đầy đủ các phiếu nhận con bên trong.

## 3. Tiêu chí nghiệm thu (Acceptance Criteria)
1. Tạo đơn Bước 1 (6 SP) → sang Bước 2 thấy ngay 1 Thẻ Đơn cha duy nhất (`Chưa lập phiếu`, `Đã lập phiếu: 0/6 SP`, 1 nút `+ Tạo phiếu nhận`), không có thẻ con nháp bên dưới.
2. Bấm `+ Tạo phiếu nhận` nhận `4 SP` → sinh Phiếu nhận Đợt 1 (`in_delivery`) bên trong Thẻ Đơn cha (có nút `✓ Đã nhận`), Thẻ Đơn cha báo `4/6 SP · Còn 2 SP chưa lập phiếu` và vẫn giữ nút `+ Tạo phiếu nhận` (bấm lần 2 tự điền sẵn `2 SP` còn lại).
3. Khi lập đủ `6/6 SP` → nút `+ Tạo phiếu nhận` trên Thẻ Đơn cha tự ẩn; khi chốt `✓ Đã nhận` đủ các phiếu con → Thẻ Đơn cha hiện `Đã nhận đủ`.
4. Toàn bộ test Frontend (`vitest`), `vite build` và Backend (`mvnw package -DskipTests`) PASS 100%, chỉ đẩy lên nhánh `dev`.
