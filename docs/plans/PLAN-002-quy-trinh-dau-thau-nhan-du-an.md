---
id: PLAN-002
spec: "docs/specs/SPEC-002-quy-trinh-dau-thau-nhan-du-an.md"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-15
---

# Kế Hoạch Triển Khai: PLAN-002 — Quy trình Đấu thầu & Nhận Dự án (4 Bước)

## 1. Tóm tắt phạm vi & Lộ trình thực thi
- Đối chiếu 1-1 với [SPEC-002](../specs/SPEC-002-quy-trinh-dau-thau-nhan-du-an.md) (`status: approved`), bao phủ đủ 7 khối chức năng (`F1`–`F7`) qua 3 giai đoạn với 9 task nguyên tử (`T1`–`T9`):
  - **Giai đoạn 1 (`T1`–`T5`):** Core Pure Domain Logic trong `src/domain/` theo chuẩn TDD (`RED → GREEN → REFACTOR` với `node:test`).
  - **Giai đoạn 2 (`T6`):** Module Backend **NestJS (TypeScript)** (`backend/src/modules/bidding/`) + mở rộng `JsonStoreService` & mã lỗi chuẩn + unit test & build.
  - **Giai đoạn 3 (`T7`–`T9`):** Giao diện Web **ReactJS (Vite + TailwindCSS)** (`frontend/`) đồng bộ App Shell Jira/Linear của `SPEC-001`, dữ liệu mẫu gói thầu, Stepper 4 bước và màn hình Bước 3 chuyên sâu (Checklist 5 hồ sơ + hạn nội bộ `< submissionDeadline` + Daily Timeline + Nhật ký ngày + Cảnh báo SLA) + kiểm chứng toàn hệ thống.

---

## 2. Phân rã chức năng & Checklist thực thi

### Giai đoạn 1 — Core Pure Domain Logic (TDD)

- [x] **T1 (`F1`) — Danh mục Gói thầu, Định danh `MM/YYYY` & Chuẩn hóa File đính kèm**
  - **Mô tả:** Bổ sung mã lỗi `SPEC-002` vào `src/domain/errors.js`; xây dựng tiện ích dùng chung (`bidding-common.js`) gồm hằng số giới hạn file (`25MB`), kiểm tra định dạng file theo bước (từ chối `.exe`, `.bat`, `.sh`, `.js`), xác thực `User` tồn tại (`404 ENTITY_NOT_FOUND`) và đang `active: true` (`409 USER_INACTIVE`), tự động sinh `folderPeriod` (`MM/YYYY` theo UTC+7 `Asia/Ho_Chi_Minh`) và chuẩn hóa `displayName` (`"<baseName> – <MM/YYYY>"`, không lặp hậu tố nếu đã có); cài đặt `createBidPackage`, `updateBidPackage`, `filterBidPackages` chống trùng `code` không phân biệt hoa/thường (`409 DUPLICATE_CODE`).
  - **File test:** `tests/bidding-packages.test.js`
  - **File code:** `src/domain/errors.js`, `src/domain/bidding-common.js`, `src/domain/bidding-packages.js`
  - **Lệnh kiểm chứng:** `node --test tests/bidding-packages.test.js`

- [x] **T2 (`F2, F3`) — Bước 1 (Báo giá) & Bước 2 (Lập dự toán) kèm Cổng chuyển bước**
  - **Mô tả:** Cài đặt `updateStep1Quotation`, `addStep1File`, `updateStep2Estimation`, `addStep2File`: kiểm tra file báo giá (`.doc`, `.docx`, `.pdf`, `.xlsx`) bắt buộc trước khi chuyển `sendStatus = 'da_gui'` (`400 MISSING_REQUIRED_FILE`), chỉ cho chốt `result` (`thanh_cong` / `bi_tu_choi`) sau khi `da_gui` (`409 INVALID_STATE_TRANSITION`), tự động chuyển `overallStatus` (`step1_rejected` hoặc mở khóa `step2_estimating`); ở Bước 2 chặn thao tác nếu Bước 1 chưa `thanh_cong` (`409 STEP_PREREQUISITE_NOT_MET`), kiểm tra `estimatedAmount >= 0`, `dueDate >= startDate`, bắt buộc có `assigneeId` hợp lệ + ít nhất 1 file dự toán trước khi hoàn tất (`completed`) và mở khóa `step3_bidding`.
  - **File test:** `tests/bidding-steps-1-2.test.js`
  - **File code:** `src/domain/bidding-steps-1-2.js`
  - **Lệnh kiểm chứng:** `node --test tests/bidding-steps-1-2.test.js`

- [x] **T3 (`F4`) — Bước 3: Checklist 6 Hồ sơ bắt buộc (có `PHAN_BO_CHI_PHI`), Khóa sau Duyệt & Báo Leader mở khóa, Hạn nội bộ (`< submissionDeadline`)**
  - **Mô tả:** Cập nhật `DEFAULT_BIDDING_DOCS` thành 6 bộ hồ sơ bắt buộc (`PHAP_LY`, `PHAN_BO_CHI_PHI`, `BAO_LANH_NGAN_HANG`, `HO_SO_NANG_LUC`, `HO_SO_KY_THUAT`, `HO_SO_CAM_KET`), bỏ hoàn toàn `department` và `dailyLogs`; bổ sung khóa cứng hồ sơ khi `approved` (`409 DOCUMENT_LOCKED_APPROVED`), thêm `requestUnlockBidDocument` & `unlockApprovedBidDocument`.
  - **File test:** `tests/bidding-step3-docs.test.js`
  - **File code:** `src/domain/bidding-step3-docs.js`
  - **Lệnh kiểm chứng:** `node --test tests/bidding-step3-docs.test.js`

- [x] **T4 (`F5`) — Động cơ Xếp loại SLA (`48h/24h/5h/0h`), Định dạng `X ngày Y giờ` & Cảnh báo đa tầng Bước 3**
  - **Mô tả:** Cài đặt `formatDurationDaysHours` (`>= 24h` hiển thị `X ngày Y giờ`), bỏ `MISSING_DAILY_LOG`, cập nhật `evaluateStep3Bidding` trả thêm `biddingDurationDays` và câu thông báo chuẩn ngày/giờ.
  - **File test:** `tests/bidding-step3-sla.test.js`
  - **File code:** `src/domain/bidding-step3-sla.js`
  - **Lệnh kiểm chứng:** `node --test tests/bidding-step3-sla.test.js`

- [x] **T5 (`F6`) — Bước 4 (Ký hợp đồng) & Chuyển giao sang Dự án triển khai (`SPEC-001`)**
  - **Mô tả:** Cài đặt `updateStep4Contract` và `addStep4ContractFile` (chặn vào Bước 4 nếu Bước 3 chưa `duyet` với `409 STEP_PREREQUISITE_NOT_MET`; chặn chuyển `signStatus = 'da_ky'` khi thiếu `signerId`, `signedAt` hoặc file hợp đồng; kiểm tra `contractValue >= 0`); cài đặt `convertBidPackageToProject` khởi tạo `Project` chuẩn `SPEC-001` kế thừa thông tin gói thầu, gắn liên kết 1-1 `linkedProjectId` và chặn chuyển đổi lặp (`409 ALREADY_CONVERTED_TO_PROJECT`).
  - **File test:** `tests/bidding-step4-contract.test.js`
  - **File code:** `src/domain/bidding-step4-contract.js`
  - **Lệnh kiểm chứng:** `node --test tests/bidding-step4-contract.test.js`

---

### Giai đoạn 2 — Backend NestJS (`backend/`)

- [x] **T6 (`Backend Bidding Module`) — Mở rộng Error Codes, JSON Store & Dựng `BiddingModule` NestJS**
  - **Mô tả:** Thêm `DOCUMENT_LOCKED_APPROVED`, bỏ `dailyLogs` / `department`, bổ sung endpoint `request-unlock` và `unlock` cho hồ sơ Bước 3 đã duyệt.
  - **File test:** `backend/test/bidding.spec.ts`
  - **File code:** `backend/src/common/error-codes.ts`, `backend/src/storage/json-store.service.ts`, `backend/src/app.module.ts`, `backend/src/modules/bidding/*`
  - **Lệnh kiểm chứng:** `npm --prefix backend test` và `npm --prefix backend run build`

---

### Giai đoạn 3 — Giao diện Web ReactJS (`frontend/`) & Kiểm chứng Toàn hệ thống

- [x] **T7 (`Frontend Domain & Store`) — Đồng bộ Pure Domain, Dữ liệu mẫu 6 Hồ sơ & Mở rộng `dataStore`**
  - **Mô tả:** Đồng bộ domain mới, cập nhật `seedData.json` có đủ 6 hồ sơ (thêm `File phân bổ chi phí`), bỏ `department` và `dailyLogs`; thêm `requestUnlockBidStep3Doc`, `unlockBidStep3Doc` trong `dataStore.js`.
  - **File test:** `frontend/src/services/dataStore.test.js`
  - **File code:** `frontend/src/domain/errors.js`, `frontend/src/domain/bidding-*.js`, `frontend/src/data/seedData.json`, `frontend/src/services/dataStore.js`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test`

- [x] **T8 (`F7`) — Giao diện Danh sách Gói thầu (Cột Trạng thái bấm xem chi tiết bước hiện tại) & Stepper 4 Bước**
  - **Mô tả:** Đổi cột `"Bước 3 (Hồ sơ & SLA)"` thành `"Trạng thái"`, bấm vào mở modal xem nhanh thông tin bước hiện tại (Bước 1/2/3/4) và nút đi tới bước đó.
  - **File test:** `frontend/src/pages/BiddingPage.test.jsx`
  - **File code:** `frontend/src/pages/BiddingPage.jsx`, `frontend/src/components/Bidding/BidPackageList.jsx`, `frontend/src/components/Bidding/BidStepperHeader.jsx`, `frontend/src/components/Bidding/Step1QuotationPanel.jsx`, `frontend/src/components/Bidding/Step2EstimationPanel.jsx`, `frontend/src/components/Bidding/Step4ContractPanel.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test` và `npm --prefix frontend run build`

- [x] **T9 (`F4, F5, F7`) — Màn hình Bước 3 Tinh gọn (6 Hồ sơ, Khóa sau Duyệt, Tóm tắt Thời gian `X ngày Y giờ`)**
  - **Mô tả:** Xóa `Step3DailyTimeline.jsx` và `Step3DailyLogs.jsx`, thay bằng `Step3TimeSummary.jsx` (số ngày CĐT cho, thời gian còn lại nộp thầu, quỹ 2 ngày, thời gian còn lại 6 file theo định dạng `X ngày Y giờ`); cập nhật `Step3DocumentChecklist.jsx` bỏ phòng ban, sửa nhãn đã nộp đúng hạn, khóa sửa khi `Đã duyệt` + Báo Leader mở khóa / Leader mở khóa.
  - **File test:** `frontend/src/components/Bidding/Step3BiddingPanel.test.jsx`
  - **File code:** `frontend/src/components/Bidding/Step3BiddingPanel.jsx`, `frontend/src/components/Bidding/Step3DocumentChecklist.jsx`, `frontend/src/components/Bidding/Step3TimeSummary.jsx`
  - **Lệnh kiểm chứng:** `npm test` và `npm --prefix backend test` và `npm --prefix backend run build` và `npm --prefix frontend test` và `npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-15 | Khởi tạo `PLAN-002` từ `SPEC-002` (`status: approved`), phân rã 9 task nguyên tử (`T1`–`T9`) | Chưa chạy (chờ duyệt Plan) |
| 2026-12-15 | Hoàn tất toàn bộ `T1`–`T9` (Core Domain TDD + NestJS `BiddingModule` + ReactJS Bidding UI 4 bước & Bước 3 chuyên sâu) | `npm test` 32/32 PASS; `backend` 3/3 PASS & `tsc` build OK; `frontend` 15/15 PASS & `vite build` OK |
| 2026-12-16 | Tinh chỉnh theo góp ý: 6 hồ sơ (thêm File phân bổ chi phí), bỏ Phòng ban & Nhật ký ngày, khóa sửa sau duyệt + Báo Leader mở khóa, cột Trạng thái bấm xem chi tiết bước, tóm tắt thời gian `X ngày Y giờ` | `npm test` 33/33 PASS; `backend` 3/3 PASS & build OK; `frontend` 16/16 PASS & `vite build` OK |
