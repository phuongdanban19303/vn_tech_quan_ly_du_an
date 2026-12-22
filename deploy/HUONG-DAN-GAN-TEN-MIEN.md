# Hướng Dẫn Mua & Gắn Tên Miền Riêng (Cloudflare Named Tunnel)

Hướng dẫn này giúp bạn thay link tạm `trycloudflare.com` bằng **tên miền riêng cố định** (ví dụ: `https://qlcv.vntech.vn` hoặc `https://vntechwork.com`), tự động chạy ngầm trong Docker mỗi khi bật máy mà **không cần mở PowerShell chạy `cloudflared tunnel --url ...`**, **không cần IP tĩnh**, **không cần mở port modem**, và **tự có HTTPS khóa xanh miễn phí**.

---

## Phần 1: Nên mua tên miền ở đâu? (Giá & Gợi ý)

| Nơi mua | Giá tham khảo / năm | Ưu điểm | Phù hợp khi |
| :--- | :--- | :--- | :--- |
| **Cloudflare Registrar** *(Khuyên dùng nhất)* | ~250k – 280k đ (`.com` ~ \$10.44) | Bán giá gốc không cộng lãi; tích hợp sẵn DNS + Tunnel luôn trong 1 chỗ, không phải đổi Nameserver | Dùng tên miền quốc tế (`.com`, `.net`, `.org`, `.vn` không có) và có thẻ Visa/Mastercard |
| **Tenten / Nhân Hòa / iNET / PA Vietnam** | ~250k – 350k đ (`.com`), ~450k – 750k đ (`.vn` / `.com.vn`) | Thanh toán chuyển khoản QR/VNPay/MoMo dễ, có hóa đơn đỏ VAT công ty | Cần đuôi `.vn` / `.com.vn` hoặc cần xuất hóa đơn VAT cho công ty VN Tech |
| **Porkbun / Namecheap** | ~220k – 280k đ (`.com`) | Giá năm đầu rẻ, giao diện dễ dùng | Mua tên miền quốc tế cá nhân/công ty |

> **Gợi ý đặt tên miền cho công ty:**
> - Nếu muốn chuyên nghiệp cho công ty ở Việt Nam: mua `tencongty.vn` hoặc `vntechwork.vn` tại **Tenten / Nhân Hòa**, rồi tạo subdomain `qlcv.tencongty.vn` hoặc `app.tencongty.vn` cho hệ thống quản lý dự án.
> - Nếu muốn nhanh gọn, giá gốc, 1 nơi duy nhất: mua `tenmien.com` trực tiếp trên **Cloudflare Registrar**.

---

## Phần 2: Đưa tên miền vào Cloudflare (Gói Free \$0)

*(Nếu bạn mua trực tiếp tại **Cloudflare Registrar** thì bỏ qua bước đổi Nameserver này — tên miền đã tự nằm sẵn trong Cloudflare).*

1. Đăng ký / đăng nhập tài khoản miễn phí tại: [https://dash.cloudflare.com](https://dash.cloudflare.com)
2. Ở màn hình chính, bấm **Add a domain** (hoặc **Onboard a domain**).
3. Nhập tên miền vừa mua (ví dụ: `vntechwork.vn`) → bấm **Continue**.
4. Chọn gói **Free (\$0)** ở cuối trang → bấm **Continue**.
5. Cloudflare sẽ hiện ra **2 dòng Nameservers** (dạng `xxx.ns.cloudflare.com` và `yyy.ns.cloudflare.com`).
6. Mở trang quản lý tên miền nơi bạn đã mua (Tenten / Nhân Hòa / Namecheap...) → vào mục **Quản lý DNS / Nameserver** → chọn **Sử dụng Nameserver tùy chỉnh** → thay bằng 2 Nameserver mà Cloudflare vừa cấp → Lưu lại.
7. Quay lại Cloudflare bấm **Check nameservers now** và đợi 5–30 phút (khi trạng thái chuyển sang **Active** là xong Phần 2).

---

## Phần 3: Tạo Cloudflare Named Tunnel & Lấy Token

1. Tại menu trái của Cloudflare Dashboard, chọn **Zero Trust** *(nếu lần đầu vào, chọn gói **Free \$0**, điền tên team bất kỳ như `vntech`)*.
2. Trong Zero Trust, vào: **Networks** → **Tunnels** → bấm **Create a tunnel**.
3. Chọn loại **Cloudflared** → bấm **Next**.
4. Đặt tên Tunnel (ví dụ: `vntech-server`) → bấm **Save tunnel**.
5. Ở bước **Install and run a connector**:
   - Chọn tab **Docker** (hoặc **Windows**).
   - Nhìn vào câu lệnh mẫu, copy đoạn **Token** nằm ngay sau chữ `--token` (chuỗi dài bắt đầu bằng `eyJ...`).
   - *Lưu giữ chuỗi Token này để dán vào file `.env.prod` ở Phần 4.*
6. Bấm **Next** để sang tab **Public Hostname** (hoặc **Published application routes**), điền cấu hình trỏ tên miền vào Nginx:
   - **Subdomain:** điền `qlcv` (link sẽ là `https://qlcv.tenmien.vn`) — hoặc để trống nếu muốn chạy thẳng ở `https://tenmien.vn`.
   - **Domain:** chọn tên miền bạn đã thêm ở Phần 2.
   - **Path:** để trống.
   - **Service Type:** chọn **`HTTP`**.
   - **URL:** điền chính xác là **`nginx:80`**.
     > **Lưu ý quan trọng:** Phải điền **`nginx:80`** (tên service trong Docker), **KHÔNG** điền `localhost:80`, vì container `yb04-cloudflared` chạy chung mạng nội bộ Docker với `yb04-nginx-prod`.
7. Bấm **Save tunnel**.

---

## Phần 4: Gắn Token vào Dự Án & Bật Docker

1. Mở file `.env.prod` tại thư mục gốc dự án:
   `C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an\.env.prod`
2. Tìm dòng `CLOUDFLARE_TUNNEL_TOKEN=` và dán chuỗi Token vừa copy vào (không có dấu ngoặc kép, không có khoảng trắng thừa):
   ```env
   CLOUDFLARE_TUNNEL_TOKEN=eyJhIjoi...chuoi-token-cua-ban...
   ```
3. Mở PowerShell tại thư mục gốc dự án và chạy lệnh bật cả 4 container (bao gồm `postgres`, `backend`, `nginx`, và `cloudflared`):
   ```powershell
   cd C:\Users\VIET-NAM\Documents\vn_tech_quan_ly_du_an
   docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel up -d
   ```
4. Kiểm tra trạng thái 4 container:
   ```powershell
   docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel ps
   ```
   Thấy cả `yb04-postgres-prod`, `yb04-backend-prod`, `yb04-nginx-prod`, và `yb04-cloudflared` đều đang **Up / Running** là thành công!

---

## Phần 5: Kiểm Tra & Vận Hành Hàng Ngày

1. **Truy cập thử:** Mở trình duyệt (hoặc điện thoại dùng 4G bên ngoài) vào đúng địa chỉ `https://qlcv.tenmien.vn` (hoặc tên miền bạn đã chọn ở Phần 3) → kiểm tra ổ khóa xanh HTTPS và đăng nhập bình thường.
2. **Tắt cửa sổ Quick Tunnel cũ:** Nếu trước đó bạn có mở cửa sổ PowerShell chạy `cloudflared tunnel --url http://localhost:80`, hãy bấm `Ctrl + C` tắt nó đi — từ giờ không cần dùng nó nữa.
3. **Khi tắt máy / bật lại máy chủ:**
   - Cả 4 container (kể cả `yb04-cloudflared`) đều có sẵn `restart: unless-stopped`.
   - Chỉ cần bật máy và mở **Docker Desktop**, toàn bộ hệ thống + tên miền riêng sẽ tự chạy lại sau vài giây.
4. **Khi cập nhật code mới:**
   - Build frontend (`cd frontend; npm.cmd run build`), sau đó ở thư mục gốc chạy:
     ```powershell
     docker compose -f docker-compose.prod.yml --env-file .env.prod --profile tunnel up -d --build
     ```
