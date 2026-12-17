---
id: SPEC-012
title: "URL Router Chuẩn SPA, Gọi REST API Theo Từng Màn Hình, Bỏ Khởi tạo Seed ở Frontend & Cấu hình Nginx Deploy"
status: done
updated_at: 2026-12-17
---

# Đặc Tả Kỹ Thuật: SPEC-012 — URL Router Chuẩn SPA, Gọi REST API Theo Từng Màn Hình & Cấu hình Deploy

## 1. Mục tiêu
- Thay thế cơ chế chuyển tab bằng state nội bộ (`/` duy nhất) sang **URL Router chuẩn SPA** (HTML5 History API: `pushState`, `replaceState`, `popstate`) để hỗ trợ đầy đủ đường dẫn sạch, chia sẻ link trực tiếp (deep-link), F5 giữ nguyên trang/dự án, nút Back/Forward của trình duyệt và điều hướng phân quyền theo vai trò.
- Chuyển Frontend từ gọi 1 API gom tổng sang **gọi đúng REST API theo từng màn hình** mỗi khi điều hướng hoặc sau thao tác ghi/sửa/xóa, đảm bảo luôn hiển thị dữ liệu mới nhất từ PostgreSQL và minh bạch trên DevTools Network.
- Loại bỏ hoàn toàn việc nạp `seedData.json` khi khởi tạo state ở runtime thật (`createDataStore({ empty: true })`), đảm bảo 100% dữ liệu hiển thị đến từ PostgreSQL.
- Bổ sung file cấu hình máy chủ `frontend/nginx.conf` (SPA fallback + reverse proxy `/api/` + giới hạn upload 26MB) sẵn sàng triển khai thực tế.

---

## 2. Danh sách chức năng chính (`F1` – `F4`)

- **`F1` — Bộ định tuyến URL chuẩn SPA (`frontend/src/utils/router.js`):**
  - Bảng tuyến đường (Routes) chuẩn hóa:
    - `/login` — Màn hình đăng nhập JWT
    - `/portfolio` — Báo cáo tổng Các dự án (chỉ `LEADER`; nếu `STAFF` truy cập tự redirect về `/projects/:projectId/dashboard` hoặc `/bidding`)
    - `/bidding` — Quy trình Đấu thầu & Nhận Dự án (4 Bước)
    - `/projects/:projectId/dashboard` — Tổng quan Dự án
    - `/projects/:projectId/fulfillment` — Quy trình Cấp hàng & Thi công (5 Bước)
    - `/projects/:projectId/allocations` — Bảng kê Hàng hóa Dự án
    - `/projects/:projectId/locations` — Cây Địa điểm Triển khai
    - `/partners` — Danh mục Nhà thầu / NCC / Thợ (chỉ `LEADER`)
    - `/users` — Danh mục Nhân sự & Phân quyền (chỉ `LEADER`)
    - `/` hoặc đường dẫn không hợp lệ → tự động redirect về `/login` (nếu chưa đăng nhập) hoặc `/projects/:firstProjectId/dashboard` (hoặc `/bidding` nếu chưa có dự án nào).
  - Cung cấp các hàm thuần dễ kiểm thử: `parseRoute(pathname)`, `buildRoutePath({ tab, projectId })`, `navigateTo(path, { replace })`.
  - Lắng nghe sự kiện `popstate` để nút Back/Forward trình duyệt đồng bộ tức thì với màn hình.

- **`F2` — Gọi REST API riêng theo từng màn hình & Bỏ khởi tạo `seedData` ở runtime:**
  - Cập nhật `createDataStore({ empty = false })`: khi `empty === true` (runtime thật), state ban đầu là hoàn toàn rỗng (`users: []`, `projects: []`, `bidPackages: []`, ...), **không đọc `seedData.json` hay `localStorage` state mirror**.
  - Thêm các hàm `GET` riêng lẻ trong `backendAdapter.js`:
    - `fetchUsers()`, `fetchPartners()`, `fetchProducts()`, `fetchProjects()`, `fetchLocations(projectId)`, `fetchAllocations(projectId)`, `fetchBidPackages()`, `fetchProcurements(projectId)`, `fetchDeliveries(projectId)`, `fetchConstructions(projectId)`, `fetchAcceptance(projectId)`.
  - Thêm `store.mergeSlice(partialState)` để nạp từng phần dữ liệu trả về từ API của màn hình đang mở.
  - Khi người dùng chuyển sang từng route (hoặc vừa đổi dự án):
    - Khởi động phiên (sau login/check JWT): gọi `GET /api/projects` + `GET /api/users` (phục vụ Sidebar & Topbar).
    - `/portfolio`: gọi `GET /api/reports/portfolio?period=...&status=...`.
    - `/bidding`: gọi `GET /api/bid-packages` + `GET /api/users`.
    - `/projects/:id/dashboard`: gọi `GET /api/projects/:id/overview-report`, `GET /api/locations?projectId=:id`, `GET /api/projects/:id/allocations`, `GET /api/projects/:id/procurements` (riêng `overview-report` giữ chu kỳ làm mới nhẹ 10s/lần khi ở tab Tổng quan).
    - `/projects/:id/fulfillment`: gọi song song `GET /api/projects/:id/procurements`, `/deliveries`, `/constructions`, `/acceptance`, `/allocations`, `/locations?projectId=:id`, `/partners`, `/products`.
    - `/projects/:id/allocations`: gọi song song `GET /api/projects/:id/allocations`, `/products`, `/locations?projectId=:id`, `/deliveries`.
    - `/projects/:id/locations`: gọi song song `GET /api/locations?projectId=:id`, `/allocations`, `/products`, `/deliveries`, `/constructions`.
    - `/partners`: gọi `GET /api/partners`.
    - `/users`: gọi `GET /api/users` + `GET /api/projects`.
  - Sau mỗi thao tác ghi/sửa/xóa/import trên một màn hình, gọi lại đúng loader của màn hình hiện tại (thay vì gọi lại toàn bộ workspace nếu không cần thiết).

- **`F3` — Cấu hình Deploy Máy chủ (`frontend/nginx.conf` & `vite.config.js`):**
  - Tạo [nginx.conf](file:///c:/Users/Asus/Documents/Quan_ly_du_an/frontend/nginx.conf) chuẩn production:
    - `location / { try_files $uri $uri/ /index.html; }` để F5 ở mọi route (`/projects/proj-1/fulfillment`, `/bidding`...) luôn trả về `index.html` thay vì `404`.
    - `location /api/ { proxy_pass http://backend:3001; ... }` kèm `client_max_body_size 26M;` khớp với giới hạn upload 25MB của Spring Boot.

- **`F4` — Kiểm thử Toàn diện:**
  - Viết unit test `frontend/src/utils/router.test.js` kiểm chứng `parseRoute`, `buildRoutePath`, đường dẫn có ký tự đặc biệt, route không tồn tại, và phân quyền redirect.
  - Đảm bảo toàn bộ 3 tầng test (`npm test`, `backend\mvnw.cmd -f backend\pom.xml -o test`, `npm --prefix frontend test` & `build`) PASS 100%.

---

## 3. Hợp đồng Input / Output & Ràng buộc (Edge Cases)
- **Input:** `pathname` (string, có thể `null`, `""`, có trailing slash `/bidding/`, hoặc đường dẫn lạ `/abc/xyz`).
- **Output:** `{ tab: string, projectId: string }` hợp lệ.
- **Edge cases:**
  - Chưa đăng nhập truy cập trực tiếp `/projects/proj-1/fulfillment` → chuyển sang `/login` và sau khi đăng nhập thành công quay lại đúng trang đó (hoặc trang mặc định hợp lệ theo quyền).
  - `STAFF` gõ trực tiếp `/portfolio`, `/partners`, `/users` trên thanh địa chỉ → tự redirect sang `/projects/:firstProjectId/dashboard` (hoặc `/bidding`).
  - DB sạch chưa có dự án nào (`projects = []`) → URL chuyển về `/projects/new/dashboard` hoặc `/bidding` (không lỗi crash khi `projectId` rỗng).
  - Trong Vitest (`isTestEnv = true`), giữ URL mặc định an toàn và `createDataStore({ empty: false })` để các test UI cũ không bị ảnh hưởng.

---

## 4. Tiêu chí hoàn thành (DoD)
- [ ] `frontend/src/utils/router.js` + `router.test.js` PASS 100%, hỗ trợ đầy đủ 8 route chuẩn + Back/Forward + F5 giữ đúng trang.
- [ ] Chuyển sang bất kỳ màn hình nào đều thấy đúng REST API tương ứng được gọi trong DevTools Network; runtime thật không khởi tạo từ `seedData.json`.
- [ ] Có file `frontend/nginx.conf` chuẩn SPA fallback + `/api/` reverse proxy.
- [ ] Toàn bộ test Core Domain, Backend Java 21 và Frontend Vitest + Vite build PASS 100%; cập nhật `done` vào `PLAN-012`, `SPEC-012` và `docs/INDEX.md`.
