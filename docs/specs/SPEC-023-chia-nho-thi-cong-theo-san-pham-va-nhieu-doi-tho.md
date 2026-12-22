---
id: SPEC-023
title: "Chia Nhỏ Thi Công Lắp Đặt (Bước 4) Theo Từng Dòng Sản Phẩm & Nhiều Đội Thợ"
status: done
updated_at: 2026-12-21
---

# Đặc Tả Kỹ Thuật: SPEC-023 — Chia Nhỏ Thi Công Lắp Đặt (Bước 4) Theo Từng Dòng Sản Phẩm & Nhiều Đội Thợ

## 1. Mục tiêu
- Giải quyết bài toán thực tế ở **Bước 4 (Thi công / Lắp đặt)** thay vì đóng cứng `1 Phiếu = 1 Lô = 1 Đội thợ`:
  - **1 dòng sản phẩm, số lượng lớn** (VD: 50 bộ điều hòa): chia cho nhiều đội thợ cùng lắp (Đội A 20 bộ, Đội B 30 bộ).
  - **1 lô nhiều dòng sản phẩm khác chuyên môn** (VD: TV + Điều hòa + Loa): tách từng dòng sản phẩm giao đúng đội thợ chuyên môn.
  - **Kết hợp cả hai**: vừa tách theo dòng sản phẩm, vừa chia nhỏ số lượng của từng dòng sản phẩm cho nhiều đội thợ.
- Theo dõi chính xác realtime theo từng dòng sản phẩm: **Tổng cần lắp**, **Đã giao thợ**, **Chưa giao**, **Đã lắp xong**, và **Phần vướng / hoàn trả** khi một đội thợ `Không làm được`.

## 2. Danh sách chức năng chính
- `F1`: **Tổng hợp nhu cầu lắp đặt theo từng dòng sản phẩm (`buildConstructionDemandSummary`):**
  - Tự tổng hợp từ các lô giao nhận (Bước 2) / đơn mua (Bước 1) **chỉ lấy các dòng sản phẩm có đánh dấu `Có lắp đặt`** (`requiresInstallation !== false`).
  - Với mỗi dòng sản phẩm (nhóm theo `productId` / `allocationId` + `deliveryBatchId` hoặc toàn dự án), tự tính:
    - `requiredQty`: Tổng SL cần lắp.
    - `assignedQty`: Tổng `qty` từ các phiếu đang `dang_nhan_lam` + `completedQty` từ các phiếu `da_xong` / `khong_lam_duoc` (để khi 1 đội bỏ dở, phần chưa làm tự trả về `unassignedQty`).
    - `completedQty`: Tổng `completedQty` thực tế đã lắp xong trên mọi phiếu.
    - `unassignedQty`: `Math.max(0, requiredQty - assignedQty)`.
    - `remainingQty`: `Math.max(0, requiredQty - completedQty)`.
    - `progressPct`: `%` hoàn thành (`Math.round((completedQty / requiredQty) * 100)`).
    - `assignments[]`: Danh sách các phiếu/đội thợ đang đảm nhận dòng sản phẩm đó (`taskId`, `code`, `installerName`, `qty`, `completedQty`, `constructionStatus`, `issueReason`).
- `F2`: **Mở rộng Phiếu thi công (`ConstructionTask`) hỗ trợ chọn nhiều dòng SP & chia SL theo từng đội thợ:**
  - Giữ nguyên bảng `construction_tasks` và cột `items_json` (không đập lại DB).
  - Chuẩn hóa mỗi phần tử trong `items_json`:
    ```json
    {
      "allocationId": "alloc-123",
      "productId": "prod-tv-65",
      "productName": "Tivi 65 inch",
      "qty": 20,
      "completedQty": 12
    }
    ```
  - Form **Tạo / Sửa phiếu thi công**:
    - Hiển thị danh sách các dòng sản phẩm **Có lắp đặt** còn `unassignedQty > 0`.
    - Cho phép tích chọn 1 hoặc nhiều dòng sản phẩm và nhập **`SL giao đội này`** (`qty`), mặc định gợi ý bằng `unassignedQty`.
    - Nút tắt **"+ Giao đội thợ"** ngay tại từng dòng sản phẩm để mở form điền sẵn dòng sản phẩm đó + `SL chưa giao`.
- `F3`: **Cập nhật tiến độ `completedQty` & hoàn trả số lượng khi `Không làm được`:**
  - Trong từng phiếu thi công, cho phép cập nhật **`SL đã lắp xong` (`completedQty`)** trên từng dòng sản phẩm mà chưa cần đóng cả phiếu (phiếu vẫn `dang_nhan_lam`).
  - Nút **"Đã xong & Xác nhận bàn giao"**: tự đặt `completedQty = qty` cho toàn bộ dòng sản phẩm của phiếu đó và chuyển trạng thái `da_xong`.
  - Nút **"Không làm được"**: mở hộp thoại cho phép ghi nhận **`SL đã làm được` (`completedQty`)** của từng dòng sản phẩm (mặc định giữ giá trị hiện tại hoặc `0`) + **`Lý do vướng` (`issueReason`)**. Phần chưa làm (`qty - completedQty`) tự động cộng trả lại vào `unassignedQty` của dòng sản phẩm đó để giao đội khác làm tiếp.
- `F4`: **Giao diện Bước 4 với 2 chế độ xem (`Theo Sản phẩm & Tiến độ` | `Theo Phiếu / Đội thợ`):**
  - **Tab 1 (mặc định) — `Theo Sản phẩm & Tiến độ`:**
    - Thẻ tổng quan gọn phía trên: Tổng SP cần lắp | Đã giao thợ | Chưa giao | Đã lắp xong (`%`).
    - Bảng gọn theo từng dòng sản phẩm (có mũi tên `▸` xổ xuống xem danh sách các đội thợ đang nhận làm dòng SP đó, tránh dài màn hình):
      `Sản phẩm | Điểm lắp | Cần lắp | Đã giao | Đã xong (%) | Chưa giao | Thao tác (+ Giao đội thợ)`
  - **Tab 2 — `Theo Phiếu / Đội thợ`:**
    - Danh sách thẻ phiếu `TC-...` để quản lý đối tác/NCTM, giám sát phụ trách, **chi phí thuê thợ, phụ cấp, cam kết thanh toán NCTM**, danh sách dòng SP kèm ô cập nhật `SL đã xong / SL giao` và các nút `Không làm được` / `Đã xong & Xác nhận bàn giao`.
- `F5`: **Ràng buộc Backend (`FulfillmentService.java`) & đồng bộ sang Bước 5:**
  - `validateOptionalConstructionItems`:
    - Bảo toàn `productId`, `productName`, `qty`, `completedQty` trong `items_json`.
    - Kiểm tra `0 <= completedQty <= qty`.
    - Kiểm tra không cho giao tổng `qty` (cộng với các phiếu đang `dang_nhan_lam` và `completedQty` của các phiếu khác) vượt quá `requiredQty` của dòng sản phẩm (`400 BAD_REQUEST` / `INVALID_INPUT` kèm thông báo rõ số lượng còn lại chưa giao).
  - Khi cập nhật `constructionStatus = "da_xong"`: tự đồng bộ `completedQty = qty` nếu chưa truyền chi tiết.
  - Khi tính `syncAllocationsForProject`: cộng dồn `completedQty` thực tế từ mọi phiếu (kể cả phiếu `dang_nhan_lam` hoặc `khong_lam_duoc` có phần đã xong).
  - **Điều kiện đóng dự án ở Bước 5:** Mọi dòng sản phẩm `Có lắp đặt` phải đạt `completedQty >= requiredQty` và không còn phiếu `dang_nhan_lam`.

## 3. Hợp đồng Input / Output
- **Input (`POST/PATCH /api/projects/{projectId}/fulfillment/constructions`):**
  ```json
  {
    "code": "TC-YB04-01",
    "deliveryBatchId": "del-01",
    "procurementBatchId": "proc-01",
    "workTitle": "Lắp điều hòa khu A - Đội Lạnh 1",
    "assigneeId": "u-1",
    "locationNodeId": "loc-a",
    "installerId": "partner-01",
    "usesExternalWorkers": false,
    "promisedHandoverAt": "2026-12-28",
    "laborCost": 5000000,
    "items": [
      {
        "allocationId": "alloc-dh",
        "productId": "prod-dh-12000",
        "productName": "Điều hòa 12000BTU",
        "qty": 20,
        "completedQty": 0
      }
    ]
  }
  ```
- **Output (`ConstructionTaskEntity`):**
  - Trả về đúng object `construction_tasks` kèm mảng `items` đã chuẩn hóa `{ allocationId, productId, productName, qty, completedQty }`.
- **Lỗi / Mã trạng thái:**
  - `400 BAD_REQUEST` nếu `qty <= 0`, `completedQty < 0`, `completedQty > qty`, hoặc tổng SL giao vượt quá SL còn lại chưa giao của dòng sản phẩm.
  - `409 CONFLICT` (`INSTALLATION_NOT_REQUIRED`) nếu chọn hạng mục `Không lắp đặt`.

## 4. Ràng buộc & Edge Cases
- **Tương thích dữ liệu cũ:** Các phiếu `TC-...` cũ có `items = []` vẫn hiển thị bình thường ở Tab 2 (`Theo Phiếu / Đội thợ`), không làm crash giao diện hay lỗi truy vấn.
- **Số nguyên dương & giá trị biên:** `qty` phải là số nguyên `>= 1`; `completedQty` trong khoảng `[0, qty]`; khi `unassignedQty === 0` thì nút `+ Giao đội thợ` trên dòng SP đó chuyển sang trạng thái đã giao đủ.
- **Phiếu `Không làm được` với `completedQty = 0`:** Toàn bộ `qty` được trả về `unassignedQty` để giao đội khác.
- **Phiếu `Không làm được` với `0 < completedQty < qty`:** Chỉ phần dở dang (`qty - completedQty`) trả về `unassignedQty`; phần `completedQty` vẫn tính là đã hoàn thành cho dòng SP đó.
- **Phân quyền:** Chỉ `LEADER` tạo phiếu mới / chia đội / đổi giám sát; nhân sự phụ trách (`assigneeId`) được cập nhật `completedQty`, trạng thái phiếu và tải cam kết thanh toán NCTM.

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Tất cả chức năng `F1..F5` có unit test domain (`frontend/src/domain/fulfillment-construction.test.js`) và chạy PASS 100%.
- [ ] Backend Java 21 compile & build Docker Compose thành công, API Bước 4 chặn đúng giao vượt SL và hoàn trả SL khi `khong_lam_duoc`.
- [ ] Frontend `npm.cmd run build` thành công, có đủ 2 tab xem gọn (`Theo Sản phẩm & Tiến độ` và `Theo Phiếu / Đội thợ`) và luồng giao nhiều đội thợ mượt mà.
- [ ] Đã cập nhật trạng thái `PLAN-023`, `SPEC-023` và `docs/INDEX.md` sang `done`.
