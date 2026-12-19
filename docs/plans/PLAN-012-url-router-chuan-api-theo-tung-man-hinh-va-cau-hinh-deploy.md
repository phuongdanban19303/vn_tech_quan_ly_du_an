---
id: PLAN-012
spec: "docs/specs/SPEC-012-url-router-chuan-api-theo-tung-man-hinh-va-cau-hinh-deploy.md"
status: done
updated_at: 2026-12-17
---

# Kế Hoạch Triển Khai: PLAN-012 — URL Router Chuẩn SPA, Gọi REST API Theo Từng Màn Hình & Cấu hình Deploy

## 1. Tóm tắt phạm vi
- Xây dựng bộ định tuyến URL chuẩn SPA (`History API`) hỗ trợ toàn bộ đường dẫn `/login`, `/portfolio`, `/bidding`, `/projects/:projectId/{dashboard,fulfillment,allocations,locations}`, `/partners`, `/users`.
- Bỏ hoàn toàn khởi tạo `seedData.json` ở runtime thật và chuyển sang gọi đúng REST API theo từng màn hình mỗi khi chuyển route/dự án.
- Bổ sung `frontend/nginx.conf` chuẩn triển khai server thực tế (SPA fallback + `/api/` proxy).

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Xây dựng SPA URL Router (`router.js`) & Unit Test TDD**
  - **Mô tả:** Tạo `frontend/src/utils/router.js` (`parseRoute`, `buildRoutePath`, `navigateTo`, chuẩn hóa trailing slash, xử lý route lạ/rỗng) và viết test `frontend/src/utils/router.test.js`.
  - **File test:** `frontend/src/utils/router.test.js`
  - **File code:** `frontend/src/utils/router.js`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/utils/router.test.js`

- [x] **F2 — Thêm REST API `GET` theo từng màn hình (`backendAdapter.js`) & Bỏ khởi tạo `seedData` (`dataStore.js`)**
  - **Mô tả:**
    - Bổ sung `fetchUsers`, `fetchPartners`, `fetchProducts`, `fetchProjects`, `fetchLocations`, `fetchAllocations`, `fetchBidPackages`, `fetchProcurements`, `fetchDeliveries`, `fetchConstructions`, `fetchAcceptance` vào `backendAdapter.js`.
    - Nâng cấp `createDataStore({ empty = false })` với state rỗng hoàn toàn khi `empty === true` và hàm `mergeSlice(partialState)` để cập nhật từng màn hình khi API trả về.
  - **File test:** `frontend/src/services/apiClient.test.js`, `frontend/src/services/dataStore.test.js`
  - **File code:** `frontend/src/services/backendAdapter.js`, `frontend/src/services/dataStore.js`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/services/`

- [x] **F3 — Tích hợp URL Router & Per-Route API Fetching vào `App.jsx` + Tạo `frontend/nginx.conf`**
  - **Mô tả:**
    - Kết nối `router.js` vào `App.jsx` (đọc URL hiện tại khi load, cập nhật URL khi đổi tab/dự án, lắng nghe `popstate` Back/Forward, redirect `/login` khi chưa đăng nhập, chặn `STAFF` truy cập route của `LEADER`).
    - Khi ở chế độ Backend Live, gọi đúng REST API của màn hình hiện tại mỗi khi đổi route/dự án hoặc sau mutation (thay vì chỉ đọc từ RAM).
    - Tạo `frontend/nginx.conf` chuẩn production (`try_files $uri $uri/ /index.html;` + `location /api/` reverse proxy + `client_max_body_size 26M;`).
  - **File test:** Toàn bộ bộ test Frontend (`13` files)
  - **File code:** `frontend/src/App.jsx`, `frontend/nginx.conf`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test; npm --prefix frontend run build`

- [x] **F4 — Kiểm chứng toàn bộ 3 tầng & Cập nhật `PLAN-012`/`SPEC-012`/`INDEX.md`**
  - **Mô tả:** Chạy `npm test`, `backend\mvnw.cmd -f backend\pom.xml -o test`, `npm --prefix frontend test` và `npm --prefix frontend run build`; cập nhật trạng thái `done` vào `PLAN-012`, `SPEC-012` và `docs/INDEX.md`.
  - **File test:** Toàn bộ test 3 tầng
  - **File code:** `docs/plans/PLAN-012-url-router-chuan-api-theo-tung-man-hinh-va-cau-hinh-deploy.md`, `docs/specs/SPEC-012-url-router-chuan-api-theo-tung-man-hinh-va-cau-hinh-deploy.md`, `docs/INDEX.md`
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o test; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-17 | Khởi tạo `PLAN-012` từ `SPEC-012` (`status: draft`) | Chưa chạy |
| 2026-12-17 | Hoàn thành F1–F4: SPA URL Router (`router.js`), gọi REST API riêng từng màn hình, bỏ khởi tạo `seedData` ở runtime thật & thêm `frontend/nginx.conf` | Core `69/69` PASS · Backend JUnit `12/12` PASS · Frontend `13/13` files (`31/31` tests) PASS + Vite build OK |
