# Hướng Dẫn Triển Khai Self-Host (Docker Compose + Nginx + Cloudflare Tunnel)

Tài liệu này hướng dẫn đầy đủ từ đầu đến cuối cách chạy hệ thống **Quản lý dự án Yên Bài 04** (PostgreSQL + Spring Boot Backend + Nginx) trên máy chủ Windows bằng **Docker Compose** và mở link ra Internet miễn phí (0đ) bằng **Cloudflare Quick Tunnel**.

Các file cấu hình đi kèm trong dự án:
- `docker-compose.prod.yml` — Khởi chạy `postgres`, `backend`, `nginx`, `cloudflared`
- `.env.prod.example` — Mẫu biến môi trường Production
- `backend/Dockerfile` — Đóng gói Spring Boot Java 21
- `deploy/nginx/default.conf` — Nginx Reverse Proxy `/api/` → `backend:3001`, phục vụ `frontend/dist`, gzip, upload 30MB, security headers
- `deploy/backup-db.ps1` — Script backup PostgreSQL tự động, giữ 14 bản gần nhất

---

## Sơ đồ luồng chạy

```text
Nhân sự / Đối tác (4G, WiFi nhà riêng)
   │
   ▼  https://xxxx.trycloudflare.com  (HTTPS tự động)
[ Cloudflare Quick Tunnel (cloudflared) ]  ← PHẦN 4
   │
   ▼  http://localhost:80
[ Nginx (container: yb04-nginx-prod) ]     ← PHẦN 3 (giao diện React + proxy /api/)
   │
   ├── /      ──► frontend/dist (file tĩnh React)  ← PHẦN 2
   └── /api/  ──► [ Backend Spring Boot :3001 ]    ← PHẦN 3
                        │
                        ▼
                  [ PostgreSQL :5432 nội bộ ]      ← PHẦN 3
```

---

## PHẦN 1 — CHUẨN BỊ CẤU HÌNH & CÔNG CỤ (Chỉ làm 1 lần)

### Bước 1.1 (Thuộc phần: Kiểm tra máy chủ) — Đảm bảo Docker Desktop đang chạy
Mở ứng dụng **Docker Desktop** trên Windows, đợi góc dưới trái báo **Engine running** (màu xanh).

Kiểm tra nhanh trong PowerShell:
```powershell
docker --version
docker compose version
```

### Bước 1.2 (Thuộc phần: Cloudflare Tunnel) — Cài đặt `cloudflared`
Mở PowerShell, chạy lệnh cài công cụ tạo tunnel của Cloudflare:
```powershell
winget install --id Cloudflare.cloudflared --accept-package-agreements --accept-source-agreements
```
*(Sau khi cài xong, **đóng và mở lại cửa sổ PowerShell mới** để nhận lệnh `cloudflared`.)*

Kiểm tra lại:
```powershell
cloudflared --version
```

### Bước 1.3 (Thuộc phần: Bảo mật / Biến môi trường) — Tạo file `.env.prod`
Tạo file cấu hình thật từ file mẫu:
```powershell
cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an
Copy-Item .env.prod.example .env.prod
```
Mở file `.env.prod` bằng VS Code hoặc Notepad và sửa các dòng:
```env
DB_PASSWORD=MatKhauPostgresManh2026!
JWT_SECRET=thay-bang-chuoi-ngau-nhien-dai-it-nhat-64-ky-tu-cua-ban-2026-yb04
ADMIN_PASSWORD=MatKhauAdminManh2026!

# Chưa cần điền dòng này khi dùng Quick Tunnel miễn phí 0đ
CLOUDFLARE_TUNNEL_TOKEN=
```
> **Ghi chú:** File `.env.prod` giữ mật khẩu Database, khóa ký JWT và mật khẩu Admin mặc định (`admin` / `admin@yb04.vn`). Với **Quick Tunnel**, bạn **không cần** tài khoản Cloudflare và **không cần** `CLOUDFLARE_TUNNEL_TOKEN`.

---

## PHẦN 2 — ĐÓNG GÓI GIAO DIỆN FRONTEND (React / Vite)

### Bước 2.1 (Thuộc phần: Frontend) — Build giao diện tĩnh ra `frontend/dist`
Nginx sẽ đọc trực tiếp thư mục `frontend/dist` để trả web thật nhanh cho người dùng (mặc định `apiClient.js` gọi đường dẫn tương đối `/api/...` nên sẽ tự đi qua Nginx, không lo lỗi CORS).

```powershell
cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an\frontend
npm run build
```
Thành công khi thấy dòng `dist/index.html` và `✓ built in ...s`.

---

## PHẦN 3 — KHỞI CHẠY HỆ THỐNG PRODUCTION (Postgres + Backend + Nginx)

### Bước 3.1 (Thuộc phần: Database — Tùy chọn) — Sao lưu dữ liệu cũ từ Postgres Dev
Nếu bạn **đã có dữ liệu test** (tài khoản, dự án, 159 sản phẩm...) trong container `yb04-postgres` cũ và muốn mang sang bản Production, chạy lệnh xuất file chuẩn UTF-8:
```powershell
docker exec yb04-postgres pg_dump -U postgres -d yb04_project_db -F p --clean --if-exists -f /tmp/yb04_migrate.sql
docker cp yb04-postgres:/tmp/yb04_migrate.sql C:\yb04-migrate.sql
```
*(Nếu không cần giữ dữ liệu cũ thì bỏ qua Bước 3.1 và Bước 3.3.)*

### Bước 3.2 (Thuộc phần: Docker Compose — Postgres + Backend + Nginx) — Build & bật 3 container
Chạy lệnh này tại thư mục gốc dự án (**không** thêm `--profile tunnel` vì ta dùng Quick Tunnel ở Phần 4):
```powershell
cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```
> **Lần đầu chạy sẽ hơi lâu (2–5 phút)** vì Docker tải ảnh Java/Maven và đóng gói `backend` từ `backend/Dockerfile`. Các lần sau chỉ vài giây.

Kiểm tra trạng thái 3 container:
```powershell
docker compose -f docker-compose.prod.yml ps
```
Cả 3 phải ở trạng thái **`Up`** (`yb04-postgres-prod` báo **`healthy`**, `yb04-backend-prod` **`Up`**, `yb04-nginx-prod` **`Up`** cổng `0.0.0.0:80->80/tcp`).

### Bước 3.3 (Thuộc phần: Database — Tùy chọn) — Nạp lại dữ liệu cũ vào Postgres Production
Nếu bạn đã làm Bước 3.1, chạy lệnh nạp (sau khi `yb04-postgres-prod` đã `healthy`):
```powershell
docker cp C:\yb04-migrate.sql yb04-postgres-prod:/tmp/yb04_migrate.sql
docker exec yb04-postgres-prod psql -U postgres -d yb04_project_db -f /tmp/yb04_migrate.sql
```

*(Nếu KHÔNG nạp dữ liệu cũ mà chỉ muốn nạp sẵn 159 sản phẩm từ Excel vào DB Production thì chạy:)*
```powershell
docker cp "C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an\backend\src\main\resources\db\seed-products-159.sql" yb04-postgres-prod:/tmp/seed-products-159.sql
docker exec yb04-postgres-prod psql -U postgres -d yb04_project_db -f /tmp/seed-products-159.sql
```

*(Sau khi nạp xong dữ liệu cũ, có thể tắt Postgres dev cũ cho nhẹ RAM:)*
```powershell
cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an\backend
docker compose stop
```

### Bước 3.4 (Thuộc phần: Kiểm tra nội bộ qua Nginx) — Test trên máy trước khi mở ra ngoài
Mở trình duyệt trên chính máy tính của bạn, vào:
```text
http://localhost
```
- Nếu hiện màn hình đăng nhập, đăng nhập vào xem được dữ liệu → **Nginx + Frontend + Backend + PostgreSQL** đã nối thông 100%!
- Nếu có lỗi API hoặc màn hình trắng, xem log ngay:
  ```powershell
  docker compose -f docker-compose.prod.yml logs -f backend nginx
  ```

*(Lưu ý nhỏ: nếu bạn đang bật IIS hoặc app nào chiếm cổng `80`, cần tắt app đó đi rồi chạy lại Bước 3.2.)*

---

## PHẦN 4 — MỞ LINK RA INTERNET 0đ BẰNG CLOUDFLARE QUICK TUNNEL

### Bước 4.1 (Thuộc phần: Cloudflare Quick Tunnel) — Mở đường hầm trỏ thẳng vào Nginx (cổng 80)
Mở **một cửa sổ PowerShell mới** (giữ nguyên cửa sổ này mở trong lúc cho mọi người dùng) và chạy:
```powershell
cloudflared tunnel --url http://localhost:80
```
Đợi 3–5 giây, trên màn hình sẽ hiện khung dạng:
```text
Your quick Tunnel has been created! Visit it at (it may take some time to be reachable):
https://ten-ngau-nhien-abc-xyz.trycloudflare.com
```

### Bước 4.2 (Thuộc phần: Kiểm thử bên ngoài) — Mở bằng mạng khác (4G/5G)
Copy link `https://...trycloudflare.com` đó, mở trên **điện thoại dùng 4G/5G (tắt WiFi văn phòng)** hoặc gửi cho 1 nhân sự ở nhà test:
- Đăng nhập tài khoản.
- Thử tải danh sách dự án / tạo 1 công việc / upload 1 file.
- Mọi thao tác đều đi qua `Cloudflare HTTPS → Nginx :80 → Backend :3001 → PostgreSQL`.

> **Ghi chú về HTTPS & Certbot:** Khi dùng Cloudflare Tunnel (cả Quick Tunnel lẫn Named Tunnel có tên miền riêng), **Cloudflare tự cấp & tự gia hạn HTTPS** ở ngoài và mã hóa đường hầm về máy bạn. Do đó Nginx chỉ cần mở `listen 80` nội bộ và **không cần cài Certbot**.

---

## PHẦN 5 — LƯU Ý VẬN HÀNH & NÂNG CẤP VỀ SAU

| Tình huống | Cách làm |
|---|---|
| **Dừng mở link ra ngoài** | Qua cửa sổ đang chạy `cloudflared`, bấm `Ctrl + C`. Link cũ sẽ hết hiệu lực ngay, dữ liệu & hệ thống nội bộ `http://localhost` vẫn chạy bình thường. |
| **Mở lại link hôm sau** | Chạy lại `cloudflared tunnel --url http://localhost:80` → nhận link `trycloudflare.com` mới. |
| **Cập nhật code mới** | Chạy `cd frontend; npm run build`, sau đó tại thư mục gốc chạy `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`. |
| **Chống máy tự ngủ khi làm server** | *Windows Settings → System → Power & sleep* → chỉnh **When plugged in, PC goes to sleep after: Never**. |
| **Sao lưu Database tự động** | Chạy `deploy/backup-db.ps1` (tự lưu file `.sql` vào `C:\yb04-backups\`, hoặc gắn vào Windows Task Scheduler chạy hằng đêm). |
| **Chuyển sang link cố định (tên miền riêng)** | Mua 1 tên miền, trỏ Nameserver về Cloudflare (Free), tạo **Named Tunnel** trỏ `HTTP → nginx:80`, dán `CLOUDFLARE_TUNNEL_TOKEN` vào `.env.prod` rồi chạy `docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel up -d`. |
