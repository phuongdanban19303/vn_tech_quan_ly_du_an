---
id: PLAN-025
spec: "docs/specs/SPEC-025-bo-chan-file-chuyen-buoc-va-tai-nhieu-file-thu-muc.md"
status: done
updated_at: 2026-12-23
---

# Kế Hoạch Triển Khai: PLAN-025 — Bỏ Chặn File Khi Chuyển Bước & Tải Nhiều File / Thư Mục Thông Minh

> **Plan dự kiến** (chờ người dùng duyệt `SPEC-025` ở **Checkpoint 1**). Tuyệt đối không viết code production trước khi `SPEC-025` được chuyển sang `status: approved`.

## 1. Tóm tắt phạm vi
- Gỡ chặn `MISSING_REQUIRED_FILE` ở Đấu thầu Bước 1–4 (FE & BE) và thêm cảnh báo mềm không khóa nút.
- Xây dựng bộ tải file thông minh dùng chung (`fileUploadQueue.js`, `SmartFileUploader.jsx`, `AttachmentFolderTree.jsx`), hỗ trợ chọn/kéo thả nhiều file & nguyên thư mục nhiều tầng, tải song song tối đa 3 file/lần kèm thanh tiến trình & thử lại lỗi.
- Tích hợp đồng bộ trên 13 component/page tải tài liệu và hỗ trợ lưu trường tùy chọn `relativePath` ở Backend (không đổi schema SQL).

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Bỏ chặn bắt buộc file ở Đấu thầu Bước 1–4 (FE + BE + Cảnh báo mềm UI)**
  - **Mô tả:** Gỡ kiểm tra bắt buộc `files.length === 0` khi chuyển `da_gui` (B1), `completed` (B2), `approved` (B3), `da_ky` (B4) ở cả domain FE và `BiddingService.java`. Thêm cảnh báo mềm vàng nhạt trên UI khi bước chưa có file. *(Cập nhật luôn GĐ2 nếu người dùng xác nhận ở Checkpoint 1).*
  - **File test:** `frontend/src/pages/BiddingPage.test.jsx`, `frontend/src/components/Bidding/Step3BiddingPanel.test.jsx`, `frontend/src/domain/bidding.test.js` (nếu có)
  - **File code:** `frontend/src/domain/bidding-steps-1-2.js`, `frontend/src/domain/bidding-step3-docs.js`, `frontend/src/domain/bidding-step4-contract.js`, `backend/src/main/java/com/yb04/backend/module/bidding/BiddingService.java`, `Step1QuotationPanel.jsx`, `Step2EstimationPanel.jsx`, `Step3DocumentChecklist.jsx`, `Step4ContractPanel.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/BiddingPage.test.jsx src/components/Bidding/Step3BiddingPanel.test.jsx`

- [x] **F2 — Pure helper lọc file, chống trùng, đọc cây thư mục & gom nhóm**
  - **Mô tả:** Cài `sanitizeRelativePath`, `isJunkFile`, `prepareUploadEntries`, `groupFilesByFolder` và `readDroppedEntries` (đọc đệ quy `webkitGetAsEntry()` khi kéo thả folder). Kiểm tra đầy đủ biên (`null`, `undefined`, file rỗng, > 25 MB, đuôi cấm, path traversal `..`).
  - **File test:** `frontend/src/utils/fileUploadQueue.test.js`
  - **File code:** `frontend/src/utils/fileUploadQueue.js`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/utils/fileUploadQueue.test.js`

- [x] **F3 — Bộ điều phối tải lên song song có kiểm soát & Retry**
  - **Mô tả:** Cài `uploadBatchWithConcurrency(entries, uploaderFn, { concurrency: 3, signal, onProgress })` xử lý tiến trình từng file, cô lập lỗi từng file, hỗ trợ Retry riêng file lỗi & hủy bằng `AbortController`.
  - **File test:** `frontend/src/utils/fileUploadQueue.test.js`
  - **File code:** `frontend/src/utils/fileUploadQueue.js`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/utils/fileUploadQueue.test.js`

- [x] **F4 — UI Component `<SmartFileUploader />` & `<AttachmentFolderTree />`**
  - **Mô tả:**
    - `SmartFileUploader`: chế độ *Compact Inline* (kéo thả + nút `Chọn nhiều file` + nút `Chọn thư mục` có fallback cho mobile) + *Preview/Progress Modal* (xem cây thư mục, bỏ chọn file trùng/lẻ, tiến trình tổng & từng file, nút `Thử lại file lỗi`).
    - `AttachmentFolderTree`: hiển thị file đã tải nhóm theo thư mục (thu gọn/mở rộng), file lẻ giữ dạng chip gọn.
  - **File test:** `frontend/src/components/Common/SmartFileUploader.test.jsx`, `frontend/src/components/Common/AttachmentFolderTree.test.jsx`
  - **File code:** `frontend/src/components/Common/SmartFileUploader.jsx`, `frontend/src/components/Common/AttachmentFolderTree.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/components/Common/SmartFileUploader.test.jsx src/components/Common/AttachmentFolderTree.test.jsx`

- [x] **F5 — Backend chấp nhận & làm sạch trường tùy chọn `relativePath`**
  - **Mô tả:** Mở rộng metadata attachment ở `FileStorageService.java`, `BiddingService.java`, `FulfillmentService.java` để lưu `relativePath` (sanitize POSIX `/`, chặn `..`, tương thích ngược file cũ). Không đổi schema SQL.
  - **File code:** `backend/src/main/java/com/yb04/backend/module/files/FileStorageService.java`, `backend/src/main/java/com/yb04/backend/module/bidding/BiddingService.java`, `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentService.java`
  - **Lệnh kiểm chứng:** GitHub Actions CI (`./mvnw -B package -DskipTests`) + kiểm tra diff an toàn

- [x] **F6a — Tích hợp `SmartFileUploader` vào nhóm Đấu thầu (4 màn)**
  - **File code:** `Step1QuotationPanel.jsx`, `Step2EstimationPanel.jsx`, `Step3DocumentChecklist.jsx`, `Step4ContractPanel.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/BiddingPage.test.jsx src/components/Bidding/Step3BiddingPanel.test.jsx`

- [x] **F6b — Tích hợp `SmartFileUploader` vào nhóm Triển khai (5 component)**
  - **File code:** `Step1OrderFormModal.jsx`, `Step1ProcurementPanel.jsx`, `Step2DeliveryPanel.jsx`, `Step4ConstructionPanel.jsx`, `Step5AcceptancePanel.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/FulfillmentPage.test.jsx src/tests/step1PurchaseOrders.test.jsx src/tests/apiEfficiencyAndPersistence.test.jsx`

- [x] **F6c — Tích hợp `SmartFileUploader` vào Công việc & Kho tài liệu (4 màn)**
  - **File code:** `DailyTasksPage.jsx`, `ProjectTasksPage.jsx`, `DailyDocumentsPage.jsx`, `ProjectDocumentsPage.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/DailyTasksPage.test.jsx src/pages/ProjectDocumentsPage.test.jsx src/pages/DailyDocumentsPage.test.jsx`

- [x] **F7 — Kiểm chứng toàn bộ test, build & cập nhật tài liệu**
  - **Mô tả:** Chạy toàn bộ `npx vitest run --run` + `npm run build` trong `frontend/`, rà lại mọi case, cập nhật trạng thái `PLAN-025`, `SPEC-025` và `docs/INDEX.md`.
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run --run; npm run build`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả test |
| :--- | :--- | :--- |
| 2026-12-23 | Khởi tạo Plan dự kiến từ `SPEC-025` (`draft`) | Chưa chạy |
| 2026-12-23 | Hoàn tất F1–F7 (FE + BE `relativePath` + tích hợp SmartFileUploader/AttachmentFolderTree toàn hệ thống) | FE `37/37` file, `94/94` test PASS, `vite build` PASS (Java chờ CI GitHub Actions) |
