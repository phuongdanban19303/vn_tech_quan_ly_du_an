---
id: SPEC-022
title: "Chuẩn Hóa Luồng Bước 1 (Đơn Nhập Mua Thuần Túy) & Bước 2 (Giao Nhận Thực Tế, 3 TH & Kho Tạm Theo Từng Sản Phẩm)"
status: done
updated_at: 2026-12-21
---

# Đặc Tả Kỹ Thuật: SPEC-022 — Chuẩn Hóa Bước 1 (Mua Hàng) & Bước 2 (Giao Nhận Theo Số Lượng Từng Sản Phẩm)

## 1. Mục tiêu
- Tách bạch rõ vai trò giữa **Bước 1 (Nhập mua)** và **Bước 2 (Giao nhận)**:
  - **Bước 1** chỉ tập trung vào nghiệp vụ **mua hàng** (do 1 nhân sự công ty phụ trách mua), không gắn thông tin người nhận bên ngoài ("bác bảo vệ") và không chọn 3 trường hợp giao nhận ở bước này.
  - **Bước 2** là bước **nhận bàn giao thực tế từ NCC về tay công ty**, bỏ khung "Phân phát lô này" gây rối, chuyển toàn bộ phần chọn **Người phụ trách nhận**, **3 trường hợp địa điểm bàn giao (TH1/TH2/TH3)** và **theo dõi số lượng nhận / gửi kho tạm theo từng sản phẩm** sang Bước 2.

## 2. Danh sách chức năng chính
- `F1`: **Chuẩn hóa Bước 1 (`Step1OrderFormModal`, `Step1ProcurementPanel` & Backend `ProcurementBatch`):**
  - Bỏ các trường người nhận bên ngoài (`destinationContactName`, `destinationContactPhone`) và bỏ khối chọn `3 trường hợp địa điểm NCC bàn giao` khỏi Bước 1.
  - Đổi thành **"Địa điểm lắp đặt của đơn hàng"** (`installLocationNodeId` / chọn từ **Cây địa điểm** của dự án).
  - Bước 1 chỉ ghi nhận: Mã/tên lô, **Người phụ trách mua** (1 nhân sự trong công ty), NCC, ngày đặt mua, ngày NCC hẹn giao, danh sách sản phẩm (SL, đơn giá, thành tiền), thuế (VAT / Thu trực tiếp / Không có), bảo hành, chứng từ đính kèm.
- `F2`: **Chuẩn hóa Bước 2 (`Step2DeliveryPanel` & Backend `DeliveryBatch`):**
  - Bỏ khối/luồng **"Lô hàng từ Bước 1 đã về Điểm tập kết — Phân phát lô này"** gây chồng chéo.
  - Mỗi đơn nhập mua ở Bước 1 đều được chuyển sang Bước 2 để lập/cập nhật đợt giao nhận (kế thừa danh sách sản phẩm và địa điểm lắp đặt từ Bước 1).
  - Điền **Người phụ trách nhận** (nhân sự trong công ty).
  - Chọn **3 trường hợp địa điểm NCC bàn giao hàng** ngay tại Bước 2:
    - `DIRECT_TO_SITE` (TH1: Chở thẳng Điểm lắp đặt — chọn từ Cây địa điểm, mặc định lấy điểm lắp đặt của đơn Bước 1).
    - `COMPANY_WAREHOUSE` (TH2: Về Kho Công ty).
    - `OTHER_HUB` (TH3: Điểm tập kết khác — nhập tên/địa chỉ điểm tập kết).
- `F3`: **Theo dõi số lượng nhận tại điểm & gửi kho tạm theo từng sản phẩm (áp dụng cho cả TH1, TH2, TH3):**
  - Bỏ hoàn toàn cách nhập phần trăm `%` (`siteReceivedPercent`, `offsiteStoredPercent`).
  - Với **mỗi sản phẩm** trong đợt giao nhận, người dùng nhập trực tiếp:
    - `receivedAtSiteQty`: Số lượng đã nhận tại điểm nhận (TH1: điểm lắp đặt; TH2: kho công ty; TH3: điểm tập kết khác).
    - `tempWarehouseQty`: Số lượng chưa chứa hết / gửi kho tạm (`= orderedQty - receivedAtSiteQty`).
    - `tempWarehouseNote`: Địa điểm kho tạm (khi `tempWarehouseQty > 0`).
    - `tempTransferStatus`: Trạng thái xử lý hàng ở kho tạm cho từng sản phẩm:
      - `NONE`: Đủ 100% tại điểm nhận (`tempWarehouseQty == 0`).
      - `IN_TEMP_WAREHOUSE`: **Vẫn đang ở kho tạm** (`tempWarehouseQty > 0`).
      - `TRANSFERRED_TO_SITE`: **Đã chuyển về điểm lắp đặt** (cập nhật khi chuyển hàng từ kho tạm về điểm lắp đặt).
  - Nếu tất cả sản phẩm đều nhận đủ 100% (`tempWarehouseQty == 0` hoặc đã chuyển hết về điểm lắp đặt) → đợt giao nhận hoàn tất (`delivered`).

## 3. Hợp đồng Input / Output
- **Bước 1 (`POST/PATCH /api/projects/{projectId}/fulfillment/procurements`):**
  - Input: `batchName`, `assigneeId` (người phụ trách mua), `supplierId`, `orderedAt`, `supplierPromisedAt`, `installLocationNodeId` (điểm lắp đặt từ cây địa điểm), `taxType`, `expectedDocTypes`, `hasWarranty`, `items[]` (`productId`, `qty`, `unitPrice`).
  - Không bắt buộc `destinationContactName` / `destinationContactPhone` / `deliveryDestinationType`.
- **Bước 2 (`POST/PATCH /api/projects/{projectId}/fulfillment/deliveries`):**
  - Input: `procurementBatchId`, `assigneeId` (người phụ trách nhận), `deliveryDestinationType` (`DIRECT_TO_SITE` | `COMPANY_WAREHOUSE` | `OTHER_HUB`), `locationNodeId` (điểm lắp đặt), `hubLocationNote` (tên kho/điểm tập kết cho TH2/TH3), `plannedAt`, `deliveredAt`, `status`, `itemSplits[]`:
    ```json
    [
      {
        "productId": "prod-1",
        "productName": "Tivi 65 inch",
        "orderedQty": 10,
        "receivedQty": 7,
        "tempWarehouseQty": 3,
        "tempWarehouseNote": "Kho tạm Sơn Tây",
        "tempTransferStatus": "IN_TEMP_WAREHOUSE"
      }
    ]
    ```
- **Lỗi / Mã trạng thái:**
  - `400 BAD_REQUEST` nếu `receivedQty < 0`, `tempWarehouseQty < 0`, hoặc `receivedQty + tempWarehouseQty != orderedQty`.
  - `400 BAD_REQUEST` nếu `tempWarehouseQty > 0` mà chưa chọn trạng thái hợp lệ hoặc thiếu tên kho tạm.

## 4. Ràng buộc & Edge Cases
- Tương thích ngược với dữ liệu cũ trong DB: các đơn cũ có `deliveryDestinationType` ở Bước 1 vẫn hiển thị/đọc bình thường, không làm vỡ dữ liệu lịch sử.
- Không cho phép nhập số âm, số thập phân không hợp lệ hoặc tổng nhận + kho tạm vượt quá số lượng đặt mua của từng sản phẩm.
- Khi tất cả các dòng sản phẩm có `tempTransferStatus === 'TRANSFERRED_TO_SITE'` hoặc `tempWarehouseQty === 0`, trạng thái tổng của đợt giao nhận có thể chốt `delivered`.

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Tất cả chức năng `F1..F3` có unit test (domain validation & UI) chạy PASS 100%.
- [ ] Backend Java 21 compile & build Docker Compose thành công, API Bước 1 & Bước 2 hoạt động ổn định với PostgreSQL.
- [ ] Cập nhật `PLAN-022`, `SPEC-022` và `docs/INDEX.md` sang `done`.
