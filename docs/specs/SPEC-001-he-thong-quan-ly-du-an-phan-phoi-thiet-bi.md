---
id: SPEC-001
title: "Hệ thống Quản lý Dự án Phân phối & Triển khai Thiết bị (Yên Bài 04)"
status: done # draft | approved | done
updated_at: 2026-12-15
---

# Đặc Tả Kỹ Thuật: SPEC-001 — Hệ thống Quản lý Dự án Phân phối & Triển khai Thiết bị (Yên Bài 04)

## 1. Mục tiêu & Kiến trúc tổng thể

### 1.1 Mục tiêu nghiệp vụ
- Xây dựng hệ thống quản lý trọn vòng đời dự án phân phối, nhập hàng, lắp đặt và bàn giao trang thiết bị đến các điểm triển khai (dựa trên dữ liệu thực tế gói thầu **Yên Bài 04** — Liên danh **VN Tech – Hải Sơn**, tổng hợp 86 mặt hàng từ 159 dòng bảng giá, tổng giá trị trúng thầu `6.046.800.000 đ`).
- Đảm bảo quy trình triển khai nhiều bước (mẫu 10 bước), hỗ trợ chạy **tuần tự** lẫn **song song**, **phân quyền vai trò động** theo từng bước/từng dự án, quản lý **tiến độ thời gian**, **cách thực hiện**, **người quản lý**, **đối tiền**, bắt buộc **tạo danh mục trước rồi mới gán vào dự án/bước**, và quản lý **Cây địa điểm nhiều cấp (Dự án → Trường → Phân hiệu → Cơ sở) tự cộng dồn thiết bị theo từng cấp**.

### 1.2 Kiến trúc công nghệ
- **Backend (`backend/`):** **NestJS (TypeScript)** — dựng sẵn khung kiến trúc phân 7 module (`users`, `partners`, `locations`, `products`, `projects`, `allocations`, `workflows`), DTO validation, pure domain services và tầng lưu trữ **JSON local** (`backend/data/*.json`) sẵn sàng mở rộng.
- **Frontend (`frontend/`):** **ReactJS (Vite + TailwindCSS)** — dựng hoàn chỉnh giao diện tương tác theo chuẩn **Jira / Linear** bằng tiếng Việt, nạp dữ liệu mẫu JSON trích từ file Excel Yên Bài 04 (`frontend/src/data/seedData.json`), lưu thay đổi trên trình duyệt (`localStorage` + Xuất/Nhập file JSON & Reset dữ liệu mẫu), tách sẵn tầng `services/` để kết nối NestJS REST API khi cần.
- **Lưu trữ:** File JSON local (không cần cài đặt cơ sở dữ liệu ngoài).

---

## 2. Phạm vi & Danh sách chức năng chính

### `F1` — Quản lý Nhân sự & Danh mục Vai trò động (`Users & Dynamic Roles`)
- Quản lý hồ sơ nhân sự (`id`, `fullName`, `phone`, `email`, `department`, `active`).
- **Không khóa cứng vai trò cố định trên tài khoản:** Vai trò nghiệp vụ (`LEADER`, `KE_TOAN`, `KIEM_KE`, `TRIEN_KHAI`, `VAN_HANH`, `GIAM_SAT`) được gán linh hoạt ở cấp **Dự án / Bước / Công việc**.
- Cùng một nhân sự A có thể được Leader phân vai trò `Kế toán` ở Bước 1 của Dự án X, nhưng lại làm `Kiểm kê` hoặc `Triển khai` ở Bước khác hoặc Dự án khác.

### `F2` — Danh mục Đối tác & Cây Địa điểm Phân cấp (`Partners & Location Tree`)
- **Danh mục Đối tác (`Partner`) tạo riêng gồm 3 loại:**
  1. `CONTRACTOR` — **Nhà thầu / Liên danh** (VD: Công ty TNHH Phát triển VN Tech, Công ty TNHH Tổng hợp Hải Sơn).
  2. `SUPPLIER` — **Nhà cung cấp / Hãng sản xuất** (VD: Bảo Sơn, Inox Tiến Thọ, Kết nối VSM, Synnex FPT, Samsung Electronics, Sharp, Kangaroo Group, Karofi...).
  3. `INSTALLER` — **Thợ thi công / Đội lắp đặt & bàn giao**.
  - Mỗi đối tác gồm: `id`, `code`, `name`, `type`, `contacts[]` (`contactName`, `contactRole`, `phone`), `paymentAccount` (thông tin ngân hàng / đối tiền), `address`, `note`, `active`.
- **Cây Địa điểm Triển khai (`LocationNode`) dạng tự tham chiếu (`parentId`) không giới hạn độ sâu:**
  - Các cấp chuẩn: `AREA` (Khu vực/Xã) → `SCHOOL` (Trường / Chủ đầu tư) → `BRANCH` (Phân hiệu) → `FACILITY` (Cơ sở / Điểm A, Điểm B) → `ROOM` (Phòng — tùy chọn).
  - Mỗi nút lưu `id`, `projectId`, `parentId`, `code`, `name`, `levelType`, `contacts[]` (`contactName`, `contactRole`, `phone`), `address`, `note`, `active` (cấp Trường gắn Hiệu trưởng/đầu mối ký nghiệm thu, cấp Phân hiệu gắn Hiệu phó điều phối, cấp Cơ sở gắn Bảo vệ/người nhận hàng).
- **Quy tắc bắt buộc:** Tại mọi bước quy trình và bảng phân bổ thiết bị chỉ được **chọn gán từ danh mục đã tạo**, tuyệt đối **không tạo mới inline** bên trong bước.

### `F3` — Danh mục Sản phẩm / Thiết bị chuẩn Excel (`Product Catalog`)
- Tạo trước danh mục sản phẩm chuẩn khớp cấu trúc file Excel Yên Bài 04:
  - `id`, `sku` (Ký mã hiệu), `name` (Tên hàng hóa), `category` (Nhóm hàng: `TV`, `AT`, `G-B`, `ĐL`, `BEP`, `SAT`, `MT`, `YTE`, `KHAC`), `brand` (Nhãn hiệu), `manufacturerId` (gán từ `SUPPLIER` hoặc tên hãng SX), `origin` (Xuất xứ), `unit` (ĐVT: `Chiếc`, `Bộ`, `cái`), `unitPriceVat` (Đơn giá có VAT), `note`, `active`.
- Hỗ trợ tìm kiếm theo tên/mã hiệu, lọc theo nhóm hàng hoặc hãng sản xuất, thêm/sửa/vô hiệu hóa sản phẩm.

### `F4` — Quản lý Dự án, Phân bổ Thiết bị & Tự cộng dồn Roll-up (`Projects & Allocations`)
- Tạo và quản lý dự án: `id`, `code`, `name`, `leaderId`, `contractorIds[]`, `startDate`, `dueDate`, `totalBudget`, `status`, `description`.
- **Gán sản phẩm từ Danh mục (`F3`) vào Dự án** (chỉ chọn sản phẩm đã tạo trước):
  - Thiết lập tổng khối lượng gói thầu (`totalQty`), chia khối lượng theo từng Nhà thầu liên danh (`contractorSplits[]`: `contractorId`, `qty`, tự tính `amount = qty * unitPriceVat`).
  - Phân bổ chi tiết số lượng sản phẩm vào các **nút lá của Cây Địa điểm (`locationNodeId`)** — nơi thực tế đặt máy (VD: Điểm A `66 bộ`, Điểm B `39 bộ`).
  - **Tự động cộng dồn (Roll-up Aggregation):** Các cấp cha (`Phân hiệu`, `Trường`, `Khu vực`, `Toàn dự án`) tự động cộng gộp toàn bộ số lượng thiết bị từ các nút con bên dưới và đối chiếu với `totalQty` gói thầu.
  - Theo dõi tiến độ hàng hóa: `receivedQty` (Đã nhận SL), `inspected` (Đã kiểm tra), `installedQty` (Đã lắp đặt/bàn giao), `note` (VD: "Chốt màu để đặt").

### `F5` — Động cơ Quy trình Đa Bước Phụ Thuộc (DAG Workflow Engine — Tuần tự & Song song)
- Mỗi dự án cấu hình được quy trình nhiều bước (mặc định khởi tạo mẫu quy trình **10 bước** cho dự án phân phối thiết bị, cho phép thêm/sửa/sắp xếp thứ tự):
  - B1: Khảo sát & Chốt danh mục điểm triển khai
  - B2: Chốt hợp đồng & đặt hàng nhà cung cấp
  - B3: Tạm ứng & đối tiền đợt 1 với nhà cung cấp
  - B4: Nhập kho & kiểm kê thiết bị VN Tech
  - B5: Nhập kho & kiểm kê thiết bị Hải Sơn
  - B6: Phân loại & điều phối vận chuyển đến điểm trường
  - B7: Thi công lắp đặt nhóm thiết bị điện tử / điện lạnh
  - B8: Thi công lắp đặt bàn ghế, tủ inox & thiết bị bếp
  - B9: Nghiệm thu, bàn giao & ký xác nhận tại điểm triển khai
  - B10: Quyết toán, đối tiền hoàn công & đóng dự án
- **Quan hệ phụ thuộc (`dependsOn: stepId[]`):**
  - **Tuần tự:** Bước B phụ thuộc Bước A → Bước B chỉ sẵn sàng thực hiện khi toàn bộ các bước trong `dependsOn` đạt trạng thái `completed`.
  - **Song song:** Nhiều bước có cùng `dependsOn` (hoặc `dependsOn: []`) có thể chạy đồng thời cùng lúc (VD: B4 và B5 chạy song song sau B2; B7 và B8 chạy song song sau B6).
  - **Chống vòng lặp (Cycle Detection):** Từ chối lưu cấu hình phụ thuộc nếu tạo thành chu trình (VD: A → B → A).
- Mỗi Bước chứa danh sách **Công việc / Giai đoạn con (`tasks[]`)**.
- Tự động tính `progressPercent` của Bước từ các Công việc con (và tiến độ tổng của Dự án từ các Bước), đồng thời tự nhận diện trạng thái quá hạn (`overdue`) khi vượt `dueDate` mà chưa `completed`.

### `F6` — Chi tiết Bước & Công việc: Vai trò động, Tiến độ, Đối tác & Đối tiền
- Ở cả cấp **Bước (`WorkflowStep`)** và cấp **Công việc con (`WorkflowTask`)**, quản lý đầy đủ:
  - **Thời gian & Tiến độ:** `startDate`, `dueDate`, `completedAt`, `progressPercent` (`0..100`), `status` (`not_started` | `in_progress` | `waiting_review` | `completed` | `blocked`).
  - **Phân công & Thực hiện:** `assigneeId` (người phụ trách), `roleCode` (`LEADER`, `KE_TOAN`, `KIEM_KE`, `TRIEN_KHAI`, `VAN_HANH`, `GIAM_SAT`), `managerId` (người quản lý/giám sát), `howToDo` (hướng dẫn cách thực hiện / mô tả nghiệp vụ).
  - **Gán đối tác & địa điểm (CHỈ GÁN ID từ `F2`):** `supplierId`, `contractorId`, `installerId`, `locationNodeId` — giao diện tự hiển thị thông tin người liên hệ, SĐT và tài khoản đối tiền của đối tác/địa điểm đã chọn.
  - **Đối tiền & Thanh toán (`payment`):** `plannedAmount`, `paidAmount`, `status` (`unpaid` | `verifying` | `partial` | `paid`), `accountingUserId` (người đối tiền), `contactNote` (ghi chú chứng từ / đầu mối liên hệ đối tiền).

### `F7` — Giao diện Web ReactJS chuẩn Jira / Linear & Dữ liệu mẫu JSON Yên Bài 04
- Bộ dữ liệu mẫu JSON (`frontend/src/data/seedData.json` và `backend/data/seed.json`) trích từ gói thầu **Yên Bài 04** (đủ 86 mặt hàng thật từ bảng `Tổng hợp gộp`, 2 nhà thầu liên danh VN Tech & Hải Sơn, 15 hãng SX/NCC, cây địa điểm 4 trường / phân hiệu / Điểm A–B kèm SĐT thật từ sheet `Bố trí vị trí triển khai`, nhân sự mẫu, đội thợ mẫu và quy trình mẫu 10 bước tuần tự + song song).
- Thiết kế UI theo chuẩn phần mềm quản lý dự án **Jira / Linear**:
  1. **App Shell 2 cột:** Left Sidebar cố định (Project Switcher ở trên cùng, nhóm *Không gian Dự án* và nhóm *Danh mục Nền tạo trước*), Top Header Bar (Breadcrumb, ô tìm kiếm nhanh, Xuất JSON / Nhập JSON / Khôi phục dữ liệu mẫu Yên Bài 04).
  2. **Tổng quan Dự án (Dashboard):** KPI tiến độ tổng thể, tổng giá trị gói thầu, số bước đang chạy / quá hạn / hoàn thành, tổng hợp đối tiền, tiến độ thiết bị theo các điểm trường.
  3. **Quy trình Đa bước (Workflow View — Jira Style):** Chuyển đổi 3 góc nhìn: **Luồng phụ thuộc DAG (tuần tự & song song)**, **Kanban Board theo trạng thái** (hỗ trợ kéo-thả chuyển trạng thái), và **Bảng danh sách (List View)**; bấm vào bước bất kỳ mở **Right Slide-over Detail Drawer** (không rời ngữ cảnh chính) để chỉnh tiến độ, đổi vai trò động, quản lý sub-tasks, chỉ chọn gán NCC/Nhà thầu/Thợ/Địa điểm từ danh mục và cập nhật đối tiền.
  4. **Cây Địa điểm Triển khai (Tree-Detail Split View):** Cột trái là Cây địa điểm tương tác (hỗ trợ thêm cấp con), cột phải hiển thị thông tin liên hệ cấp đó và bảng thiết bị tự cộng dồn theo cấp đang chọn.
  5. **Phân bổ Thiết bị & Tài chính Đối tiền:** Bảng phân bổ 86 thiết bị theo liên danh VN Tech / Hải Sơn & xuống từng điểm lá (cập nhật nhanh Đã nhận / Kiểm tra / Lắp đặt) và màn hình tổng hợp Đối tiền theo bước.
  6. **Danh mục Nền (Tạo trước):** Quản lý Sản phẩm (lọc 9 nhóm hàng `TV`, `AT`, `G-B`, `ĐL`, `BEP`, `SAT`, `MT`, `YTE`, `KHAC`), Đối tác (3 tab riêng: Nhà thầu / Nhà cung cấp / Thợ thi công) và Nhân sự (kèm ma trận vai trò động theo các dự án).

---

## 3. Hợp đồng Input / Output & Cấu trúc Dữ liệu

### 3.1 Cấu trúc 8 thực thể JSON chính

- **`User`:** `{ id, fullName, phone, email, department, active }`
- **`Partner`:** `{ id, code, name, type: "CONTRACTOR" | "SUPPLIER" | "INSTALLER", contacts: [{ contactName, contactRole, phone }], paymentAccount, address, note, active }`
- **`LocationNode`:** `{ id, projectId, parentId: string | null, code, name, levelType: "AREA" | "SCHOOL" | "BRANCH" | "FACILITY" | "ROOM", contacts: [{ contactName, contactRole, phone }], address, note, active }`
- **`Product`:** `{ id, sku, name, category, brand, manufacturerId, origin, unit, unitPriceVat, note, active }`
- **`Project`:** `{ id, code, name, leaderId, contractorIds: string[], startDate, dueDate, totalBudget, status, description }`
- **`ProjectAllocation`:** `{ id, projectId, productId, totalQty, unitPriceVat, contractorSplits: [{ contractorId, qty }], siteAllocations: [{ locationNodeId, qty, note }], receivedQty, inspected, installedQty, note }`
- **`PaymentInfo`:** `{ plannedAmount, paidAmount, status: "unpaid" | "verifying" | "partial" | "paid", accountingUserId, contactNote }`
- **`WorkflowStep`:** `{ id, projectId, order, code, name, dependsOn: string[], startDate, dueDate, completedAt, status, progressPercent, assigneeId, roleCode, managerId, howToDo, supplierId, contractorId, installerId, locationNodeId, payment: PaymentInfo, tasks: WorkflowTask[] }`
- **`WorkflowTask`:** `{ id, stepId, name, startDate, dueDate, completedAt, status, progressPercent, assigneeId, roleCode, managerId, howToDo, supplierId, contractorId, installerId, locationNodeId, payment: PaymentInfo }`

### 3.2 Khung REST API trên NestJS (`backend/`)
- `GET/POST/PATCH /api/users` — Quản lý danh mục nhân sự.
- `GET/POST/PATCH /api/partners?type=...` — Quản lý danh mục Nhà thầu / NCC / Thợ thi công.
- `GET/POST/PATCH /api/locations?projectId=...` — Quản lý Cây địa điểm phân cấp.
- `GET/POST/PATCH /api/products?category=...` — Quản lý danh mục sản phẩm.
- `GET/POST/PATCH /api/projects` — Quản lý dự án.
- `GET/POST/PATCH /api/projects/:id/allocations` — Gán & cập nhật phân bổ thiết bị dự án.
- `GET/POST/PATCH /api/projects/:id/steps` — Quản lý các bước quy trình, phụ thuộc DAG, phân quyền động & đối tiền.
- `POST/PATCH /api/steps/:id/tasks` — Quản lý công việc con trong từng bước.
- **HTTP Status & Mã lỗi chuẩn:**
  - `400 Bad Request` (`INVALID_INPUT`, `INVALID_DATE_RANGE`, `ALLOCATION_EXCEEDED`, `ALLOCATION_NON_LEAF_NODE`, `CYCLE_DETECTED`, `LOCATION_CYCLE_DETECTED`)
  - `404 Not Found` (`ENTITY_NOT_FOUND`)
  - `409 Conflict` (`DUPLICATE_CODE`, `PREREQUISITE_NOT_COMPLETED`, `PARTNER_TYPE_MISMATCH`)

---

## 4. Ràng buộc & Edge Cases

1. **Input Validation bắt buộc:**
   - Từ chối `null`, `undefined`, chuỗi rỗng hoặc chỉ có khoảng trắng ở mọi trường bắt buộc (`name`, `code`, `sku`, `fullName`, `title`).
   - Kiểm tra kiểu dữ liệu: `unitPriceVat >= 0`, `plannedAmount >= 0`, `paidAmount >= 0`, `totalQty > 0`, `progressPercent` thuộc `[0, 100]`, `dueDate >= startDate` (nếu có cả hai).
2. **Toàn vẹn tham chiếu (No Inline Creation):**
   - Không cho phép gán `productId`, `supplierId`, `contractorId`, `installerId`, `locationNodeId`, `assigneeId`, `managerId`, `accountingUserId` nếu ID không tồn tại hoặc đang có `active: false`.
   - Kiểm tra đúng loại đối tác: `contractorId` phải là `CONTRACTOR`, `supplierId` phải là `SUPPLIER`, `installerId` phải là `INSTALLER` (sai loại trả `409 PARTNER_TYPE_MISMATCH`).
3. **Cây địa điểm & Chống chu trình (`LocationNode`):**
   - Chặn nút tự làm cha của chính nó hoặc tạo vòng lặp `parentId` (`400 LOCATION_CYCLE_DETECTED`).
   - Chỉ cho phép gán thiết bị trong `siteAllocations` vào **nút lá** (nút không có nút con); gán vào nút cha trả `400 ALLOCATION_NON_LEAF_NODE`.
4. **Phụ thuộc DAG (Tuần tự & Song song):**
   - Chặn tự phụ thuộc chính mình (`stepId` nằm trong `dependsOn`).
   - Chặn phụ thuộc vòng (`A -> B -> C -> A`) bằng kiểm tra DAG trước khi lưu (`400 CYCLE_DETECTED`).
   - Chặn chuyển bước sang `in_progress`, `waiting_review`, hoặc `completed` khi có ít nhất một bước trong `dependsOn` chưa đạt `completed` (`409 PREREQUISITE_NOT_COMPLETED`).
5. **Ràng buộc phân bổ số lượng thiết bị:**
   - Tổng số lượng chia cho các nhà thầu liên danh (`sum(contractorSplits.qty)`) không được vượt quá `totalQty`.
   - Tổng số lượng phân bổ đến các nút lá (`sum(siteAllocations.qty)`) không được vượt quá `totalQty`.
   - `receivedQty >= 0`, `installedQty >= 0`; chặn nếu `installedQty > receivedQty` hoặc `receivedQty > totalQty`.
6. **Logic Đối tiền & Tiến độ tự động:**
   - Từ chối `paidAmount < 0`. Tự chuẩn hóa trạng thái đối tiền khi không ở `verifying`: `paidAmount === 0` → `unpaid`; `0 < paidAmount < plannedAmount` → `partial`; `paidAmount >= plannedAmount` (với `plannedAmount > 0`) → `paid`.
   - Nếu Bước có công việc con (`tasks.length > 0`), `progressPercent` của Bước tự động tính theo trung bình làm tròn của `tasks[].progressPercent`.
7. **Chống trùng mã:**
   - Không cho phép tạo trùng `sku` trong `Product`, trùng `code` (trong cùng `type`) ở `Partner`, hoặc trùng `code` ở `LocationNode` trong cùng dự án (so sánh không phân biệt hoa/thường sau khi `trim()`).

---

## 5. Tiêu chí hoàn thành (DoD)

- [x] Pure domain logic (`T1`–`T6`) và bộ trích xuất seed Yên Bài 04 (`T8`) có đầy đủ unit test (`RED` → `GREEN` → `REFACTOR`) chạy `npm test` PASS 100%.
- [x] Khung Backend NestJS (`backend/`) đầy đủ 7 module + tầng JSON storage + DTO validation + unit test chạy PASS 100% và build thành công.
- [x] Giao diện Frontend ReactJS (`frontend/`) theo chuẩn Jira/Linear build thành công không lỗi, hiển thị đầy đủ các màn hình (Dashboard, Workflow DAG/Kanban Drag&Drop/List + Slide-over Drawer, Cây Địa điểm phân cấp, Phân bổ Thiết bị, Đối tiền, Danh mục Sản phẩm/Đối tác/Nhân sự) với dữ liệu mẫu JSON thật từ gói thầu Yên Bài 04.
- [x] Không tồn tại placeholder (`// TODO`, `// TBD`, hàm rỗng), tuân thủ Clean Code và Input Validation trong `AGENTS.md`.
- [x] Đã đánh dấu `[x]` toàn bộ trong `PLAN-001` và cập nhật trạng thái trong `docs/INDEX.md`.
