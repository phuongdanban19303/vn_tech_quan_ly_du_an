---
id: SPEC-025
title: "Bỏ Chặn Bắt Buộc Tải File Khi Chuyển Bước & Nâng Cấp Tải Nhiều File / Nguyên Thư Mục Toàn Hệ Thống"
status: done
updated_at: 2026-12-23
---

# Đặc Tả Kỹ Thuật: SPEC-025 — Bỏ Chặn File Khi Chuyển Bước & Tải Nhiều File / Thư Mục Thông Minh

## 1. Mục tiêu
- Cho phép chuyển trạng thái / sang bước tiếp theo trong quy trình Đấu thầu (DT_B1–DT_B4) **mà không bị chặn bắt buộc phải tải file trước** (giảm nghẽn tiến độ khi người dùng cần cập nhật trạng thái trước, bổ sung chứng từ sau — đồng thời vẫn hiển thị cảnh báo mềm "Chưa có file đính kèm" để không quên).
- Nâng cấp trải nghiệm tải file trên toàn hệ thống thành **1 cơ chế dùng chung thông minh (`SmartFileUploader`)**: hỗ trợ chọn/kéo thả **nhiều file cùng lúc** và **nguyên cả thư mục (Folder nhiều tầng)**, giữ cấu trúc thư mục tương đối, tự lọc file rác, chống trùng lặp, tải song song có kiểm soát kèm thanh tiến trình và thử lại từng file lỗi.

## 2. Danh sách chức năng chính

### Nhóm A — Bỏ chặn bắt buộc tải file khi chuyển bước
- `F1` (**Gỡ chặn `MISSING_REQUIRED_FILE` ở Đấu thầu Bước 1–4 — Frontend & Backend**):
  - **B1 Báo giá (`bidding-steps-1-2.js:90`, `BiddingService.java:262`):** cho phép chuyển `sendStatus = 'da_gui'` khi chưa có file.
  - **B2 Lập dự toán (`bidding-steps-1-2.js:204`, `BiddingService.java:329`):** cho phép chuyển `status = 'completed'` khi chưa có file.
  - **B3 Thực hiện đấu thầu (`bidding-step3-docs.js:535`, `BiddingService.java:594`):** cho phép Admin duyệt hồ sơ (`status = 'approved'`) kể cả khi `files.length === 0`.
  - **B4 Ký hợp đồng (`bidding-step4-contract.js:102`, `BiddingService.java:706`):** cho phép chuyển `signStatus = 'da_ky'` khi chưa có file hợp đồng (vẫn kiểm tra `signerId` & `signedAt` như cũ).
  - **UX Cảnh báo mềm:** khi bước chưa có file, hiển thị badge/nhắc nhẹ *"Chưa đính kèm file — có thể bổ sung sau"* (màu vàng nhạt, **không** khóa nút hay báo lỗi đỏ).
  - *(Ghi chú phạm vi xác nhận: 2 chỗ chặn file ở Triển khai GĐ2 gồm `fulfillment-delivery.js:200` và `fulfillment-acceptance.js:481` / `FulfillmentService.java:1130` — đề xuất xác nhận ở Checkpoint 1 xem có mở luôn hay giữ nguyên).*

### Nhóm B — Thiết kế `SmartFileUploader` (Tải nhiều file & nguyên thư mục)
- `F2` (**Pure helper lọc, chuẩn hóa & gom cây thư mục `fileUploadQueue.js`**):
  - Chuẩn hóa đường dẫn tương đối (`relativePath`) từ `file.webkitRelativePath` hoặc `DataTransferItem.webkitGetAsEntry()` (kéo thả đệ quy thư mục nhiều cấp).
  - Tự động loại bỏ file rác hệ điều hành: `.DS_Store`, `Thumbs.db`, `desktop.ini`, và file tạm Office (`~$*`).
  - Kiểm tra chính sách: chặn đuôi nguy hiểm (`.exe`, `.bat`, `.cmd`, `.sh`, `.ps1`, `.msi`, `.js`, `.vbs`, `.scr`, `.com`), giới hạn `MAX_FILE_SIZE_BYTES = 25 MB/file`, giới hạn định dạng theo `accept` (nếu có).
  - Chống trùng lặp thông minh trong cùng 1 lần tải & so với `existingFiles` (cùng `relativePath`/`fileName` + `sizeBytes` → đánh dấu `duplicate` cho người dùng chọn bỏ qua hoặc tải ghi đè).
  - Hàm `groupFilesByFolder(entries)` gom file theo thư mục cha để hiển thị gọn gàng dạng cây thu gọn/mở rộng.
- `F3` (**Bộ điều phối tải lên song song có kiểm soát `uploadBatchWithConcurrency`**):
  - Tải đồng thời tối đa `CONCURRENCY = 3` file/lần (tránh nghẽn băng thông & tránh tăng vọt RAM trên máy chủ Ubuntu 5 GB).
  - Hỗ trợ trạng thái từng file: `queued` | `uploading` | `success` | `error` | `skipped` | `duplicate`.
  - Hỗ trợ **Retry** (thử lại riêng các file bị lỗi, không phải tải lại file đã thành công) và **Hủy hàng đợi (`AbortController`)**.
  - Lưu `relativePath` (tùy chọn) vào payload file metadata để Backend/UI hiển thị đúng cây thư mục (tương thích ngược 100% với các file cũ không có `relativePath`).
- `F4` (**UI Component dùng chung `<SmartFileUploader />` + `<AttachmentFolderTree />`**):
  - **2 chế độ hiển thị tối ưu không gian:**
    1. **Compact Inline (mặc định trong card/form):** 1 thanh gọn có **vùng kéo thả nhỏ** + 2 nút rõ ràng: **`Chọn nhiều file`** & **`Chọn thư mục`**.
    2. **Preview / Progress Modal (tự mở khi ≥ 2 file hoặc có thư mục):**
       - Hiển thị tóm tắt: *Tổng số file hợp lệ · Tổng dung lượng · File bỏ qua (rác/trùng/lỗi định dạng)*.
       - Hiển thị **cây thư mục thu gọn/mở rộng** (cho phép bỏ chọn từng file hoặc cả thư mục trước khi bấm **Bắt đầu tải lên**).
       - Thanh tiến trình tổng (`Đã tải X/Y file — Z%`) + trạng thái từng file + nút **`Thử lại file lỗi`** khi hoàn tất có lỗi.
  - **`<AttachmentFolderTree />`:** hiển thị danh sách file đã tải lên **nhóm theo thư mục** (nếu file có `relativePath`); các file lẻ không thuộc thư mục vẫn hiển thị chip gọn như cũ.
- `F5` (**Tích hợp đồng bộ trên toàn bộ điểm tải tài liệu**):
  - **Đấu thầu (4):** `Step1QuotationPanel`, `Step2EstimationPanel`, `Step3DocumentChecklist`, `Step4ContractPanel`
  - **Triển khai (5 component):** `Step1OrderFormModal`, `Step1ProcurementPanel`, `Step2DeliveryPanel`, `Step4ConstructionPanel`, `Step5AcceptancePanel`
  - **Công việc & Kho tài liệu (4):** `DailyTasksPage`, `ProjectTasksPage`, `DailyDocumentsPage`, `ProjectDocumentsPage`
  - *(Không áp dụng cho `AllocationsPage` & `ExcelImportModal` vì đó là luồng import bảng dữ liệu Excel).*
- `F6` (**Backend hỗ trợ `relativePath` & tương thích ngược**):
  - Trong `FileStorageService.java`, `BiddingService.java`, `FulfillmentService.java`: chấp nhận thêm trường tùy chọn `relativePath` (đã sanitize, chặn path traversal `..` / dấu `\` chuyển thành `/`) lưu kèm metadata JSON của attachment. Không cần đổi schema SQL PostgreSQL!

## 3. Hợp đồng Input / Output

- **Input (`prepareUploadEntries(fileItems, options)`):**
  - `fileItems`: `Array<{ file: File, relativePath?: string }>`
  - `options`: `{ acceptedExtensions?: string[], maxFileSizeBytes?: number, existingFiles?: Array<{ fileName: string, sizeBytes?: number, relativePath?: string }> }`
- **Output (`prepareUploadEntries`):**
  ```js
  {
    valid: Array<{ id, file, fileName, relativePath, folderPath, sizeBytes, ext }>,
    duplicates: Array<{ id, file, fileName, relativePath, sizeBytes, reason }>,
    rejected: Array<{ fileName, relativePath, sizeBytes, reasonCode, reason }>,
    ignoredJunkCount: Number,
    totalValidBytes: Number
  }
  ```
- **Output (`uploadBatchWithConcurrency`):**
  ```js
  {
    succeeded: Array<{ entryId, payload }>,
    failed: Array<{ entryId, errorMessage }>,
    cancelled: Boolean
  }
  ```
- **Attachment metadata (mở rộng tương thích ngược):**
  - Giữ nguyên toàn bộ trường hiện có (`id`, `fileId`, `fileName`, `mimeType`, `sizeBytes`, `url`, `version`, `uploadedAt`, `uploadedBy`).
  - Thêm tùy chọn: `relativePath` (VD: `"HoSoPhapLy/2026/GPKD.pdf"` hoặc `""` nếu tải file lẻ).
- **Lỗi / Mã trạng thái:**
  - `FILE_TOO_LARGE`: vượt `25 MB/file` → đánh dấu `rejected`, **không** làm hỏng các file hợp lệ còn lại.
  - `INVALID_FILE_TYPE`: sai định dạng hoặc thuộc danh sách cấm → đánh dấu `rejected`.
  - Bỏ chặn `MISSING_REQUIRED_FILE` ở 4 điểm Đấu thầu `DT_B1–DT_B4` (giữ mã lỗi trong `ErrorCode` cho tương thích ngược).

## 4. Ràng buộc & Edge Cases
- Kéo thả/chọn thư mục rỗng hoặc chỉ chứa file rác (`.DS_Store`, `Thumbs.db`) → hiện thông báo gọn *"Thư mục không có file hợp lệ nào."*
- File nằm trong thư mục con sâu 4–5 cấp (`A/B/C/D/file.pdf`) → sanitize path chuẩn POSIX `/`, chặn tuyệt đối `..` (path traversal) cả ở FE và BE.
- Kéo thả 50–100 file cùng lúc → hàng đợi tải tối đa `3` file song song; 1 file lỗi mạng không làm đứt các file còn lại; cho phép **Thử lại** chỉ riêng các file lỗi.
- Trình duyệt di động không hỗ trợ `webkitdirectory` → ẩn/fallback gọn về nút **`Chọn nhiều file`**, không báo lỗi JS.
- File đã tồn tại trước khi nâng cấp (không có `relativePath`) → hiển thị bình thường ở nhóm gốc, không bị lỗi render.
- Khi tài liệu đã được Admin **duyệt & khóa** (`approved` / locked) → vẫn khóa nút tải thêm/xóa như quy tắc hiện hành.
- Các bài test cũ của `Bidding` kiểm tra chặn thiếu file ở Bước 1–4 phải được cập nhật đồng bộ theo hành vi mới của `SPEC-025`.

## 5. Tiêu chí hoàn thành (DoD)
- [x] Chuyển được trạng thái / sang bước tiếp theo ở Đấu thầu Bước 1–4 khi chưa có file (cả FE domain & BE `BiddingService.java`), có cảnh báo mềm trên UI.
- [x] Có unit test đầy đủ cho `fileUploadQueue.js`, `uploadBatchWithConcurrency`, `<SmartFileUploader />`, và `<AttachmentFolderTree />` (RED → GREEN).
- [x] Đã tích hợp `<SmartFileUploader />` vào các màn hình tài liệu mục `F5`.
- [x] `sanitizeRelativePath` ở Backend chặn path traversal `..`, tương thích ngược 100% file cũ, không đổi schema SQL.
- [x] `npx vitest run --run` và `npm run build` trong `frontend/` PASS 100% + GitHub Actions CI biên dịch Backend Java PASS.
- [x] Cập nhật trạng thái `PLAN-025`, `SPEC-025` và `docs/INDEX.md`.
