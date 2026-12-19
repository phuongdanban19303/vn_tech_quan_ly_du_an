---
id: SPEC-007
title: "Import Excel & File Mẫu Toàn Hệ Thống + Trình Xem File Đính Kèm Tập Trung"
status: done # draft | approved | done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-007 — Import Excel & File Mẫu Toàn Hệ Thống + Trình Xem File Đính Kèm Tập Trung

## 1. Mục tiêu
1. **Rà soát toàn bộ hệ thống và bổ sung tính năng Import Excel (`.xlsx` / `.csv` / Copy–Paste) + Xuất file Excel mẫu (`.csv` UTF-8 BOM mở chuẩn bằng Excel)** cho **tất cả các màn hình/bước có form nhập nhiều trường thông tin cùng lúc** (loại trừ các trường đính kèm file):
   - `Bảng kê Hàng hóa Dự án` *(đã có từ SPEC-006 — đồng bộ giao diện dùng chung)*
   - **Bước 1: Nhập mua theo Lô** (`Step1ProcurementPanel`)
   - **Bước 2: Giao nhận theo Lô** (`Step2DeliveryPanel`)
   - **Bước 4: Thi công / Lắp đặt** (`Step4ConstructionPanel`)
   - **Cây Địa điểm Triển khai** (`LocationsPage` — hỗ trợ dựng cây nhiều cấp theo `Mã cấp cha`)
   - **Danh mục Nhà thầu / NCC / Thợ** (`PartnersPage`)
   - **Danh mục Nhân sự (Vai trò động)** (`UsersPage`)
2. **Xem được file đã tải lên ở 100% các vị trí upload file trong hệ thống:**
   - Khi tải file thật từ máy (`<input type="file">`): lưu nội dung file (DataURL/BlobURL + `mimeType`) kèm metadata để bấm vào tên file là **xem trực tiếp ngay trong trình duyệt** (ảnh PNG/JPG hiển thị trực tiếp, PDF hiển thị bằng trình xem PDF nhúng, CSV/TXT/JSON hiển thị nội dung văn bản) + nút **Mở tab mới** + nút **Tải về máy**.
   - Với các file mẫu có sẵn trong dữ liệu seed hoặc nút đính kèm nhanh (`+PDF`, `+BB mẫu`, `+Cam kết mẫu`): bấm vào vẫn mở **Trình xem Hồ sơ (`FileViewerModal`)** hiển thị đầy đủ thông tin tài liệu (Tên file, phiên bản `v1/v2`, dung lượng, người tải, thời điểm tải, ghi chú) + bản xem trước trực quan + nút tải bản tóm tắt.

---

## 2. Phạm vi & Danh sách chức năng chính

### `F1` — Bộ Phân tích Import Excel & Sinh File Mẫu Dùng Chung (`src/domain/excel-bulk-import.js`)
- Pure domain module (zero external dependency) tái sử dụng bộ tách CSV/TSV/Tab-paste và chuẩn hóa tiếng Việt không dấu từ `project-bom-import.js`, hỗ trợ **6 thực thể bổ sung** (cộng thêm Bảng kê Hàng hóa Dự án đã có = 7 thực thể toàn hệ thống):
  1. **`PROCUREMENT` (Bước 1 Nhập mua theo Lô):**
     - Cột mẫu: `Mã lô *`, `Tên lô hàng *`, `Nguồn gốc (IMPORTED/DOMESTIC_VN/MIXED)`, `Phân loại LĐ (Có LĐ/Không LĐ)`, `Quy mô`, `Nhà cung cấp (Mã hoặc Tên) *`, `Người phụ trách (Tên) *`, `Vai trò (Người mua hàng/Kế toán)`, `Ngày đặt mua (YYYY-MM-DD) *`, `Ngày NCC hứa giao`, `Lộ trình`, `Ghi chú`.
     - Tự map tên/mã NCC sang `supplierId` (đúng loại `SUPPLIER`), map tên nhân sự sang `assigneeId`.
  2. **`DELIVERY` (Bước 2 Giao nhận theo Lô):**
     - Cột mẫu: `Mã đợt *`, `Mã lô B1 (tùy chọn)`, `Tên lô hàng *`, `Phân loại LĐ`, `Điểm nhận (Mã hoặc Tên nút lá) *`, `Người phụ trách *`, `Ngày dự kiến giao`, `% Tại điểm`, `% Gửi kho tạm`, `Ghi chú kho tạm`, `CP Vận chuyển`, `Khoản phát sinh`, `Số tiền phát sinh`.
     - Tự kế thừa `batchName` & `requiresInstallation` nếu khớp `Mã lô B1`; kiểm tra chặt `% Tại điểm + % Gửi kho tạm = 100%` và bắt buộc `Ghi chú kho tạm` nếu `% Gửi kho tạm > 0`.
  3. **`CONSTRUCTION` (Bước 4 Thi công / Lắp đặt):**
     - Cột mẫu: `Mã phiếu *`, `Mã lô B2/B1 (tùy chọn)`, `Tên hạng mục thi công *`, `Điểm thi công (nút lá) *`, `Giám sát phụ trách *`, `Đối tác thi công (tùy chọn)`, `Ngày thợ cam kết`, `Dùng NCTM (Có/Không)`, `Họ tên thợ NCTM`, `SĐT thợ NCTM`, `CP Thi công`, `Khoản phụ cấp`, `Số tiền phụ cấp`, `Ghi chú`.
     - Chặn ngay ở bước Preview nếu tham chiếu tới một Lô `Không LĐ` (`INSTALLATION_NOT_REQUIRED`) hoặc chọn `Dùng NCTM = Có` nhưng thiếu Họ tên/SĐT thợ.
  4. **`LOCATION` (Cây Địa điểm Triển khai):**
     - Cột mẫu: `Mã điểm *`, `Tên điểm *`, `Cấp địa điểm (AREA/SCHOOL/BRANCH/FACILITY)`, `Mã cấp cha (tùy chọn)`, `Địa chỉ`, `Người liên hệ`, `SĐT`.
     - Tự sắp xếp thứ tự cha trước – con sau khi import để dựng trọn vẹn Cây Địa điểm nhiều tầng trong 1 lần upload.
  5. **`PARTNER` (Danh mục Nhà thầu / NCC / Thợ):**
     - Cột mẫu: `Mã đối tác *`, `Tên đối tác *`, `Loại (CONTRACTOR/SUPPLIER/INSTALLER) *`, `Người liên hệ`, `Vai trò liên hệ`, `SĐT`, `Ghi chú`.
  6. **`USER` (Danh mục Nhân sự):**
     - Cột mẫu: `Họ và tên *`, `SĐT`, `Email`, `Vai trò mặc định`, `Ghi chú`.
- Mỗi loại đều có đủ 2 hàm chuẩn:
  - `buildEntityCsvTemplate(entityType)` → xuất chuỗi CSV UTF-8 BOM kèm 2–3 dòng ví dụ thực tế để người dùng test ngay trên Excel.
  - `parseEntityImportText(entityType, rawText, context)` & `parseEntityImportRows(entityType, rawRows, context)` → trả về `{ validRows, errorRows, summary }`, báo rõ số dòng lỗi và lý do từng dòng mà không làm sập cả file.

### `F2` — Component Modal Import Excel Dùng Chung (`ExcelImportModal.jsx`)
- Component dùng chung duy nhất gắn vào cả 6 màn hình mới (cùng phong cách với `AllocationsPage`):
  - Nút **Tải file Excel mẫu (`.csv`)** ngay trên toolbar và trong modal.
  - Hỗ trợ **Chọn file `.xlsx` / `.csv` / `.tsv`** HOẶC **Copy–Paste trực tiếp bảng từ Excel**.
  - Hiển thị bảng **Xem trước (Preview)** rõ ràng các dòng hợp lệ + danh sách dòng lỗi kèm lý do cụ thể.
  - Nhấn **Xác nhận Import N dòng** để lưu toàn bộ vào `dataStore` (và có nút báo kết quả thành công/bỏ qua trùng mã).

### `F3` — Hệ thống Lưu & Xem File Đính Kèm Toàn Hệ Thống (`fileStorage.js` + `FileViewerModal.jsx`)
- **Lưu trữ nội dung file khi upload (`frontend/src/utils/fileStorage.js`):**
  - Khi người dùng chọn file thật qua `<input type="file">`, đọc file thành `dataUrl` (với file `<= 1.5MB` lưu kèm vào metadata để bền vững qua `localStorage`, đồng thời lưu vào `BlobURL` registry trong phiên cho mọi kích thước file lớn hơn lên tới `25MB`).
  - Bảo toàn tương thích 100% với `validateDocumentAttachment` (`src/domain/bidding-common.js` cho phép truyền kèm các trường hiển thị tùy chọn `mimeType`, `dataUrl`, `blobKey`).
- **Trình xem File tập trung (`frontend/src/components/Common/FileViewerModal.jsx`):**
  - Mở khi bấm vào **bất kỳ tên file nào** trong hệ thống:
    - **Ảnh (`.png`, `.jpg`, `.jpeg`, `.webp`):** Hiển thị ảnh phóng to rõ nét.
    - **PDF (`.pdf`) có nội dung thật:** Nhúng `<iframe src={previewUrl} />` xem trực tiếp + nút **Mở ở tab mới** + nút **Tải về máy**.
    - **Văn bản / CSV / JSON có nội dung thật:** Hiển thị khung đọc nội dung + nút **Tải về máy**.
    - **Word / Excel (`.docx`, `.xlsx`) có nội dung thật:** Hiển thị thông tin file + nút **Tải về máy để mở bằng Office**.
    - **File mẫu seed / `+PDF` (chưa có dữ liệu nhị phân thật):** Hiển thị khung **Phiếu thông tin & Xem trước tài liệu mẫu** (Tên file, Phiên bản, Dung lượng, Người tải, Thời điểm tải, Ghi chú) + nút **Tải biên nhận thông tin file** (không bao giờ báo lỗi 404 hay không bấm được).
- **Gắn click-to-view cho 100% 8 vị trí có file trong toàn bộ ứng dụng:**
  1. Đấu thầu B1 (`Step1QuotationPanel.jsx`)
  2. Đấu thầu B2 (`Step2EstimationPanel.jsx`)
  3. Đấu thầu B3 (`Step3DocumentChecklist.jsx` — cả file mới nhất lẫn các phiên bản trong lịch sử)
  4. Đấu thầu B4 (`Step4ContractPanel.jsx`)
  5. Cấp hàng B1 (`Step1ProcurementPanel.jsx` — cả chứng từ `HD_VAO`/`CO_CQ`/`GTCNXX` lẫn `itemListFile`)
  6. Cấp hàng B2 (`Step2DeliveryPanel.jsx` — Biên bản giao nhận)
  7. Cấp hàng B4 (`Step4ConstructionPanel.jsx` — Cam kết thanh toán NCTM)
  8. Cấp hàng B5 (`Step5AcceptancePanel.jsx` — toàn bộ file hồ sơ BGNThu)

---

## 3. Ràng buộc & Edge Cases
1. Trường đính kèm file **không đưa vào file Excel import** (chỉ import các trường thông tin nghiệp vụ; file được upload và bấm xem trực tiếp trên giao diện từng dòng).
2. Khi import hàng loạt có 1–2 dòng trùng mã (`DUPLICATE_CODE`) hoặc lỗi dữ liệu: hiển thị rõ ở Preview hoặc bỏ qua an toàn, không làm hỏng các dòng hợp lệ khác.
3. Khi `localStorage` gần đầy quota (nếu upload nhiều file lớn): tự động fallback giữ `BlobURL` trong bộ nhớ phiên thay vì văng lỗi `QuotaExceededError`.
4. Không phá vỡ bất kỳ test hiện có nào (`npm test`, `mvnw test`, `vitest run`).

---

## 4. Tiêu chí hoàn thành (DoD)
- [x] Core Domain (`src/domain/excel-bulk-import.js`, `src/domain/bidding-common.js`) cài đặt hoàn chỉnh + unit test (`npm test`) PASS 100%.
- [x] Frontend ReactJS: `ExcelImportModal.jsx` + nút **File mẫu** & **Import Excel** hoạt động đầy đủ ở tất cả 6 màn hình mới (cùng `AllocationsPage` = 7 màn hình); `FileViewerModal.jsx` + `fileStorage.js` cho phép bấm xem & tải file ở 100% 8 vị trí có upload file.
- [x] Vitest + Vite build PASS 100%; cập nhật `PLAN-007`, `SPEC-007`, `docs/INDEX.md` sang `done`.
