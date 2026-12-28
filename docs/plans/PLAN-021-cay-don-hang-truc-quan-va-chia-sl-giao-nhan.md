---
id: PLAN-021
spec: SPEC-021
status: done # pending | in-progress | done
updated_at: 2026-12-28
---

# Kế Hoạch Triển Khai: PLAN-021 — Sơ Đồ Cây Phân Nhánh Tương Tác & Chia SL Sản Phẩm Bước 2

## 1. Phân rã Chức năng & Task (TDD)

- [x] **F1: Sơ đồ cây phân nhánh Top-Down, Panel Chi tiết từng Node & Nút "Đi đến vị trí" (cuộn & highlight đúng đơn)**
  - **File test:** `frontend/src/domain/procurement-order-tree.test.js`, `frontend/src/components/Fulfillment/Step1OrderTreeModal.test.jsx`
  - **File code:**
    - `frontend/src/domain/procurement-order-tree.js` (bổ sung `items`, `note`, `documentCount` cho từng node B1 / B2 / B3-B4 / B5)
    - `frontend/src/components/Fulfillment/Step1OrderTreeModal.jsx` (vẽ cây phân nhánh Top-Down, click vào node hiện Panel Chi tiết + nút `Đi đến vị trí` truyền `{ step, targetId }`)
    - `frontend/src/pages/FulfillmentPage.jsx`, `Step1ProcurementPanel.jsx`, `Step2DeliveryPanel.jsx`, `Step4ConstructionPanel.jsx` (hỗ trợ `focusTarget` cuộn tới và highlight đúng đơn/phiếu)
  - **Kiểm chứng:** `vitest run --run src/domain/procurement-order-tree.test.js src/components/Fulfillment/Step1OrderTreeModal.test.jsx`

- [x] **F2 & F3: Pure Logic & Giao diện 3 cột (`Đã nhận - Nhận - Tổng`) + nút `Nhận tất cả` ở Bước 2**
  - **File test:** `frontend/src/domain/procurement-delivery-balance.test.js`
  - **File code:**
    - `frontend/src/domain/fulfillment-pull-through.js` (`computeProcurementDeliveryBalances`)
    - `frontend/src/components/Fulfillment/Step2DeliveryPanel.jsx` (bảng 3 cột `Đã nhận | Nhận | Tổng (Còn lại / Tổng đơn)` tự trừ realtime khi nhập, mặc định 100% SL còn lại, nút `Nhận tất cả`)
  - **Kiểm chứng:** `vitest run --run src/domain/procurement-delivery-balance.test.js` & `npm run build`
