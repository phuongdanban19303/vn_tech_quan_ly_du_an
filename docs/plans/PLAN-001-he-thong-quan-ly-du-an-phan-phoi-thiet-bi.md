---
id: PLAN-001
spec: "docs/specs/SPEC-001-he-thong-quan-ly-du-an-phan-phoi-thiet-bi.md"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-15
---

# Kế Hoạch Triển Khai: PLAN-001 — Hệ thống Quản lý Dự án Phân phối & Triển khai Thiết bị (Yên Bài 04)

## 1. Tóm tắt phạm vi & Lộ trình thực thi
- Đối chiếu 1-1 với [SPEC-001](../specs/SPEC-001-he-thong-quan-ly-du-an-phan-phoi-thiet-bi.md) (`status: approved`), bao phủ đủ 8 khối chức năng (`F1`–`F8`):
  - **Giai đoạn 1 (`T1`–`T8`):** Xây dựng Core Pure Domain Logic & trích xuất bộ dữ liệu mẫu thật từ file Excel Yên Bài 04 theo chuẩn TDD (`RED → GREEN → REFACTOR` với `node:test`).
  - **Giai đoạn 2 (`T9`–`T10`):** Dựng khung Backend **NestJS (TypeScript)** phân 7 module + tầng lưu trữ **JSON local** + DTO validation + unit test.
  - **Giai đoạn 3 (`T11`–`T14`):** Dựng hoàn chỉnh Giao diện Web **ReactJS (Vite + TailwindCSS)** theo phong cách **Jira / Linear** (App Shell 2 cột, Workflow 3 góc nhìn DAG / Kanban / List + Slide-over Drawer, Cây địa điểm phân cấp + Tự sinh & In Hồ sơ, Phân bổ thiết bị, Tổng hợp đối tiền và Danh mục nền tạo trước) dùng dữ liệu mẫu JSON + `localStorage`.

---

## 2. Phân rã chức năng & Checklist thực thi

### Giai đoạn 1 — Core Pure Domain Logic & Dữ liệu mẫu Yên Bài 04 (TDD)

- [x] **T1 (`F1`) — Quản lý Nhân sự & Vai trò động**
  - **Mô tả:** Cài đặt hàm tạo/cập nhật nhân sự (`createUser`, `updateUser`), validate đầu vào (`fullName`, `phone`, `email`), định nghĩa danh mục vai trò động (`LEADER`, `KE_TOAN`, `KIEM_KE`, `TRIEN_KHAI`, `VAN_HANH`, `GIAM_SAT`), và hàm tổng hợp vai trò của một nhân sự theo từng dự án/bước (`getUserRoleAssignments`) chứng minh 1 nhân sự có thể giữ các vai trò khác nhau ở từng bước/dự án.
  - **File test:** `tests/users-roles.test.js`
  - **File code:** `src/domain/users-roles.js`
  - **Lệnh kiểm chứng:** `node --test tests/users-roles.test.js`

- [x] **T2 (`F2`) — Danh mục Đối tác & Cây Địa điểm Phân cấp**
  - **Mô tả:** Cài đặt CRUD `Partner` (`CONTRACTOR`, `SUPPLIER`, `INSTALLER`) chống trùng `code` trong cùng loại (`DUPLICATE_CODE`), xác thực đúng loại đối tác (`PARTNER_TYPE_MISMATCH`); cài đặt cây địa điểm `LocationNode` (`AREA`, `SCHOOL`, `BRANCH`, `FACILITY`, `ROOM`) với `parentId`, phát hiện vòng lặp cha–con (`LOCATION_CYCLE_DETECTED`), hàm lấy đường dẫn breadcrumb (`getLocationPath`) và lọc các nút lá (`getLeafLocations`).
  - **File test:** `tests/partners-locations.test.js`
  - **File code:** `src/domain/partners-locations.js`
  - **Lệnh kiểm chứng:** `node --test tests/partners-locations.test.js`

- [x] **T3 (`F3`) — Danh mục Sản phẩm chuẩn Excel**
  - **Mô tả:** Cài đặt hàm tạo/cập nhật/tìm kiếm/lọc sản phẩm theo 9 nhóm hàng (`TV`, `AT`, `G-B`, `ĐL`, `BEP`, `SAT`, `MT`, `YTE`, `KHAC`), chống trùng `sku` không phân biệt hoa/thường (`DUPLICATE_CODE`), kiểm tra `unitPriceVat >= 0` và xác thực `manufacturerId` tồn tại ở `Partner` loại `SUPPLIER` (nếu có truyền).
  - **File test:** `tests/products.test.js`
  - **File code:** `src/domain/products.js`
  - **Lệnh kiểm chứng:** `node --test tests/products.test.js`

- [x] **T4 (`F4`) — Quản lý Dự án, Phân bổ Thiết bị & Tự cộng dồn Roll-up**
  - **Mô tả:** Cài đặt tạo/cập nhật `Project` và `ProjectAllocation`: chỉ cho phép gán `productId` đang `active`, chia khối lượng theo `contractorSplits` (không vượt `totalQty`), phân bổ xuống nút lá `LocationNode` (chặn gán vào nút cha có con với mã `ALLOCATION_NON_LEAF_NODE`, không vượt `totalQty`), kiểm tra `installedQty <= receivedQty <= totalQty`, và cài đặt hàm `rollupEquipmentsByLocation` tự cộng gộp thiết bị từ các nút con lên cấp Phân hiệu / Trường / Dự án.
  - **File test:** `tests/allocations.test.js`
  - **File code:** `src/domain/allocations.js`
  - **Lệnh kiểm chứng:** `node --test tests/allocations.test.js`

- [x] **T5 (`F5`) — Động cơ Quy trình Đa bước DAG (Tuần tự & Song song)**
  - **Mô tả:** Cài đặt phát hiện tự phụ thuộc & chu trình DAG (`CYCLE_DETECTED`), tính tầng thực thi tuần tự/song song (`computeExecutionLayers`), kiểm tra điều kiện tiên quyết trước khi chuyển sang `in_progress` / `waiting_review` / `completed` (`PREREQUISITE_NOT_COMPLETED`), tự động tính `progressPercent` của Bước từ `tasks[]` và tiến độ tổng của Dự án, đồng thời nhận diện quá hạn (`isStepOverdue`) khi quá `dueDate` mà chưa hoàn thành.
  - **File test:** `tests/workflow-dag.test.js`
  - **File code:** `src/domain/workflow-dag.js`
  - **Lệnh kiểm chứng:** `node --test tests/workflow-dag.test.js`

- [x] **T6 (`F6`) — Phân công Bước/Công việc, Gán Đối tác & Đối tiền**
  - **Mô tả:** Cài đặt gán nhân sự (`assigneeId`, `roleCode`, `managerId`), hướng dẫn cách thực hiện (`howToDo`), kiểm tra chỉ cho gán `supplierId`, `contractorId`, `installerId`, `locationNodeId` tồn tại và đang `active` (cấm tạo inline, kiểm tra đúng `type`), chuẩn hóa trạng thái đối tiền (`unpaid` | `verifying` | `partial` | `paid`) từ `plannedAmount` và `paidAmount` (`>= 0`), và tính báo cáo tổng hợp đối tiền toàn dự án.
  - **File test:** `tests/step-assignments-payment.test.js`
  - **File code:** `src/domain/step-assignments-payment.js`
  - **Lệnh kiểm chứng:** `node --test tests/step-assignments-payment.test.js`

- [x] **T7 (`F8`) — Quản lý & Tự sinh Hồ sơ theo từng cấp địa điểm** *(Đã lược bỏ theo yêu cầu người dùng — chỉ giữ Cây địa điểm & tự cộng dồn thiết bị)*

- [x] **T8 (`Seed`) — Trích xuất & kiểm chứng Dữ liệu mẫu JSON từ Excel Yên Bài 04**
  - **Mô tả:** Viết script đọc file `Document/15.12 Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx` (chế độ chỉ đọc, dùng sẵn Zip/XML hoặc thư viện chuẩn Node) để xuất `data/yenbai04-seed.json` gồm đủ 86 mặt hàng thật (tổng `6.046.800.000 đ`, VN Tech `3.022.518.100 đ`, Hải Sơn `3.024.281.900 đ`), 2 nhà thầu liên danh, 15 hãng SX/NCC, cây địa điểm 4 trường / phân hiệu / Điểm A–B kèm SĐT thật, đội thợ mẫu, nhân sự mẫu, quy trình 10 bước (tuần tự + song song) và các hồ sơ mẫu; viết test kiểm tra khớp tổng tiền & hợp lệ qua toàn bộ validator `T1`–`T7`.
  - **File test:** `tests/seed-data.test.js`
  - **File code:** `src/seed/build-yenbai-seed.js` và `data/yenbai04-seed.json`
  - **Lệnh kiểm chứng:** `node --test tests/seed-data.test.js`

---

### Giai đoạn 2 — Khung Backend NestJS (`backend/`)

- [x] **T9 (`Backend Scaffold`) — Khởi tạo NestJS & Tầng lưu trữ JSON Local**
  - **Mô tả:** Khởi tạo cấu trúc NestJS (`backend/package.json`, `tsconfig.json`, `main.ts`, `app.module.ts`), bộ mã lỗi chuẩn `400/404/409` (`error-codes.ts`), và `JsonStoreService` đọc/ghi file `backend/data/db.json` (tự khởi tạo từ `data/yenbai04-seed.json` nếu chưa có) kèm unit test.
  - **File test:** `backend/test/json-store.spec.ts`
  - **File code:** `backend/package.json`, `backend/tsconfig.json`, `backend/src/main.ts`, `backend/src/app.module.ts`, `backend/src/common/error-codes.ts`, `backend/src/storage/json-store.service.ts`
  - **Lệnh kiểm chứng:** `npm --prefix backend test` và `npm --prefix backend run build`

- [x] **T10 (`Backend Modules`) — Khung 7 Feature Modules NestJS & REST Endpoints**
  - **Mô tả:** Dựng đầy đủ `module`, `controller`, `service`, `dto` cho 7 modules `users`, `partners`, `locations`, `products`, `projects`, `allocations`, `workflows` bám sát hợp đồng REST API mục 3.2 của `SPEC-001` và nối vào `AppModule`, kèm unit test xác nhận validation & luồng xử lý của từng module.
  - **File test:** `backend/test/modules.spec.ts`
  - **File code:** `backend/src/modules/{users,partners,locations,products,projects,allocations,workflows}/*`
  - **Lệnh kiểm chứng:** `npm --prefix backend test` và `npm --prefix backend run build`

---

### Giai đoạn 3 — Giao diện Web ReactJS chuẩn Jira / Linear (`frontend/`)

- [x] **T11 (`Frontend Shell & Store`) — App Shell kiểu Jira/Linear & Local JSON Store**
  - **Mô tả:** Khởi tạo `frontend/` (React + Vite + TailwindCSS), dựng App Shell 2 cột (Left Sidebar cố định với Project Switcher ở trên, nhóm *Không gian Dự án* và nhóm *Danh mục Nền tạo trước*; Topbar có Breadcrumb, ô tìm kiếm nhanh, nút Xuất JSON, Nhập JSON, Khôi phục dữ liệu mẫu Yên Bài 04), nạp `frontend/src/data/seedData.json` và quản lý state bền vững qua `localStorage` + adapter service sẵn sàng nối API NestJS.
  - **File test:** `frontend/src/services/dataStore.test.js`
  - **File code:** `frontend/package.json`, `frontend/vite.config.js`, `frontend/src/App.jsx`, `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/components/Layout/Topbar.jsx`, `frontend/src/services/dataStore.js`, `frontend/src/data/seedData.json`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test` và `npm --prefix frontend run build`

- [x] **T12 (`F5, F6, F7`) — Dashboard & Quy trình Đa bước Jira View (DAG / Kanban / List + Slide-over Drawer)**
  - **Mô tả:** Dựng màn hình Tổng quan Dự án (KPI tiến độ, giá trị gói thầu, bước quá hạn/bị khóa, tổng hợp đối tiền, hoàn thiện hồ sơ) và màn hình Quy trình 10 bước hỗ trợ chuyển 3 góc nhìn (**Luồng phụ thuộc DAG tuần tự/song song**, **Kanban Board**, **Bảng danh sách**); bấm chọn bước mở **Right Slide-over Drawer** kiểu Jira cho phép sửa tiến độ, đổi vai trò động, quản lý công việc con, chỉ chọn gán NCC/Nhà thầu/Thợ/Địa điểm từ danh mục và cập nhật đối tiền (chặn khi bước trước chưa xong).
  - **File test:** `frontend/src/pages/WorkflowPage.test.jsx`
  - **File code:** `frontend/src/pages/DashboardPage.jsx`, `frontend/src/pages/WorkflowPage.jsx`, `frontend/src/components/Workflow/DagFlowView.jsx`, `frontend/src/components/Workflow/KanbanBoardView.jsx`, `frontend/src/components/Workflow/StepListView.jsx`, `frontend/src/components/Workflow/StepDetailDrawer.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test` và `npm --prefix frontend run build`

- [x] **T13 (`F4`) — Cây Địa điểm Phân cấp & Phân bổ Thiết bị**
  - **Mô tả:** Dựng màn hình **Cây Địa điểm Triển khai** (Split View: bên trái là cây Dự án → Trường → Phân hiệu → Cơ sở có tạo nút con mới; bên phải hiển thị thông tin liên hệ và thiết bị tự cộng dồn theo cấp đang chọn); dựng màn hình **Phân bổ Thiết bị** (86 mặt hàng chia KL VN Tech / Hải Sơn & gán xuống từng nút lá, cập nhật nhanh Đã nhận / Kiểm tra / Lắp đặt).
  - **File test:** `frontend/src/pages/LocationsPage.test.jsx`
  - **File code:** `frontend/src/pages/LocationsPage.jsx`, `frontend/src/pages/AllocationsPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test` và `npm --prefix frontend run build`

- [x] **T14 (`F1, F2, F3, F6`) — Danh mục Nền, Tổng hợp Đối tiền & Kiểm chứng Toàn hệ thống**
  - **Mô tả:** Dựng 4 màn hình còn lại: **Danh mục Sản phẩm** (86 SP lọc theo 9 nhóm hàng & hãng SX, thêm/sửa), **Danh mục Đối tác** (3 tab tách biệt: Nhà thầu / Nhà cung cấp / Thợ thi công), **Danh mục Nhân sự** (xem ma trận vai trò động đang đảm nhiệm theo từng dự án/bước), và **Tổng hợp Đối tiền** (bảng công nợ & đối tiền các bước); sau đó chạy toàn bộ test & build của cả 3 khối (`root`, `backend`, `frontend`).
  - **File test:** `frontend/src/pages/MasterDataPages.test.jsx`
  - **File code:** `frontend/src/pages/ProductsPage.jsx`, `frontend/src/pages/PartnersPage.jsx`, `frontend/src/pages/UsersPage.jsx`, `frontend/src/pages/PaymentsPage.jsx`
  - **Lệnh kiểm chứng:** `npm test` và `npm --prefix backend test` và `npm --prefix backend run build` và `npm --prefix frontend test` và `npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-15 | Khởi tạo `PLAN-001` từ `SPEC-001` (`status: approved`), phân rã 14 task (`T1`–`T14`) | Chưa chạy (chờ duyệt Plan) |
| 2026-12-15 | Hoàn tất `T1`–`T14` (Core Domain + Seed Yên Bài 04 + NestJS Backend + ReactJS Frontend) | `npm test` 14/14 PASS; `backend` 2/2 PASS & build OK; `frontend` 6/6 PASS & `vite build` OK |
| 2026-12-15 | Lược bỏ phần Quản lý & Tự sinh Hồ sơ (`F8`/`Dossier`), giữ Cây địa điểm & cộng dồn thiết bị; bổ sung Drag & Drop Kanban | `npm test` 13/13 PASS; `backend` 2/2 PASS & build OK; `frontend` 7/7 PASS & `vite build` OK |
