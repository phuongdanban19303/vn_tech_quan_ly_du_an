---
id: SPEC-026
title: "Workspace Dự Án 2 Tầng (Sidebar Ngữ Cảnh 1 Dự Án) & Kế Hoạch Giao Việc 2 Cột Song Song"
status: done
updated_at: 2026-12-23
---

# Đặc Tả Kỹ Thuật: SPEC-026 — Workspace Dự Án 2 Tầng & Kế Hoạch Giao Việc 2 Cột

## 1. Mục tiêu
- Giải quyết triệt để tình trạng phải chọn dự án lặp lại ở 3 nơi (`Đấu thầu`, `Kế hoạch & Giao việc`, `Sidebar Triển khai`) và gộp chung 2 giai đoạn vào 1 danh sách dài.
- Chuyển điều hướng sang **Workspace 2 tầng (Phương án A)**:
  1. **Bên ngoài (Toàn công ty):** chỉ xem **Báo cáo tổng quan** & **Danh sách Dự án / Gói thầu** để theo dõi và tạo mới.
  2. **Bên trong (Ngữ cảnh 1 Dự án):** bấm vào 1 dự án (hoặc vừa tạo mới xong) mới sổ ra Sidebar con chứa toàn bộ các màn hình liên quan đến **duy nhất dự án đó** — không cần mục *Tài liệu toàn công ty*.
- Nâng cấp màn **`Kế hoạch & Giao việc`** bên trong dự án thành **bố cục 2 cột cạnh nhau ngay từ màn hình laptop (`lg:grid-cols-2`, ≥ 1024px)**: cột trái là **GĐ1: Đấu thầu (`DT_B1–DT_B4`)**, cột phải là **GĐ2: Triển khai (`B1–B5`)** với **khóa mềm** khi GĐ1 chưa ký hợp đồng (vẫn cho Admin gán người chuẩn bị trước).

## 2. Danh sách chức năng chính

- `F1` (**Hàm thuần hợp nhất thực thể Dự án/Gói thầu & xác định trạng thái khóa mềm `workspaceContext.js`**):
  - Hợp nhất danh sách `bidPackages` + `projects` thành danh sách thống nhất `unifiedEntities` (mỗi phần tử gắn 1 khóa `key = bid:<id>` hoặc `proj:<id>`, liên kết chéo `bidPackageId` ↔ `projectId`, giai đoạn `PRE_PROJECT` / `EXECUTION` / `COMPLETED`, cờ `isExecutionUnlocked`).
  - Quy tắc `isExecutionUnlocked`:
    - `true` nếu có dự án triển khai đã tạo (`projectId` tồn tại) **hoặc** `bid.step4.signStatus === 'da_ky'`.
    - `false` nếu GĐ1 chưa ký hợp đồng (trạng thái **khóa mềm**).
  - Hàm `filterProjectScopedDocs(documents, context)` và `filterProjectScopedTasks(tasks, context)` lọc chính xác theo dự án/gói thầu đang mở.

- `F2` (**Sidebar 2 tầng & Nút đổi nhanh dự án trong `Sidebar.jsx`**):
  - **Chế độ Toàn công ty (chưa mở dự án nào):**
    - Giữ nguyên nhóm **Công việc Hàng ngày** (`Tổng quan`, `Giao và nhận việc`, `Việc của tôi`, `Tài liệu hàng ngày`).
    - Nhóm **Dự án**: chỉ gồm `Báo cáo tổng quan Các dự án` (Admin) và `Danh sách Dự án & Gói thầu`. *(Bỏ hẳn mục "Tài liệu toàn công ty" ở Sidebar ngoài; bỏ ô chọn dự án ở Sidebar ngoài.)*
    - Giữ nguyên nhóm **Danh mục dùng chung** (`Sản phẩm gốc`, `Nhà thầu / NCC / Thợ`, `Nhân sự & Phân quyền`).
  - **Chế độ Ngữ cảnh 1 Dự án (khi đang mở 1 dự án/gói thầu):**
    - Đầu khối dự án hiển thị nút **`← Tất cả dự án`**, badge mã + tên dự án, trạng thái (`GĐ1 Đang đấu thầu` / `GĐ2 Đang triển khai`), và nút **`⇄ Đổi nhanh`** (tái sử dụng `ProjectPickerModal`).
    - Menu con sổ ra đúng của dự án đó:
      1. `Tổng quan Dự án` *(chỉ bật khi đã có dự án triển khai hoặc hiện tóm tắt GĐ1)*
      2. `Kế hoạch & Giao việc`
      3. `GĐ1: Đấu thầu (4 bước)`
      4. `GĐ2: Triển khai (5 bước)` *(hiện biểu tượng khóa mềm khi `!isExecutionUnlocked`)*
      5. `Cây Địa điểm`
      6. `Tài liệu Dự án` *(chỉ hiển thị tài liệu của dự án/gói thầu đang mở)*

- `F3` (**Màn trung tâm `Danh sách Dự án & Gói thầu` + Điều hướng sau khi tạo mới**):
  - Hiển thị toàn bộ các gói thầu & dự án thống nhất (không tách lẻ), có bộ lọc trạng thái (`Tất cả`, `Đang đấu thầu`, `Đang triển khai`, `Hoàn thành`), ô tìm kiếm và nút **`+ Tạo mới Dự án / Gói thầu`**.
  - Bấm vào 1 dòng/thẻ → mở ngữ cảnh dự án đó (tự sổ Sidebar con và chuyển vào `GĐ1: Đấu thầu` nếu đang ở GĐ1, hoặc `Tổng quan Dự án` / `GĐ2: Triển khai` nếu đã triển khai).
  - Sau khi **tạo mới gói thầu/dự án thành công** → tự mở thẳng ngữ cảnh dự án mới tạo và vào ngay màn hình các bước đấu thầu (hoặc triển khai nếu tạo thẳng dự án GĐ2).

- `F4` (**Màn `Kế hoạch & Giao việc` — 2 cột song song trên Laptop (`≥ 1024px`) & Khóa mềm GĐ2**):
  - Khi ở trong ngữ cảnh 1 dự án → **bỏ hoàn toàn dropdown "Tất cả Gói thầu & Dự án"** và **dropdown "Cả 2 giai đoạn"**.
  - Chế độ Danh sách dùng **`grid-cols-1 lg:grid-cols-2 gap-4`** (2 cột cạnh nhau ngay từ màn laptop `1024px` trở lên; chỉ xếp dọc trên màn nhỏ `< 1024px`):
    - **Cột trái (`GĐ1: Đấu thầu — DT_B1..DT_B4`):** thẻ đầu việc gọn gàng (tiêu đề, trạng thái, hạn, nút mở bước, dropdown gán người / nút `Nhận việc`).
    - **Cột phải (`GĐ2: Triển khai — B1..B5`):**
      - Khi `!isExecutionUnlocked`: **Khóa mềm** — hiện banner vàng nhạt kèm biểu tượng 🔒 *"GĐ1 chưa ký hợp đồng — Admin vẫn có thể gán người chuẩn bị trước; nhân viên chưa thể nhận việc / thao tác thực thi GĐ2"*.
        - **Admin (`isLeader`):** vẫn chọn được `assigneeId` (dropdown gán người) và tạo/sửa đầu việc chuẩn bị trước.
        - **Nhân viên:** khóa nút `Nhận việc` / chỉnh sửa ở cột GĐ2.
      - Khi `isExecutionUnlocked`: mở khóa đầy đủ cho cả Admin và Nhân viên.
  - Giữ bộ lọc nhỏ phía trên: `Tất cả | Chờ nhận việc | Việc của tôi`, nút chuyển `Danh sách (2 cột) | Bảng Kanban`, nút `+ Thêm đầu việc`, `Bổ sung từ khung mẫu`.
  - Hỗ trợ fallback an toàn nếu chưa chọn dự án nào (redirect/hiện màn chọn dự án gọn gàng dẫn về `Danh sách Dự án & Gói thầu`).

- `F5` (**Gắn ngữ cảnh dự án cho `Tài liệu Dự án` & tương thích URL Router**):
  - Màn `Tài liệu Dự án` nhận ngữ cảnh dự án đang mở (`entityContext`) → tự khóa lọc theo đúng `projectId` / `bidPackageId` đó và ẩn bộ lọc chọn dự án thừa.
  - Giữ tương thích với các đường dẫn URL / nút nhảy từ thông báo & báo cáo tổng (`onOpenProject`, `onJumpToLocation`, `router.js`): khi nhảy vào bước hoặc dự án bất kỳ từ Báo cáo tổng / Chuông thông báo, hệ thống tự set ngữ cảnh dự án tương ứng để Sidebar con mở đúng chỗ.

## 3. Hợp đồng Input / Output

- **Input (`buildUnifiedProjectEntities(projects, bidPackages)`):**
  - `projects`: `Array<Project>` (có thể rỗng/`null`/`undefined`)
  - `bidPackages`: `Array<BidPackage>` (có thể rỗng/`null`/`undefined`)
- **Output (`UnifiedEntity`):**
  ```js
  {
    key: 'bid:<id>' | 'proj:<id>',
    code: string,
    name: string,
    projectId: string | null,
    bidPackageId: string | null,
    stage: 'bidding' | 'execution' | 'completed',
    isExecutionUnlocked: boolean,
    linkedProject: Project | null,
    linkedBid: BidPackage | null
  }
  ```
- **Lỗi / Edge Cases:**
  - Nếu dự án/gói thầu bị xóa hoặc `activeEntityKey` lưu trong `localStorage` không còn tồn tại → tự thoát về chế độ Toàn công ty (`activeEntityKey = null`), không trắng màn hình.

## 4. Ràng buộc & Edge Cases
- Dự án tạo thẳng (không qua GĐ1 Đấu thầu, `sourceBidPackageId == null`): vẫn mở được ngữ cảnh 1 dự án bình thường; mục `GĐ1: Đấu thầu` ẩn hoặc hiển thị *"Dự án tạo trực tiếp (bỏ qua đấu thầu)"*, `isExecutionUnlocked = true`.
- Gói thầu đang đấu thầu (chưa chuyển giao dự án, `linkedProjectId == null`): vẫn mở được `Kế hoạch & Giao việc` (2 cột với GĐ2 khóa mềm), `GĐ1: Đấu thầu`, `Tài liệu Dự án`.
- Tận dụng triệt để chiều rộng trên laptop (`1280px–1440px` và `1024px+`): card trong 2 cột thiết kế gọn (xuống dòng thông minh cho cụm dropdown + nút thao tác) để không bị tràn ngang hay khoảng trắng dư giữa 2 đầu dòng.
- Phân quyền Nhân viên (`!isLeader`): vẫn tuân thủ RBAC hiện hành (ẩn `Báo cáo tổng quan`, ẩn `Nhân sự & Phân quyền`, chỉ xem `Danh mục SP` & `Đối tác`, và không cho bấm `Nhận việc` ở GĐ2 khi đang khóa mềm).
- Giữ toàn bộ Backend API hiện hành — thay đổi này là **thuần Frontend UX/IA** (không đổi schema SQL, không phá vỡ REST API).

## 5. Tiêu chí hoàn thành (DoD)
- [x] Sidebar bên ngoài không còn ô chọn dự án và không còn mục `Tài liệu toàn công ty`.
- [x] Bấm vào dự án/gói thầu bất kỳ (hoặc tạo mới xong) → tự mở Sidebar con đúng dự án đó với nút `← Tất cả dự án` và `⇄ Đổi nhanh`.
- [x] Màn `Kế hoạch & Giao việc` hiển thị **2 cột cạnh nhau từ `lg:` (`≥ 1024px`)**, cột GĐ2 áp dụng đúng **khóa mềm** khi GĐ1 chưa ký HĐ (Admin vẫn gán người được, Nhân viên bị khóa nhận việc).
- [x] Màn `Tài liệu Dự án` tự lọc theo dự án đang mở.
- [x] Có unit test cho `workspaceContext.js`, `Sidebar`, `ProjectTasksPage` (2 cột + khóa mềm GĐ2), và toàn bộ test cũ được cập nhật khớp hành vi mới (`npx vitest run --run` + `npm run build` PASS 100%).
- [x] Cập nhật trạng thái `PLAN-026`, `SPEC-026` và `docs/INDEX.md`.
