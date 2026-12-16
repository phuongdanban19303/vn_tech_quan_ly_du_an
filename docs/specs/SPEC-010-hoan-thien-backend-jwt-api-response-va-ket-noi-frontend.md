---
id: SPEC-010
title: "Hoàn thiện Backend Java 21 (Chuẩn ApiResponse, JWT RFC 7519, RBAC Toàn hệ thống, Lưu File thật) & Kết nối API Frontend"
status: done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-010 — Hoàn thiện Backend Java 21 (ApiResponse, JWT, RBAC) & Kết nối Frontend

## 1. Mục tiêu
- Hoàn thiện 100% phần **Backend Java 21 + Spring Boot 3.5.5 + Spring Data JPA + PostgreSQL** để người dùng có thể kiểm thử dữ liệu thật end-to-end.
- Chuẩn hóa toàn bộ đầu ra/lỗi của mọi REST API theo đúng vỏ bọc chuẩn **`ApiResponse<T>`**.
- Cài đặt xác thực **JWT chuẩn RFC 7519 (HS256)** và kiểm soát phân quyền **RBAC 2 vai trò (`LEADER` / `STAFF`) + Quyền sở hữu Task + Khóa file tài liệu sau duyệt** xuyên suốt tất cả các endpoint.
- Kết nối trực tiếp **Frontend ReactJS ↔ Backend Java 21** (gồm Đăng nhập JWT, nạp dữ liệu thật từ PostgreSQL, ghi/sửa/import Excel, upload & xem file thật từ server, duyệt/mở khóa tài liệu).

---

## 2. Phạm vi & Danh sách chức năng chính

- **`F1` — Chuẩn hóa `ApiResponse<T>` & Xử lý lỗi thống nhất toàn Backend:**
  - Tạo record/DTO `ApiResponse<T>`:
    ```json
    {
      "success": true,
      "status": 200,
      "code": "OK",
      "message": "Thành công",
      "data": {},
      "timestamp": "2026-12-16T16:40:00+07:00"
    }
    ```
  - Cài đặt `ApiResponseAdvice` (`ResponseBodyAdvice<Object>`) tự động bọc mọi response JSON của `/api/**` vào `ApiResponse<T>` (trừ binary download `/api/files/{id}/content` hoặc response đã là `ApiResponse`).
  - Cập nhật `GlobalExceptionHandler` trả về cùng format `ApiResponse` với `success: false`, đúng HTTP status (`400`, `401`, `403`, `404`, `409`, `500`), mã lỗi `code` (`ErrorCode`) và thông báo tiếng Việt rõ nghĩa.

- **`F2` — Xác thực JWT Chuẩn (HS256) & Phân quyền Toàn diện (`JwtAuthInterceptor` + RBAC):**
  - Tạo `JwtTokenProvider` thuần Java 21 (không thêm dependency Maven ngoài để giữ build offline `-o`):
    - Sinh JWT đúng chuẩn 3 phần `Base64Url(Header).Base64Url(Payload).Base64Url(HmacSHA256Signature)`:
      - Header: `{"alg":"HS256","typ":"JWT"}`
      - Payload: `{"sub":"user-1","email":"...","username":"...","role":"LEADER","iat":...,"exp":...}` (hạn mặc định 24 giờ, cấu hình qua `app.auth.jwt-expiration-seconds`).
    - Xác minh chữ ký constant-time (`MessageDigest.isEqual`) và kiểm tra hết hạn `exp`.
  - Endpoints Auth (`/api/auth`):
    - `POST /api/auth/login` → trả `{ accessToken, tokenType: "Bearer", expiresIn, user }`.
    - `GET /api/auth/me` → trả thông tin user hiện tại từ JWT.
    - `POST /api/auth/logout` → xác nhận đăng xuất.
    - `GET /api/auth/demo-accounts` (public) → trả danh sách rút gọn `{ id, fullName, email, username, systemRole }` các tài khoản đang hoạt động để màn hình đăng nhập hiển thị chọn nhanh.
  - Cài đặt `JwtAuthInterceptor` + `AuthContextHolder` (`ThreadLocal<UserEntity>`):
    - Chặn `401 UNAUTHORIZED` với mọi request `/api/**` thiếu hoặc sai/hết hạn JWT (ngoại trừ whitelist: `/api/auth/login`, `/api/auth/logout`, `/api/auth/demo-accounts`, `/api/health`, `/api/files/*/content` có kiểm tra token query/header).
  - Áp dụng **RBAC Guard** trên toàn bộ các Controller/Service:
    - **`LEADER`**: Toàn quyền mọi API.
    - **`STAFF`**:
      - Chặn `403 FORBIDDEN` với các endpoint chỉ dành cho Leader: `GET /api/reports/portfolio`, `POST/PATCH /api/projects/**` (tạo/sửa dự án, phân `memberIds`), `POST/PATCH /api/users/**`, `POST/PATCH /api/partners/**`, `POST/PATCH /api/locations/**`, `POST /api/projects/{id}/allocations/**` (import/sửa phân loại), `POST /api/projects/{id}/procurements|deliveries|constructions` (tạo mới / import hàng loạt), `POST /api/bid-packages` (tạo gói thầu), duyệt/mở khóa/chốt Bước 3/chuyển giao dự án/chốt Bước 5 BGNThu, `POST /api/admin/reset-seed`.
      - Chỉ trả về dự án và gói thầu trong phạm vi được phân (`GET /api/projects`, `GET /api/bid-packages`, `GET /api/workspace/bootstrap`).
      - Chặn `403 FORBIDDEN` khi cập nhật/tải file trên Lô B1, Đợt B2, Phiếu B4, Hồ sơ B5 hoặc Bước Đấu thầu **không phải do mình phụ trách** (`assigneeId !== actor.id` / `ownerId !== actor.id`), hoặc khi **file/hồ sơ đã được Leader duyệt khóa**.

- **`F3` — Hoàn thiện Đầy đủ API Nghiệp vụ, Lưu File Thật & Workspace Bootstrap:**
  - **Bootstrap & Health:**
    - `GET /api/health` (public) → kiểm tra trạng thái server & DB.
    - `GET /api/workspace/bootstrap` → trả toàn bộ dữ liệu không gian làm việc đã lọc đúng quyền JWT user (`users`, `partners`, `products`, `projects`, `locations`, `allocations`, `bidPackages`, `procurements`, `deliveries`, `constructions`, `acceptances`).
  - **Lưu & Xem File thật (`FileStorageController` + `StoredFileEntity`):**
    - `POST /api/files/upload` (`multipart/form-data` hoặc JSON base64) → lưu file vật lý vào `${app.upload.dir:uploads}` và metadata vào bảng `stored_files`, trả về `{ id, fileName, mimeType, sizeBytes, url }`.
    - `GET /api/files/{fileId}/content` → stream đúng nội dung file kèm `Content-Type` để Frontend xem trực tiếp PDF, Ảnh, Word `.docx`, Excel `.xlsx`.
  - **Hoàn thiện các API còn thiếu để khớp 100% Frontend (`SPEC-005`..`SPEC-009`):**
    - `PATCH /api/users/{id}/role` (Leader đổi `LEADER`/`STAFF`).
    - `PATCH /api/projects/{id}/members` (Leader gán/gỡ `memberIds`).
    - Bulk Import APIs: `POST /api/users/bulk`, `POST /api/partners/bulk`, `POST /api/locations/bulk`, `POST /api/projects/{id}/procurements/bulk`, `POST /api/projects/{id}/deliveries/bulk`, `POST /api/projects/{id}/constructions/bulk`.
    - `ProcurementBatchEntity`: bổ sung cột `hubLocationNote` (Điểm tập kết dự án).
    - `POST /api/projects/{id}/acceptance/complete` (Chốt hoàn tất Bước 5) + tự kế thừa toàn bộ file từ Bước 1–4 Đấu thầu vào Bước 5 trên Backend.
    - `POST /api/bid-packages/{id}/step3/finalize` & `DELETE /api/bid-packages/{id}/step3/documents/{docId}/files/{fileId}`.
    - `PATCH /api/attachments/approval` (Leader duyệt khóa / mở khóa file) & `DELETE /api/attachments` (xóa file có kiểm tra quyền sở hữu & khóa duyệt).
    - `POST /api/admin/reset-seed` (chỉ Leader — reset dữ liệu mẫu Yên Bài 04 trong DB).
    - Cập nhật `ReportsService`: Tổng quan Dự án (`GET /api/projects/{id}/overview-report`) chỉ tính đầu việc giai đoạn Triển khai (khớp thay đổi mới nhất ở Frontend).

- **`F4` — Kết nối Frontend ReactJS ↔ Backend Java 21:**
  - Cấu hình `frontend/vite.config.js` proxy `/api` → `http://localhost:3001` (hoặc dùng `VITE_API_BASE_URL`).
  - Tạo `frontend/src/services/apiClient.js`:
    - Quản lý `accessToken` JWT trong `localStorage` (`yb04_jwt_token_v1`).
    - Tự động gắn `Authorization: Bearer <token>`, tự giải gói `ApiResponse<T>` (`data`), hiển thị thông báo lỗi tiếng Việt từ `message`, và tự động đăng xuất khi nhận `401`.
  - Tạo `frontend/src/services/remoteStore.js` (hoặc nâng cấp `App.jsx` hỗ trợ đồng bộ 2 chiều với API thật):
    - Tự phát hiện Backend qua `GET /api/health` khi khởi động ứng dụng:
      - **Khi Backend online (chế độ Production/Test dữ liệu thật):** Mọi thao tác Đăng nhập (`POST /api/auth/login`), nạp dữ liệu (`GET /api/workspace/bootstrap`), Tạo/Sửa dự án, Đấu thầu 4 Bước, Cấp hàng 5 Bước, Import Excel, Upload & Xem file thật (`/api/files/upload` & `/api/files/{id}/content`), Duyệt/Mở khóa file, Phân quyền Nhân sự đều gọi thẳng REST API Java 21 + lưu PostgreSQL!
      - **Khi chạy Unit Test Vitest hoặc không bật Backend:** Giữ chế độ dự phòng local (`localStorage`) để 100% test UI hiện có vẫn chạy nhanh, ổn định; hiển thị badge trạng thái kết nối rõ ràng trên giao diện (`API Live · PostgreSQL` hoặc `Chế độ Offline mẫu`).
  - Cập nhật `FileViewerModal.jsx` & `fileStorage.js`: khi upload ở chế độ Backend Live thì đẩy file thật lên `POST /api/files/upload` và mở xem trực tiếp từ URL server `/api/files/{id}/content?token=<jwt>`.

---

## 3. Hợp đồng Input / Output

### 3.1. Vỏ bọc chuẩn `ApiResponse<T>`
- **Thành công (`200 OK` / `201 Created`):**
  ```json
  {
    "success": true,
    "status": 200,
    "code": "OK",
    "message": "Thành công",
    "data": {},
    "timestamp": "2026-12-16T16:40:00+07:00"
  }
  ```
- **Thất bại (`400 / 401 / 403 / 404 / 409 / 500`):**
  ```json
  {
    "success": false,
    "status": 401,
    "code": "UNAUTHORIZED",
    "message": "Token đăng nhập đã hết hạn hoặc không hợp lệ.",
    "data": null,
    "timestamp": "2026-12-16T16:40:00+07:00"
  }
  ```

### 3.2. Đăng nhập JWT (`POST /api/auth/login`)
- **Input:** `{ "identifier": "minh.nv@vntech.vn", "password": "123456" }`
- **Output (`ApiResponse`):**
  ```json
  {
    "success": true,
    "status": 200,
    "code": "OK",
    "message": "Đăng nhập thành công.",
    "data": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEiLCJyb2xlIjoiTEVBREVSIiwiaWF0IjoxNzY1ODc4NDAwLCJleHAiOjE3NjU5NjQ4MDB9.xxx",
      "tokenType": "Bearer",
      "expiresIn": 86400,
      "user": {
        "id": "user-1",
        "fullName": "Nguyễn Văn Minh",
        "email": "minh.nv@vntech.vn",
        "username": "minh.nv",
        "systemRole": "LEADER"
      }
    },
    "timestamp": "..."
  }
  ```

---

## 4. Ràng buộc & Edge Cases
- **JWT bị sửa nội dung, thiếu phần, sai chữ ký, hoặc hết hạn `exp`:** Bắt buộc từ chối `401 UNAUTHORIZED`, không cho lọt qua interceptor.
- **Tài khoản bị khóa (`active: false`) sau khi đã cấp JWT:** `JwtAuthInterceptor` kiểm tra lại trạng thái `active` trong DB mỗi request và từ chối `401` ngay lập tức.
- **Upload file vượt quá 25MB hoặc đuôi thực thi nguy hiểm (`.exe`, `.bat`, `.sh`, `.js`):** Bị chặn `400 INVALID_FILE_TYPE` / `FILE_TOO_LARGE` ngay tại Backend, không ghi xuống ổ đĩa.
- **Phân quyền tầng Server tuyệt đối:** Không tin vào ẩn/hiện nút ở Frontend; mọi API đều kiểm tra lại quyền `LEADER`/`STAFF`, phạm vi dự án, quyền sở hữu task và trạng thái khóa duyệt file ở Backend.
- **PostgreSQL & H2 test profile:** Tương thích 100% cả PostgreSQL khi chạy thực tế lẫn H2 in-memory khi chạy bộ JUnit 5 integration tests (build offline `-o` không cần internet).

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Mọi REST API `/api/**` trả về đúng chuẩn `ApiResponse<T>` (cả thành công lẫn lỗi).
- [ ] JWT chuẩn RFC 7519 (HS256) hoạt động đầy đủ: login, `/me`, hết hạn, sai chữ ký (`401`), kiểm soát RBAC `LEADER`/`STAFF`, phạm vi dự án, quyền sở hữu task và khóa file sau duyệt (`403`).
- [ ] Lưu trữ & tải xem file thật (`POST /api/files/upload`, `GET /api/files/{id}/content`), Workspace Bootstrap và Bulk Import APIs chạy ổn định trên PostgreSQL/JPA.
- [ ] Frontend ReactJS kết nối thật với Backend Java 21 (Đăng nhập JWT, đồng bộ toàn bộ thao tác CRUD/Import/Upload/Xem file/Duyệt khóa), hiển thị trạng thái kết nối rõ ràng và có hướng dẫn chạy 2 lệnh (`backend` + `frontend`) để test dữ liệu thật ngay.
- [ ] Toàn bộ 3 tầng test PASS 100%: Core Domain (`npm test`), Backend Java (`mvnw.cmd -o test` & `package`), Frontend (`npm --prefix frontend test` & `build`).
- [ ] Cập nhật `PLAN-010`, `SPEC-010` và `docs/INDEX.md` sang `done`.
