---
id: SPEC-017
title: "Modal Khung Mẫu 2 Giai Đoạn, Nút Thực Hiện Công Việc Trỏ Đúng Bước & Bảng Kanban Công Việc"
status: done
updated_at: 2026-12-19
---

# Đặc Tả Kỹ Thuật: SPEC-017 — Modal Khung Mẫu 2 Giai Đoạn, Điều Hướng Thực Hiện Công Việc & Bảng Kanban

## 1. Mục tiêu
- **Sửa triệt để lỗi bấm `Nạp khung mẫu` không thấy khung mẫu hiện lên:**
  - Khi Leader bấm **`Nạp khung mẫu 2 Giai đoạn`** trong màn `Kế hoạch & Giao việc`, hệ thống phải **mở ngay Modal Khung mẫu 2 Giai đoạn** hiển thị đầy đủ 13 đầu việc mẫu (`GĐ1 · Đấu thầu` + `GĐ2 · Triển khai`) để xem trước, tích chọn/bỏ, gán sẵn nhân sự/hạn hoàn thành rồi mới xác nhận nạp (thay vì chạy ngầm dễ bị bỏ qua do `skip_if_exists` hoặc ẩn nút khi đang lọc `Tất cả`).
  - Đồng bộ lại cách đọc `workspaceTasksData.scopes` từ Backend trong `App.jsx` và đảm bảo sau khi nạp xong, danh sách & bộ đếm cập nhật tức thì trên màn hình (tự thông báo rõ số đầu việc đã thêm mới).
- **Trỏ thẳng từ từng đầu việc sang đúng Bước thực hiện trong 2 Giai đoạn:**
  - Khi nhấn vào bất kỳ đầu mục công việc nào (hoặc nhấn nút thao tác ngay trên dòng/thẻ), hiển thị **Chi tiết Công việc** và nút **`Thực hiện công việc này`** trỏ chính xác đến:
    - **GĐ1 Đấu thầu (`DT_B1`..`DT_B4`)**: mở đúng Gói thầu tại `Đấu thầu & Nhận dự án` và chuyển thẳng vào đúng **Bước 1..4** tương ứng.
    - **GĐ2 Triển khai (`B1`..`B5`)**: mở đúng Dự án tại `Quy trình Cấp hàng (5 Bước)` và chuyển thẳng vào đúng **Bước 1..5** tương ứng (nếu gói thầu chưa chuyển giao sang Dự án thì trỏ tới Bước 4 Đấu thầu kèm chỉ dẫn rõ ràng).
    - **Việc chung (`CHUNG`)**: mở thẳng phần cập nhật kết quả / tệp đính kèm của đầu việc đó.
- **Bổ sung chế độ hiển thị Bảng Kanban theo Trạng thái:**
  - Cho phép chuyển đổi ngay trên màn `Kế hoạch & Giao việc` giữa 2 góc nhìn: **`Theo Bước`** và **`Bảng Kanban`** (4 cột trạng thái: `Chờ nhận việc`, `Cần làm`, `Đang thực hiện`, `Hoàn thành`), hỗ trợ thêm nhanh việc trên cột (Leader), bấm mở chi tiết & thực hiện việc, nhận việc ngay trên thẻ và cảnh báo trễ hạn.

---

## 2. Phạm vi & Danh sách chức năng chính

- **`F1`: Core Domain (`project-tasks.js`) & Backend (`ProjectTasksService`, `ProjectTasksController`, `BidTasksController`)**
  - Mở rộng helper ở Core Domain:
    - `resolveTaskExecutionTarget(task, bidPackages, projects)`: phân giải chính xác đích điều hướng từ 1 đầu việc (`phase`, `stepCode`, `bidPackageId`, `projectId`, `stepNumber`, `canOpenExecutionStep`, `reasonIfBlocked`).
    - `buildTasksFromTemplateItems(selectedItems, options)`: chuẩn hóa danh sách đầu việc được chọn từ modal khung mẫu (kiểm tra `stepCode`, `title`, `assigneeId` active, `dueDate`, chống trùng lặp nếu chế độ `skip_existing_titles`).
  - Mở rộng Backend endpoint `POST /api/projects/{id}/tasks/apply-template` và `POST /api/bid-packages/{id}/tasks/apply-template`:
    - Hỗ trợ payload `{ mode, items }`: nếu truyền mảng `items` đã chọn từ Modal Khung mẫu thì validate & lưu chính xác các mục đó; nếu không truyền `items` vẫn tương thích ngược sinh toàn bộ khung mẫu chuẩn.
    - Sửa trường hợp `skip_if_exists` bị kẹt khi gói thầu/dự án mới có việc ở 1 giai đoạn: hỗ trợ `mode = "fill_missing"` (chỉ thêm những đầu việc mẫu chưa có) hoặc trả về danh sách + số lượng thực tế đã thêm.

- **`F2`: Sửa Bug & Nâng cấp UX Nút `Nạp khung mẫu 2 Giai đoạn` (Modal Chọn Khung Mẫu)**
  - Nút **`Nạp khung mẫu 2 Giai đoạn`** hiển thị cho Leader ở cả chế độ đang lọc 1 Gói thầu/Dự án lẫn chế độ `Tất cả Gói thầu & Dự án` (khi có ít nhất 1 Gói thầu/Dự án).
  - Bấm nút sẽ **mở Modal `Khung mẫu Đầu việc 2 Giai đoạn`**:
    - Dropdown chọn Gói thầu / Dự án đích (mặc định chọn đúng scope đang lọc).
    - Hiển thị đủ 13 đầu việc chia nhóm **`GĐ1 · Đấu thầu (4 việc)`** và **`GĐ2 · Triển khai (9 việc)`**, đánh dấu trạng thái *"Đã có trên gói/dự án"* nếu tiêu đề tương ứng đã tồn tại để tránh tạo trùng.
    - Có nút `Chọn tất cả`, `Bỏ chọn`, `Chỉ chọn việc còn thiếu`, chọn người phụ trách & hạn hoàn thành nhanh cho từng dòng trước khi bấm **`Nạp X đầu việc vào kế hoạch`**.
  - Sửa `App.jsx` đọc chuẩn `workspaceTasksData?.scopes?.projects` và `workspaceTasksData?.scopes?.bidPackages`; cập nhật câu thông báo trống trong `ProjectTasksPage.jsx` thành `"Nạp khung mẫu 2 Giai đoạn"`.

- **`F3`: Bấm vào Đầu việc & Nút `Thực hiện công việc này` Trỏ Đúng Bước (2 Giai đoạn)**
  - Bổ sung **Modal / Ngăn Chi tiết & Thực hiện Đầu việc** khi bấm vào tiêu đề hoặc thân card đầu việc (mở được cho cả **Leader** và **Nhân viên**):
    - Hiển thị đầy đủ: Tiêu đề, Mô tả hướng dẫn, Gói thầu/Dự án nguồn, Bước thuộc giai đoạn nào, Người phụ trách, Hạn hoàn thành, Trạng thái, Kết quả ghi chú, Tệp đính kèm.
    - Hiển thị nút hành động chính nổi bật: **`Thực hiện công việc này (Bước ĐT B1..4)`** hoặc **`Thực hiện công việc này (Bước B1..5)`** ngay trên modal **và** nút nhanh ngay trên từng dòng/thẻ đầu việc.
    - Nhân viên chưa nhận việc có thể bấm **`Nhận việc & Thực hiện ngay`**; nếu đã là việc của mình hoặc Leader có thể bấm **`Thực hiện công việc này`** để chuyển thẳng tới bước đó hoặc cập nhật tiến độ + đính kèm tệp ngay trong modal.
  - Nâng cấp `BiddingPage.jsx` nhận prop `initialStep` và `jumpStamp` từ `App.jsx` để khi bấm vào việc `DT_B1`..`DT_B4` sẽ chuyển đúng sang Gói thầu đó, tab `Quy trình Đấu thầu (4 Bước)` và mở ngay đúng Bước `1`, `2`, `3`, hoặc `4`.

- **`F4`: Chế độ Hiển thị `Bảng Kanban` theo Trạng thái tại `Kế hoạch & Giao việc`**
  - Thêm thanh chuyển đổi view: **`Theo Bước`** | **`Bảng Kanban`** ngay trong khu vực điều khiển của `ProjectTasksPage.jsx`.
  - Bảng Kanban gồm **4 cột trạng thái**:
    1. **Chờ nhận việc** (`status === 'pending' && !assigneeId`)
    2. **Cần làm** (`status === 'pending' && assigneeId`)
    3. **Đang làm** (`status === 'in_progress'`)
    4. **Hoàn thành** (`status === 'completed'`)
  - Mỗi cột hiển thị chấm tròn màu, tiêu đề, tổng số thẻ trong cột, nút **`+`** (chỉ Leader) để mở modal tạo nhanh đầu việc (mặc định mở tạo mới); khu vực danh sách thẻ cuộn gọn gàng, hỗ trợ thông báo *"Không có việc"* khi cột trống.
  - Mỗi **Thẻ Kanban** hiển thị:
    - Mã gói thầu/dự án + badge bước (`DT_B1..DT_B4`, `B1..B5`, `CHUNG`).
    - Tiêu đề đầu việc (click để mở Chi tiết & nút `Thực hiện công việc này`).
    - Avatar chữ cái viết tắt (2 ký tự) + tên người phụ trách (hoặc badge `Chờ nhận việc` + nút `Nhận việc`).
    - Hạn hoàn thành (`dueDate`) + cảnh báo đỏ **`Quá hạn X ngày`** (nếu chưa xong và quá hạn) hoặc **`Xong trễ X ngày`** (nếu hoàn thành sau hạn).
    - Nút nhanh **`Thực hiện →`** trỏ đúng bước, và nút chuyển trạng thái nhanh (`Bắt đầu làm` / `Hoàn thành`) cho người được giao hoặc Leader.

---

## 3. Hợp đồng Input / Output (Interface / Data shape)
- **Apply Template Payload (`POST /api/.../tasks/apply-template`):**
  - Request (tương thích ngược):
    ```json
    {
      "mode": "append | skip_if_exists | fill_missing",
      "items": [
        {
          "stepCode": "DT_B1",
          "title": "Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư",
          "description": "...",
          "assigneeId": "user-2",
          "dueDate": "2026-12-25"
        }
      ]
    }
    ```
  - Response: danh sách `ProjectTaskEntity[]` hiện tại của Gói thầu / Dự án sau khi nạp (được bọc trong `ApiResponse`).
- **Task Navigation Target (`resolveTaskExecutionTarget`):**
  - Input: `task`, `bidPackages`, `projects`.
  - Output: `{ phase: 'PRE_PROJECT' | 'EXECUTION' | 'GENERAL', stepCode, stepNumber: 1..5 | null, bidPackageId, projectId, canJumpToStep: boolean, blockedReason: string }`.

---

## 4. Ràng buộc & Edge Cases
- Nếu `items` truyền vào `apply-template` rỗng (`[]`), trả lỗi `400 INVALID_INPUT` rõ ràng (*"Vui lòng chọn ít nhất 1 đầu việc từ khung mẫu."*).
- Nếu một item trong `items` thiếu `title`, sai `stepCode`, hoặc `assigneeId` không tồn tại / đã khóa, trả `400 INVALID_INPUT`.
- Nếu `dueDate` sai định dạng ngày ISO/YYYY-MM-DD, trả `400 INVALID_INPUT`.
- Đầu việc `GĐ2 (B1..B5)` nằm trên gói thầu chưa chuyển sang Dự án (`!projectId` và `!linkedProjectId`): không crash hay chuyển sang dự án nhầm; nút `Thực hiện công việc này` chuyển về Gói thầu (Bước 4 ký HĐ) hoặc hiện thông báo hướng dẫn chuyển giao sang Dự án trước.
- Nhân viên (`STAFF`): trong cả `Theo Bước` và `Bảng Kanban`, chỉ thấy Gói thầu/Dự án hợp lệ, chỉ sửa/chuyển trạng thái trên việc của mình (`assigneeId === currentUser.id`) và tự nhận việc mở (`!assigneeId`), không thấy nút `+` hay nút `Nạp khung mẫu`.

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Core Domain (`npm test`) PASS 100% với unit test cho `resolveTaskExecutionTarget` và `buildTasksFromTemplateItems`.
- [ ] Backend Java (`backend\mvnw.cmd -f backend\pom.xml -o package`) PASS 100% kiểm thử `apply-template` hỗ trợ `items` + `fill_missing` và đóng gói JAR thành công.
- [ ] Frontend Vitest (`npm --prefix frontend test`) & `vite build` PASS 100%, kiểm chứng đủ: Modal Khung mẫu hiện đủ 13 việc & nạp vào danh sách; Click vào đầu việc hiện nút `Thực hiện công việc này` nhảy đúng bước cả GĐ1 (`DT_B1..DT_B4`) và GĐ2 (`B1..B5`); Chuyển đổi mượt sang `Bảng Kanban` 4 cột.
- [ ] Đã cập nhật trạng thái `done` trong `SPEC-017`, `PLAN-017`, và `docs/INDEX.md`.
