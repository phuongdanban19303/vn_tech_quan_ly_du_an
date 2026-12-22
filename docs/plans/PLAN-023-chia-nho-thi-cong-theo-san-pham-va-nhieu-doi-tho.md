---
id: PLAN-023
spec: "docs/specs/SPEC-023-chia-nho-thi-cong-theo-san-pham-va-nhieu-doi-tho.md"
status: done
updated_at: 2026-12-21
---

# Kế Hoạch Triển Khai: PLAN-023 — Chia Nhỏ Thi Công Lắp Đặt (Bước 4) Theo Từng Dòng Sản Phẩm & Nhiều Đội Thợ

> **Lưu ý:** Kế hoạch dự kiến đi kèm `SPEC-023` (đang ở trạng thái `draft`). Chưa viết file test hay code production cho đến khi người dùng duyệt cả `SPEC-023` và `PLAN-023`.

## 1. Tóm tắt phạm vi
- Phân rã đầy đủ 5 chức năng `F1..F5` của `SPEC-023` thành các task nguyên tử cho Domain (TDD), Backend Java 21 (`FulfillmentService.java`) và Frontend React (`Step4ConstructionPanel.jsx`).

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Domain Helper Tổng Hợp Nhu Cầu Lắp Đặt & Kiểm Tra Chia SL (`fulfillment-construction.js`)**
  - **Mô tả:** Viết các hàm pure logic:
    - `buildConstructionDemandSummary({ deliveries, procurements, constructions, allocations, products })`: lọc các dòng SP `Có lắp đặt`, tính `requiredQty`, `assignedQty`, `unassignedQty`, `completedQty`, `remainingQty`, `progressPct` và danh sách đội thợ `assignments[]` (tự hoàn trả phần chưa làm của phiếu `khong_lam_duoc`).
    - `validateConstructionItemAssignments(items, demandMap, editingTaskId)`: kiểm tra `qty >= 1`, `0 <= completedQty <= qty`, chặn giao vượt `unassignedQty`.
    - `applyPartialFailureToItems(items, completedByAlloc)`: giữ `completedQty` đã làm được khi bấm `Không làm được`.
  - **File test:** `frontend/src/domain/fulfillment-construction.test.js`
  - **File code:** `frontend/src/domain/fulfillment-construction.js`
  - **Lệnh kiểm chứng:** `npx.cmd vitest run --run src/domain/fulfillment-construction.test.js`

- [x] **F2 — Backend `FulfillmentService.java` Hỗ Trợ `completedQty`, Kiểm Tra Chặn Giao Vượt & Hoàn Trả SL**
  - **Mô tả:**
    - Mở rộng `validateOptionalConstructionItems` lưu đủ `{ allocationId, productId, productName, qty, completedQty }` vào `items_json`.
    - Kiểm tra `0 <= completedQty <= qty`, không cho tổng SL giao vượt quá tổng SL cần lắp của hạng mục/sản phẩm (loại trừ phần chưa làm của phiếu `khong_lam_duoc` và loại trừ chính phiếu đang sửa).
    - Khi cập nhật `constructionStatus = "da_xong"`, tự đồng bộ `completedQty = qty` nếu người dùng không truyền riêng `items`.
    - Cập nhật `syncAllocationsForProject` cộng dồn `completedQty` thực tế từ mọi phiếu (kể cả phiếu đang làm dở hoặc `khong_lam_duoc` có làm được một phần).
    - Tương thích ngược với các phiếu cũ `items = []`.
  - **File test:** (Kiểm chứng compile + test tích hợp / API qua Docker Compose).
  - **File code:** `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentService.java`
  - **Lệnh kiểm chứng:** `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`

- [x] **F3 — Giao Diện Tab 1: `Theo Sản phẩm & Tiến độ` Trong `Step4ConstructionPanel.jsx`**
  - **Mô tả:**
    - Thêm 2 tab chuyển chế độ xem (`Theo Sản phẩm & Tiến độ` mặc định | `Theo Phiếu / Đội thợ`).
    - Thêm thẻ tổng quan gọn phía trên: **Tổng cần lắp | Đã giao thợ | Chưa giao | Đã lắp xong (%)**.
    - Bảng gọn theo từng dòng sản phẩm `Có lắp đặt`: `Sản phẩm | Điểm lắp | Cần lắp | Đã giao | Đã xong (%) | Chưa giao | [+ Giao đội thợ]`.
    - Nút mũi tên `▸` xổ xuống xem danh sách các đội thợ đang nhận dòng SP đó (`TC-...`, tên đội, `completedQty/qty`, trạng thái, lý do nếu vướng).
  - **File test:** `frontend/src/components/Fulfillment/Step4ConstructionPanel.test.jsx`
  - **File code:** `frontend/src/components/Fulfillment/Step4ConstructionPanel.jsx`
  - **Lệnh kiểm chứng:** `npx.cmd vitest run --run src/components/Fulfillment/Step4ConstructionPanel.test.jsx`

- [x] **F4 — Form Tạo/Sửa Phiếu Thi Công Chọn Nhiều Dòng SP & Chia SL + Cập Nhật Tiến Độ**
  - **Mô tả:**
    - Trong modal tạo phiếu thi công: hiển thị danh sách dòng SP `Có lắp đặt` còn `unassignedQty > 0`, cho tích chọn nhiều dòng SP và nhập `SL giao đội này` (mặc định = `unassignedQty`, chặn vượt).
    - Bấm `+ Giao đội thợ` từ 1 dòng SP ở Tab 1 tự mở modal với dòng SP đó được tích sẵn và điền sẵn `unassignedQty`.
    - Trong Tab 2 (`Theo Phiếu / Đội thợ`): hiển thị bảng các dòng SP trong phiếu kèm ô cập nhật `SL đã lắp xong` (`completedQty / qty`), nút lưu tiến độ, nút **`Đã xong & Xác nhận bàn giao`** (`completedQty = qty`), và modal **`Không làm được`** cho nhập `SL đã làm được` trước khi dừng + lý do vướng.
  - **File test:** `frontend/src/components/Fulfillment/Step4ConstructionPanel.test.jsx`
  - **File code:** `frontend/src/components/Fulfillment/Step4ConstructionPanel.jsx`
  - **Lệnh kiểm chứng:** `npx.cmd vitest run --run src/components/Fulfillment/Step4ConstructionPanel.test.jsx`

- [x] **F5 — Kiểm Chứng End-to-End, Rebuild & Cập Nhật Tài Liệu**
  - **Mô tả:**
    - Chạy toàn bộ test liên quan ở frontend (`vitest run`), build `frontend/dist` (`npm.cmd run build`).
    - Rebuild & restart Docker Compose (`postgres`, `backend`, `nginx`), kiểm tra `/api/health`.
    - Đánh dấu `[x]` toàn bộ `PLAN-023`, chuyển `SPEC-023`, `PLAN-023` và `docs/INDEX.md` sang `done`.
  - **Lệnh kiểm chứng:** `npm.cmd run build` và `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-21 | Khởi tạo Plan dự kiến từ `SPEC-023` (`draft`) | Chưa chạy (chờ duyệt Spec & Plan) |
| 2026-12-21 | Hoàn thành F1–F5, rebuild frontend & backend Docker | `vitest`: 3/3 files (9/9 tests) PASS; `vite build` & Maven `BUILD SUCCESS`; `/api/health` 200 OK |
