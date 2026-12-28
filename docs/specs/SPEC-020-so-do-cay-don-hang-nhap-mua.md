---
id: SPEC-020
title: "Sơ Đồ Cây Đơn Hàng Toàn Trình Từ Đơn Nhập Mua (B1 → B2 → Thi công → Nghiệm thu)"
status: done
updated_at: 2026-12-28
---

# Đặc Tả Kỹ Thuật: SPEC-020 — Sơ Đồ Cây Đơn Hàng Từ Đơn Nhập Mua

## 1. Mục tiêu
- Giúp quản lý và nhân sự nhìn thấy ngay lập tức **chuỗi liên kết vòng đời của từng Đơn nhập mua** từ Bước 1 cho đến khi hoàn tất Bàn giao Nghiệm thu:
  `Đơn nhập mua (B1)` → `Đơn giao nhận (B2)` → `Phiếu thi công lắp đặt` → `Hồ sơ Bàn giao Nghiệm thu`.
- Bổ sung nút **"Mở sơ đồ"** đặt ngay trên mỗi thẻ đơn ở Bước 1 (bên trái nút **`Sửa đơn`**) để mở Modal trực quan hiển thị sơ đồ cây của riêng đơn hàng đó, xem tiến độ từng nhánh và nhảy nhanh sang bước tương ứng khi cần.

## 2. Danh sách chức năng chính
- `F1`: **Pure Logic dựng Sơ đồ Cây Đơn hàng (`buildProcurementOrderTree`)**
  - Đầu vào: `procurementBatch` (đơn B1), `deliveries` (danh sách giao nhận B2), `constructions` (danh sách phiếu thi công), `acceptance` (hồ sơ nghiệm thu dự án), `locations`, `partners`, `users`.
  - Truy vết liên kết phân cấp:
    - **Gốc (Cấp 1 — Nhập mua):** Mã đơn (`code`), tên đơn, NCC, người phụ trách, số mặt hàng, tổng tiền, trạng thái (`ordered` / `in_transit` / `received`).
    - **Nhánh Cấp 2 (Giao nhận B2):** Tất cả `deliveries` có `delivery.procurementBatchId === procurementBatch.id` (hiển thị mã đợt, điểm nhận, số lượng, người phụ trách, trạng thái giao nhận & chuyển tiếp kho tạm nếu có).
    - **Nhánh Cấp 3 (Thi công Lắp đặt):**
      - Gắn trực tiếp dưới từng đợt giao nhận B2 nếu `construction.deliveryBatchId === delivery.id`.
      - Hoặc gắn trực tiếp dưới đơn B1 (trường hợp giao thẳng / tạo thẳng từ đơn B1) nếu `construction.procurementBatchId === procurementBatch.id` và không có `deliveryBatchId`.
      - Hiển thị mã phiếu, tên công việc, điểm thi công, đội thợ / người phụ trách, trạng thái (`dang_nhan_lam` / `da_xong` / `khong_lam_duoc`).
    - **Nhánh Cấp 4 (Bàn giao Nghiệm thu):** Liên kết tới hồ sơ nghiệm thu (`acceptance`) của dự án — đối chiếu tiến độ hồ sơ (`chua_nop` / `chua_duoc_duyet` / `da_duoc_duyet`) và điều kiện đã đủ giao nhận/thi công của nhánh đó chưa.
  - Tính toán tóm tắt nhanh: tổng số đợt giao nhận, tổng số phiếu thi công (`đã xong / tổng`), trạng thái tổng thể của chuỗi.

- `F2`: **Nút "Mở sơ đồ" trên từng thẻ Đơn nhập mua (Bước 1)**
  - Trong `Step1ProcurementPanel.jsx`, tại cụm nút thao tác góc phải của mỗi thẻ đơn (nằm **ngay bên trái nút `Sửa đơn`**), thêm nút **`Mở sơ đồ`** (icon `GitFork` / `Network`).
  - Hỗ trợ cho cả Leader và Nhân viên (chỉ xem, không sửa dữ liệu).

- `F3`: **Modal "Sơ đồ cây Đơn hàng" trực quan & tương tác**
  - Hiển thị sơ đồ phân cấp 4 tầng rõ ràng bằng đường nối trực quan (trái → phải hoặc cây dọc phân nhánh theo từng đợt giao nhận → phiếu thi công → nghiệm thu).
  - Mỗi nút (node) trên cây hiển thị: Mã phiếu, Tiêu đề ngắn, Trạng thái bằng badge màu, Người phụ trách / Điểm triển khai, Số lượng mặt hàng.
  - Cho phép bấm vào từng chặng (hoặc nút **"Mở bước"**) để đóng Modal và chuyển thẳng sang tab Bước 2 / Thi công / Nghiệm thu tương ứng.
  - Nếu một chặng chưa phát sinh dữ liệu (ví dụ chưa có đợt giao nhận hoặc chưa có phiếu thi công), hiển thị node giữ chỗ trạng thái *"Chưa tạo"* kèm gợi ý bước tiếp theo.

## 3. Hợp đồng Input / Output
- **Input (`buildProcurementOrderTree(batch, context)`):**
  - `batch`: `Record<string, any>` (bắt buộc là object có `id`). Nếu `null`/`undefined` hoặc không hợp lệ → trả về `null` (hoặc ném `DomainError` tùy contract, ở UI xử lý an toàn `null`).
  - `context`: `{ deliveries?: Array, constructions?: Array, acceptance?: Object|Array|null, locations?: Array, partners?: Array, users?: Array }`.
- **Output:**
  ```js
  {
    procurement: { id, code, title, status, supplierName, assigneeName, totalAmount, itemCount, orderedAt, receivedAt },
    deliveries: [
      {
        id, code, title, status, locationName, assigneeName, itemCount,
        constructions: [
          { id, code, title, status, locationName, installerName, assigneeName, itemCount }
        ]
      }
    ],
    directConstructions: [ /* phiếu thi công gắn thẳng procurementBatchId không qua deliveryBatchId */ ],
    acceptance: {
      status, label, completedAt, documentCount,
      readyForAcceptance // true khi chuỗi giao nhận & thi công của đơn đã hoàn tất
    },
    summary: {
      deliveryCount, deliveredCount,
      constructionCount, constructionDoneCount
    }
  }
  ```

## 4. Ràng buộc & Edge Cases
- `deliveries`, `constructions`, `locations`, `partners`, `users` có thể `null`/`undefined`/mảng rỗng → chuẩn hóa về mảng rỗng, không crash.
- Đơn nhập mua chưa có giao nhận B2 → `deliveries: []`, vẫn hiển thị gốc B1 và các chặng sau ở trạng thái chờ/chưa tạo.
- Đơn chỉ gồm mặt hàng **Không lắp đặt (`requiresInstallation === false`)** → hiển thị nhánh Thi công là *"Không yêu cầu lắp đặt (Bỏ qua)"* và nối thẳng từ Giao nhận sang Nghiệm thu.
- Hỗ trợ cả `acceptance` dạng 1 object hoặc mảng các hồ sơ nghiệm thu của dự án.

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Có unit test kiểm chứng `buildProcurementOrderTree` (đầy đủ 4 chặng, thiếu chặng giữa, đơn không cần lắp đặt, đầu vào rỗng) và test UI bấm nút **"Mở sơ đồ"** mở Modal sơ đồ cây.
- [ ] Nút **"Mở sơ đồ"** hiển thị đúng vị trí bên trái nút **"Sửa đơn"** trên thẻ đơn Bước 1.
- [ ] `npm test` và `npm run build` trong `frontend/` PASS 100%.
- [ ] Đã cập nhật trạng thái trong `PLAN-020` và `docs/INDEX.md`.
