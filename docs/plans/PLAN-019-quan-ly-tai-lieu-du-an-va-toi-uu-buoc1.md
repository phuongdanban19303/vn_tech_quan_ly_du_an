---
id: PLAN-019
spec: SPEC-019
status: pending # pending | in-progress | done
updated_at: 2026-12-21
---

# Kế Hoạch Triển Khai: PLAN-019 — Tối ưu Bước 1, Bỏ Chặn File Bước 1–4 & Quản Lý Tài Liệu Dự Án

## 1. Phân rã Chức năng & Task (TDD)

- [ ] **F1 & F2: Tối ưu Bước 1 (Thuế NCC, Checklist Hồ Sơ, Ghi chú) & Bỏ chặn file Bước 1–4**
  - **File test:** `frontend/src/domain/fulfillment-procurement.test.js` (hoặc `tests/project-documents.test.js`)
  - **File code:**
    - `backend/src/main/resources/db/schema-postgresql.sql` & `ProcurementBatchEntity.java` (`tax_type`, `expected_doc_types_json`)
    - `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentService.java` (lưu `taxType`, `expectedDocTypes`; bỏ `assertProcurementDocsComplete` ở Bước 1 và không chặn thiếu file ở Bước 1–4; giữ Bước 5)
    - `frontend/src/domain/fulfillment-procurement.js` (bổ sung `TAX_TYPES`, `expectedDocTypes`, bỏ chặn thiếu file khi `received`)
    - `frontend/src/components/Fulfillment/Step1OrderFormModal.jsx` & `Step1ProcurementPanel.jsx` (3 nút tích Thuế NCC, checklist giấy tờ NCC có, ghi chú chung, upload file tùy chọn)
  - **Kiểm chứng:** `vitest run` + kiểm tra compile/build.

- [ ] **F3: Domain & Backend `project_documents` (Hạn nộp, Lý do trễ hạn, Tự sinh từ Checklist Bước 1)**
  - **File test:** `frontend/src/domain/project-documents.test.js`
  - **File code:**
    - `frontend/src/domain/project-documents.js` (`DOC_UPLOAD_STATUSES`, `DOC_DEADLINE_STATUSES`, `evaluateDocumentStatus`, `summarizeProjectDocuments`, `buildDocumentsFromProcurementBatch`)
    - `backend/src/main/resources/db/schema-postgresql.sql` (bảng `project_documents`)
    - `backend/src/main/java/com/yb04/backend/entity/ProjectDocumentEntity.java`
    - `backend/src/main/java/com/yb04/backend/repository/ProjectDocumentRepository.java`
    - `backend/src/main/java/com/yb04/backend/module/documents/ProjectDocumentsService.java` & `ProjectDocumentsController.java`
    - Đồng bộ tự động sinh/cập nhật `project_documents` khi tạo/sửa lô ở `FulfillmentService.java`
  - **Kiểm chứng:** `vitest run --run src/domain/project-documents.test.js`

- [ ] **F4: Sidebar Menu, Router & Trang "Quản lý Tài liệu Dự án" + Báo cáo Tổng quan + Nút "Đi đến vị trí"**
  - **File test:** `frontend/src/pages/ProjectDocumentsPage.test.jsx`
  - **File code:**
    - `frontend/src/components/Layout/Sidebar.jsx`, `Topbar.jsx`, `frontend/src/utils/router.js` (thêm tab `documents` — "Quản lý Tài liệu Dự án")
    - `frontend/src/services/backendAdapter.js`, `dataStore.js`, `App.jsx` (nạp/lưu `projectDocuments` & điều hướng "Đi đến vị trí" tới đúng Dự án/Gói thầu + đúng Bước)
    - `frontend/src/pages/ProjectDocumentsPage.jsx` (KPI báo cáo tổng quan, bộ lọc Giai đoạn/Bước/Trạng thái, tải file lên kèm ô **Lý do trễ hạn (không bắt buộc)** khi quá hạn, nút **"Đi đến vị trí"**)
  - **Kiểm chứng:** `vitest run --run src/pages/ProjectDocumentsPage.test.jsx` & `npm run build`
