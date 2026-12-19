---
id: SPEC-016
title: "Hợp Nhất Bảng Việc Chung & Kế Hoạch Giao Việc Thành 1 Màn Duy Nhất, Gắn Khởi Tạo Ngay Từ Đấu Thầu"
status: done
updated_at: 2026-12-18
---

# Đặc Tả Kỹ Thuật: SPEC-016 — Hợp Nhất Kế Hoạch Giao Việc Thành 1 Màn Duy Nhất & Tạo Việc Ngay Từ Đấu Thầu

## 1. Mục tiêu
- **Chấm dứt phân mảnh giao diện công việc:** Hiện tại hệ thống tách rời **2 mục trên Sidebar** (`Bảng việc chung` ở nhóm công ty và `Kế hoạch & Giao việc` ở nhóm 1 dự án triển khai), khiến người dùng phải chuyển qua lại nhiều nơi và gây hiểu nhầm rằng lập kế hoạch giao việc là nghiệp vụ thuộc giai đoạn Triển khai dự án.
- **Đặt đúng luồng nghiệp vụ thực tế:** Việc lập kế hoạch & tạo công việc phải bắt đầu **ngay khi tạo Dự án Đấu thầu (Gói thầu)** và dùng **1 màn hình duy nhất (`Kế hoạch & Giao việc`)** ở cấp **Toàn Công ty & Tiền Dự án** để quản lý toàn trình từ lúc Đấu thầu tới lúc Triển khai.
- **Loại bỏ mục thừa dưới phần Triển khai dự án:** Nhóm menu `Theo dõi 1 Dự án đang chọn` chỉ còn các màn chuyên sâu cho triển khai hàng hóa/thi công (`Tổng quan Dự án`, `Cây Địa điểm Triển khai`, `Quy trình Cấp hàng (5 Bước)`).

---

## 2. Phạm vi & Danh sách chức năng chính

- **`F1`: Core Domain (`bidding-packages.js`, `project-tasks.js`) — Khởi tạo & tùy chỉnh đầu việc ngay khi tạo Gói thầu**
  - Mở rộng `buildInitialBidTasks(bidPackageId, customTasksInput, context)`:
    - Nếu người dùng truyền danh sách `initialTasks` khi tạo Gói thầu: validate `stepCode`, `title`, `assigneeId` (tùy chọn), `dueDate` (tùy chọn), `phase` và tạo đúng danh sách đó gắn `bidPackageId`, `projectId: null`.
    - Nếu không truyền `initialTasks` (hoặc giữ mặc định): tự sinh bộ khung 13 đầu việc toàn trình (`4` Đấu thầu + `9` Triển khai).
    - Nếu `autoApplyTaskTemplate === false` và `initialTasks` rỗng: không tự sinh đầu việc thừa.

- **`F2`: Backend Java 21 (`BiddingService`, `ProjectTasksService`, `GlobalTasksController`) — Hỗ trợ `initialTasks` khi tạo Gói thầu & Workspace gộp**
  - `POST /api/bid-packages`: nhận thêm mảng tùy chọn `initialTasks` (từng item có `stepCode`, `title`, `description`, `assigneeId`, `dueDate`) để lưu đồng bộ đầu việc ngay trong transaction tạo Gói thầu.
  - `GET /api/tasks/workspace`: mở rộng query param tùy chọn (`bidPackageId`, `projectId`, `phase`, `status`, `scope`), trả kèm danh sách `bidPackages` & `projects` khả dụng (tóm tắt `id`, `code`, `name`, `linkedProjectId` / `sourceBidPackageId`) để màn hình gộp lọc nhanh theo từng Gói thầu/Dự án và tạo đầu việc trực tiếp.

- **`F3`: Sidebar & URL Router Hợp nhất (`router.js`, `Sidebar.jsx`, `Topbar.jsx`, `App.jsx`)**
  - **Sidebar:**
    - Nhóm **Toàn Công ty & Tiền Dự án** (`COMPANY_NAV`): đổi tên & gộp 2 màn cũ thành 1 mục duy nhất **`Kế hoạch & Giao việc`** (`tab: 'tasks'`, URL `/tasks`, bật cho cả **Leader** và **Nhân viên**), đứng cùng `Báo cáo tổng Các dự án` (chỉ Leader) và `Đấu thầu & Nhận dự án`.
    - Nhóm **Theo dõi 1 Dự án đang chọn** (`PROJECT_NAV`): **XÓA** mục `Kế hoạch & Giao việc` khỏi nhóm Triển khai dự án; chỉ giữ `Tổng quan Dự án`, `Cây Địa điểm Triển khai`, `Quy trình Cấp hàng (5 Bước)`.
  - **URL Router (`router.js`):**
    - `/tasks` là đường dẫn chuẩn của màn `Kế hoạch & Giao việc` (global, không bắt buộc chọn project trước).
    - `/my-tasks` và `/projects/:id/tasks` tự động tương thích ngược (trỏ về màn gộp `Kế hoạch & Giao việc`; nếu từ `/projects/:id/tasks` thì tự lọc đúng dự án `:id`).

- **`F4`: Màn hình Hợp nhất `Kế hoạch & Giao việc` + Tạo công việc ngay tại Modal Tạo Gói thầu**
  - **Tại Modal `Tạo Thư mục Gói thầu Mới` (`BidPackageList.jsx`):**
    - Tích hợp khối **Khởi tạo Kế hoạch Công việc ngay khi mở gói thầu**: mặc định nạp sẵn khung 13 đầu việc toàn trình (`GĐ1 Đấu thầu` + `GĐ2 Triển khai`), cho phép Leader **tích chọn/bỏ từng đầu việc**, **gán nhanh nhân sự phụ trách / hạn hoàn thành** hoặc **bấm "+ Thêm việc nhanh"** ngay trong modal tạo gói thầu.
    - Nút submit hỗ trợ **`Tạo gói thầu`** hoặc **`Tạo & Mở bảng giao việc`** để nhảy sang ngay đúng gói thầu vừa tạo.
  - **Trên 1 màn hình duy nhất `Kế hoạch & Giao việc` (hợp nhất `GlobalTasksPage` + `ProjectTasksPage`):**
    - Thanh điều khiển thống nhất:
      - Dropdown **Lọc Gói thầu / Dự án** (`Tất cả Gói thầu & Dự án`, hoặc chọn 1 Gói thầu / Dự án cụ thể — mặc định nhận context nếu người dùng chuyển từ 1 Gói thầu hoặc 1 Dự án sang).
      - Lọc **Phạm vi** (`Tất cả` | `Chờ nhận việc` | `Việc của tôi`), **Giai đoạn** (`Cả 2 giai đoạn` | `GĐ1 · Đấu thầu` | `GĐ2 · Triển khai`), **Bước** (`DT_B1..DT_B4`, `B1..B5`, `CHUNG`), **Trạng thái**.
      - **Nút hành động Leader:** `+ Thêm đầu việc` (chọn Gói thầu hoặc Dự án đích ngay trong form), `+ Bổ sung từ khung mẫu` (áp dụng cho Gói thầu/Dự án đang chọn), `Sửa / Giao việc`, `Xóa`.
      - **Hành động Nhân viên & Xem/Nhảy bước:** bấm `Nhận việc`, bấm `Cập nhật / Điền thông tin` (trạng thái, kết quả, đính kèm/xem file minh chứng), bấm `Mở Bước ĐT B1..4` (khi thuộc Đấu thầu) hoặc `Mở Bước B1..5` (khi thuộc Triển khai).
    - Trong **`BiddingPage.jsx`:** Tab `Kế hoạch & Giao việc (Toàn trình)` giữ vai trò shortcut mở thẳng vào màn hợp nhất này (hoặc dùng chung đúng 1 UI giao việc duy nhất, không duy trì 2 giao diện khác nhau gây rối).

---

## 3. Hợp đồng Input / Output
- **`POST /api/bid-packages` (cập nhật nhẹ):**
  - Body tùy chọn thêm `initialTasks?: Array<{ stepCode: string, phase?: string, title: string, description?: string, assigneeId?: string | null, dueDate?: string | null }>`.
  - Validation: nếu `initialTasks` không phải mảng (khi khác `undefined`/`null`) → trả `400 INVALID_INPUT`. Từng phần tử kiểm tra `title` không rỗng, `stepCode` thuộc tập hợp hợp lệ, `assigneeId` (nếu có) phải là nhân sự đang hoạt động.
- **`GET /api/tasks/workspace` (cập nhật nhẹ):**
  - Query params: `bidPackageId`, `projectId`, `phase`, `status`, `scope`.
  - Output: `{ tasks: [...], summary: { total, pending, inProgress, completed, unclaimed, mine }, scopes: { bidPackages: [...], projects: [...] } }`.

---

## 4. Ràng buộc & Edge Cases
- Nếu người dùng tạo Gói thầu chỉ điền Mã + Tên (không chạm vào phần đầu việc mở rộng trong modal), hệ thống tự dùng mặc định 13 đầu việc toàn trình chuẩn.
- Nếu người dùng bỏ chọn hết 13 đầu việc mẫu hoặc thêm 1–2 việc riêng khi tạo Gói thầu, chỉ lưu đúng danh sách người dùng đã chọn/nhập, không ép nạp lại 13 việc mặc định.
- Nếu truy cập URL cũ `/my-tasks` hoặc `/projects/:id/tasks` từ bookmark hoặc test cũ, ứng dụng không lỗi 404 mà hiển thị đúng màn hình gộp `Kế hoạch & Giao việc` (đã pre-filter `:id` nếu đến từ `/projects/:id/tasks`).
- Khi một Gói thầu đã chuyển sang Dự án (`linkedProjectId != null`), trong dropdown chọn đối tượng của màn `Kế hoạch & Giao việc` gộp gọn theo cặp liên kết (`[CODE] Tên (Đấu thầu + Triển khai)`) để không hiện lặp 2 lần cùng 1 bộ đầu việc.

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Core Domain (`npm test`): test `buildInitialBidTasks` (mặc định & tùy chỉnh `initialTasks`) và lọc/liên kết không trùng lặp PASS 100%.
- [ ] Backend Java (`mvnw.cmd -o test` & `package`): integration test `POST /api/bid-packages` kèm `initialTasks`, `GET /api/tasks/workspace` trả đủ `scopes` & filter PASS 100%.
- [ ] Frontend (`npm --prefix frontend test` & `build`): Sidebar chỉ còn **1 mục duy nhất `Kế hoạch & Giao việc`** ở nhóm trên (không còn mục thừa dưới nhóm Triển khai dự án), Modal tạo Gói thầu cho cấu hình/thêm đầu việc ngay lúc tạo, màn gộp làm được đầy đủ Tạo/Mẫu/Sửa/Xóa/Nhận việc/Nhảy bước PASS 100%.
- [ ] Cập nhật `PLAN-016`, `SPEC-016`, và `docs/INDEX.md` sang trạng thái `done`.
