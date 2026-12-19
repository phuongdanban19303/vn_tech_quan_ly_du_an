---
id: SPEC-015
title: "Kế Hoạch Giao Việc Toàn Trình (Đấu Thầu → Triển Khai) & Hợp Nhất Báo Cáo Dự Án 2 Giai Đoạn"
status: done
updated_at: 2026-12-18
---

# Đặc Tả Kỹ Thuật: SPEC-015 — Kế Hoạch Giao Việc Toàn Trình (Đấu Thầu → Triển Khai) & Báo Cáo Hợp Nhất 2 Giai Đoạn

## 1. Mục tiêu
- **Thống nhất bảng `Kế hoạch & Giao việc` xuyên suốt từ lúc mở Gói thầu (Tiền Dự án) đến khi Kết thúc Triển khai Dự án:** Không phải chờ tới khi ký xong hợp đồng mới giao việc; ngay khi tạo **Gói thầu mới**, Leader đã có sẵn **Khung mẫu đầu việc toàn trình** gồm đủ **Giai đoạn 1 (Đấu thầu 4 bước)** và **Giai đoạn 2 (Triển khai 5 bước)** để giao đích danh hoặc mở cho nhân sự tự nhận việc ngay từ bước Đấu thầu.
- **Kế thừa liên tục khi Chuyển từ Đấu thầu sang Dự án:** Khi Gói thầu ký hợp đồng và chuyển giao sang Dự án triển khai, toàn bộ đầu việc (`ProjectTask`) đã tạo/đã nhận ở gói thầu tự động gắn sang `projectId` mới (giữ nguyên người nhận, trạng thái, kết quả, file đính kèm).
- **Hợp nhất dữ liệu Báo cáo `Tổng quan Dự án` (`DashboardPage`) & `Báo cáo tổng Các dự án` (`PortfolioReportPage`) lấy đủ cả 2 Giai đoạn:** Hiển thị trọn vẹn tiến độ, khối lượng nhân sự và đầu việc từ GĐ1 (Đấu thầu & Nhận dự án) đến GĐ2 (Cấp hàng, Thi công & Nghiệm thu).

---

## 2. Danh sách chức năng chính

- **`F1` — Mở rộng Mô hình `ProjectTask` Toàn trình & Khung mẫu 2 Giai đoạn (`Core Domain`):**
  - Mỗi `ProjectTask` hỗ trợ cả `bidPackageId` (nullable) và `projectId` (nullable), với ràng buộc phải có ít nhất 1 trong 2 (`bidPackageId` hoặc `projectId`), kèm trường `phase`: `'PRE_PROJECT'` | `'EXECUTION'`.
  - Mở rộng `PROJECT_TASK_STEPS` đầy đủ cho cả 2 giai đoạn:
    - **GĐ1 — Đấu thầu & Nhận dự án (`PRE_PROJECT`):**
      - `DT_B1`: `Đấu thầu B1 · Báo giá`
      - `DT_B2`: `Đấu thầu B2 · Lập dự toán`
      - `DT_B3`: `Đấu thầu B3 · Hồ sơ & Nộp thầu`
      - `DT_B4`: `Đấu thầu B4 · Ký Hợp đồng & Mở Dự án`
    - **GĐ2 — Triển khai Dự án (`EXECUTION`):** `B1`, `B2`, `B3`, `B4`, `B5`, `CHUNG` (như `SPEC-014`).
  - Khung mẫu mặc định `DEFAULT_PROJECT_TASK_TEMPLATE` gồm **13 đầu việc chuẩn** (4 đầu việc GĐ1 Đấu thầu `DT_B1`..`DT_B4` + 9 đầu việc GĐ2 Triển khai `B1`..`B5`).
    - Khi tạo **Gói thầu mới**: tự động sinh bộ khung toàn trình gắn `bidPackageId` (cả 2 giai đoạn để Leader chuẩn bị & phân công từ ngày đầu).
    - Khi **Chuyển Gói thầu sang Dự án** (`convertBidPackageToProject` / tạo Dự án chọn `sourceBidPackageId`): tự động gắn `projectId` vào toàn bộ `ProjectTask` hiện có của gói thầu đó (không sinh trùng khung mẫu thêm lần nữa; chỉ tự sinh nếu gói thầu trước đó chưa có task hoặc dự án tạo mới độc lập không qua đấu thầu).
    - Với Dự án tạo trực tiếp không qua gói thầu: có thể nạp bộ khung GĐ2 hoặc toàn trình tùy chọn; Leader luôn tự do thêm/sửa/xóa ở mọi bước.

- **`F2` — Backend Java 21 + PostgreSQL Schema & API Đấu thầu / Bảng việc chung:**
  - Cập nhật bảng `project_tasks`:
    - `project_id VARCHAR(64) NULL REFERENCES projects (id) ON DELETE CASCADE`
    - `bid_package_id VARCHAR(64) NULL REFERENCES bid_packages (id) ON DELETE CASCADE`
    - `phase VARCHAR(32) NOT NULL DEFAULT 'EXECUTION' CHECK (phase IN ('PRE_PROJECT', 'EXECUTION'))`
    - Mở rộng `CHECK` cho `step_code` thêm `'DT_B1', 'DT_B2', 'DT_B3', 'DT_B4'`.
    - Index `idx_project_tasks_bid_step (bid_package_id, step_code)`.
  - Bổ sung REST API cho Gói thầu & Bảng việc chung:
    - `GET /api/bid-packages/{bidId}/tasks`, `POST /api/bid-packages/{bidId}/tasks`, `POST /api/bid-packages/{bidId}/tasks/apply-template`, `PATCH /api/bid-packages/{bidId}/tasks/{taskId}`, `POST /api/bid-packages/{bidId}/tasks/{taskId}/claim`, `DELETE /api/bid-packages/{bidId}/tasks/{taskId}`.
    - `GET /api/tasks/workspace` (trả về toàn bộ đầu việc trên các Gói thầu & Dự án mà người dùng hiện tại có quyền thấy để hiển thị ở *Bảng việc chung*, kèm map `bidPackages` / `projects`).
  - Cập nhật `BiddingService.createBidPackage` (tự sinh khung mẫu toàn trình gắn `bidPackageId`) và `BiddingService.convertToProject` / `ProjectsService.create` (liên kết `projectId` cho các task của gói thầu gốc).
  - Cập nhật `AuthService.isUserInBidPackage`: Nhân viên (`STAFF`) tự động nhìn thấy Gói thầu nếu gói thầu đó có ít nhất 1 đầu việc mở chưa ai nhận (`assigneeId == null`) hoặc giao cho mình.

- **`F3` — Giao diện `Bảng việc chung`, Tab Kế hoạch ngay trong `Đấu thầu` & Khối 2 Giai đoạn trong Dự án:**
  - **1. Mục Sidebar mới `Bảng việc chung (Việc mở & Của tôi)` (`/my-tasks`):** Đặt ở nhóm *Toàn Công ty & Tiền Dự án* (cả Leader & Nhân viên đều thấy) để vừa đăng nhập vào là thấy tất cả đầu việc đang chờ nhận hoặc việc của mình trên **cả Đấu thầu lẫn Dự án đang triển khai**, bấm **"✋ Nhận việc"** hoặc **"Điền thông tin"** hoặc nhảy thẳng tới gói thầu / dự án chỉ bằng 1 click.
  - **2. Ngay trong chi tiết Gói thầu (`BiddingPage.jsx`):** Thêm nút/tab **"Kế hoạch & Giao việc (Toàn trình)"** đặt ngay trên đầu chi tiết Gói thầu (cạnh Stepper 4 bước) để xem, thêm, xóa, nhận việc và bấm phím tắt **"Mở Đấu thầu B1..B4 →"** hoặc (nếu đã lên dự án) **"Mở Cấp hàng B1..B5 →"**.
  - **3. Trong `ProjectTasksPage.jsx` của Dự án:** Hiển thị rõ 2 khu vực/lọc theo Giai đoạn: **GĐ1 — Đấu thầu & Nhận dự án (`DT_B1`..`DT_B4`)** và **GĐ2 — Triển khai & Cấp hàng (`B1`..`B5`, `CHUNG`)**, liên kết nhảy thẳng về `BiddingPage` (nếu GĐ1) hoặc `FulfillmentPage` (nếu GĐ2).

- **`F4` — Hợp nhất Báo cáo `Tổng quan Dự án` (`DashboardPage`) & `Báo cáo tổng Các dự án` lấy đủ cả 2 Giai đoạn:**
  - **Backend `ReportsService.getProjectOverview` & Core Domain `buildProjectOverviewReport`:**
    - Bổ sung `extractPreProjectTasks(linkedBids, projectMap, now)` vào tập `allTasks` (cùng `extractExecutionTasks` + toàn bộ `projectTasks` của dự án và gói thầu liên kết) khi tính `workloadPie`, `workloadPieActive` và `personnelProgress` cho **Biểu đồ 1 & Biểu đồ 2** trong `Tổng quan Dự án`.
  - **Backend `ReportsService.getPortfolio` & Core Domain `buildPortfolioReport`:**
    - Gồm cả `projectTasks` còn đang ở giai đoạn Gói thầu (có `bidPackageId` chưa có `projectId`) vào `workloadPie` & `personnelProgress` Toàn Công ty.
  - **Frontend `DashboardPage.jsx`:**
    - **Bỏ `executionOnly` trên `<TwoPhaseProgressChart />`** → hiển thị song song **Giai đoạn 1: Tiền dự án & Đấu thầu** và **Giai đoạn 2: Mua hàng, Giao nhận, Thi công & Bàn giao** trong Biểu đồ 3.
    - Cập nhật Thẻ KPI Tiến độ ở đầu trang hiển thị rõ **Tiến độ Tổng thể 2 Giai đoạn** (và chi tiết `Đấu thầu: X% · Triển khai: Y%`).

---

## 3. Hợp đồng Input / Output
- **Input API / Domain:**
  - `stepCode`: `'DT_B1' | 'DT_B2' | 'DT_B3' | 'DT_B4' | 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'CHUNG'`.
  - `phase`: `'PRE_PROJECT' | 'EXECUTION'` (tự suy ra `'PRE_PROJECT'` nếu `stepCode.startsWith('DT_')`, ngược lại `'EXECUTION'`, trừ khi truyền rõ).
  - `bidPackageId` hoặc `projectId`: bắt buộc ít nhất 1 trường hợp lệ.
- **Output:**
  - `getProjectOverview` trả về `workloadPie`, `workloadPieActive`, `personnelProgress` (chứa việc của **cả GĐ1 + GĐ2** + `projectTasks`) và `twoPhaseProgress` (chứa đủ `preProject` + `execution`).
- **Lỗi / Mã trạng thái:**
  - `400 INVALID_INPUT`: thiếu cả `projectId` và `bidPackageId`, `stepCode` không hợp lệ, `title` rỗng.
  - `403 FORBIDDEN`: Nhân viên thêm/xóa đầu việc hoặc sửa đầu việc của người khác.
  - `409 TASK_ALREADY_CLAIMED`: Đầu việc đã có người nhận trước khi nhân viên bấm nhận.

---

## 4. Ràng buộc & Edge Cases
- **Migration PostgreSQL bảng `project_tasks` đã có sẵn từ `SPEC-014`:** Do Docker PostgreSQL đã có bảng `project_tasks` với `project_id NOT NULL` và constraint `chk_step_code` cũ, Backend cần xử lý/nâng cấp tương thích (`ALTER TABLE project_tasks ALTER COLUMN project_id DROP NOT NULL`, cập nhật constraint `step_code`, thêm cột `bid_package_id`, `phase` idempotent khi khởi động hoặc script SQL) để không lỗi trên DB hiện có.
- **Chống đếm/tạo trùng đầu việc khi Chuyển giao Đấu thầu → Dự án:** Nếu Gói thầu đã có `project_tasks` (gắn `bidPackageId`), khi `convertToProject` chạy chỉ cập nhật `projectId` cho các task sẵn có, **không** sinh thêm bản sao khung mẫu đè lên.
- **Dự án tạo trực tiếp (không có `sourceBidPackageId`):** Trong `TwoPhaseProgressChart`, GĐ1 giữ thông báo rõ ràng hoặc tính theo `projectTasks` thuộc `PRE_PROJECT` nếu có.
- **Chống đếm trùng task trên Biểu đồ nhân sự:** Mỗi `TaskRecord` mang `id` duy nhất (`${bid.id}-s1`, `exec-proc-${id}`, `exec-ptask-${id}`).

---

## 5. Tiêu chí hoàn thành (DoD)
- [x] Core Domain (`npm test`): unit test cho đầu việc toàn trình (`bidPackageId` -> kế thừa `projectId`), `DT_B1..DT_B4`, `buildProjectOverviewReport` gộp cả 2 giai đoạn và không sinh trùng khi chuyển dự án PASS 100%.
- [x] Backend Java 21 (`mvnw.cmd -o test` & `package`): integration test cho `/api/bid-packages/{id}/tasks`, `/api/tasks/workspace`, chuyển tiếp task khi `convert-to-project`, và `overview-report` gồm cả 2 giai đoạn PASS 100%.
- [x] Frontend (`npm --prefix frontend test` & `build`): toàn bộ test cũ + mới cho `Bảng việc chung` (`/my-tasks`), tab Kế hoạch trong `BiddingPage`, `ProjectTasksPage` 2 giai đoạn, và `DashboardPage` hiển thị cả 2 giai đoạn PASS 100%.
- [x] Cập nhật `docs/plans/PLAN-015-...md` và `docs/INDEX.md` sang trạng thái `done`.
