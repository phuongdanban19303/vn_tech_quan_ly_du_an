---
id: SPEC-003
title: "Tái cấu trúc Không gian Dự án (Quy trình 5 Bước Cấp hàng–Thi công), Tổng quan Dự án & Báo cáo Tổng thể"
status: done # draft | approved | done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-003 — Tái cấu trúc Không gian Dự án (Quy trình 5 Bước Cấp hàng–Thi công), Tổng quan Dự án & Báo cáo Tổng thể

## 1. Mục tiêu, Kiến trúc & Đề xuất Tái cấu trúc Luồng cũ (`Giữ / Hợp nhất / Bỏ`)

### 1.1 Mục tiêu nghiệp vụ
- Tái cấu trúc toàn bộ **Không gian Dự án** để bám sát quy trình vận hành thực tế trong tài liệu gốc [Quy_Trinh_Quan_Ly_Hang_Hoa_Mua_Vao_Va_Cap_Du_An.docx](../../Document/Quy_Trinh_Quan_Ly_Hang_Hoa_Mua_Vao_Va_Cap_Du_An.docx), nối mạch liền khối sau khi thắng thầu & ký hợp đồng ở `SPEC-002`:
  - **Bước 1: Nhập mua** — Quản lý đặt mua, ngày NCC hứa giao, ngày nhập thực tế, lộ trình/đầu mối NCC và chứng từ đầu vào (`Hóa đơn đầu vào` + `CO-CQ` cho hàng nhập khẩu hoặc `Giấy chứng nhận xuất xưởng` cho hàng SX tại VN).
  - **Bước 2: Giao nhận** — Quản lý giao hàng đến từng điểm nhận trên Cây Địa điểm, ghi nhận phát sinh thực tế (VD: điểm thi công chỉ chứa được 50%, 50% phải gửi kho tạm), tính tự động **Tổng chi phí giao nhận** (`Chi phí vận chuyển + Chi phí phát sinh`) và lưu **Biên bản giao nhận**.
  - **Bước 3: Phân loại & Điều hướng Lắp đặt** — Cổng phân loại dòng hàng:
    - **Không lắp đặt (`Không LĐ`)** (VD: chăn màn, quần áo): hoàn thành ngay khi giao nhận xong ở Bước 2 và đi thẳng sang **Bước 5: Bàn giao nghiệm thu**.
    - **Có lắp đặt (`Có LĐ`)** (VD: tivi, bàn ghế, thiết bị bếp): chuyển trạng thái *Chờ lắp đặt* và bắt buộc đi qua **Bước 4: Thi công** trước khi được tính hoàn thành.
    *(Lưu ý chuẩn hóa thứ tự: bảng tổng quan gốc liệt kê Thi công ở vị trí 3, nhưng bảng chi tiết ghi rõ Phân loại LĐ là bước quyết định có phải sang Bước 4 Thi công hay không; đặc tả chuẩn hóa thứ tự vận hành là **B1 Nhập mua → B2 Giao nhận → B3 Phân loại LĐ → B4 Thi công → B5 Bàn giao nghiệm thu**).*
  - **Bước 4: Thi công / Lắp đặt** — Chỉ áp dụng cho nhóm `Có LĐ`; quản lý Đối tác thi công & Nhân công thuê ngoài (`NCTM`: Họ tên, SĐT, văn bản Cam kết thanh toán), ngày thợ cam kết bàn giao, ngày hoàn thành thực tế, **đúng 3 trạng thái** (`Đang nhận làm` / `Đã xong` / `Không làm được`), và tính tự động **Tổng chi phí thi công** (`Chi phí thi công + các khoản phụ cấp/phát sinh`).
  - **Bước 5: Bàn giao nghiệm thu (`BGNThu`)** — Tập trung theo dõi toàn bộ file Hợp đồng dự án, Biên bản bàn giao đủ chữ ký, CO-CQ/GTCNXX và hồ sơ liên quan kèm 3 trạng thái kiểm soát: `Chưa nộp` | `Chưa được duyệt` | `Đã được duyệt`.
- Thiết kế lại hoàn toàn **Tổng quan Dự án** và bổ sung **Báo cáo Tổng quan Tất cả Dự án (Portfolio Report)** với 4 biểu đồ trọng tâm (tỷ trọng % công việc nhân sự, tiến độ nhân sự có click drill-down danh sách đầu việc, tiến độ tách biệt 2 giai đoạn *Tiền dự án/Đấu thầu* vs *Mua hàng–Thi công–Bàn giao*, và biểu đồ *Chi phí ngoài hàng hóa* thông minh) cùng các chỉ số cảnh báo điểm nghẽn cho quản lý.

### 1.2 Kiểm toán Luồng cũ (`SPEC-001`) — Đề xuất GIỮ / HỢP NHẤT / BỎ

| Hạng mục cũ trong `Không gian Dự án` | Đề xuất | Lý do & Phương án xử lý tối ưu cho người dùng cuối |
| :--- | :--- | :--- |
| **Cây Địa điểm Triển khai (`LocationsPage`)** | **GIỮ LẠI & NÂNG CẤP NHẸ** | Cực kỳ cần thiết cho Bước 2 (Giao nhận) và Bước 4 (Thi công) để lấy chính xác tên điểm trường/cơ sở, SĐT đầu mối nhận hàng và tự động cộng dồn thiết bị theo cấp. Bổ sung hiển thị nhanh tình trạng giao/lắp theo điểm. |
| **Danh mục Nền (`Products`, `Partners`, `Users`)** | **GIỮ LẠI & BỔ SUNG NHẸ** | Giữ nguyên tắc tạo danh mục trước rồi chọn. Bổ sung 2 trường mặc định trên `Product`: `originType` (*Nhập khẩu / SX tại VN*) và `defaultRequiresInstallation` (*Có LĐ / Không LĐ*) để tự áp khi gán hàng vào dự án, không phải tích tay 86 dòng. |
| **Phân bổ Thiết bị (`AllocationsPage`)** | **GIỮ & HỢP NHẤT** thành *Hàng hóa & Phân bổ Dự án* | Giữ chia khối lượng liên danh & phân bổ xuống nút lá. Hợp nhất thêm cột **Có LĐ / Không LĐ** (Bước 3), **Nguồn gốc hàng** (điều khiển CO-CQ vs GTCNXX ở Bước 1), và đồng bộ tự động số lượng giao/lắp từ Bước 2 & Bước 4 để tránh nhập 2 nơi. |
| **Tổng quan Dự án (`DashboardPage`)** | **THIẾT KẾ LẠI HOÀN TOÀN + THÊM BÁO CÁO TỔNG** | Bản cũ chỉ có 4 thẻ KPI và 2 danh sách tĩnh. Thay bằng 4 biểu đồ tương tác + thanh phễu hàng hóa + hộp cảnh báo điểm nghẽn; đồng thời thêm màn hình mới **Báo cáo Tổng quan Tất cả Dự án** ở cấp toàn công ty. |
| **Quy trình 10 bước DAG + Kanban kéo-thả + List + Cycle Detection + Thêm bước tùy ý (`WorkflowPage`)** | **ĐỀ XUẤT BỎ / THAY THẾ** | Trùng lặp trực tiếp với Quy trình 5 Bước mới và quá nặng kiểu Jira phần mềm (3 góc nhìn DAG/Kanban/List, thuật toán chống chu trình, nhập tay 10 bước rời rạc). Thay bằng **Quy trình 5 Bước Cấp hàng & Thi công** (hỗ trợ chạy song song nhiều đợt/lô mua–giao–lắp theo NCC/điểm nhận nhưng thao tác cực gọn). |
| **Công việc con lồng sâu (`WorkflowTask`) & mô tả `howToDo`** | **ĐỀ XUẤT BỎ** | Lặp lại cùng cấu trúc trường với Bước, gây thừa thao tác nhập liệu ở giai đoạn này. Thay bằng các lô Nhập mua (B1), phiếu Giao nhận (B2), phiếu Thi công (B4) gắn trực tiếp với hàng hóa & điểm nhận. |
| **Tab riêng `Đối tiền & Công nợ Theo bước` (`PaymentsPage`)** | **ĐỀ XUẤT BỎ TAB RIÊNG → HỢP NHẤT** | Tab cũ gắn vào 10 bước DAG rời rạc, tách biệt với chi phí vận chuyển (B2) và chi phí thuê thợ/phụ cấp (B4). Hợp nhất toàn bộ chi phí ngoài hàng hóa ngay tại Bước 2, Bước 4 và Biểu đồ Chi phí Ngoài trên Tổng quan / Báo cáo tổng. |

### 1.3 Cấu trúc Menu Sidebar đề xuất sau khi tinh gọn
- **Toàn Công ty & Tiền Dự án:**
  1. `Báo cáo Tổng quan Tất cả Dự án` *(MỚI)*
  2. `Đấu thầu & Nhận dự án (4 Bước)` *(giữ nguyên `SPEC-002`)*
- **Không gian Dự án (tinh gọn còn 4 mục, bỏ 2 mục rườm rà):**
  1. `Tổng quan Dự án` *(thiết kế lại theo `F7`)*
  2. `Quy trình Cấp hàng & Thi công (5 Bước)` *(thay `WorkflowPage`)*
  3. `Hàng hóa & Phân bổ Dự án` *(nâng cấp `AllocationsPage`)*
  4. `Cây Địa điểm Triển khai` *(giữ `LocationsPage`)*
- **Danh mục Nền (Tạo trước):** `Sản phẩm / Thiết bị` · `Nhà thầu / NCC / Thợ` · `Nhân sự`.

---

## 2. Phạm vi & Danh sách chức năng chính

### `F1` — Mở rộng Danh mục Sản phẩm & Hàng hóa Phân bổ Dự án (Nguồn gốc & Phân loại Lắp đặt)
- Bổ sung trên `Product`:
  - `originType`: `IMPORTED` (*Hàng nhập khẩu*) | `DOMESTIC_VN` (*Sản xuất tại Việt Nam*).
  - `defaultRequiresInstallation`: `boolean` (`true` = *Có lắp đặt*, `false` = *Không lắp đặt*).
- Nâng cấp `ProjectAllocation`:
  - Kế thừa `originType` và `requiresInstallation` từ `Product` (cho phép chỉnh sửa riêng theo từng dự án).
  - Bổ sung `fulfillmentStatus`: `pending_purchase` | `purchased` | `delivered` | `waiting_installation` | `installing` | `installation_failed` | `completed` | `accepted`.
  - Bổ sung trên `Project`: `externalCostBudget` (ngân sách dự trù chi phí ngoài hàng hóa — tùy chọn `>= 0`) và `sourceBidPackageId` (liên kết ngược với gói thầu ở `SPEC-002` nếu có để phân tích 2 giai đoạn).

### `F2` — Bước 1: Nhập mua (`ProcurementBatch`)
- Quản lý một hoặc nhiều đợt nhập mua song song trong dự án (theo NCC hoặc theo nhóm hàng).
- Trường dữ liệu:
  - `assigneeId` (*Người đảm nhiệm* — chỉ cần **1 người**, chọn từ `User` đang `active`), kèm `assigneeRole`: `NGUOI_MUA_HANG` (*Người mua hàng*) | `KE_TOAN_MUA_HANG` (*Kế toán mua hàng*).
  - `supplierId` (*Nhà cung cấp* — `Partner` loại `SUPPLIER`, tự hiện SĐT & thông tin liên hệ), `supplierContactName`, `supplierContactPhone`, `routeNote` (lộ trình từ NCC & bên liên quan).
  - Mốc thời gian: `orderedAt` (ngày đặt mua), `supplierPromisedAt` (ngày NCC hứa bàn giao), `receivedAt` (ngày nhập hàng thực tế).
  - `items[]`: danh sách `{ allocationId, qty, originType }`.
  - `status`: `ordered` (*Đã đặt mua*) | `in_transit` (*Đang vận chuyển từ NCC*) | `received` (*Đã nhập hàng*).
- Chứng từ nhập mua (`documents[]`):
  - `HD_VAO` (*Hóa đơn đầu vào*) — bắt buộc có file trước khi chốt `received`.
  - Tự động yêu cầu theo `originType` của các hàng hóa trong đợt:
    - Có hàng `IMPORTED` → bắt buộc `CO_CQ` (*CO - CQ*).
    - Có hàng `DOMESTIC_VN` → bắt buộc `GTCNXX` (*Giấy chứng nhận xuất xưởng*).
    - Đợt gồm cả 2 loại → bắt buộc đủ cả `CO_CQ` và `GTCNXX`.

### `F3` — Bước 2: Giao nhận, Phát sinh Kho tạm & Chi phí Giao nhận (`DeliveryBatch`)
- Quản lý từng đợt giao nhận hàng hóa tới các nút lá của Cây Địa điểm.
- Trường dữ liệu:
  - `assigneeId` (*Người phụ trách giao nhận / Dự án* — 1 người từ `User` đang `active`).
  - `procurementBatchId` (liên kết đợt nhập mua — tùy chọn).
  - `locationNodeId` (nút lá trên Cây Địa điểm — tự gợi ý `receiverContactName`, `receiverContactPhone` từ danh bạ điểm nhận, cho phép cập nhật đầu mối thực tế).
  - `plannedDeliveryAt`, `deliveredAt` (thời gian giao nhận thực tế), `deliveryTermsNote` (lưu ý thời hạn, điều kiện bàn giao).
  - **Quản lý phát sinh kho chứa tại điểm nhận:**
    - `incidentNote`: ghi chú phát sinh bất thường tại điểm nhận (VD: *"Điểm thi công chỉ chứa được 50% hàng, 50% gửi kho phụ"*).
    - `items[]`: `{ allocationId, totalDeliveredQty, siteReceivedQty, offsiteStoredQty, offsiteWarehouseNote }` với ràng buộc `siteReceivedQty + offsiteStoredQty === totalDeliveredQty`.
  - **Chi phí ngoài hàng hóa ở Bước 2:**
    - `shippingCost`: Chi phí vận chuyển đến điểm giao/lắp đặt (`>= 0`).
    - `extraCosts[]`: Chi phí phát sinh (mỗi khoản `{ id, name, amount, note }`, VD: phí gửi kho tạm, bốc xếp tăng cường).
    - `totalDeliveryCost`: tự động tính `= shippingCost + sum(extraCosts.amount)`.
  - Chứng từ: `handoverReceiptFiles[]` (*Biên bản giao nhận* có xác nhận giao – nhận giữa các bên — bắt buộc khi chốt `status = 'delivered'`).
  - `status`: `scheduled` (*Lên lịch giao*) | `in_delivery` (*Đang giao*) | `delivered` (*Đã giao nhận*).

### `F4` — Bước 3: Phân loại & Điều hướng Lắp đặt (`Installation Classification Gate`)
- Mỗi dòng hàng (`ProjectAllocation`) được gắn cờ rõ ràng **`Có LĐ` (`requiresInstallation: true`)** hoặc **`Không LĐ` (`requiresInstallation: false`)**.
- Quy tắc điều hướng tự động ngay khi hàng được giao đủ ở Bước 2 (`delivered`):
  - **Nhóm `Không LĐ`** (chăn màn, quần áo, đồ dùng bàn giao trực tiếp): tự động chuyển `fulfillmentStatus = 'completed'` ngay tại điểm nhận, **bỏ qua Bước 4 Thi công**, sẵn sàng nghiệm thu ở **Bước 5**.
  - **Nhóm `Có LĐ`** (tivi, bàn ghế, điều hòa, tủ inox, thiết bị bếp): tự động chuyển `fulfillmentStatus = 'waiting_installation'`, đưa vào danh sách cần lập phiếu thi công ở **Bước 4**; chỉ chuyển `completed` khi Bước 4 đạt `da_xong` và xác nhận nghiệm thu lắp đặt với thợ.

### `F5` — Bước 4: Thi công / Lắp đặt, NCTM & Chi phí Thi công (`ConstructionTask`)
- Chỉ cho phép tạo đối với các mặt hàng thuộc nhóm **`Có LĐ`** (`requiresInstallation === true`).
- Trường dữ liệu:
  - `assigneeId` (*Người phụ trách / giám sát* — 1 người từ `User` đang `active`), `locationNodeId` (điểm thi công).
  - `installerId` (*Đối tác thi công* — `Partner` loại `INSTALLER`, tùy chọn nếu thuê NCTM trực tiếp).
  - **Nhân công thuê ngoài (`NCTM`):**
    - `usesExternalWorkers`: `boolean`.
    - `externalWorkers[]`: `{ fullName, phone }` (bắt buộc đầy đủ Họ tên & SĐT khi `usesExternalWorkers === true`).
    - `paymentCommitmentFiles[]`: *Văn bản / thỏa thuận Cam kết thanh toán* (bắt buộc có ít nhất 1 file khi `usesExternalWorkers === true`).
  - Thời gian: `promisedHandoverAt` (thời gian đội thợ cam kết bàn giao), `completedAt` (thời gian hoàn thành thực tế).
  - **Đúng 3 trạng thái thi công (`constructionStatus`):**
    1. `dang_nhan_lam` (*Đang nhận làm*)
    2. `da_xong` (*Đã xong* — bắt buộc có `completedAt` và `handoverConfirmed: true` trước khi sang Bước 5)
    3. `khong_lam_duoc` (*Không làm được* — bắt buộc có `issueReason` để Leader kịp thời điều phối đội thợ thay thế)
  - **Chi phí ngoài hàng hóa ở Bước 4:**
    - `laborCost`: Chi phí thi công / thuê thợ lắp đặt (`>= 0`).
    - `allowanceExtraCosts[]`: Chi phí phát sinh & phụ cấp (mỗi khoản `{ id, name, amount, note }` — lưu rõ tên từng mục phát sinh đi kèm số tiền).
    - `totalConstructionCost`: tự động tính `= laborCost + sum(allowanceExtraCosts.amount)`.

### `F6` — Bước 5: Bàn giao Nghiệm thu (`AcceptanceDossier`)
- Phụ trách: `assigneeId` (*Người đảm nhiệm chính* — chỉ cần **1 người** từ `User` đang `active`, có thể là Người phụ trách Dự án hoặc Kế toán), kèm `assigneeRole` (`NGUOI_PHU_TRACH_DA` | `KE_TOAN`) và `stakeholderNotes` (*Ghi chú đại diện các bên liên quan*).
- Bảng tập trung toàn bộ file Hợp đồng & Hồ sơ nghiệm thu của dự án (`documents[]`), khởi tạo mặc định các hạng mục bắt buộc:
  1. `HOP_DONG` — **Hợp đồng dự án** (tự động đồng bộ/liên kết file hợp đồng từ Bước 4 `SPEC-002` nếu dự án được tạo từ gói thầu đã ký, hoặc cho tải trực tiếp).
  2. `BIEN_BAN_BAN_GIAO` — **Biên bản bàn giao & nghiệm thu có đủ chữ ký xác nhận (`BB BG`)**.
  3. `BO_CHUNG_TU_CO_CQ` — **Bộ chứng từ nguồn gốc/chất lượng (`CO - CQ` / `GTCNXX` & `HĐ đầu vào`)** (tự động đối chiếu mức độ đầy đủ từ Bước 1).
  4. Cho phép thêm các hồ sơ/phụ lục nghiệm thu khác (`CUSTOM`).
- **Trạng thái kiểm soát cho từng file / bộ hồ sơ (`approvalStatus`):**
  - `chua_nop` (*Chưa nộp*)
  - `chua_duoc_duyet` (*Chưa được duyệt*)
  - `da_duoc_duyet` (*Đã được duyệt*)
- Chỉ cho phép chốt hoàn thành Bước 5 (`acceptanceStatus = 'completed'`) khi toàn bộ hàng `Không LĐ` đã giao xong, toàn bộ hàng `Có LĐ` đạt Bước 4 `da_xong`, và 100% hồ sơ bắt buộc Bước 5 đạt `da_duoc_duyet`.

### `F7` — Thiết kế lại "Tổng quan Dự án" (4 Biểu đồ trọng tâm + Chỉ số quản trị đề xuất)
- **4 Biểu đồ bắt buộc:**
  1. **Biểu đồ Tròn (Donut Chart) — Tỷ trọng `%` khối lượng công việc của các Nhân sự trong dự án:** Thống kê `%` và số lượng đầu việc từng nhân sự đang đảm nhận (bộ lọc *Đang làm* / *Tất cả*), tự đánh dấu cảnh báo quá tải nếu một nhân sự đảm nhận `> 40%` khối lượng việc.
  2. **Biểu đồ Cột (Interactive Bar Chart) — Tiến độ hoàn thành nhiệm vụ theo Nhân sự + Click Drill-down:** Mỗi cột hiển thị `%` hoàn thành và `số việc xong / tổng việc` của từng nhân sự. **Khi bấm vào bất kỳ nhân sự nào**, mở khung chi tiết liệt kê toàn bộ các đầu việc người đó đang đảm nhận: *Tên đầu việc*, *Giai đoạn*, *`%` tiến độ*, *Trạng thái*, *Hạn hoàn thành* (highlight nếu quá hạn).
  3. **Biểu đồ Tiến độ Hoàn thành / Chưa hoàn thành TÁCH RÕ 2 GIAI ĐOẠN (không gộp chung):**
     - **Giai đoạn 1 — Tiền dự án & Đấu thầu (`SPEC-002`):** Tiến độ B1 Báo giá, B2 Lập dự toán, B3 Đấu thầu (6 hồ sơ), B4 Ký hợp đồng.
     - **Giai đoạn 2 — Mua hàng, Giao nhận, Thi công & Bàn giao (`SPEC-003`):** Tiến độ B1 Nhập mua, B2 Giao nhận, B3 Phân loại LĐ, B4 Thi công (`Có LĐ`), B5 Bàn giao nghiệm thu.
  4. **Biểu đồ Chi phí Ngoài Hàng hóa (Smart External Cost Analytics):**
     - Biểu đồ phân rã 4 nhóm chi phí: `Vận chuyển (B2)` · `Phát sinh giao nhận (B2)` · `Thi công/Thợ (B4)` · `Phụ cấp & phát sinh thi công (B4)`.
     - Tự tính **`% Chi phí ngoài / Giá trị hợp đồng`** và so sánh với **Định mức chi phí ngoài dự trù (`externalCostBudget`)**, bật cảnh báo khi vượt ngưỡng (mặc định `> 8%` giá trị gói thầu hoặc vượt `externalCostBudget`), kèm bảng **Top khoản phát sinh lớn nhất** để quản lý kiểm soát rò rỉ chi phí.
- **Thông tin & Biểu đồ đề xuất thêm cho Tổng quan 1 Dự án (tối ưu cho quản lý):**
  - **Thanh Phễu Vòng đời Hàng hóa (`Goods Fulfillment Funnel`):** Hiển thị ngay bức tranh số lượng hàng qua các mốc: *Tổng KL gói thầu* → *Đã nhập mua đủ chứng từ* → *Đã giao điểm nhận (tách rõ SL đang gửi kho tạm)* → *Nhánh Không LĐ (đã xong) vs Nhánh Có LĐ (chờ lắp / đang lắp / đã xong / không làm được)*.
  - **Hộp Cảnh báo Điểm nghẽn cần xử lý ngay (`Actionable Risk Alerts`):** Tự động tổng hợp 4 rủi ro sống còn: (1) NCC trễ ngày hứa giao B1, (2) Hàng đang phải gửi kho tạm / thiếu biên bản giao nhận B2, (3) Đội thợ báo `Không làm được`, trễ hẹn bàn giao hoặc dùng NCTM nhưng thiếu cam kết thanh toán B4, (4) Hồ sơ BGNThu còn `Chưa nộp` / `Chưa được duyệt` B5.

### `F8` — Báo cáo Tổng quan Tất cả Dự án (`Portfolio Report` — Cấp toàn công ty)
- Tổng hợp số liệu của **tất cả các dự án và gói thầu** trong hệ thống, hỗ trợ bộ lọc toàn cục theo **Khoảng thời gian (`Tháng / Quý / Năm / Tất cả`)** và **Trạng thái dự án**.
- Bao gồm đầy đủ **4 biểu đồ tương đồng** ở cấp toàn công ty:
  1. **Biểu đồ Tròn:** `%` khối lượng công việc của các nhân sự trên toàn bộ các dự án (phát hiện nhân sự bị quá tải đa dự án).
  2. **Biểu đồ Cột + Click Drill-down:** Tiến độ hoàn thành nhiệm vụ theo từng nhân sự; khi bấm vào 1 nhân sự sẽ xem được **toàn bộ đầu việc trải rộng trên mọi dự án**, ghi rõ *Dự án*, *Giai đoạn*, *`%` tiến độ*, *Trạng thái*.
  3. **Biểu đồ Tiến độ Hoàn thành / Chưa hoàn thành tách rõ 2 Giai đoạn toàn công ty:** Giai đoạn 1 (*Tiền dự án & Đấu thầu* từ toàn bộ `bidPackages`) tách biệt hoàn toàn với Giai đoạn 2 (*Mua hàng, Giao nhận, Thi công & Bàn giao* từ toàn bộ `projects`).
  4. **Biểu đồ Chi phí Ngoài Hàng hóa toàn công ty:** Biểu đồ cột chồng so sánh chi phí ngoài theo từng dự án (xếp hạng từ cao xuống thấp để phát hiện dự án đội chi phí) + tổng cơ cấu 4 nhóm chi phí và tỷ lệ `%` chi phí ngoài trung bình toàn công ty.
- **Thông tin & Biểu đồ đề xuất thêm cho Báo cáo Toàn Công ty:**
  - **Bảng Sức khỏe Tất cả Dự án (`Project Health Matrix`):** 1 bảng điều hành tổng hợp tất cả dự án: *Tên dự án*, *Leader*, *Giá trị HĐ*, *`%` Tiến độ Triển khai*, *Số cảnh báo điểm nghẽn*, *Tổng Chi phí ngoài* và *`%` Chi phí ngoài / Giá trị dự án* — bấm vào dòng nào mở thẳng vào dự án đó.
  - **Phễu Chuyển đổi Toàn Công ty (`End-to-End Business Funnel`):** Nối số liệu từ `SPEC-002` (*Tổng gói báo giá → Đang đấu thầu → Trúng thầu & Tỷ lệ thắng thầu `Win Rate %`*) sang `SPEC-003` (*Đang triển khai → Đã nghiệm thu hoàn tất*, *Tổng giá trị hợp đồng vs. Tổng chi phí ngoài*).

---

## 3. Hợp đồng Input / Output & Cấu trúc Dữ liệu

### 3.1 Cấu trúc các thực thể JSON chính

- **Mở rộng `Product`:** thêm `originType: "IMPORTED" | "DOMESTIC_VN"`, `defaultRequiresInstallation: boolean`.
- **Mở rộng `Project`:** thêm `externalCostBudget: number`, `sourceBidPackageId: string | null`.
- **Mở rộng `ProjectAllocation`:** thêm `originType: "IMPORTED" | "DOMESTIC_VN"`, `requiresInstallation: boolean`, `fulfillmentStatus: string`.
- **`CostItem`:** `{ id, name, amount, note }`
- **`ProcurementBatch` (Bước 1):**
  `{ id, projectId, code, assigneeId, assigneeRole: "NGUOI_MUA_HANG" | "KE_TOAN_MUA_HANG", supplierId, supplierContactName, supplierContactPhone, routeNote, orderedAt, supplierPromisedAt, receivedAt, items: [{ allocationId, qty, originType }], documents: [{ id, docType: "HD_VAO" | "CO_CQ" | "GTCNXX", fileName, sizeBytes, uploadedAt, uploadedBy }], status: "ordered" | "in_transit" | "received", note }`
- **`DeliveryBatch` (Bước 2):**
  `{ id, projectId, code, procurementBatchId, assigneeId, locationNodeId, receiverContactName, receiverContactPhone, plannedDeliveryAt, deliveredAt, deliveryTermsNote, incidentNote, items: [{ allocationId, totalDeliveredQty, siteReceivedQty, offsiteStoredQty, offsiteWarehouseNote }], shippingCost, extraCosts: CostItem[], totalDeliveryCost, handoverReceiptFiles: DocumentAttachment[], status: "scheduled" | "in_delivery" | "delivered" }`
- **`ConstructionTask` (Bước 4 — chỉ dành cho hàng `Có LĐ`):**
  `{ id, projectId, code, assigneeId, locationNodeId, installerId, usesExternalWorkers, externalWorkers: [{ fullName, phone }], paymentCommitmentFiles: DocumentAttachment[], promisedHandoverAt, completedAt, handoverConfirmed, items: [{ allocationId, qty }], constructionStatus: "dang_nhan_lam" | "da_xong" | "khong_lam_duoc", issueReason, laborCost, allowanceExtraCosts: CostItem[], totalConstructionCost, note }`
- **`AcceptanceDocumentItem` & `AcceptanceDossier` (Bước 5):**
  - `AcceptanceDocumentItem`: `{ id, docType: "HOP_DONG" | "BIEN_BAN_BAN_GIAO" | "BO_CHUNG_TU_CO_CQ" | "CUSTOM", name, isRequired, approvalStatus: "chua_nop" | "chua_duoc_duyet" | "da_duoc_duyet", files: DocumentAttachment[], reviewerId, reviewedAt, note }`
  - `AcceptanceDossier`: `{ id, projectId, assigneeId, assigneeRole: "NGUOI_PHU_TRACH_DA" | "KE_TOAN", stakeholderNotes, documents: AcceptanceDocumentItem[], acceptanceStatus: "not_started" | "in_progress" | "completed", completedAt }`
- **Pure Analytics Output (`ProjectOverviewReport` & `PortfolioReport`):**
  - `PersonnelWorkloadSlice`: `{ userId, fullName, taskCount, sharePercent, overloaded }`
  - `PersonnelProgressItem`: `{ userId, fullName, totalTasks, completedTasks, completionPercent, overdueCount, tasks: [{ id, projectId, projectName, phase: "PRE_PROJECT" | "EXECUTION", stepLabel, title, progressPercent, status, dueDate, isOverdue }] }`
  - `TwoPhaseProgressSummary`: `{ preProject: { hasLinkedBid, total, completed, pending, byStep: [{ stepCode, label, completed, pending }] }, execution: { total, completed, pending, byStep: [{ stepCode, label, completed, pending }] } }`
  - `ExternalCostAnalytics`: `{ shippingTotal, deliveryExtraTotal, constructionLaborTotal, constructionAllowanceTotal, grandTotal, budgetAmount, projectValueTotal, costRatioPercent, isOverBudget, topExtraItems: [{ projectId, projectName, stepLabel, name, amount, note }], byProject: [{ projectId, projectName, shippingTotal, deliveryExtraTotal, constructionLaborTotal, constructionAllowanceTotal, grandTotal, costRatioPercent }] }`

### 3.2 Khung REST API trên NestJS (`backend/src/modules/fulfillment/` & `reports/`)
- `GET / POST / PATCH /api/projects/:id/procurements` & `POST /api/projects/:id/procurements/:batchId/files` — Quản lý Bước 1 (Nhập mua & chứng từ HĐ vào, CO-CQ / GTCNXX).
- `GET / POST / PATCH /api/projects/:id/deliveries` & `POST /api/projects/:id/deliveries/:batchId/files` — Quản lý Bước 2 (Giao nhận, phát sinh kho tạm, chi phí vận chuyển/phát sinh & Biên bản giao nhận).
- `PATCH /api/projects/:id/allocations/:allocId/classification` — Cập nhật Bước 3 (`requiresInstallation` Có LĐ/Không LĐ & `originType`).
- `GET / POST / PATCH /api/projects/:id/constructions` & `POST /api/projects/:id/constructions/:taskId/commitment-files` — Quản lý Bước 4 (Thi công, NCTM, cam kết thanh toán, 3 trạng thái & chi phí thi công/phụ cấp).
- `GET / PATCH /api/projects/:id/acceptance` & `POST / PATCH /api/projects/:id/acceptance/documents` — Quản lý Bước 5 (Hồ sơ BGNThu & trạng thái duyệt).
- `GET /api/projects/:id/overview-report` — Trả về `ProjectOverviewReport` (4 biểu đồ + phễu hàng hóa + cảnh báo điểm nghẽn).
- `GET /api/reports/portfolio?period=...&status=...` — Trả về `PortfolioReport` (4 biểu đồ toàn công ty + bảng sức khỏe dự án + phễu chuyển đổi).

### 3.3 HTTP Status & Mã lỗi chuẩn
- `400 Bad Request`: `INVALID_INPUT`, `INVALID_DATE_RANGE`, `MISSING_REQUIRED_FILE`, `MISSING_ORIGIN_CERTIFICATE`, `MISSING_NCTM_COMMITMENT`, `INVALID_SPLIT_QTY`, `INVALID_CONSTRUCTION_STATUS`, `INVALID_ENUM_VALUE`
- `404 Not Found`: `ENTITY_NOT_FOUND`
- `409 Conflict`: `DUPLICATE_CODE`, `INSTALLATION_NOT_REQUIRED`, `CONSTRUCTION_NOT_COMPLETED`, `ACCEPTANCE_DOCS_NOT_APPROVED`, `PARTNER_TYPE_MISMATCH`, `USER_INACTIVE`

---

## 4. Ràng buộc & Edge Cases

1. **Input Validation & Chi phí không âm:**
   - Từ chối `null`, `undefined`, chuỗi rỗng ở mọi trường bắt buộc (`assigneeId`, `supplierId`, `locationNodeId`, `name` của từng mục chi phí phát sinh).
   - `shippingCost >= 0`, `laborCost >= 0`, `extraCosts[].amount >= 0`, `allowanceExtraCosts[].amount >= 0`, `externalCostBudget >= 0`, `qty > 0`.
   - Kiểm tra mốc thời gian: `receivedAt >= orderedAt` (nếu có cả hai); `supplierPromisedAt >= orderedAt`; `completedAt >= createdAt`.
2. **Kiểm soát Chứng từ Nguồn gốc ở Bước 1 (`MISSING_ORIGIN_CERTIFICATE`):**
   - Trước khi chốt đợt nhập mua sang `received`, bắt buộc có `HD_VAO`.
   - Nếu đợt có ít nhất 1 sản phẩm `originType === 'IMPORTED'`, bắt buộc có chứng từ `CO_CQ`.
   - Nếu đợt có ít nhất 1 sản phẩm `originType === 'DOMESTIC_VN'`, bắt buộc có chứng từ `GTCNXX`.
   - Nếu đợt chứa cả hàng nhập khẩu và hàng SX tại VN, bắt buộc đủ cả `CO_CQ` và `GTCNXX`.
3. **Chia lô gửi kho tạm ở Bước 2 (`INVALID_SPLIT_QTY`):**
   - Mỗi dòng hàng giao nhận bắt buộc thỏa `siteReceivedQty >= 0`, `offsiteStoredQty >= 0` và `siteReceivedQty + offsiteStoredQty === totalDeliveredQty`.
   - Khi `offsiteStoredQty > 0`, bắt buộc phải có `offsiteWarehouseNote` hoặc `incidentNote` không rỗng để lưu rõ hàng đang gửi nhờ kho nào.
   - Chặn chuyển sang `delivered` nếu chưa có file *Biên bản giao nhận* (`400 MISSING_REQUIRED_FILE`).
4. **Cổng rẽ nhánh Bước 3 (`Có LĐ` vs `Không LĐ`):**
   - Chặn tạo phiếu Bước 4 Thi công nếu chứa mặt hàng có `requiresInstallation === false` (`409 INSTALLATION_NOT_REQUIRED`).
   - Hàng `Không LĐ` đạt trạng thái hoàn thành ngay khi giao đủ số lượng ở Bước 2; hàng `Có LĐ` chỉ tính hoàn thành khi Bước 4 đạt `da_xong` và `handoverConfirmed === true`.
5. **Ràng buộc NCTM & 3 Trạng thái ở Bước 4:**
   - Khi `usesExternalWorkers === true`, bắt buộc `externalWorkers.length >= 1` (mỗi thợ đủ `fullName` và `phone` không rỗng) và bắt buộc có `paymentCommitmentFiles.length >= 1` (`400 MISSING_NCTM_COMMITMENT`).
   - Chỉ chấp nhận đúng 3 giá trị `constructionStatus`: `dang_nhan_lam`, `da_xong`, `khong_lam_duoc` (`400 INVALID_CONSTRUCTION_STATUS`).
   - Khi chọn `khong_lam_duoc` bắt buộc nhập `issueReason`; khi chọn `da_xong` bắt buộc có `completedAt` và `handoverConfirmed === true`.
6. **Cổng hoàn tất Bước 5 (`BGNThu`):**
   - Chặn chuyển `acceptanceStatus = 'completed'` nếu còn hàng `Có LĐ` chưa đạt Bước 4 `da_xong` (`409 CONSTRUCTION_NOT_COMPLETED`) hoặc còn hồ sơ bắt buộc ở trạng thái `chua_nop` / `chua_duoc_duyet` (`409 ACCEPTANCE_DOCS_NOT_APPROVED`).
   - Không cho phép đánh dấu `approvalStatus = 'da_duoc_duyet'` nếu hạng mục hồ sơ đó chưa có ít nhất 1 file đính kèm (`400 MISSING_REQUIRED_FILE`).
7. **Giá trị biên tính toán Biểu đồ & Báo cáo (`F7`, `F8`):**
   - Dự án hoặc toàn hệ thống chưa có công việc (`total === 0`) hoặc `totalBudget === 0`: mọi tỷ lệ `%` trả về `0` (tuyệt đối không trả `NaN` hay `Infinity`).
   - Tỷ trọng `%` trên Biểu đồ tròn chỉ tính trên nhân sự có `taskCount > 0`, không sinh lát 0% thừa.
   - Dự án không gắn gói thầu (`sourceBidPackageId === null`): cụm *Giai đoạn 1 (Tiền dự án)* hiển thị trạng thái riêng (`hasLinkedBid: false`, `0/0`), tuyệt đối không trộn số liệu sang Giai đoạn 2.
   - Không đếm trùng 1 đầu việc giữa 2 giai đoạn; tổng `totalDeliveryCost` và `totalConstructionCost` luôn khớp chính xác với tổng chi phí ngoài trên biểu đồ.

---

## 5. Tiêu chí hoàn thành (DoD)

- [x] Toàn bộ pure domain logic (`F1`–`F8`) trong `src/domain/` (5 bước cấp hàng–thi công, rẽ nhánh `Có LĐ`/`Không LĐ`, chứng từ `CO-CQ`/`GTCNXX`, NCTM, chi phí ngoài, động cơ báo cáo Tổng quan 1 Dự án & Báo cáo Tổng thể) có đầy đủ unit test TDD chạy `npm test` PASS 100%.
- [x] Backend NestJS có đầy đủ `FulfillmentModule` và `ReportsModule` + DTO validation + unit test PASS 100% và build `tsc` thành công.
- [x] Giao diện Frontend ReactJS tái cấu trúc sạch **Không gian Dự án** (gỡ bỏ 10 bước DAG/Kanban cũ & tab Đối tiền rời rạc; dựng mới màn hình 5 Bước Cấp hàng–Thi công, nâng cấp Hàng hóa & Phân bổ có `Có LĐ`/`Không LĐ`, thiết kế lại Tổng quan Dự án với 4 biểu đồ tương tác + Drill-down + Phễu hàng hóa + Cảnh báo điểm nghẽn, và dựng mới màn hình **Báo cáo Tổng quan Tất cả Dự án**), chuyển đổi sạch dữ liệu mẫu Yên Bài 04 và build Vite thành công không lỗi.
- [x] Không tồn tại placeholder (`// TODO`, `// TBD`, hàm rỗng), tuân thủ Input Validation, Guard Clauses và Clean Code trong `AGENTS.md`.
- [x] Đã đánh dấu `[x]` toàn bộ trong `PLAN-003` và cập nhật trạng thái trong `docs/INDEX.md`.
