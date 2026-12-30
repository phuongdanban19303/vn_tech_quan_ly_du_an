---
id: SPEC-030
title: "Theo dõi Hành trình Đơn hàng Trực quan & Tồn Kho Tập Kết (Không gian Dự án)"
status: done
updated_at: 2026-12-30
---

# Đặc Tả Kỹ Thuật: SPEC-030 — Theo dõi Hành trình Đơn hàng Trực quan & Tồn Kho Tập Kết

## 1. Mục tiêu
- Bổ sung mục **`Theo dõi đơn hàng`** ngay trong nhóm **`KHÔNG GIAN DỰ ÁN`** trên thanh Sidebar trái để quản lý/nhân sự dự án nhìn thấy tức thì mỗi đơn nhập mua (`NM-...`) đang nằm ở đâu: còn tại Nhà cung cấp, đang lưu tại Kho Công ty / Điểm tập kết / Kho tạm, đang vận chuyển điều chuyển, đã bàn giao tới Điểm lắp đặt hay đang thi công lắp đặt.
- Hiển thị sơ đồ phân nhánh ngang trực quan (từ Trạm Đặt mua → các nhánh Đợt giao nhận / Trạm Kho / Trạm Điều chuyển / Trạm Điểm lắp đặt → Trạm Thi công) kèm đầy đủ **ai quản lý, ngày giao nhận, số lượng sản phẩm ở từng chặng** và chế độ xem **Tồn theo Kho & Điểm tập kết**.

## 2. Danh sách chức năng chính
- `F1` — **Pure Domain `buildProjectOrderTrackingReport` (`frontend/src/domain/order-tracking.js`):**
  - Tổng hợp toàn bộ đơn nhập mua Bước 1 (`procurements`), phiếu nhận Bước 2 (`deliveries`), phiếu thi công Bước 3 (`constructions`), địa điểm (`locations`), đối tác (`partners`), sản phẩm (`products`), phân bổ (`allocations`) và nhân sự (`users`).
  - Phân bổ chính xác số lượng sản phẩm của từng đơn vào 4 nhóm vị trí vật lý độc lập (`atSupplierQty`, `atHubQty`, `inTransitQty`, `atSiteQty`) đảm bảo bảo toàn số lượng mua, đồng thời gắn trạng thái trạm Thi công (`constructions`).
  - Xây dựng danh sách nhánh hành trình (`branches`) cho từng đơn hàng (nhánh Đợt nhận TH1 giao thẳng, nhánh Đợt nhận TH2/TH3 qua Kho/Tập kết + chặng Điều chuyển về Điểm LĐ, nhánh gửi Kho tạm, và nhánh phần hàng còn chờ tại NCC).
  - Gom nhóm kho lưu trữ (`hubGroups`) liệt kê tất cả lô hàng/mặt hàng hiện đang nằm chờ ở từng Kho Công ty, Điểm tập kết hoặc Kho tạm chưa chuyển xong tới điểm lắp đặt.
- `F2` — **Định tuyến URL SPA & Menu Sidebar (`router.js`, `Sidebar.jsx`, `Topbar.jsx`):**
  - Thêm tab dự án `order_tracking` với đường dẫn chuẩn `/projects/:projectId/order-tracking` trong `PROJECT_SCOPED_TABS`.
  - Hiển thị mục **`Theo dõi đơn hàng`** ngay dưới `Theo dõi công việc` trong `KHÔNG GIAN DỰ ÁN` (khóa mềm khi gói thầu chưa ký hợp đồng mở khóa GĐ2).
  - Cập nhật tiêu đề Topbar `Theo dõi Hành trình Đơn hàng`.
- `F3` — **Màn hình Trực quan `OrderTrackingPage.jsx` & Liên kết nhảy thẳng sang Bước xử lý (`App.jsx`, `FulfillmentPage.jsx`):**
  - 5 thẻ KPI lọc 1 chạm theo vị trí hàng: `Tất cả đơn`, `Chờ NCC giao`, `Đang lưu Kho / Tập kết`, `Đang vận chuyển`, `Đã tới Điểm LĐ / Hoàn tất`.
  - Bộ lọc tìm kiếm đa năng (mã đơn, tên SP, tên kho, tên trường, người phụ trách), lọc theo người phụ trách, chuyển đổi 2 chế độ xem (`Sơ đồ theo Đơn hàng` và `Tồn theo Kho & Điểm tập kết`) và phân trang `10 / 20 / 50`.
  - Khi mở 1 đơn hàng: làm mờ các đơn bên cạnh (`opacity-30 hover:opacity-100`), vẽ sơ đồ phân nhánh ngang trực quan thể hiện rõ từng trạm, người phụ trách, ngày tháng, địa điểm; bấm vào bất kỳ trạm nào mở khung chi tiết mặt hàng/biên bản và nút **`Mở xử lý tại Bước 1 / Bước 2 / Bước 3`** nhảy thẳng tới đúng bản ghi bên quy trình GĐ2.

## 3. Hợp đồng Input / Output
- **Input (`buildProjectOrderTrackingReport(context)`):**
  - `context`: `{ procurements, deliveries, constructions, locations, partners, users, products, allocations }`.
- **Output:**
  - `summary`: `{ totalOrders, atSupplierOrders, atHubOrders, inTransitOrders, atSiteOrders, totalOrderedQty, totalAtSupplierQty, totalAtHubQty, totalInTransitQty, totalAtSiteQty, totalHubCount }`.
  - `orders`: Mảng `OrderTrackingEntry` gồm thông tin đơn gốc, người mua, NCC, ngày đặt/hẹn giao, phân bổ số lượng (`quantities`), trạng thái tổng hợp (`primaryStage`, `stageFlags`), và danh sách nhánh hành trình (`branches` với mảng `stations`).
  - `hubGroups`: Mảng `HubInventoryGroup` gom theo từng Kho/Điểm tập kết/Kho tạm đang giữ hàng (`hubKey`, `hubName`, `hubTypeLabel`, `totalStoredQty`, `receiptCount`, `entries`).

## 4. Ràng buộc & Edge Cases
- Đầu vào `null`, `undefined` hoặc không phải object/array: xử lý an toàn bằng Guard Clauses, trả về báo cáo rỗng chuẩn xác, không ném lỗi runtime làm trắng trang.
- Đơn Bước 1 chưa có mặt hàng (`items: []`) hoặc chưa lập phiếu nhận nào: toàn bộ SL (hoặc trạng thái đơn) xếp vào `at_supplier`.
- Phiếu nhận Bước 2 giao về Kho Công ty (`COMPANY_WAREHOUSE`) hoặc Điểm tập kết (`OTHER_HUB`):
  - Nếu `status !== 'delivered'`: tính vào `in_transit` (đang trên đường về kho).
  - Nếu `status === 'delivered'` và `forwardStatus === 'delivered'`: tính vào `at_site` (đã điều chuyển tới điểm lắp đặt đích).
  - Nếu `status === 'delivered'` và `forwardStatus === 'in_transit'` hoặc đã gán nhà xe/điểm đích đang chuyển (`forwardStatus !== 'delivered'` kèm `forwardCarrierName`): tính rõ trạng thái điều chuyển; riêng hàng vẫn nằm tại kho chưa xuất đi (`forwardStatus === 'pending'` và chưa giao tới điểm đích) phải hiển thị nổi bật trong `at_hub` và trong bảng `Tồn theo Kho & Điểm tập kết`.
- Phiếu nhận TH1 có tách số lượng gửi kho tạm (`offsiteStoredQty > 0` và `tempTransferStatus !== 'transferred_to_site'`): phần `siteReceivedQty` tính ở `at_site`, phần `offsiteStoredQty` tính ở `at_hub` (Kho tạm).
- Tổng số lượng đã lập phiếu vượt số lượng đặt mua (dữ liệu lịch sử lệch): kẹp `atSupplierQty = Math.max(0, orderedQty - accountedQty)` không bao giờ âm.

## 5. Tiêu chí hoàn thành (DoD)
- [x] Đặc tả `SPEC-030` được người dùng duyệt thiết kế và yêu cầu chạy thử local.
- [x] Tất cả chức năng `F1..F3` có unit test / component test và chạy `npx vitest run` PASS 100%, `npx vite build` thành công.
- [x] Code tuân thủ Input Validation, Guard Clauses, No-Placeholder, không Magic Numbers.
- [x] Đã cập nhật trạng thái trong `PLAN-030` và `docs/INDEX.md` (chỉ chạy local, chưa commit/push git).
