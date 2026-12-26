# Hướng dẫn build & chạy trên máy cá nhân (WSL2 Ubuntu 24.04 + Docker Engine gốc)

Tài liệu hoàn chỉnh để dựng mới **VN Tech — Quản lý dự án Yên Bài 04** trên máy cá nhân Windows 10 Pro bằng **Docker Engine Linux gốc** bên trong **Ubuntu 24.04 (WSL2)** (không dùng Docker Desktop for Windows để nhẹ RAM và tránh lỗi vặt).

> **Trường hợp áp dụng:** Dựng mới hoàn toàn trên máy cá nhân, **không cần giữ dữ liệu cũ** từ máy chủ cũ.

---

## Tổng quan cổng & container

| Môi trường | Nhánh Git | Thư mục trên Ubuntu | Web Local | PostgreSQL (Windows/DBeaver) |
| --- | --- | --- | --- | --- |
| **Prod** | `main` | `/opt/vntech/prod` | `http://localhost` (80) | `127.0.0.1:5433` |
| **Dev** | `dev` | `/opt/vntech/dev` | `http://localhost:8080` | `127.0.0.1:5434` |

Domain qua Cloudflare Tunnel (`yb04-cloudflared`):
- Prod: `https://vntech.ap.vn`
- Dev: `https://dev.vntech.ap.vn`

---

## Bước 1: Dọn máy chủ cũ qua SSH (tránh xung đột)

> **Không cần UltraViewer** — làm trực tiếp qua SSH.

### 1.1. Tắt GitHub Self-Hosted Runner cũ
- **Nếu máy chủ cũ chạy Linux (Ubuntu):**
  ```bash
  # Tìm nhanh nếu không nhớ thư mục cài runner:
  # find / -maxdepth 3 -name "svc.sh" 2>/dev/null
  cd ~/actions-runner
  sudo ./svc.sh stop
  sudo ./svc.sh uninstall
  ```
- **Nếu máy chủ cũ chạy Windows Server (PowerShell qua SSH):**
  ```powershell
  Get-Service actions.runner.* | Stop-Service
  sc.exe delete (Get-Service actions.runner.*).Name
  ```
- Trên trình duyệt: vào **GitHub repo → Settings → Actions → Runners** → chọn Runner cũ → **Remove**.

### 1.2. Tắt container cũ (tránh trùng Tunnel & Telegram Bot Token)
```bash
docker stop yb04-cloudflared yb04-backend-prod yb04-backend-dev
```
*(Nếu bỏ hẳn máy chủ cũ thì dừng toàn bộ: `docker stop $(docker ps -q)`.)*

---

## Bước 2: Cài Ubuntu 24.04 trên WSL2 (~3 phút)

1. Thoát hẳn **Docker Desktop** (nếu không dùng nữa thì gỡ luôn cho nhẹ máy).
2. Mở **PowerShell (Run as Administrator)** trên máy cá nhân, chạy:
   ```powershell
   wsl --install -d Ubuntu-24.04
   ```
   Chờ cài xong, tạo `username` và `password` Linux (VD: `vntech`).
3. Trong cửa sổ Ubuntu vừa mở, bật `systemd` để Docker tự chạy nền:
   ```bash
   sudo tee /etc/wsl.conf > /dev/null <<'EOF'
   [boot]
   systemd=true
   EOF
   ```
4. Quay lại PowerShell khởi động lại WSL:
   ```powershell
   wsl --shutdown
   wsl -d Ubuntu-24.04
   ```

---

## Bước 3: Cài Docker Engine gốc, Git & Node.js 22 trong Ubuntu (~3 phút)

Chạy trong cửa sổ Ubuntu:

```bash
sudo apt-get update && sudo apt-get install -y curl git ca-certificates

# Cài Docker Engine + Docker Compose Linux gốc
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

# Cài Node.js 22 LTS để build Frontend
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs

# Kiểm tra phiên bản
docker --version && docker compose version && node -v
```

---

## Bước 4: Kéo code & cấu hình `.env` (~2 phút)

Chạy trong Ubuntu:

```bash
sudo mkdir -p /opt/vntech && sudo chown -R $USER:$USER /opt/vntech
git clone -b main https://github.com/phuongdanban19303/vn_tech_quan_ly_du_an.git /opt/vntech/prod
git clone -b dev  https://github.com/phuongdanban19303/vn_tech_quan_ly_du_an.git /opt/vntech/dev
```

Copy file cấu hình từ máy Windows vào Ubuntu (ổ `C:` nằm ở `/mnt/c/...`):

```bash
cp /mnt/c/Users/VIET-NAM/Documents/vn_tech_quan_ly_du_an/.env.prod /opt/vntech/prod/.env.prod
cp /opt/vntech/dev/.env.dev.example /opt/vntech/dev/.env.dev
```

> Kiểm tra/chỉnh sửa nếu cần (đặc biệt `DB_PASSWORD`, `JWT_SECRET`, `CLOUDFLARE_TUNNEL_TOKEN`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_SERVER_ALERT_CHAT_ID`):
> ```bash
> nano /opt/vntech/prod/.env.prod
> nano /opt/vntech/dev/.env.dev
> ```
> Lưu ý: **không dùng chung 1 `TELEGRAM_BOT_TOKEN` đang polling** giữa Prod và Dev cùng lúc để tránh lỗi Telegram `409 Conflict`.

---

## Bước 5: Build Frontend & chạy cả 2 stack (~5 phút)

### 5.1. Bật môi trường Prod (cổng 80 + Cloudflare Tunnel)
```bash
cd /opt/vntech/prod/frontend && npm ci && npm run build
cd /opt/vntech/prod
docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel up -d --build
```

### 5.2. Bật môi trường Dev (cổng 8080)
```bash
cd /opt/vntech/dev/frontend && npm ci && npm run build
cd /opt/vntech/dev
docker compose -f docker-compose.dev.yml --env-file .env.dev -p vntech-dev up -d --build
```

### 5.3. Kiểm tra hoạt động
```bash
docker ps
```
Phải thấy các container ở trạng thái `Up`:
- Prod: `yb04-postgres-prod`, `yb04-backend-prod`, `yb04-ai-bot-prod`, `yb04-nginx-prod`, `yb04-cloudflared`
- Dev: `yb04-postgres-dev`, `yb04-backend-dev`, `yb04-ai-bot-dev`, `yb04-nginx-dev`

Mở trình duyệt kiểm tra:
- Prod local: `http://localhost`
- Dev local: `http://localhost:8080`
- Online: `https://vntech.ap.vn` / `https://dev.vntech.ap.vn`

---

## Bước 6: Nối GitHub Self-Hosted Runner mới (để push `dev`/`main` tự deploy)

1. Vào **GitHub repo → Settings → Actions → Runners → New self-hosted runner → Linux (x64)**.
2. Copy cụm lệnh GitHub hiển thị và chạy trong Ubuntu (`mkdir actions-runner && cd actions-runner ...`).
3. Cài chạy nền như service:
   ```bash
   sudo ./svc.sh install
   sudo ./svc.sh start
   ```
4. Vào lại **GitHub → Settings → Actions → Runners** kiểm tra trạng thái đã hiện **Idle (xanh)**.

---

## Bước 7: Tự động bật Docker khi khởi động Windows (khuyến nghị)

Mặc định WSL2 chỉ chạy sau khi mở cửa sổ Ubuntu. Để tự chạy ngầm mỗi khi bật máy:

1. Mở **Task Scheduler** trên Windows → **Create Task...**
2. Tab **General**: đặt tên `Start WSL2 Docker` → tick **Run whether user is logged on or not** (hoặc **Run only when user is logged on** nếu không muốn nhập mật khẩu Windows).
3. Tab **Triggers**: **New...** → **At log on**.
4. Tab **Actions**: **New...**:
   - Program/script: `wsl.exe`
   - Add arguments: `-d Ubuntu-24.04 -u root service docker start`
5. Nhấn **OK** để lưu.

---

## Lệnh vận hành & xử lý lỗi nhanh

```bash
# Xem log trực tiếp
docker logs -f --tail 100 yb04-backend-prod
docker logs -f --tail 100 yb04-backend-dev
docker logs -f --tail 100 yb04-cloudflared

# Cập nhật & build lại thủ công (khi không dùng CI/CD)
cd /opt/vntech/prod && git pull origin main
cd /opt/vntech/prod/frontend && npm ci && npm run build
cd /opt/vntech/prod && docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel up -d --build

# Restart nhanh 1 service
docker restart yb04-backend-prod

# Xóa toàn bộ dữ liệu Prod & dựng lại sạch (cẩn thận!)
# cd /opt/vntech/prod && docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel down -v
```

### Checklist sau khi dựng xong
- [ ] Đã tắt Runner & `yb04-cloudflared` + `yb04-backend-*` trên máy chủ cũ.
- [ ] `http://localhost` (Prod) và `http://localhost:8080` (Dev) vào được bình thường.
- [ ] `https://vntech.ap.vn` và `https://dev.vntech.ap.vn` truy cập ổn định.
- [ ] Tài khoản `@phuongpd1999` đã nhắn `/start` cho bot Telegram ít nhất 1 lần để nhận cảnh báo server hoạt động/dừng.
- [ ] (Tùy chọn) Runner mới trên GitHub hiện **Idle** xanh.

---

## Bước 8: Backup tự động (11:00 & 17:00 hàng ngày, giữ 20 ngày) & Khôi phục

### Luồng backup đã cấu hình
- **Lịch chạy:** **11:00 trưa** và **17:00 chiều** hàng ngày qua `cron` trong Ubuntu (`0 11,17 * * *`).
- **Dữ liệu lưu ra `D:\yb04-backups\`** (nằm ngoài file `ext4.vhdx` của WSL):
  1. `D:\yb04-backups\db\yb04_db_YYYY-MM-DD_HHmm.sql.gz`: bản dump nén toàn bộ Database Prod (`yb04_project_db`), **tự động xóa bản cũ hơn 20 ngày**.
  2. `D:\yb04-backups\uploads-mirror\`: đồng bộ tăng dần thư mục `/app/uploads` (chỉ copy file mới/sửa, **không xóa file cũ** nếu trên web bị xóa nhầm — chỉ tốn 1 lần dung lượng).
  3. `D:\yb04-backups\backup.log`: log gọn 1 dòng/lần chạy (tự cắt giữ 200 dòng cuối).

### Khôi phục khi nhân sự lỡ xóa nhầm dự án (không mất dữ liệu mới)
1. Nạp bản backup trước lúc xóa vào **Database tạm `yb04_restore_temp`**:
   ```bash
   /opt/vntech/prod/deploy/restore-prod.sh /mnt/d/yb04-backups/db/yb04_db_YYYY-MM-DD_HHmm.sql.gz temp
   ```
2. Mở app Database (`127.0.0.1:5433` → DB `yb04_restore_temp`) để xem/lấy lại dữ liệu dự án bị xóa (và lấy lại file đính kèm trong `D:\yb04-backups\uploads-mirror\` nếu cần).
3. Xong việc thì xóa DB tạm:
   ```bash
   docker exec yb04-postgres-prod psql -U postgres -d postgres -c 'DROP DATABASE IF EXISTS "yb04_restore_temp";'
   ```
