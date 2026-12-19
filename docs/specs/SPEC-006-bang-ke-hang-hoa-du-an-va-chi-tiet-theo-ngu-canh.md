---
id: SPEC-006
title: "Mô hình 2 Tầng: Bảng kê Hàng hóa Dự án (Import Excel) & Theo dõi Tiến độ Sản phẩm theo Ngữ cảnh"
status: done # draft | approved | done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-006 — Bảng kê Hàng hóa Dự án (Import Excel) & Theo dõi Tiến độ Sản phẩm theo Ngữ cảnh

## 1. Mục tiêu & Định hướng Trọng tâm
- **Định hướng cốt lõi:** Hệ thống tập trung **100% vào quản lý công việc, tiến độ triển khai và các chi phí bên ngoài sản phẩm** (vận chuyển, kho tạm, bốc xếp, thuê thợ/phụ cấp thi công). **Không đi sâu vào kế toán sản phẩm** (không bắt buộc nhập đơn giá, không làm bảng đối soát giá trị/công nợ hàng hóa nặng nề).
- Kết hợp ưu điểm của mô hình **Lô hàng (`SPEC-005`)** (nhập liệu nhẹ, nhanh) với việc **hiển thị chi tiết sản phẩm đúng chỗ cần** (biết trường nào nhận món nào, kho tạm đang giữ chính xác bao nhiêu chiếc, và món nào đang chậm tiến độ/vướng lắp đặt).
- **Không bắt nhân viên gõ tay 86 dòng:**
  - **Tiếp tục bỏ hẳn** tab `Sản phẩm / Thiết bị` ở Danh mục Nền.
  - **Mở lại đúng 1 tab** trong **`Triển khai Dự án`**: **`Bảng kê Hàng hóa Dự án`** với tính năng **Import 1-click từ Excel (`.xlsx` / `.csv` / `.tsv` hoặc Copy–Paste thẳng từ Excel)** chỉ lấy các cột phục vụ triển khai (`Tên hàng hóa`, `ĐVT`, `Số lượng`, `Điểm trường`, `Có LĐ / Không LĐ`, `Nguồn gốc`).
- **Chi tiết sản phẩm ẩn mặc định, mở đúng ngữ cảnh:**
  - **Bước 1 (Nhập mua):** Tạo gọn theo Lô hàng, tùy chọn tick nhanh các mặt hàng thuộc lô; card Lô có nút thu gọn/mở rộng **`Xem SP trong lô (N)`**.
  - **Bước 2 (Giao nhận):** Giao đủ 100% giữ gọn theo Lô; **khi gửi kho tạm `> 0%`** hiện bảng ghi SL thực nhận & SL gửi kho tạm từng món để sau này đi lấy hàng không bị sót; card Lô hiển thị badge tóm tắt món đang nằm kho tạm + nút xem chi tiết SP.
  - **Bước 3 (Phân loại LĐ):** Giữ bảng gọn theo Lô hàng, có nút mở rộng xem danh sách SP thuộc lô.
  - **Tổng quan Dự án (`DashboardPage`):** Giữ 4 biểu đồ tiến độ & chi phí ngoài sản phẩm + Phễu theo Lô, thêm thẻ gọn **"Mặt hàng cần theo dõi tiến độ"** (chỉ lọc các món đang gửi kho tạm, chưa giao đủ SL hoặc gặp vướng mắc lắp đặt).
  - **Cây Địa điểm Triển khai (`LocationsPage`):** Hiển thị danh sách thiết bị & số lượng theo từng Trường/Điểm trường (gọn nhẹ, bỏ cột thành tiền kế toán để tập trung vào tiến độ giao nhận & lắp đặt).

---

## 2. Phạm vi & Danh sách chức năng chính

### `F1` — Bộ phân tích & Import Bảng kê Hàng hóa Dự án từ Excel (`src/domain/project-bom-import.js`)
- Pure domain module (zero external dependency) hỗ trợ phân tích bảng kê từ:
  - **File `.csv` / `.tsv`** (hỗ trợ UTF-8 BOM, dấu phân cách `,`, `;`, `\t`, chuỗi có ngoặc kép).
  - **Copy–Paste trực tiếp từ Excel** (dữ liệu phân tách Tab `\t`).
  - **File `.xlsx`** (đọc chuẩn OOXML dùng `DecompressionStream('deflate-raw')` trên trình duyệt / `zlib` trên Node.js).
- **Tự động nhận diện đúng các cột phục vụ vận hành & tiến độ** (không bắt buộc đơn giá/thành tiền):
  - `Tên hàng hóa / Thiết bị` *(bắt buộc)*
  - `Ký mã hiệu / Mã` *(tùy chọn — tự sinh mã ngắn nếu để trống)*
  - `ĐVT` *(tùy chọn — mặc định `Chiếc`)*
  - `Số lượng` *(bắt buộc, số nguyên dương > 0)*
  - `Điểm triển khai / Trường` *(tùy chọn — tự khớp tên hoặc mã nút lá trên Cây Địa điểm)*
  - `Nguồn gốc` *(tùy chọn — tự suy diễn `IMPORTED` / `DOMESTIC_VN` để nhắc chứng từ CO-CQ/GTCNXX ở Bước 1)*
  - `Phân loại LĐ` *(tùy chọn — tự suy diễn `Có LĐ` / `Không LĐ` theo tên hàng: TV/Bếp/Điều hòa → `Có LĐ`; Chăn màn/Thảm/Y tế → `Không LĐ`)*
  - *(Nếu file Excel có cột Đơn giá thì bỏ qua hoặc lưu tùy chọn `0`, không hiển thị/không yêu cầu trên giao diện vận hành.)*
- Hỗ trợ 2 chế độ nhập: `append` *(mặc định — thêm mới / cập nhật dòng trùng mã)* và `replace` *(thay thế toàn bộ bảng kê dự án)*.
- Trả về `{ validRows, errorRows, summary: { totalRows, totalQty, installCount, nonInstallCount } }` để xem Preview gọn trước khi lưu.

### `F2` — Tab `Bảng kê Hàng hóa Dự án` (Tập trung Tiến độ & Phân bổ Điểm trường)
- Bổ sung đúng 1 mục trong nhóm **`Triển khai Dự án`** trên `Sidebar.jsx`:
  - `Tổng quan Dự án` · `Quy trình Cấp hàng (5 Bước)` · **`Bảng kê Hàng hóa Dự án`** · `Cây Địa điểm Triển khai`
  - **Vẫn bỏ hẳn** `Sản phẩm / Thiết bị` ở Danh mục Nền.
- Giao diện `Bảng kê Hàng hóa Dự án` (`AllocationsPage.jsx` tinh gọn theo hướng vận hành):
  - Nút **`Import từ Excel / Dán bảng`** (Modal upload `.xlsx`/`.csv`, dán bảng từ Excel, tải file `.csv` mẫu chuẩn, xem trước Preview) và nút **`+ Thêm 1 mặt hàng`** (thêm thẳng vào dự án).
  - Bảng hiển thị tinh gọn **không có cột Đơn giá / Thành tiền kế toán**, chỉ tập trung vào:
    - *Tên hàng hóa & Mã* · *ĐVT* · *Tổng SL* · *Đã giao / Đã lắp* · *Nguồn gốc (B1)* · *Có LĐ / Không LĐ (B3)* · *Trạng thái tiến độ* · *Điểm triển khai*.
  - Bộ lọc nhanh: `Tất cả` · `Có LĐ` · `Không LĐ` · `Cần theo dõi (Chưa giao đủ / Kho tạm / Lỗi lắp)`.
- Tinh gọn tương tự trên `LocationsPage.jsx` (Cây Địa điểm): ẩn cột `Thành tiền` kế toán, hiển thị trực quan *Tên hàng hóa*, *Mã*, *SL cần cấp*, *ĐVT*, *Nhóm LĐ* và *Trạng thái giao/lắp*.

### `F3` — Chi tiết Sản phẩm theo Ngữ cảnh trong Quy trình 5 Bước (`Step 1`, `Step 2`, `Step 3`)
- **Bước 1 (`Step1ProcurementPanel.jsx`):**
  - Form tạo Lô giữ gọn theo Lô hàng, thêm khu vực thu gọn **"Gắn mặt hàng từ Bảng kê (tùy chọn)"** cho phép tick nhanh SP thuộc lô (tự điền gợi ý `quantitySummary` nếu trống).
  - Trên card Lô: ẩn mặc định danh sách SP, hiện nút **`Xem SP trong lô (N)`** để bấm mở xem nhanh.
- **Bước 2 (`Step2DeliveryPanel.jsx`):**
  - Form giao nhận giữ gọn theo Lô + chia `%` kho tạm + chi phí vận chuyển/phát sinh.
  - **Khi gửi kho tạm `> 0%` và lô có gắn SP:** tự động mở bảng nhỏ **"Chi tiết SL gửi kho tạm từng món"** (`siteReceivedQty`, `offsiteStoredQty`) để ghi rõ kho tạm đang giữ bao nhiêu chiếc/bộ của từng mặt hàng.
  - Trên card Đợt giao nhận: hiện thanh `%`, badge tóm tắt món gửi kho tạm (nếu có) và nút **`Xem chi tiết SP (N)`**.
- **Bước 3 (`Step3ClassificationPanel.jsx`):**
  - Giữ bảng gọn theo **Lô hàng**; lô nào có gắn SP sẽ có nút mũi tên `>` để xổ nhanh danh sách SP bên trong lô.

### `F4` — Tổng quan Dự án (`DashboardPage`): Khối "Mặt hàng cần theo dõi tiến độ"
- `project-analytics.js` & `ReportsService.java` bổ sung `exceptionItems` trong `OverviewReport`, tự động lọc các mặt hàng đang cần xử lý:
  1. Đang có hàng **gửi kho tạm** (`offsiteStoredQty > 0` + ghi chú kho tạm).
  2. **Chưa giao đủ** số lượng kế hoạch (`receivedQty < totalQty`).
  3. **Gặp vướng mắc thi công / lắp đặt** (`fulfillmentStatus === 'installation_failed'`).
- Trên `DashboardPage.jsx`: giữ nguyên 4 biểu đồ tiến độ & chi phí ngoài sản phẩm + Phễu Vòng đời Lô hàng; bổ sung thẻ rút gọn **"Mặt hàng cần theo dõi tiến độ (Kho tạm / Chưa giao đủ / Lỗi lắp)"** (tối đa 6 dòng + nút "Xem Bảng kê đầy đủ").

### `F5` — Đồng bộ Backend Java Spring Boot + PostgreSQL (`backend/`)
- Endpoint `POST /api/projects/{id}/allocations/import`: bulk import bảng kê `{ rows: [...], mode: "append" | "replace" }` trong 1 `@Transactional`, không bắt buộc `unitPriceVat` (mặc định `0`).
- Bổ sung `exceptionItems` vào `GET /api/projects/{id}/overview-report`.

---

## 3. Ràng buộc & Edge Cases
1. Input rỗng / `null` / không có cột Tên hàng hóa -> `400 INVALID_INPUT`.
2. Tự động bỏ qua các dòng tiêu đề phụ phía trên bảng (quét tối đa 10 dòng đầu) và tự bỏ qua các dòng `Tổng cộng` / `Cộng` / `Total` ở cuối bảng Excel.
3. Số lượng `<= 0` hoặc thiếu tên hàng hóa -> tách riêng vào `errorRows` kèm số dòng để người dùng thấy rõ, không làm lỗi cả file.
4. Dự án tạo mới chưa import Bảng kê vẫn chạy trơn tru 100% quy trình 5 bước theo Lô hàng (`SPEC-005`).

---

## 4. Tiêu chí hoàn thành (DoD)
- [x] Core Domain (`src/domain/project-bom-import.js`, `src/domain/project-analytics.js`) + `npm test` PASS 100%.
- [x] Backend Java Spring Boot (`POST /api/projects/{id}/allocations/import`, `exceptionItems`) + `mvnw test` & `package` PASS 100%.
- [x] Frontend ReactJS (Tab `Bảng kê Hàng hóa Dự án` không nặng kế toán + Modal Import Excel, chi tiết SP theo ngữ cảnh B1/B2/B3, Cây Địa điểm gọn tiến độ, khối `Mặt hàng cần theo dõi` trên Dashboard) + Vitest & Vite build PASS 100%.
- [x] Cập nhật `PLAN-006`, `SPEC-006`, `docs/INDEX.md` sang `done`.
