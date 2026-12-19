---
id: PLAN-008
spec: "docs/specs/SPEC-008-dang-nhap-va-phan-quyen.md"
status: done
updated_at: 2026-12-16
---

# Kế Hoạch Triển Khai: PLAN-008 — Đăng nhập & Phân quyền 2 Vai trò (Leader Dự án & Nhân viên)

## 1. Tóm tắt phạm vi
- Triển khai đầy đủ cơ chế **Đăng nhập (`LEADER` / `STAFF`)**, **Phạm vi dự án & gói thầu được phân**, **Quyền sở hữu đầu việc (chỉ sửa task của mình, còn lại chỉ xem)** và **Khóa file tài liệu sau khi Leader duyệt** đồng bộ trên 3 tầng:
  1. Core Domain (`src/domain/auth-rbac.js`, `src/domain/users-roles.js`, `src/domain/allocations.js`, `src/domain/fulfillment-acceptance.js`)
  2. Frontend ReactJS (`LoginPage`, `AuthContext`, `Topbar`, `Sidebar`, `App`, `dataStore`, các trang Bidding, Fulfillment 5 Bước, Allocations, Locations, Partners, Users)
  3. Backend Java 21 + Spring Boot 3 (`AuthController`, `AuthService`, `AuthInterceptor`, `UserEntity`, `ProjectEntity`, và kiểm tra quyền 401/403).

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain: Tài khoản, Vai trò `LEADER`/`STAFF`, Xác thực & Mở rộng User/Project**
  - **Mô tả:** Tạo module `src/domain/auth-rbac.js` (copy đồng bộ sang `frontend/src/domain/auth-rbac.js`) định nghĩa `SYSTEM_ROLES` (`LEADER`, `STAFF`), `FILE_APPROVAL_STATUSES`, `PERMISSION_ACTIONS`, `authenticateUser`, `isLeader`; cập nhật `src/domain/users-roles.js` hỗ trợ `systemRole`, `username`, `password` (mặc định `STAFF` nếu không truyền) và `src/domain/allocations.js` hỗ trợ `memberIds` trên Project. Kiểm tra đủ biên (`null`, `undefined`, tài khoản `active: false`, mật khẩu sai, vai trò không hợp lệ).
  - **File test:** `tests/auth-rbac.test.js`
  - **File code:** `src/domain/auth-rbac.js`, `src/domain/users-roles.js`, `src/domain/allocations.js`, `frontend/src/domain/auth-rbac.js`, `frontend/src/domain/users-roles.js`, `frontend/src/domain/allocations.js`
  - **Lệnh kiểm chứng:** `node --test tests/auth-rbac.test.js`

- [x] **F2 — Core Domain: Phạm vi Dự án/Gói thầu (`Scope`), Ma trận Quyền Task (`RBAC`) & Khóa File sau Duyệt**
  - **Mô tả:** Cài đặt `getAccessibleProjects`, `getAccessibleBidPackages`, `canAccessProject`, `canEditTask`, `canModifyDocument`, `evaluatePermission`, `assertPermission`, `approveFileAttachment`, `unlockFileAttachment`. Bổ sung khóa `uploadAcceptanceFile` trong `src/domain/fulfillment-acceptance.js` khi hồ sơ nghiệm thu đã ở trạng thái `da_duoc_duyet` đối với `STAFF`.
  - **File test:** `tests/auth-rbac.test.js`
  - **File code:** `src/domain/auth-rbac.js`, `src/domain/fulfillment-acceptance.js`, `frontend/src/domain/auth-rbac.js`, `frontend/src/domain/fulfillment-acceptance.js`
  - **Lệnh kiểm chứng:** `npm test`

- [x] **F3 — Frontend Store & Dữ liệu Mẫu: Phiên Đăng nhập, Migrate Dữ liệu Cũ & Guard Tầng Store**
  - **Mô tả:** Cập nhật `frontend/src/data/seedData.json` thêm `systemRole` (`user-1` là `LEADER`, `user-2..6` là `STAFF`), `username`, `password: "123456"` và `memberIds` cho các dự án mẫu. Cập nhật `frontend/src/services/dataStore.js`: tự động migrate state cũ không có `systemRole`/`memberIds`, quản lý `currentUser` (`login`, `logout`, `getCurrentUser`), thêm `approveAttachment` / `unlockAttachment` cho file đính kèm, `updateProjectMembers`, và kiểm tra quyền (`assertPermission`) trước khi ghi dữ liệu.
  - **File test:** `frontend/src/services/dataStore.test.js`
  - **File code:** `frontend/src/data/seedData.json`, `frontend/src/services/dataStore.js`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/services/dataStore.test.js`

- [x] **F4 — Frontend Auth UI: Màn hình Đăng nhập (`LoginPage`), Context & Lọc Sidebar/Topbar**
  - **Mô tả:** Tạo `AuthContext.jsx` và `LoginPage.jsx` (form Email/Username + Mật khẩu + bảng Đăng nhập nhanh 1-click tài khoản mẫu Leader & Nhân viên). Cập nhật `App.jsx`, `Sidebar.jsx`, `Topbar.jsx`: chặn truy cập khi chưa đăng nhập, hiển thị tên + badge vai trò + nút Đăng xuất trên Topbar, ẩn các mục chỉ dành cho `LEADER` (Báo cáo tổng Các dự án, nút Tạo dự án mới, Danh mục nền, nút Khôi phục mẫu YB04), lọc dropdown dự án theo `getAccessibleProjects`, hiển thị trạng thái rỗng khi Nhân viên chưa được phân dự án nào.
  - **File test:** `frontend/src/pages/AuthRbac.test.jsx`
  - **File code:** `frontend/src/contexts/AuthContext.jsx`, `frontend/src/pages/LoginPage.jsx`, `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/components/Layout/Topbar.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/AuthRbac.test.jsx`

- [x] **F5 — Frontend Operational Screens: Khóa Quyền Theo Task & Duyệt/Khóa File Tài liệu**
  - **Mô tả:** Áp dụng phân quyền trực quan (badge `Việc của bạn` / `Chỉ xem` / `Đã duyệt — Đã khóa`, ẩn nút thêm/sửa/xóa/import khi không đủ quyền, thêm nút `Duyệt khóa` / `Mở khóa` file cho `LEADER`) trên toàn bộ màn hình nghiệp vụ:
    - Quy trình 5 Bước: `FulfillmentPage.jsx`, `Step1ProcurementPanel.jsx`, `Step2DeliveryPanel.jsx`, `Step4ConstructionPanel.jsx`, `Step5AcceptancePanel.jsx`.
    - Đấu thầu 4 Bước: `BiddingPage.jsx`, `Step1QuotationPanel.jsx`, `Step2EstimationPanel.jsx`, `Step3BiddingPanel.jsx`, `Step4ContractPanel.jsx`.
    - Bảng kê, Cây địa điểm, Nhân sự & Phân công dự án: `AllocationsPage.jsx`, `LocationsPage.jsx`, `UsersPage.jsx` (cho Leader chọn `LEADER`/`STAFF` & gán nhân sự vào dự án).
  - **File test:** `frontend/src/pages/AuthRbac.test.jsx` và toàn bộ bộ test Frontend (`9+` files)
  - **File code:** Các file JSX trên trong `frontend/src/pages/` và `frontend/src/components/`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test; npm --prefix frontend run build`

- [x] **F6 — Backend Java 21 + Spring Boot 3: Auth API (`login`/`me`/`logout`) & Kiểm tra Quyền 401/403**
  - **Mô tả:** Cập nhật `UserEntity` (`systemRole`, `username`, `passwordHash`) và `ProjectEntity` (`memberIdsJson`), cập nhật `SeedDataInitializer`. Tạo `AuthService` (SHA-256 + HMAC-SHA256 stateless token, không thêm dependency ngoài), `AuthController` (`POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`), `AuthContextHolder` + `AuthInterceptor` kiểm tra Bearer token và phân quyền `LEADER`/`STAFF` (lọc danh sách dự án cho `STAFF`, trả `403` khi `STAFF` tạo dự án hoặc thao tác ngoài quyền).
  - **File test:** `backend/src/test/java/com/yb04/project/AuthRbacIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/project/auth/*`, `UserEntity.java`, `ProjectEntity.java`, `ProjectsService.java`, `SeedDataInitializer.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test; backend\mvnw.cmd -f backend\pom.xml -o package -DskipTests`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-16 | Khởi tạo `PLAN-008` từ `SPEC-008` (đã duyệt) | Chưa chạy |
| 2026-12-16 | Hoàn tất `F1..F6` Đăng nhập & Phân quyền 2 vai trò trên Core Domain, Frontend ReactJS & Backend Java 21 | Core 61/61 PASS · Frontend 21/21 PASS · Backend 9/9 PASS |
