---
id: PLAN-010
spec: "docs/specs/SPEC-010-hoan-thien-backend-jwt-api-response-va-ket-noi-frontend.md"
status: done
updated_at: 2026-12-16
---

# Kế Hoạch Triển Khai: PLAN-010 — Hoàn thiện Backend Java 21 (ApiResponse, JWT, RBAC, Lưu File thật) & Kết nối Frontend

## 1. Tóm tắt phạm vi
- Chuẩn hóa vỏ bọc `ApiResponse<T>` trên toàn bộ REST API Java 21 + Spring Boot 3.5.5.
- Nâng cấp xác thực sang **JWT chuẩn RFC 7519 (HS256)** kèm `JwtAuthInterceptor`, `AuthContextHolder` và phân quyền **RBAC 2 vai trò (`LEADER`/`STAFF`) + Ownership + Khóa file sau duyệt** xuyên suốt tất cả Controller/Service.
- Hoàn thiện các API nghiệp vụ còn thiếu (Workspace Bootstrap, Lưu & Stream File thật, Bulk Import Excel, `hubLocationNote`, Phân vai trò/Thành viên dự án, Chốt Bước 3/Bước 5 + kế thừa file B1–B4, Duyệt/Mở khóa file đính kèm, Reset Seed, Reports chỉ Triển khai cho Single Project).
- Kết nối Frontend ReactJS ↔ Backend Java 21 thông qua `apiClient.js`, Vite proxy `/api` và chế độ Live API (có tự động fallback cho unit test Vitest).

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Chuẩn hóa `ApiResponse<T>`, `ApiResponseAdvice` & `GlobalExceptionHandler`**
  - **Mô tả:** Tạo `ApiResponse<T>` (`success`, `status`, `code`, `message`, `data`, `timestamp`), cài đặt `ApiResponseAdvice` tự động bọc mọi JSON response `/api/**` (bỏ qua binary stream `/api/files/*/content` và đối tượng đã là `ApiResponse`), cập nhật `GlobalExceptionHandler` trả đúng format `ApiResponse` cho `DomainException`, `HttpMessageNotReadableException`, `MaxUploadSizeExceededException` và lỗi hệ thống chung.
  - **File test:** `backend/src/test/java/com/yb04/backend/ApiResponseAndJwtTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/common/ApiResponse.java`, `backend/src/main/java/com/yb04/backend/common/ApiResponseAdvice.java`, `backend/src/main/java/com/yb04/backend/common/GlobalExceptionHandler.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test -Dtest=ApiResponseAndJwtTest`

- [x] **F2 — JWT Chuẩn RFC 7519 (HS256), `JwtAuthInterceptor` & RBAC Guard toàn hệ thống**
  - **Mô tả:** Tạo `JwtTokenProvider` (3 phần `Header.Payload.Signature`, kiểm tra `alg=HS256`, chữ ký constant-time và hạn `exp`), `AuthContextHolder` (`ThreadLocal<UserEntity>`), `JwtAuthInterceptor` (chặn `401` mọi `/api/**` trừ whitelist `/api/auth/login`, `/api/auth/logout`, `/api/auth/demo-accounts`, `/api/health`; hỗ trợ `?token=` cho stream file xem trên trình duyệt). Cập nhật `AuthController` (`POST /api/auth/login` trả `{ accessToken, tokenType, expiresIn, user }`, `GET /api/auth/me`, `POST /api/auth/logout`, `GET /api/auth/demo-accounts`) và `AuthService` (`assertLeader`, `assertTaskOwnerOrLeader`, `assertDocumentModifiable`).
  - **File test:** `backend/src/test/java/com/yb04/backend/ApiResponseAndJwtTest.java`, `backend/src/test/java/com/yb04/backend/AuthRbacIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/module/auth/JwtTokenProvider.java`, `backend/src/main/java/com/yb04/backend/module/auth/AuthContextHolder.java`, `backend/src/main/java/com/yb04/backend/module/auth/JwtAuthInterceptor.java`, `backend/src/main/java/com/yb04/backend/config/WebMvcAuthConfig.java`, `backend/src/main/java/com/yb04/backend/module/auth/AuthService.java`, `backend/src/main/java/com/yb04/backend/module/auth/AuthController.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test -Dtest=ApiResponseAndJwtTest,AuthRbacIntegrationTest`

- [x] **F3 — Lưu trữ & Xem File thật trên Server (`StoredFileEntity` + `FileStorageController`)**
  - **Mô tả:** Tạo bảng `stored_files` (`StoredFileEntity`, `StoredFileRepository`), `FileStorageService` kiểm tra định dạng cấm (`.exe`, `.bat`, `.sh`, `.js`...) và giới hạn 25MB, lưu file vật lý vào `${app.upload.dir:uploads}`, cung cấp `POST /api/files/upload` (hỗ trợ cả `multipart/form-data` lẫn JSON base64) và `GET /api/files/{id}/content` trả đúng `Content-Type` để Frontend xem trực tiếp PDF, Ảnh, Word `.docx`, Excel `.xlsx`.
  - **File test:** `backend/src/test/java/com/yb04/backend/FileStorageAndWorkspaceIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/entity/StoredFileEntity.java`, `backend/src/main/java/com/yb04/backend/repository/StoredFileRepository.java`, `backend/src/main/java/com/yb04/backend/module/files/FileStorageService.java`, `backend/src/main/java/com/yb04/backend/module/files/FileStorageController.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test -Dtest=FileStorageAndWorkspaceIntegrationTest`

- [x] **F4 — Hoàn thiện API Nghiệp vụ, Workspace Bootstrap, Bulk Import & RBAC trên tất cả Controller**
  - **Mô tả:**
    - Tạo `WorkspaceController` (`GET /api/health`, `GET /api/workspace/bootstrap`, `POST /api/admin/reset-seed`, `PATCH /api/attachments/approval`, `DELETE /api/attachments`).
    - Mở rộng `UsersController` (`PATCH /api/users/{id}/role`, `POST /api/users/bulk`), `ProjectsController` (`PATCH /api/projects/{id}/members` + tự link `bidPackage.linkedProjectId` & khởi tạo Bước 5 khi tạo dự án từ gói thầu), `PartnersController` (`POST /api/partners/bulk`), `LocationsController` (`POST /api/locations/bulk`).
    - Mở rộng `ProcurementBatchEntity` (thêm `hubLocationNote`), `FulfillmentController`/`FulfillmentService` (`POST .../procurements/bulk`, `deliveries/bulk`, `constructions/bulk`, `POST .../acceptance/complete`, kế thừa đủ file B1–B4 Đấu thầu vào Bước 5, kiểm tra RBAC + task ownership + khóa file sau duyệt).
    - Mở rộng `BiddingController`/`BiddingService` (`POST .../step3/finalize`, `DELETE .../step3/documents/{docId}/files/{fileId}`, lọc gói thầu theo quyền `STAFF` và kiểm tra RBAC).
    - Cập nhật `ReportsService` tách bỏ Đấu thầu khỏi Tổng quan Dự án đơn lẻ và chặn `STAFF` gọi `GET /api/reports/portfolio`.
    - Cập nhật các JUnit 5 integration tests cũ dùng JWT Header và xác nhận toàn bộ `ApiResponse.data`.
  - **File test:** Toàn bộ các file `*IntegrationTest.java` trong `backend/src/test/java/com/yb04/backend/`
  - **File code:** Các Controller/Service/Entity liên quan trong `backend/src/main/java/com/yb04/backend/`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test; backend\mvnw.cmd -f backend\pom.xml -o package -DskipTests`

- [x] **F5 — Frontend API Client (`apiClient.js`), Vite Proxy & Kết nối Live Backend (`App.jsx`, `dataStore.js`, `fileStorage.js`)**
  - **Mô tả:**
    - Cấu hình `frontend/vite.config.js` proxy `/api` → `http://localhost:3001`.
    - Tạo `frontend/src/services/apiClient.js` quản lý JWT (`yb04_jwt_token_v1`), tự gắn `Authorization: Bearer <jwt>`, tự unwrap `ApiResponse<T>` và tự đăng xuất khi gặp `401`.
    - Tạo `frontend/src/services/backendAdapter.js` đồng bộ 2 chiều toàn bộ thao tác Frontend (Login/Demo accounts, Bootstrap dữ liệu từ PostgreSQL, Tạo/Sửa/Import Excel, Upload/Xem file thật qua `/api/files/upload` & `/api/files/{id}/content`, Duyệt/Mở khóa/Xóa file, Phân quyền Nhân sự & Dự án) với Backend Java 21; tự động fallback chế độ local trong Vitest hoặc khi Backend chưa chạy.
    - Hiển thị badge trạng thái kết nối trên `Topbar.jsx` và `LoginPage.jsx` (`Backend Live · PostgreSQL` hoặc `Chế độ Offline mẫu`).
  - **File test:** `frontend/src/services/apiClient.test.js`, toàn bộ bộ test Frontend (`11+` files)
  - **File code:** `frontend/vite.config.js`, `frontend/src/services/apiClient.js`, `frontend/src/services/backendAdapter.js`, `frontend/src/utils/fileStorage.js`, `frontend/src/App.jsx`, `frontend/src/components/Layout/Topbar.jsx`, `frontend/src/pages/LoginPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test; npm --prefix frontend run build`

- [x] **F6 — Kiểm thử End-to-End 3 Tầng, Tài liệu Chạy Thực Tế & Cập nhật `PLAN-010`/`INDEX.md`**
  - **Mô tả:** Chạy toàn bộ test Core Domain (`npm test`), Backend Java 21 (`mvnw.cmd -o test` & `package`), Frontend (`npm --prefix frontend test` & `build`); cập nhật trạng thái `done` vào `PLAN-010`, `SPEC-010` và `docs/INDEX.md`; cung cấp hướng dẫn chạy Backend (PostgreSQL) + Frontend để người dùng test dữ liệu thật ngay.
  - **File test:** Tất cả test trên 3 tầng
  - **File code:** `docs/plans/PLAN-010-hoan-thien-backend-jwt-api-response-va-ket-noi-frontend.md`, `docs/specs/SPEC-010-hoan-thien-backend-jwt-api-response-va-ket-noi-frontend.md`, `docs/INDEX.md`
  - **Lệnh kiểm chứng:** `npm test; npm --prefix frontend test; npm --prefix frontend run build; backend\mvnw.cmd -f backend\pom.xml -o test`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-16 | Khởi tạo `PLAN-010` từ `SPEC-010` (đã duyệt) | Chưa chạy |
| 2026-12-16 | Hoàn thành F1–F6: `ApiResponse<T>`, JWT HS256 (RFC 7519), RBAC toàn API, File Upload/Stream thật, Workspace Bootstrap & Bulk Import, kết nối Frontend ↔ Backend | Core `69/69` PASS · Backend JUnit `11/11` PASS + Fat JAR OK · Frontend `12/12` files (`27/27` tests) PASS + Vite build OK |
