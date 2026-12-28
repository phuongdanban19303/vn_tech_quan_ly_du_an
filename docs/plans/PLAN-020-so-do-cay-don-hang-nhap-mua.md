---
id: PLAN-020
spec: SPEC-020
status: done # pending | in-progress | done
updated_at: 2026-12-28
---

# Kế Hoạch Triển Khai: PLAN-020 — Sơ Đồ Cây Đơn Hàng Từ Đơn Nhập Mua

## 1. Phân rã Chức năng & Task (TDD)

- [x] **F1: Pure Logic dựng Sơ đồ Cây Đơn hàng (`buildProcurementOrderTree`)**
  - **File test:** `frontend/src/domain/procurement-order-tree.test.js`
  - **File code:** `frontend/src/domain/procurement-order-tree.js`
  - **Kiểm chứng:** `npm test -- --run src/domain/procurement-order-tree.test.js`

- [x] **F2 & F3: Nút "Mở sơ đồ" trên thẻ Đơn nhập mua (Bước 1) & Modal Sơ đồ Cây 4 chặng**
  - **File test:** `frontend/src/components/Fulfillment/Step1OrderTreeModal.test.jsx`
  - **File code:**
    - `frontend/src/components/Fulfillment/Step1OrderTreeModal.jsx` (Modal hiển thị sơ đồ cây phân nhánh B1 → B2 → Thi công → Nghiệm thu, có nút nhảy nhanh sang từng bước)
    - `frontend/src/components/Fulfillment/Step1ProcurementPanel.jsx` (Thêm nút `Mở sơ đồ` bên trái nút `Sửa đơn` và tích hợp `Step1OrderTreeModal`)
    - `frontend/src/pages/FulfillmentPage.jsx` (Truyền thêm `constructions`, `acceptance`, `onJumpToStep` cho `Step1ProcurementPanel`)
  - **Kiểm chứng:** `npm test -- --run src/components/Fulfillment/Step1OrderTreeModal.test.jsx` & `npm run build`
