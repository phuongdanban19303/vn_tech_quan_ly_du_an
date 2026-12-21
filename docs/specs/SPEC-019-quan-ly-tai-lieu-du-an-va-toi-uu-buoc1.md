---
id: SPEC-019
title: "Tối ưu Bước 1 (Thuế, Checklist Hồ Sơ NCC), Bỏ Chặn File Bước 1–4 & Quản Lý Tài Liệu Dự Án"
status: approved
updated_at: 2026-12-21
---

# Đặc Tả Kỹ Thuật: SPEC-019 — Tối ưu Bước 1, Bỏ Chặn File Bước 1–4 & Quản Lý Tài Liệu Dự Án

## 1. Mục tiêu
- Đơn giản hóa việc tạo lô hàng ở **Bước 1 (Nhập mua)** theo thực tế: hỗ trợ 1 dòng sản phẩm hoặc nhiều sản phẩm trong 1 lô, điền 1 lần thông tin chung (người nhập mua, thời gian đặt, ngày bàn giao, số lượng, đơn giá, thành tiền, ghi chú chung cho ngoại lệ).
- Bổ sung thông tin **Thuế NCC** (3 lựa chọn: `VAT`, `TRUC_TIEP`, `KHONG_CO`) và **Checklist giấy tờ NCC cam kết cung cấp** (`CO`, `CQ`, `GTCNXX`, `HD_VAO`, `BAO_HANH`, `KHAC`) ở cấp lô hàng — không bắt buộc phải tải file lên ngay tại Bước 1.
- **Bỏ rule chặn bắt buộc phải nộp đủ file mới cho qua bước** ở tất cả các bước Triển khai **Bước 1, 2, 3, 4** (chỉ giữ quy tắc kiểm tra đủ hồ sơ ở **Bước 5 — Bàn giao Nghiệm thu** để đóng dự án).
- Bổ sung menu Sidebar **"Quản lý Tài liệu Dự án"** để tập trung theo dõi toàn bộ tài liệu theo Giai đoạn & Bước, tình trạng đúng hạn / quá hạn (bao nhiêu ngày), người phụ trách, lý do trễ hạn (không bắt buộc) và báo cáo tổng quan tài liệu.

## 2. Danh sách chức năng chính
- `F1`: **Tối ưu Bước 1 — Thuế, Checklist giấy tờ NCC & Ghi chú lô hàng**
  - Thêm trường `taxType` cho lô nhập mua (`VAT` | `TRUC_TIEP` | `KHONG_CO`).
  - Thêm trường `expectedDocTypes` (mảng tích chọn các giấy tờ NCC có/cung cấp: `HD_VAO`, `CO`, `CQ`, `GTCNXX`, `BAO_HANH`, `KHAC`) + ô `note` ghi chú chung ở cấp lô (VD: "Tivi có bảo hành nhưng không có CNSX, chăn màn không có bảo hành").
  - Vẫn giữ nút tải file đính kèm (tùy chọn) ngay tại Bước 1.
- `F2`: **Bỏ rule bắt buộc đủ file ở Bước 1–4 (chỉ giữ ở Bước 5)**
  - Bỏ `assertProcurementDocsComplete` khi chuyển trạng thái `received` ở Bước 1 (cả Backend `FulfillmentService.java` và Domain Frontend `fulfillment-procurement.js`).
  - Bỏ bắt buộc file biên bản/chứng từ khi chuyển trạng thái ở Bước 2, Bước 3, Bước 4.
  - Giữ nguyên kiểm tra đủ hồ sơ nghiệm thu ở **Bước 5** trước khi đóng/hoàn tất dự án.
- `F3`: **Quản lý Tài liệu Dự án (Model, Hạn nộp, Lý do trễ hạn & Tự động sinh từ Checklist Bước 1)**
  - Bảng/Thực thể `project_documents` lưu tài liệu theo dự án (`projectId`, `phase` Đấu thầu / Triển khai, `stepCode` `DT_B1..DT_B4` / `B1..B5`, `docType`, `title`, `assigneeId`, `dueDate`, `uploadedAt`, `file`, `lateReason`, `procurementBatchId`).
  - Khi tạo/cập nhật lô ở Bước 1 có tích chọn `expectedDocTypes`, hệ thống tự động đồng bộ/sinh các đầu mục tài liệu tương ứng trong `project_documents` (trạng thái `Chưa tải lên`, người phụ trách mặc định theo người phụ trách lô).
  - Khi tải file lên một đầu mục bị quá hạn (`today > dueDate`), hiển thị thêm ô nhập **`Lý do trễ hạn`** (không bắt buộc nhập).
- `F4`: **Trang & Menu Sidebar "Quản lý Tài liệu Dự án" + Báo cáo Tổng quan Tài liệu**
  - Thêm mục **"Quản lý Tài liệu Dự án"** trên Sidebar & Router.
  - Tính toán báo cáo tổng quan:
    - Đã tải lên: `uploaded / total`
    - Còn tồn đọng (chưa nộp): `pendingCount`
    - Đang bị quá hạn (chưa nộp & quá `dueDate`): `overduePendingCount`
    - Đã hoàn thành: `completedOnTimeCount` (đúng hạn) và `completedLateCount` (trễ hạn, hiển thị kèm `lateReason` nếu có).
  - Danh sách tài liệu lọc theo Dự án, Giai đoạn, Bước, Trạng thái (Tất cả / Chưa tải lên / Đã tải lên / Đang quá hạn), hỗ trợ tải file trực tiếp, cập nhật hạn/người phụ trách và có nút **"Đi đến vị trí"** nhảy thẳng tới đúng Dự án/Gói thầu và đúng Bước tương ứng (`DT_B1..DT_B4` hoặc `B1..B5`).

## 3. Hợp đồng Input / Output
- **Procurement Batch (`procurement_batches`):**
  - Thêm: `taxType` (`"VAT" | "TRUC_TIEP" | "KHONG_CO"`, mặc định `"VAT"`), `expectedDocTypes` (`string[]`).
- **Project Document (`project_documents`):**
  - `{ id, projectId, phase, stepCode, docType, title, procurementBatchId, assigneeId, dueDate, uploadedAt, file, lateReason, createdAt }`
  - Trạng thái dẫn xuất (pure function):
    - `uploadStatus`: `file ? 'uploaded' : 'pending'`
    - `deadlineStatus`:
      - Chưa nộp & `dueDate` < `today`: `'overdue'` kèm `overdueDays`
      - Chưa nộp & `dueDate` >= `today` (hoặc không có `dueDate`): `'on_track'`
      - Đã nộp & `uploadedAt` <= `dueDate` (hoặc không có `dueDate`): `'on_time'`
      - Đã nộp & `uploadedAt` > `dueDate`: `'late'` kèm `overdueDays` và `lateReason`

## 4. Ràng buộc & Edge Cases
- Đầu vào `taxType` không hợp lệ → mặc định hoặc trả `400 INVALID_INPUT`.
- `expectedDocTypes` rỗng hoặc `null` → coi như `[]`, không sinh tài liệu thừa; bỏ tích một loại giấy tờ khi chưa tải file → xóa đầu mục chưa tải tương ứng (nếu đã tải file thì giữ lại để không mất lịch sử).
- `lateReason` khi tải file trễ hạn là **tùy chọn** (cho phép chuỗi rỗng / `null`).
- Bước 1–4 không được ném lỗi thiếu file khi chuyển trạng thái hoàn thành bước.

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Tất cả chức năng `F1..F4` có unit test trong `tests/` và `frontend/src/`, chạy pass 100%.
- [ ] Backend Java 21 (`FulfillmentService`, `ProjectDocumentsController/Service/Entity`, `schema-postgresql.sql`) và Frontend đồng bộ hoàn toàn.
- [ ] Đã cập nhật trạng thái trong `PLAN-019` và `docs/INDEX.md`.
