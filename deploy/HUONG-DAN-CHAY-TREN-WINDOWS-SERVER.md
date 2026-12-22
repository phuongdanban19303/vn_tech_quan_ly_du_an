# Hướng Dẫn Chi Tiết Cài Đặt & Chuyển Hệ Thống Lên Máy Chủ Windows Server

> **Giải đáp nhanh: Trên máy Windows Server CÓ CẦN cài Antigravity (hoặc VS Code) để kéo code không?**
> **KHÔNG CẦN.** Máy chủ chỉ dùng để chạy web 24/7, không dùng để ngồi gõ code:
> - **Máy cá nhân cũ của bạn (Developer):** Giữ **Antigravity / VS Code / DBeaver** để code, sửa lỗi, push code lên GitHub.
> - **Máy chủ Windows Server mới (Server):** Cài **Hyper-V + Máy ảo Ubuntu + GitHub Runner** — hễ bạn push code lên nhánh `dev` hay `main` từ máy cá nhân, máy chủ tự động kéo code và cập nhật web!

---

## Phần 1: Tổng Quan Những Gì Cần Cài Trên 3 Nơi

| Thiết bị | Vai trò | Cần cài những gì? |
| :--- | :--- | :--- |
| **1. Máy Windows Server (Mẹ)** | Chạy 24/7, chứa máy ảo & file backup | • Bật **Hyper-V** *(có sẵn trong Windows Server, miễn phí)*<br>• File cài **Ubuntu Server 24.04 LTS** (`.iso`)<br>• *(Không cần cài Docker Desktop, Java, Node hay Antigravity trên phần Windows này)* |
| **2. Máy ảo Ubuntu (bên trong Hyper-V)** | Chạy thật toàn bộ Web + DB + Tunnel | • **OpenSSH Server** *(tick chọn ngay lúc cài Ubuntu)*<br>• **Docker Engine + Docker Compose** *(bản Linux gốc, 0% lỗi WSL)*<br>• **Git** & **Node.js 22**<br>• **GitHub Self-Hosted Runner** *(tự kéo code khi push `dev`/`main`)* |
| **3. Máy cá nhân cũ của bạn** | Máy lập trình (Developer) | • **Antigravity / VS Code / Git** *(đã có sẵn)*<br>• **DBeaver** *(nếu muốn kết nối xem DB từ xa qua SSH)*<br>• *(Sau khi chuyển xong thì tắt Docker trên máy cá nhân để giải phóng RAM)* |

---

## Phần 2: Tải & Bật Hyper-V Trên Máy Chủ Windows Server

### Bước 2.1: Tải file ISO Ubuntu Server trên máy chủ Windows Server
1. Mở trình duyệt trên Windows Server, vào: [https://ubuntu.com/download/server](https://ubuntu.com/download/server)
2. Bấm tải **Ubuntu Server 24.04 LTS** (file khoảng ~2.5 GB, lưu vào `D:\ISO\ubuntu-24.04-live-server-amd64.iso`).

### Bước 2.2: Bật tính năng Hyper-V
1. Mở **Server Manager** *(thường tự bật sẵn, hoặc tìm ở Start Menu)*.
2. Bấm **Manage** (góc trên phải) → **Add Roles and Features**.
3. Bấm **Next** 3 lần tới mục **Server Roles** → tick chọn **Hyper-V**.
4. Khi hiện popup hỏi *Add features that are required for Hyper-V?* → bấm **Add Features** → bấm **Next** liên tục đến **Install**.
5. Cài xong bấm **Restart now** để khởi động lại Windows Server.

### Bước 2.3: Tạo công tắc mạng (External Switch) cho máy ảo ra Internet
1. Mở Start Menu → gõ **Hyper-V Manager** → mở lên.
2. Ở cột bên phải (**Actions**), bấm **Virtual Switch Manager...**.
3. Chọn **New virtual network switch** → chọn **External** → bấm **Create Virtual Switch**.
4. Đặt tên: `LAN-External`.
5. Ở mục **External network**, chọn đúng card mạng đang cắm dây LAN (hoặc Wi-Fi) có Internet của máy chủ → bấm **OK** (nếu cảnh báo mất mạng 1–2 giây, bấm **Yes**).

---

## Phần 3: Tạo & Cài Đặt Máy Ảo Ubuntu Server (Trong Hyper-V)

### Bước 3.1: Tạo máy ảo mới
1. Trong **Hyper-V Manager**, cột bên phải bấm **New → Virtual Machine...** → **Next**.
2. **Name:** `VNTech-Ubuntu-Server`. Tick chọn **Store the virtual machine in a different location** → trỏ về ổ **`D:\HyperV-VMs`** (để tách khỏi ổ `C:` chứa Windows). Bấm **Next**.
3. **Specify Generation:** chọn **Generation 2** → **Next**.
4. **Assign Memory:** điền **`6144`** (tức 6 GB RAM; nếu máy chủ RAM ≥ 24 GB thì điền `8192` = 8 GB). **Bỏ tick** *Use Dynamic Memory* (để cố định RAM chạy ổn định). Bấm **Next**.
5. **Configure Networking:** Connection chọn **`LAN-External`** → **Next**.
6. **Connect Virtual Hard Disk:** đặt Size = **`100`** GB → **Next**.
7. **Installation Options:** chọn **Install an operating system from a bootable image file** → **Browse** chọn file `D:\ISO\ubuntu-24.04-live-server-amd64.iso` → **Next** → **Finish**.

### Bước 3.2: Tắt Secure Boot & Bật tự khởi động (rất quan trọng)
Trước khi bấm Start máy ảo, chuột phải vào **`VNTech-Ubuntu-Server`** → **Settings...**:
1. Mục **Security** (cột trái): ở *Template*, đổi từ *Microsoft Windows* sang **`Microsoft UEFI Certificate Authority`** (hoặc bỏ tick *Enable Secure Boot* nếu báo lỗi boot).
2. Mục **Automatic Start Action** (dưới cùng cột trái): chọn **`Always start this virtual machine automatically`** *(để nếu mất điện, Windows Server bật lên thì Ubuntu tự khởi động theo)*.
3. Mục **Automatic Stop Action**: chọn **`Shut down the guest operating system`**.
4. Bấm **OK**.

### Bước 3.3: Cài đặt Ubuntu Server (10 phút)
1. Chuột phải **`VNTech-Ubuntu-Server`** → **Connect...** → bấm **Start**.
2. Bấm Enter chọn **Try or Install Ubuntu Server**.
3. Các màn hình tiếp theo cứ bấm **Done / Continue** (chọn ngôn ngữ `English`), riêng các màn hình sau chú ý:
   - **Network connections:** đợi nó tự nhận 1 IP mạng LAN (ví dụ `192.168.1.50/24`) rồi bấm **Done** *(nên ghi lại địa chỉ IP này hoặc đặt IP tĩnh nội bộ trong router cho máy ảo)*.
   - **Storage configuration:** để mặc định, bấm **Done** → **Continue**.
   - **Profile setup:**
     - Your name / username: `vntech`
     - Server name: `vntech-server`
     - Password: đặt mật khẩu mạnh dễ nhớ cho bạn.
   - **SSH Setup:** **BẮT BUỘC bấm phím Space để tick `[X] Install OpenSSH server`** → bấm **Done**.
   - **Featured Server Snaps:** Không chọn gì thêm → bấm **Done**.
4. Đợi cài xong hiện chữ **Reboot Now** → bấm Enter. (Nếu màn hình báo *Please remove the installation medium*, bấm Enter 1 cái là máy ảo khởi động lại xong).

---

## Phần 4: Cài Docker Engine, Git & Node.js Trong Ubuntu

Từ lúc này bạn có thể thao tác từ **chính máy cá nhân cũ** cho sướng (không cần gõ trong cửa sổ nhỏ của Hyper-V): mở PowerShell trên máy cá nhân gõ `ssh vntech@<IP-MÁY-ẢO>` (VD: `ssh vntech@192.168.1.50`).

Chạy lần lượt 4 khối lệnh sau trong Ubuntu:

```bash
# 1. Cập nhật hệ thống & cài các gói cơ bản
sudo apt-get update && sudo apt-get install -y curl git ca-certificates

# 2. Cài Docker Engine + Docker Compose chính thức (KHÔNG dùng Docker Desktop)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

# 3. Cài Node.js 22 LTS (để build Frontend khi deploy)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs

# 4. Kiểm tra lại đã cài đủ chưa
docker --version
docker compose version
node -v
git --version
```

---

## Phần 5: Chuyển Code, Dữ Liệu & Tên Miền Từ Máy Cũ Sang Máy Chủ Mới

### Bước 5.1: Sao lưu dữ liệu từ máy cũ (chạy trên máy tính cũ)
```powershell
cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an

# 1. Xuất toàn bộ Database thật ra file SQL
docker exec yb04-postgres-prod pg_dump -U postgres -d yb04_project_db -F p --clean --if-exists -f /tmp/yb04_migrate.sql
docker cp yb04-postgres-prod:/tmp/yb04_migrate.sql D:\yb04-migrate.sql

# 2. Copy toàn bộ file đính kèm (uploads) ra ngoài Windows
docker cp yb04-backend-prod:/app/uploads D:\yb04-uploads-backup

# 3. TẮT container Cloudflared trên máy cũ (để máy chủ mới tiếp quản Tunnel, tránh trùng kết nối)
docker stop yb04-cloudflared
```

### Bước 5.2: Tạo thư mục Prod & Dev trên Ubuntu máy chủ mới
Chạy trên **Ubuntu máy chủ mới**:
```bash
sudo mkdir -p /opt/vntech && sudo chown -R $USER:$USER /opt/vntech
git clone -b main https://github.com/phuongdanban19303/vn_tech_quan_ly_du_an.git /opt/vntech/prod
git clone -b dev  https://github.com/phuongdanban19303/vn_tech_quan_ly_du_an.git /opt/vntech/dev
```

### Bước 5.3: Gửi file `.env.prod`, DB backup & Uploads từ máy cũ sang máy chủ mới
Chạy trên **máy tính cũ** (PowerShell):
```powershell
# Đổi <IP-MÁY-ẢO> thành IP thật của Ubuntu (VD: 192.168.1.50)
scp C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an\.env.prod vntech@<IP-MÁY-ẢO>:/opt/vntech/prod/.env.prod
scp D:\yb04-migrate.sql vntech@<IP-MÁY-ẢO>:/opt/vntech/yb04-migrate.sql
scp -r D:\yb04-uploads-backup vntech@<IP-MÁY-ẢO>:/opt/vntech/uploads-backup
```

### Bước 5.4: Bật cả Production (`vntech.ap.vn`) & Dev (`dev.vntech.ap.vn`) trên máy chủ mới
Chạy trên **Ubuntu máy chủ mới**:
```bash
# --- 1. Bật Production ---
cd /opt/vntech/prod/frontend && npm ci && npm run build
cd /opt/vntech/prod
docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel up -d --build

# Đợi ~15 giây cho Backend/Postgres sẵn sàng rồi nạp DB & Uploads cũ vào:
sleep 15
cat /opt/vntech/yb04-migrate.sql | docker exec -i yb04-postgres-prod psql -U postgres -d yb04_project_db
docker cp /opt/vntech/uploads-backup/. yb04-backend-prod:/app/uploads/
docker restart yb04-backend-prod

# --- 2. Bật Dev (cổng 8080) ---
cp /opt/vntech/dev/.env.dev.example /opt/vntech/dev/.env.dev
cd /opt/vntech/dev/frontend && npm ci && npm run build
cd /opt/vntech/dev
docker compose -f docker-compose.dev.yml --env-file .env.dev -p vntech-dev up -d --build
```
*(Lưu ý riêng trên Linux cho `dev.vntech.ap.vn`: vì Docker Linux dùng `extra_hosts` để `yb04-cloudflared` gọi được `host.docker.internal:8080`, khi nào bạn dựng xong bước này bảo mình thêm đúng 2 dòng `extra_hosts: ["host.docker.internal:host-gateway"]` vào `docker-compose.prod.yml` là chạy mượt 100%).*

---

## Phần 6: Cài GitHub Runner Để Tự Động Deploy (Không Cần Chạm Vào Server)

1. Trên GitHub → **Settings → Actions → Runners → New self-hosted runner → chọn Linux (x64)**.
2. Chạy trên **Ubuntu máy chủ mới**:
   ```bash
   mkdir -p ~/actions-runner && cd ~/actions-runner
   # Copy các lệnh curl / tar / ./config.sh mà GitHub hiển thị trên màn hình dán vào đây
   sudo ./svc.sh install
   sudo ./svc.sh start
   ```
3. Đổi 3 chỗ trong `.github/workflows/ci-cd.yml` (`shell: bash`, đường dẫn `/opt/vntech/dev` & `/opt/vntech/prod`, lệnh `npm`). *(Lúc bạn làm tới bước này chỉ cần nhắn mình, mình sửa file đó cho bạn ngay).*

---

## Phần 7: Dọn Máy Cá Nhân Cũ Thành Máy Developer Thuần Túy
Sau khi mở `https://vntech.ap.vn` và `https://dev.vntech.ap.vn` thấy dữ liệu đầy đủ bình thường:
1. Trên **máy cá nhân cũ**, chạy 1 lần:
   ```powershell
   cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an
   docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel down
   cd D:\vntech-dev
   docker compose -f docker-compose.dev.yml --env-file .env.dev -p vntech-dev down
   ```
2. Từ giờ máy cá nhân cũ **không cần chạy Docker nữa** — bạn chỉ mở Antigravity để code, đẩy lên nhánh `dev` để test tại `https://dev.vntech.ap.vn`, rồi merge `main` để tự đẩy lên `https://vntech.ap.vn`.
3. Khi cần xem dữ liệu Database từ máy cá nhân, mở **DBeaver** → dùng SSH Tunnel tới `vntech@<IP-MÁY-ẢO>` trỏ về `127.0.0.1:5433` là sửa/xem dữ liệu thật an toàn tuyệt đối.

---

## Phần 8: Lưu Ý Vận Hành Hàng Ngày Khi Sếp Ngồi Trực Tiếp Trên Máy Chủ

1. **Hoàn toàn tự động — KHÔNG phải gõ code hay mở phần mềm gì mỗi sáng:**
   - Khi sếp bấm nút nguồn bật máy (kể cả chưa đăng nhập vào màn hình Windows), **Hyper-V** tự động khởi động máy ảo Ubuntu chạy ngầm (nhờ thiết lập *Always start this virtual machine automatically* ở Bước 3.2).
   - Bên trong Ubuntu, **Docker Engine** + toàn bộ container (`postgres`, `backend`, `nginx`, `cloudflared`) và **GitHub Runner** đều tự chạy ngầm sau **~30 giây** (`https://vntech.ap.vn` và `https://dev.vntech.ap.vn` tự online ngay).
   - Không hiện cửa sổ đen hay phần mềm lạ nào làm phiền trên màn hình Windows của sếp.
2. **Khi sếp tắt máy cuối ngày:**
   - Chỉ cần bấm **Shut down** bình thường của Windows. Hyper-V sẽ tự gửi lệnh *Shut down the guest operating system* để đóng Ubuntu và Database Postgres sạch sẽ trước khi tắt máy — tránh lỗi hỏng dữ liệu như Docker Desktop/WSL.
   - *(Tránh rút dây điện hoặc giữ nút nguồn tắt nóng khi máy đang chạy).*
3. **2 cài đặt bắt buộc trên Windows để sếp dùng mượt mà:**
   - **Chia RAM hợp lý ở Bước 3.1:**
     - Máy tổng **16 GB RAM:** chỉ cấp cho máy ảo Ubuntu **`4096 MB` (4 GB)** hoặc **`6144 MB` (6 GB)** để chừa đủ RAM cho sếp mở Chrome, Word, Excel không bị giật.
     - Máy tổng **32 GB RAM:** cấp **`8192 MB` (8 GB)** là thoải mái cả đôi bên.
   - **Tắt Sleep & Fast Startup:** Vào **Control Panel → Power Options** chỉnh **Sleep = Never** *(chỉ cho tắt màn hình khi không dùng, không cho máy ngủ đông)* và bỏ tick **Turn on fast startup** để nhân viên bên ngoài luôn vào được web kể cả lúc sếp rời bàn làm việc.
