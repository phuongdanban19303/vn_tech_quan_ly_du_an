---
id: SPEC-008
title: "Đăng nhập & Phân quyền 2 Vai trò (Leader Dự án & Nhân viên)"
status: done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-008 — Đăng nhập & Phân quyền 2 Vai trò (Leader Dự án & Nhân viên)

## 1. Mục tiêu
- Bổ sung cơ chế **Đăng nhập (Authentication)** và **Phân quyền theo vai trò & phạm vi dữ liệu (RBAC + Ownership + Document Approval Lock)** cho toàn bộ hệ thống (Core Domain, Frontend ReactJS và Backend Java 21 / Spring Boot 3).
- Tách bạch rõ 2 vai trò hệ thống:
  1. **Leader dự án (`LEADER`)**: Nắm toàn quyền hệ thống trên tất cả các dự án, gói thầu, báo cáo toàn công ty, danh mục nền, phân công nhân sự, duyệt và mở khóa tài liệu.
  2. **Nhân viên (`STAFF`)**:
     - Chỉ nhìn thấy và truy cập **các dự án (và gói thầu) được phân công**.
     - Với mọi tác vụ thêm, sửa, xóa, cập nhật: **chỉ được thao tác trên những đầu việc/task giao cho chính mình**; tất cả các đầu việc/mục còn lại trong dự án chỉ có **quyền xem (read-only)**.
     - Với mọi **file tài liệu** mà nhân viên tải lên: một khi **đã được Leader duyệt**, nhân viên **không còn quyền chỉnh sửa, xóa hay tải thay thế** (chỉ được xem); chỉ Leader mới có quyền duyệt hoặc mở khóa.

---

## 2. Phạm vi & Danh sách chức năng chính

- **`F1` — Tài khoản, Vai trò Hệ thống (`LEADER` / `STAFF`) & Phiên Đăng nhập:**
  - Mở rộng thực thể `User` thêm:
    - `systemRole`: `'LEADER' | 'STAFF'` (mặc định `'STAFF'`; trong dữ liệu mẫu Yên Bài 04: `user-1` Nguyễn Văn Minh là `LEADER`, `user-2..user-6` là `STAFF`).
    - `username`: tên đăng nhập duy nhất (hỗ trợ đăng nhập bằng `email` hoặc `username`).
    - `passwordHash` / `password`: mật khẩu đăng nhập (mẫu mặc định `123456` để dễ kiểm thử; Backend lưu hash SHA-256 và cấp token HMAC-SHA256).
  - Xác thực đăng nhập (`authenticateUser`), kiểm tra tài khoản `active === true`, lưu phiên đăng nhập (`session` trong `localStorage` ở Frontend, Bearer Token ở Backend) và đăng xuất (`logout`).
  - Màn hình **Đăng nhập (`LoginPage`)** chặn toàn bộ ứng dụng khi chưa đăng nhập, kèm danh sách **Đăng nhập nhanh tài khoản mẫu** (1 click chọn Leader hoặc từng Nhân viên) để kiểm thử phân quyền thuận tiện.

- **`F2` — Phạm vi Dự án & Gói thầu Được Phân (`Project & Bid Scope`):**
  - Mở rộng `Project` thêm `memberIds: string[]` (danh sách nhân sự được Leader phân công vào dự án).
  - Hàm `getAccessibleProjects(actor, state)`:
    - Nếu `actor.systemRole === 'LEADER'` → trả về **toàn bộ dự án**.
    - Nếu `actor.systemRole === 'STAFF'` → trả về dự án `P` nếu `actor.id` thỏa **ít nhất 1** điều kiện:
      1. Có mặt trong `P.memberIds`, hoặc
      2. Là `P.leaderId`, hoặc
      3. Đang được giao ít nhất 1 đầu việc trong dự án `P` (`procurements[].assigneeId`, `deliveries[].assigneeId`, `constructions[].assigneeId`, `acceptance.assigneeId`, hoặc `steps[].assigneeId` / `tasks[].assigneeId`).
  - Hàm `getAccessibleBidPackages(actor, state)`:
    - `LEADER` → thấy tất cả gói thầu.
    - `STAFF` → chỉ thấy gói thầu mà mình được giao ít nhất 1 bước/hồ sơ (`step1.assigneeId`, `step2.assigneeId`, `step3.documents[].assigneeId`, `step4.assigneeId`).
  - Leader có quyền gán/gỡ `memberIds` cho từng dự án và đổi `systemRole` (`LEADER` / `STAFF`) cho nhân sự.

- **`F3` — Ma trận Phân quyền Hành động theo Vai trò & Quyền sở hữu Task (`RBAC + Task Ownership`):**
  - Hàm tập trung `evaluatePermission(actor, action, target, context)` trả về `{ allowed: boolean, reason: string }` và `assertPermission(...)` ném `DomainError(FORBIDDEN, 403, ...)`.
  - Chi tiết quyền giữa `LEADER` và `STAFF`:

  | Phân hệ / Chức năng | Leader dự án (`LEADER`) | Nhân viên (`STAFF`) |
  | :--- | :--- | :--- |
  | Báo cáo tổng Các dự án (Toàn Công ty) | Toàn quyền xem & drill-down | Ẩn / Không có quyền truy cập |
  | Tạo Dự án mới / Phân nhân sự vào Dự án | Toàn quyền | Không có quyền |
  | Khôi phục dữ liệu mẫu YB04 | Toàn quyền | Ẩn / Không có quyền |
  | Danh mục Nền (Nhà thầu/NCC, Nhân sự) | Toàn quyền Thêm / Sửa / Import | Ẩn khỏi Sidebar (hoặc chỉ xem nếu truy cập gián tiếp) |
  | Bảng kê Hàng hóa Dự án & Cây Địa điểm | Toàn quyền Import / Sửa / Thêm | **Chỉ xem** trong dự án được phân |
  | Tổng quan Dự án (`DashboardPage`) | Toàn quyền | **Chỉ xem** trong dự án được phân |
  | **Cấp hàng B1 (Nhập mua)** | Tạo / Import / Sửa mọi lô / Duyệt file | Chỉ **Sửa & Tải chứng từ** trên lô có `assigneeId === actor.id`; lô khác **chỉ xem** |
  | **Cấp hàng B2 (Giao nhận)** | Tạo / Import / Sửa mọi đợt / Duyệt file | Chỉ **Sửa & Tải biên bản** trên đợt có `assigneeId === actor.id`; đợt khác **chỉ xem** |
  | **Cấp hàng B3 (Phân loại LĐ)** | Xem & điều chỉnh | **Chỉ xem** |
  | **Cấp hàng B4 (Thi công)** | Tạo / Import / Sửa mọi phiếu / Duyệt file | Chỉ **Sửa & Tải văn bản cam kết** trên phiếu có `assigneeId === actor.id`; phiếu khác **chỉ xem** |
  | **Cấp hàng B5 (Bàn giao Nghiệm thu)** | Toàn quyền sửa / thêm mục / **Duyệt / Mở khóa / Hoàn tất BGNThu** | Chỉ **Cập nhật & Tải file** khi `acceptance.assigneeId === actor.id` và mục chưa duyệt; **không được Duyệt / Mở khóa / Hoàn tất** |
  | **Đấu thầu B1, B2, B4** | Tạo gói thầu / Sửa mọi bước / Chuyển giao thành Dự án / Duyệt file | Chỉ **Sửa & Tải file** ở bước có `assigneeId === actor.id`; bước khác **chỉ xem**; không được tạo gói thầu / chuyển giao dự án |
  | **Đấu thầu B3 (6 Bộ hồ sơ)** | Cấu hình thời hạn / Thêm hồ sơ / **Duyệt / Cần sửa / Mở khóa / Chốt B3** | Chỉ **Tải file & Xóa phiên bản chưa duyệt** trên bộ hồ sơ có `doc.assigneeId === actor.id`; bộ khác **chỉ xem**; không được Duyệt / Mở khóa / Chốt B3 |

- **`F4` — Khóa File Tài liệu Sau khi Leader Duyệt (`Document Approval Lock`):**
  - Áp dụng đồng nhất trên toàn hệ thống cho mọi tài liệu/chứng từ nhân viên tải lên:
    1. **Đấu thầu Bước 3 (`step3.documents`)**: Khi `doc.reviewStatus === 'APPROVED'`, nhân viên bị khóa hoàn toàn (không tải file mới, không xóa phiên bản cũ). Chỉ `LEADER` có quyền bấm **Mở khóa**.
    2. **Nghiệm thu Bước 5 (`acceptance.documents`)**: Khi `doc.approvalStatus === 'da_duoc_duyet'`, nhân viên bị khóa tải file mới/xóa file trên mục đó. Chỉ `LEADER` có quyền chuyển trạng thái về chưa duyệt để mở lại.
    3. **File đính kèm ở các bước khác** (Đấu thầu B1, B2, B4; Cấp hàng B1 chứng từ nhập mua, B2 biên bản giao nhận, B4 văn bản cam kết NCTM):
       - Mỗi file đính kèm hỗ trợ trường `approvalStatus: 'pending' | 'approved'`, `approvedBy: string | null`, `approvedAt: string | null`.
       - `LEADER` có nút **Duyệt khóa** (và **Mở khóa** nếu cần sửa) trên từng file.
       - Khi file có `approvalStatus === 'approved'`, nhân viên **không được xóa hoặc chỉnh sửa/tải thay thế file đó** (chỉ được bấm mở xem bằng `FileViewerModal`).

- **`F5` — Giao diện Phân quyền trực quan trên Frontend ReactJS:**
  - **Topbar / Sidebar**: Hiển thị tên người dùng đang đăng nhập, badge vai trò (`Leader dự án` màu xanh dương / `Nhân viên` màu xanh ngọc) và nút **Đăng xuất**.
  - **Sidebar tự động lọc menu** theo vai trò (`STAFF` chỉ thấy nhóm dự án được phân & đấu thầu được giao).
  - **Trạng thái hiển thị trên từng Task / Card**:
    - Task giao cho nhân viên: hiển thị badge `Việc của bạn` và mở đầy đủ thao tác được phép.
    - Task giao cho người khác: hiển thị badge `Chỉ xem`, ẩn/vô hiệu hóa các nút sửa/xóa/tải file.
    - File/Hồ sơ đã Leader duyệt: hiển thị badge `Đã duyệt — Đã khóa`, ẩn nút sửa/xóa/tải đè đối với `STAFF`; hiển thị nút `Duyệt` / `Mở khóa` đối với `LEADER`.

- **`F6` — Đồng bộ Backend Java 21 + Spring Boot 3 (`backend/`):**
  - Bổ sung trường `systemRole`, `username`, `passwordHash` vào `UserEntity` và `memberIdsJson` vào `ProjectEntity`.
  - Bổ sung `AuthController` (`POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`) và `AuthService` (HMAC-SHA256 stateless token, không thêm dependency Maven ngoài để giữ build offline).
  - Bổ sung Interceptor/Guard kiểm tra quyền trên các endpoint nhạy cảm: trả về HTTP `401 Unauthorized` khi thiếu/sai token và `403 Forbidden` khi `STAFF` thực hiện hành động ngoài quyền (tạo dự án, duyệt/mở khóa tài liệu, sửa task của người khác, sửa file đã duyệt).

---

## 3. Hợp đồng Input / Output

### 3.1. Domain Module (`src/domain/auth-rbac.js`)
- **Hằng số:**
  - `SYSTEM_ROLES = { LEADER: 'LEADER', STAFF: 'STAFF' }`
  - `FILE_APPROVAL_STATUSES = { PENDING: 'pending', APPROVED: 'approved' }`
  - `PERMISSION_ACTIONS`: tập hằng số định nghĩa các hành động (`VIEW_PORTFOLIO`, `MANAGE_PROJECTS`, `MANAGE_MASTER_DATA`, `IMPORT_BOM`, `EDIT_PROCUREMENT`, `EDIT_DELIVERY`, `EDIT_CONSTRUCTION`, `UPLOAD_ACCEPTANCE_FILE`, `APPROVE_DOCUMENT`, `UNLOCK_DOCUMENT`, `EDIT_BID_STEP`, `UPLOAD_BID_DOC`, `REMOVE_BID_DOC`, `FINALIZE_BID_STEP3`, `CONVERT_BID_TO_PROJECT`, `DELETE_OR_REPLACE_FILE`, ...).
- **Hàm chính:**
  - `authenticateUser({ identifier, password }, users) -> { user }` (ném `401` nếu sai tài khoản/mật khẩu hoặc tài khoản bị vô hiệu hóa `active === false`).
  - `isLeader(actor) -> boolean`
  - `getAccessibleProjects(actor, state) -> Project[]`
  - `getAccessibleBidPackages(actor, state) -> BidPackage[]`
  - `canAccessProject(actor, projectId, state) -> boolean`
  - `canEditTask(actor, task) -> boolean` (`LEADER` luôn `true`; `STAFF` chỉ `true` khi `task?.assigneeId === actor.id`).
  - `canModifyDocument(actor, docOrFile, ownerAssigneeId) -> { allowed: boolean, reason: string }` (nếu đã duyệt thì `STAFF` bị chặn kể cả là người được giao).
  - `evaluatePermission(actor, action, target, context) -> { allowed: boolean, reason: string }`
  - `assertPermission(actor, action, target, context) -> true` (ném `DomainError(ERROR_CODES.FORBIDDEN, 403, reason)`).
  - `approveFileAttachment(file, actor, nowIso)` / `unlockFileAttachment(file, actor)` (chỉ `LEADER` mới gọi được).

### 3.2. Backend REST API (`backend/`)
- `POST /api/auth/login`
  - **Input:** `{ "identifier": "minh.nv@vntech.vn", "password": "123456" }`
  - **Output (`200 OK`):** `{ "token": "<hmac-token>", "user": { "id": "user-1", "fullName": "...", "email": "...", "username": "...", "systemRole": "LEADER" } }`
  - **Lỗi:** `401 Unauthorized` nếu sai thông tin hoặc tài khoản không hoạt động.
- `GET /api/auth/me`
  - **Header:** `Authorization: Bearer <token>`
  - **Output (`200 OK`):** `{ "id": "...", "fullName": "...", "systemRole": "LEADER" | "STAFF", ... }`
- **Mã lỗi chuẩn:** `400 Bad Request` (thiếu input), `401 Unauthorized` (chưa đăng nhập / token sai), `403 Forbidden` (không đủ quyền vai trò, ngoài dự án được phân, không phải task của mình, hoặc file đã được Leader duyệt khóa).

---

## 4. Ràng buộc & Edge Cases
- **Đầu vào không hợp lệ:** `actor` là `null` / `undefined` / không có `id` hoặc `systemRole` sai enum → trả về `allowed: false` / ném `401` hoặc `403`, tuyệt đối không mặc định cho qua.
- **Tài khoản bị khóa (`active: false`):** Không cho đăng nhập (`401`) và mọi kiểm tra quyền đều từ chối.
- **Nhân viên chưa được phân vào bất kỳ dự án nào:** Sau khi đăng nhập, hiển thị màn hình trạng thái rỗng rõ ràng (*"Bạn chưa được phân công vào dự án nào. Vui lòng liên hệ Leader dự án."*), không crash app.
- **Phòng chống tự leo thang quyền:** `STAFF` không thể tự sửa `systemRole` của mình thành `LEADER`, không thể tự thêm mình vào `memberIds` của dự án khác, và không thể tự đổi `assigneeId` của task người khác sang mình.
- **Khóa file sau duyệt:**
  - Kể cả khi nhân viên là `assigneeId` của task/hồ sơ, nếu hồ sơ/file đã có trạng thái `APPROVED` / `da_duoc_duyet` / `approved`, mọi thao tác sửa/xóa/tải đè của `STAFF` đều bị chặn ở **cả tầng UI lẫn tầng Domain/Store/Backend**.
  - Khi `LEADER` mở khóa file/hồ sơ, trạng thái quay về chưa duyệt (`REVISION_REQUIRED` / `chua_duoc_duyet` / `pending`), lúc đó nhân viên được giao mới có thể tải bản sửa.
- **Tương thích ngược dữ liệu cũ (`localStorage`):** Dữ liệu đã lưu trước đó không có `systemRole` / `password` / `memberIds` phải được tự động migrate an toàn khi khởi tạo `dataStore` (không làm mất dữ liệu đang test).

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Core Domain `src/domain/auth-rbac.js` cài đặt đầy đủ `F1..F4`, có bộ unit test trong `tests/` phủ đủ các kịch bản Leader, Nhân viên, phạm vi dự án, quyền sở hữu task, khóa file sau duyệt và edge cases; `npm test` PASS 100%.
- [ ] Frontend có màn hình Đăng nhập + Đăng nhập nhanh mẫu, hiển thị user & nút Đăng xuất trên Topbar, lọc dự án/gói thầu/menu theo quyền, khóa thao tác trên task của người khác và trên file đã Leader duyệt, hỗ trợ Leader duyệt/mở khóa file & phân nhân sự vào dự án; `npm --prefix frontend test` và `npm --prefix frontend run build` PASS 100%.
- [ ] Backend Java 21 + Spring Boot 3 có `AuthController`, `AuthService`, phân quyền trên API + JUnit 5 integration test PASS 100% (build offline `-o`).
- [ ] Cập nhật đầy đủ `PLAN-008`, `SPEC-008` và `docs/INDEX.md` sang `done`.
