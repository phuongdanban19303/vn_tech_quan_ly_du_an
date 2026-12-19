---
id: PLAN-007
spec_id: SPEC-007
title: "Kế hoạch Triển khai Import Excel Toàn Hệ Thống & Trình Xem File Đính Kèm"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-16
---

# Kế Hoạch Thực Thi: PLAN-007 — Import Excel Toàn Hệ Thống & Xem File Đính Kèm

## 1. Phân rã Chức năng & Checklist Tiến độ

### Nhóm A — Core Domain & Unit Tests (`src/domain/`, `tests/`)
- [x] **T1 — Bộ phân tích Import Excel & File Mẫu cho 6 thực thể (`F1`)**
  - *Test:* `tests/excel-bulk-import.test.js`
  - *Code:* `src/domain/excel-bulk-import.js`, `src/domain/bidding-common.js`
  - *Chi tiết:* `buildEntityCsvTemplate`, `parseEntityImportText`, `parseEntityImportRows` cho `PROCUREMENT`, `DELIVERY`, `CONSTRUCTION`, `LOCATION`, `PARTNER`, `USER`; bảo toàn `mimeType`/`dataUrl`/`blobKey` trong `validateDocumentAttachment`.
  - *Lệnh kiểm chứng:* `npm test`

### Nhóm B — Hạ tầng Xem File & Modal Import Dùng Chung (`frontend/src/`)
- [x] **T2 — `fileStorage.js`, `FileViewerContext.jsx`, `FileViewerModal.jsx` & `ExcelImportModal.jsx` (`F2`, `F3`)**
  - *Code:* `frontend/src/utils/fileStorage.js`, `frontend/src/contexts/FileViewerContext.jsx`, `frontend/src/components/Common/FileViewerModal.jsx`, `frontend/src/components/Common/ExcelImportModal.jsx`, `frontend/src/services/dataStore.js`
  - *Chi tiết:* Đọc file thật sang `blobKey` + `dataUrl` (với safeguard `QuotaExceededError`), xem trực tiếp ảnh/PDF/text và phiếu thông tin cho file mẫu seed; Modal Import Excel dùng chung hỗ trợ `.xlsx`/`.csv`/Copy–Paste + tải file mẫu.

### Nhóm C — Gắn Import Excel (6 màn hình) & Xem File (8 vị trí)
- [x] **T3 — Gắn Import Excel & File Mẫu vào 6 màn hình (`F2`)**
  - *Code:* `Step1ProcurementPanel.jsx`, `Step2DeliveryPanel.jsx`, `Step4ConstructionPanel.jsx`, `LocationsPage.jsx`, `PartnersPage.jsx`, `UsersPage.jsx`, `FulfillmentPage.jsx`, `App.jsx`
- [x] **T4 — Gắn Click-to-View & Upload thật vào 100% 8 vị trí có file (`F3`)**
  - *Code:* `Step1QuotationPanel.jsx`, `Step2EstimationPanel.jsx`, `Step3DocumentChecklist.jsx`, `Step4ContractPanel.jsx`, `Step1ProcurementPanel.jsx`, `Step2DeliveryPanel.jsx`, `Step4ConstructionPanel.jsx`, `Step5AcceptancePanel.jsx`

### Nhóm D — Kiểm chứng & Chốt Tài liệu
- [x] **T5 — Cập nhật Vitest tests, chạy `npm test`, `npm --prefix frontend test`, `npm --prefix frontend run build` và chốt `SPEC-007`, `PLAN-007`, `docs/INDEX.md` sang `done`**
