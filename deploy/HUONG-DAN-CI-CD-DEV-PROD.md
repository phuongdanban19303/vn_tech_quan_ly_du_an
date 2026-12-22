# Quy Trình CI/CD Chuẩn Doanh Nghiệp (Nhiều Nhánh → `dev.vntech.ap.vn` → `vntech.ap.vn`)

---

## Phần 1: Sơ Đồ Nhánh & Vai Trò (Gitflow Rút Gọn)

| Nhánh | Vai trò | Link chạy thực tế | Quy tắc |
| :--- | :--- | :--- | :--- |
| **`main`** | **Production** (Bản chính thức cho toàn công ty) | `https://vntech.ap.vn` | **Khóa bảo vệ.** Cấm push thẳng; chỉ nhận code qua Pull Request từ `dev` (hoặc `hotfix/*`). |
| **`dev`** | **Staging / Test chung** | `https://dev.vntech.ap.vn` | **Khóa bảo vệ.** Nơi gom code từ các nhánh `feature/*` để test chung. |
| **`feature/<tên>`** | Nhánh làm tính năng mới của từng người | *(Chạy local hoặc đẩy PR vào `dev`)* | Tách từ `dev` mới nhất (`feature/bao-cao-thang`, `feature/sua-buoc-4`...). |
| **`fix/<tên>`** | Sửa lỗi thường gặp khi test trên `dev` | *(Đẩy PR vào `dev`)* | Tách từ `dev` mới nhất. |
| **`hotfix/<tên>`** | Vá lỗi khẩn cấp trên `main` | *(Đẩy PR vào `main` & merge ngược về `dev`)* | Tách từ `main` khi bản chính thức bị lỗi cần sửa gấp. |

---

## Phần 2: Cách Quản Lý File `.env` & Các File Trong `.gitignore`

Các file nhạy cảm và dữ liệu thực được khai báo trong [`.gitignore`](../.gitignore) (nên **không bao giờ** đẩy lên GitHub):
- `.env` (cấu hình chạy local nếu cần)
- `.env.prod` (chỉ nằm tại thư mục **Production** `C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an`)
- `.env.dev` (chỉ nằm tại thư mục **Dev** `D:\vntech-dev`)
- `uploads/` (file đính kèm thật nếu chạy ngoài container)

### Tại sao CI/CD không làm mất `.env.prod` và `.env.dev`?
- Trong [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml), bước deploy dùng lệnh `git reset --hard origin/main` (hoặc `origin/dev`), **không dùng `git clean -fdx`**.
- Lệnh `git reset --hard` chỉ cập nhật các file nằm trong Git, **giữ nguyên 100%** các file không track nằm trong `.gitignore` (`.env.prod`, `.env.dev`, `uploads/`, volume DB Postgres...).
- **Lưu ý khi thêm biến môi trường mới sau này:**
  - Nếu code mới cần thêm biến mới (VD: `ZALO_TOKEN`), bạn cập nhật biến mẫu vào `.env.prod.example` / `.env.dev.example` (2 file này **có** đẩy lên Git), rồi tự mở `.env.prod` hoặc `.env.dev` trên máy chủ điền giá trị thật vào.

---

## Phần 3: Cài Đặt Ban Đầu (Làm 1 Lần Duy Nhất)

### Bước 3.1: Đẩy code hiện tại lên GitHub & tạo nhánh `dev`
Mở PowerShell tại thư mục dự án hiện tại:
```powershell
cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an
git add .
git commit -m "chore: setup ci-cd multi-env (dev & prod)"
git push origin main

# Tạo nhánh dev từ main và đẩy lên GitHub
git checkout -b dev
git push -u origin dev
git checkout main
```

### Bước 3.2: Tạo thư mục môi trường Dev riêng (`D:\vntech-dev`)
> **Quan trọng:** Vì file `.env.dev` nằm trong `.gitignore`, nên khi mới `git clone` sang `D:\vntech-dev` sẽ **chưa có sẵn `.env.dev`**, bạn phải copy từ `.env.dev.example` sang 1 lần đầu tiên.

```powershell
# 1. Clone nhánh dev sang D:\vntech-dev
git clone -b dev https://github.com/phuongdanban19303/vn_tech_quan_ly_du_an.git D:\vntech-dev

# 2. Tạo file .env.dev từ file mẫu (rồi mở bằng Notepad/VS Code đổi mật khẩu nếu muốn)
cd D:\vntech-dev
Copy-Item .env.dev.example .env.dev

# 3. Build Frontend & bật Docker cho môi trường Dev
$env:Path += ";C:\Program Files\nodejs"
cd D:\vntech-dev\frontend
npm.cmd ci
npm.cmd run build

cd D:\vntech-dev
docker compose -f docker-compose.dev.yml --env-file .env.dev -p vntech-dev up -d --build
```
Kiểm tra `http://localhost:8080/api/health` trả về `"status":"UP"` là xong môi trường Dev (chạy tách biệt hoàn toàn DB `yb04_dev_db` cổng `5434` và Nginx cổng `8080`).

### Bước 3.3: Gắn subdomain `dev.vntech.ap.vn` trên Cloudflare Tunnel
1. Vào **Cloudflare** → **Networking** → **Tunnels** → bấm vào **`vntech-server`** → tab **Routes** → **`+ Add route`** → chọn **Published application**.
2. Điền:
   - **Subdomain:** `dev`
   - **Domain:** `vntech.ap.vn` *(Full hostname hiện `dev.vntech.ap.vn`)*
   - **Path:** để trống
   - **Service URL:** **`http://host.docker.internal:8080`**
3. Bấm **Add route** → mở **`https://dev.vntech.ap.vn`** kiểm tra đã vào được bản Dev.

### Bước 3.4: Cài GitHub Self-Hosted Runner trên máy chủ Windows
1. Vào repo GitHub → **Settings** → **Actions** → **Runners** → bấm **New self-hosted runner** → chọn **Windows** (x64).
2. Mở PowerShell (Run as Administrator):
   ```powershell
   mkdir D:\actions-runner; cd D:\actions-runner
   # Copy & chạy lần lượt các lệnh Download + Extract + config.cmd mà GitHub hiển thị trên màn hình
   ```
3. Khi `./config.cmd` hỏi:
   - **Name of runner:** `vntech-win-server`
   - **Run runner as service? (Y/N):** chọn **`Y`** *(để tự chạy ngầm cùng Windows, không cần treo cửa sổ PowerShell)*.

### Bước 3.5: Bật Khóa Bảo Vệ Nhánh trên GitHub (Chuẩn Doanh Nghiệp)
Vào repo GitHub → **Settings** → **Branches** → **Add branch ruleset** (hoặc **Add classic branch protection rule**):
- Tạo rule cho **`main`** và **`dev`**, bật 2 mục:
  1. **Require a pull request before merging** *(Cấm push thẳng vào `main` / `dev`)*.
  2. **Require status checks to pass before merging** → tìm và chọn **`CI — Build & Unit Test (Frontend + Backend)`** *(Code lỗi test hoặc lỗi compile sẽ bị chặn không cho merge)*.

---

## Phần 4: Quy Trình Làm Việc Hàng Ngày (Cho Nhiều Nhánh / Nhiều Người)

### Luồng A — Làm tính năng mới hoặc sửa lỗi thường
1. **Tách nhánh riêng từ `dev` mới nhất:**
   ```powershell
   cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an
   git checkout dev
   git pull origin dev
   git checkout -b feature/ten-tinh-nang
   ```
   *(Nếu dev khác làm ở máy cá nhân: cứ `git clone` repo, tạo `.env` từ `.env.example` nếu chạy local, rồi tách nhánh `feature/...` như bình thường — không đụng vào `.env.prod` trên máy chủ).*
2. **Code, Test local & Push lên nhánh của mình:**
   ```powershell
   git add .
   git commit -m "feat: mo ta tinh nang"
   git push -u origin feature/ten-tinh-nang
   ```
3. **Mở Pull Request (PR) từ `feature/ten-tinh-nang` → `dev` trên GitHub:**
   - GitHub Actions tự chạy job **CI (`ci-test`)**.
   - Chờ dấu tích xanh ✅ + Leader xem code (**Approve**).
4. **Bấm Merge PR vào `dev`:**
   - Runner trên máy chủ tự động kéo code vào `D:\vntech-dev`, build và cập nhật **`https://dev.vntech.ap.vn`** sau ~1–2 phút.
   - Team vào `https://dev.vntech.ap.vn` test trực tiếp trên dữ liệu Dev.
5. **Đẩy lên chính thức (Release `dev` → `main`):**
   - Khi test trên `dev` đã ổn định, mở **Pull Request từ `dev` → `main`** trên GitHub.
   - CI chạy kiểm tra lại lần cuối → Leader bấm **Merge PR**.
   - Runner tự động kéo code về `C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an`, build và cập nhật **`https://vntech.ap.vn`** cho toàn công ty sử dụng.

### Luồng B — Vá lỗi khẩn cấp trên Production (`hotfix/*`)
Khi `https://vntech.ap.vn` gặp lỗi cần sửa ngay mà không muốn kéo các tính năng đang dở trên `dev`:
1. Tách nhánh từ `main`: `git checkout main && git pull origin main && git checkout -b hotfix/mo-ta-loi`
2. Sửa lỗi → push → mở PR vào **`main`** (CI xanh → Merge → tự lên `vntech.ap.vn`).
3. Mở thêm 1 PR từ `main` (hoặc `hotfix/mo-ta-loi`) vào **`dev`** để nhánh `dev` cũng nhận được bản vá đó.
