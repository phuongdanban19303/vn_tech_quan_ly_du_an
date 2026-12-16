---
id: SPEC-002
title: "Quy trình Đấu thầu & Nhận Dự án (4 Bước)"
status: done # draft | approved | done
updated_at: 2026-12-15
---

# Đặc Tả Kỹ Thuật: SPEC-002 — Quy trình Đấu thầu & Nhận Dự án (4 Bước)

## 1. Mục tiêu & Kiến trúc tổng thể

### 1.1 Mục tiêu nghiệp vụ
- Xây dựng module quản lý trọn vẹn quy trình **Đấu thầu & Nhận dự án** gồm 4 bước tuần tự có cổng kiểm soát (`Gate`), chuẩn hóa từ tài liệu nghiệp vụ gốc [Quy trình đấu thầu nhận dự án.docx](../../Document/Quy%20tr%C3%ACnh%20%C4%91%E1%BA%A5u%20th%E1%BA%A7u%20nh%E1%BA%ADn%20d%E1%BB%B1%20%C3%A1n.docx):
  - **Bước 1: Báo giá** → Chỉ khi đạt kết quả `Thành công` mới mở khóa sang **Bước 2**.
  - **Bước 2: Lập dự toán** → Hoàn thành đầy đủ thông tin và file dự toán mới mở khóa sang **Bước 3**.
  - **Bước 3: Thực hiện đấu thầu** → Trọng tâm quản trị tiến độ từng ngày trong khung thời gian chuẩn bị (VD: 10–12 ngày), kiểm soát checklist **5 bộ hồ sơ bắt buộc**, bảo vệ **vùng đệm 2 ngày kiểm tra & sửa sai sót**, tự động **xếp loại SLA** và phát **cảnh báo đa tầng + gợi ý khuyến khích nộp sớm trước 2 ngày**. Chỉ khi đạt kết quả `Duyệt` mới sang **Bước 4**.
  - **Bước 4: Ký hợp đồng** → Quản lý ký kết và lưu file hợp đồng; khi chuyển sang `Đã ký` cho phép chuyển giao/khởi tạo sang **Dự án triển khai** trong `SPEC-001`.

### 1.2 Kiến trúc công nghệ (Tái sử dụng nền tảng `SPEC-001`)
- **Core Pure Domain & Unit Test (`src/domain/`, `tests/`):** Tách riêng pure logic tính SLA, cảnh báo đa tầng, cổng chuyển 4 bước, chuẩn hóa tên thư mục gói thầu theo `MM/YYYY` và validate đầu vào bằng `node:test` / `node:assert`.
- **Backend (`backend/src/modules/bidding/`):** NestJS (TypeScript) với DTO validation, lưu trữ JSON local (`backend/data/`) và lưu file/metadata đính kèm cục bộ (`backend/uploads/bidding/`).
- **Frontend (`frontend/`):** ReactJS (Vite + TailwindCSS) tích hợp vào App Shell chuẩn Jira/Linear hiện có, hỗ trợ lưu `localStorage` và quản lý metadata/tệp đính kèm cho luồng demo offline.
- **Tái sử dụng danh mục nền:** Toàn bộ `assigneeId`, `ownerId`, `authorId`, `signerId` đều chọn từ danh mục Nhân sự (`User`) của `SPEC-001`, tuyệt đối không tạo nhân sự inline trong từng bước.

---

## 2. Phạm vi & Danh sách chức năng chính

### `F1` — Danh mục Gói thầu & Tự động sinh định danh thư mục theo tháng/năm (`Bid Package Directory`)
- Khởi tạo gói thầu gồm: `id`, `code` (mã gói thầu duy nhất, VD `BID-202612-001`), `baseName` (tên gốc gói thầu, VD `Gói thầu Phúc Lộc`), `createdAt` (ISO timestamp thời điểm tạo thư mục gói thầu), `folderPeriod` (`MM/YYYY` tự động sinh từ `createdAt` theo múi giờ chuẩn `Asia/Ho_Chi_Minh`, VD `12/2026`), `displayName` (tự động ghép `"<baseName> – <MM/YYYY>"`, VD `Gói thầu Phúc Lộc – 12/2026`; nếu `baseName` đã có sẵn hậu tố `– MM/YYYY` hoặc `- MM/YYYY` trùng `folderPeriod` thì chuẩn hóa để không bị lặp).
- Trạng thái tổng thể gói thầu (`overallStatus`):
  - `step1_quoting` | `step1_rejected` | `step2_estimating` | `step3_bidding` | `step3_rejected` | `step4_contracting` | `won_contract_signed`.
- Hỗ trợ tìm kiếm và lọc danh sách gói thầu theo tháng/năm (`folderPeriod`), trạng thái tổng thể, người phụ trách và mức cảnh báo SLA Bước 3.

### `F2` — Bước 1: Báo giá (`Step 1 — Quotation`)
- Quản lý thông tin:
  - `assigneeId`: Người báo giá (chọn từ danh mục `User` đang `active: true`).
  - `startDate`, `dueDate`, `executedAt`: Thời gian thực hiện báo giá.
  - `files[]`: Danh sách file báo giá tải lên (`.doc`, `.docx`, `.pdf`, `.xlsx`; hỗ trợ nhiều phiên bản/file qua cấu trúc `DocumentAttachment`).
  - `sendStatus`: `chua_gui` (*Chưa gửi*) | `da_gui` (*Đã gửi*).
  - `result`: `pending` (*Chờ kết quả*) | `thanh_cong` (*Thành công*) | `bi_tu_choi` (*Bị từ chối / Thất bại*).
  - `resultNote`: Ghi chú lý do thành công hoặc bị từ chối.
- **Cổng chuyển bước (Gate 1 → 2):**
  - Chỉ cho phép chuyển `sendStatus = 'da_gui'` khi đã tải lên ít nhất 1 file báo giá.
  - Chỉ cho phép chốt `result` (`thanh_cong` hoặc `bi_tu_choi`) khi `sendStatus === 'da_gui'`.
  - Chỉ mở khóa **Bước 2** khi `result === 'thanh_cong'`. Nếu `result === 'bi_tu_choi'`, cập nhật `overallStatus = 'step1_rejected'`.

### `F3` — Bước 2: Lập dự toán (`Step 2 — Cost Estimation`)
- **Điều kiện vào:** Bước 1 đạt `result === 'thanh_cong'`.
- Quản lý thông tin:
  - `assigneeId`: Người lập dự toán (chọn từ danh mục `User` đang `active: true`).
  - `startDate`, `dueDate`, `completedAt`: Thời gian thực hiện lập dự toán.
  - `files[]`: File dự toán tải lên (`.xlsx`, `.xls`, `.pdf`, `.doc`, `.docx`).
  - `estimatedAmount`: Giá trị dự toán tạm tính (tùy chọn, `>= 0` để phục vụ đối chiếu khi ký hợp đồng hoặc chuyển sang `SPEC-001`).
  - `status`: `not_started` | `in_progress` | `completed`.
  - `note`: Ghi chú lập dự toán.
- **Cổng chuyển bước (Gate 2 → 3):**
  - Chỉ cho phép đánh dấu `status = 'completed'` và mở khóa **Bước 3** khi đã gán `assigneeId` hợp lệ và có ít nhất 1 file dự toán được tải lên.

### `F4` — Bước 3: Thực hiện đấu thầu — Checklist 6 Hồ sơ, Khóa sau Duyệt, Tóm tắt Thời gian & Vùng đệm 2 ngày (`Step 3 — Bidding Execution`)
- **Điều kiện vào:** Bước 2 đạt `status === 'completed'`.
- **Thông tin chung Bước 3:**
  - `assigneeId`: Người đấu thầu chịu trách nhiệm chính (từ `User`). (Không quản lý trường Phòng ban).
  - **Khung thời gian đấu thầu linh hoạt:**
    - `biddingStartAt`: Thời điểm bắt đầu chuẩn bị hồ sơ đấu thầu.
    - `biddingDurationDays`: Số ngày Chủ đầu tư cho để chuẩn bị (VD `10`, `12` hoặc `30` ngày, số nguyên dương `>= 1`).
    - `submissionDeadline`: Thời điểm đóng thầu / hạn cuối nộp thầu (ISO timestamp có đủ ngày & giờ, VD `2026-12-25T17:00:00+07:00`). Khi nhập `biddingStartAt` + `biddingDurationDays` mà chưa chỉ định `submissionDeadline`, hệ thống mặc định tính `biddingStartAt + biddingDurationDays` với mốc giờ đóng thầu `17:00`, đồng thời cho phép chỉnh tay đúng giờ đóng thầu thực tế của Chủ đầu tư.
- **Checklist 6 bộ hồ sơ bắt buộc (`requiredDocuments[]`) kèm hạn hoàn thành nội bộ, khóa sau duyệt & lịch sử phiên bản:**
  - Khởi tạo mặc định **6 hạng mục bắt buộc (`isRequired: true`)**:
    1. `PHAP_LY` — **Hồ sơ pháp lý**
    2. `PHAN_BO_CHI_PHI` — **File phân bổ chi phí**
    3. `BAO_LANH_NGAN_HANG` — **Bảo lãnh ngân hàng**
    4. `HO_SO_NANG_LUC` — **Hồ sơ năng lực**
    5. `HO_SO_KY_THUAT` — **Hồ sơ kỹ thuật**
    6. `HO_SO_CAM_KET` — **Hồ sơ cam kết**
  - Cho phép bổ sung thêm hạng mục hồ sơ đặc thù theo từng gói thầu (`CUSTOM`, cấu hình `isRequired: true | false`).
  - **Cơ chế Kiểm soát Thời hạn Hoàn thành Nội bộ riêng cho từng bộ hồ sơ:**
    - Cả 6 bộ hồ sơ bắt buộc đều **bắt buộc có thời hạn hoàn thành nội bộ riêng** để kiểm soát tiến độ từng đầu mối. Cho phép thiết lập bằng **số ngày hoàn thành nội bộ (`targetDurationDays`)** hoặc **mốc ngày giờ cụ thể (`targetDueAt`)**.
    - **Ràng buộc cứng:** `targetDueAt` của từng hồ sơ **bắt buộc phải ngắn hơn (sớm hơn hẳn)** hạn nộp thầu chung (`biddingStartAt < targetDueAt < submissionDeadline`, và nếu nhập theo ngày thì `1 <= targetDurationDays < biddingDurationDays`). Tuyệt đối từ chối nếu đặt bằng hoặc vượt `submissionDeadline`.
    - **Ngưỡng khuyến nghị chuẩn:** Mặc định hệ thống gợi ý `targetDueAt <= submissionDeadline - 48 giờ` (với gói `biddingDurationDays > 2`) để toàn bộ 6 hồ sơ hoàn tất trước ít nhất 2 ngày cho việc kiểm tra chéo và sửa sai sót. Nếu đặt `targetDueAt` lấn vào 48 giờ cuối (`> submissionDeadline - 48h`), hệ thống phát cảnh báo `DOC_BUFFER_TOO_SHORT`.
    - **Đánh giá trạng thái hạn nội bộ từng hồ sơ (`docDeadlineStatus`):**
      - `on_track`: Đang trong hạn nội bộ hoặc đã tải file đúng/trước hạn (`firstUploadedAt <= targetDueAt`). Nếu đã tải file đúng hạn thì hiển thị rõ *"Đã nộp đúng hạn nội bộ"* (không báo quá hạn).
      - `due_soon`: Chưa tải file và còn `<= 24 giờ` tới `targetDueAt`.
      - `overdue_missing`: Đã quá `targetDueAt` mà vẫn chưa tải file.
      - `late_uploaded`: Đã tải file nhưng trễ hơn `targetDueAt` (tự ghi nhận `lateHours > 0`).
  - **Khóa hồ sơ sau khi Đã duyệt & Cơ chế Báo Leader mở khóa:**
    - Khi một hồ sơ đạt `status === 'approved'` (*Đã duyệt*), toàn bộ thao tác chỉnh sửa người phụ trách, hạn nội bộ, tải bản sửa mới, xóa file và đổi trạng thái đều bị **khóa cứng** (`409 DOCUMENT_LOCKED_APPROVED`).
    - Muốn sửa lại hồ sơ đã duyệt, nhân sự phải gửi yêu cầu **"Báo Leader mở khóa"** (`unlockRequest: { requestedBy, requestedAt, reason, status: 'pending' }`) và chờ **Leader xác nhận mở khóa** (`unlockApprovedBidDocument`) để đưa hồ sơ về `revision_needed` kèm lưu lịch sử mở khóa (`unlockedHistory[]`).
  - Mỗi hạng mục (`BidDocumentItem`) lưu: `id`, `docType`, `name`, `isRequired`, `ownerId`, `targetDurationDays`, `targetDueAt` (bắt buộc, `< submissionDeadline`), `docDeadlineStatus`, `lateHours`, `status` (`missing` | `uploaded` | `revision_needed` | `approved`), `firstUploadedAt`, `files[]`, `reviewNote`, `unlockRequest`, `unlockedHistory[]`.
- **Tóm tắt Thời gian Đấu thầu & Định dạng `X ngày Y giờ`:**
  - Không vẽ lưới từng ngày hay nhật ký công việc từng ngày. Thay bằng khối **Tóm tắt Thời gian Đấu thầu** hiển thị gọn: (1) Số ngày Chủ đầu tư cho phép nộp thầu, (2) Thời gian còn lại để nộp thầu, (3) Quỹ thời gian tới mốc sớm 2 ngày, và (4) Bảng thời gian còn lại của từng file cần nộp (6 bộ hồ sơ).
  - **Quy tắc hiển thị thời lượng chuẩn (`formatDurationDaysHours`):** Nếu thời gian `>= 24 giờ`, bắt buộc quy đổi sang dạng **`X ngày Y giờ`** (VD: `5 ngày 4 giờ`, không hiển thị số giờ cộng dồn như `124 giờ`); nếu `< 24 giờ` hiển thị `X giờ Y phút` hoặc `Y phút`.
- **Tách biệt Trạng thái vận hành (`stepStatus`) với Kết quả duyệt (`result`):**
  - `stepStatus`: `not_started` | `in_progress` (đang chuẩn bị hồ sơ) | `reviewing` (đã đủ 100% file bắt buộc — đang trong giai đoạn kiểm tra & chỉnh sửa) | `submitted` (đã hoàn tất rà soát & nộp thầu) | `completed` (đã chốt kết quả).
  - `result`: `pending` | `duyet` (*Duyệt*) | `bi_tu_choi` (*Bị từ chối*).
  - **Cổng chuyển bước (Gate 3 → 4):** Chỉ cho phép chốt `result = 'duyet'` khi đã đủ 100% `requiredDocuments` (không còn hạng mục bắt buộc ở trạng thái `missing`). Khi `result === 'duyet'` → mở khóa **Bước 4**. Nếu `result === 'bi_tu_choi'` → `overallStatus = 'step3_rejected'`.

### `F5` — Động cơ Xếp loại SLA, Cảnh báo Quá mốc & Gợi ý Nộp sớm Bước 3 (`Step 3 SLA & Alert Engine`)
- **Nguyên tắc bảo vệ Vùng đệm 2 ngày kiểm tra & sửa lỗi:**
  - `firstCompleteAt` là thời điểm **muộn nhất** trong `firstUploadedAt` của toàn bộ các hạng mục bắt buộc (`isRequired === true`), chỉ được xác định khi 100% hạng mục bắt buộc đã có ít nhất 1 file hợp lệ.
  - Khi đội ngũ đã nộp đủ 100% hồ sơ bắt buộc trước 2 ngày (`Hoàn thành tốt`), sau đó phát hiện sai sót trong 2 ngày kiểm tra và tải thêm **phiên bản chỉnh sửa (`v2`, `v3`)** trước `submissionDeadline`, `firstCompleteAt` **không bị ghi đè** và **không bị hạ bậc `slaRating`**. Ngược lại, nếu xóa hết file của một hạng mục bắt buộc khiến hồ sơ bị thiếu trở lại, `firstCompleteAt` bị xóa về `null` và tính lại khi đủ lại.
- **Công thức Xếp loại SLA (`slaRating`):**
  - Gọi `remainingHours = (submissionDeadline - referenceTime) / 3_600_000`.
  - Khi **ĐÃ đủ 100% file bắt buộc** (`referenceTime = firstCompleteAt`):
    - `remainingHours >= 48` (đủ trước hạn ≥ 2 ngày): **`HOAN_THANH_TOT`** (*Hoàn thành tốt* — Đủ 2 ngày kiểm tra & sửa lỗi).
    - `24 <= remainingHours < 48` (trước hạn từ 1 ngày đến dưới 2 ngày): **`HOAN_THANH`** (*Hoàn thành* — Quỹ rà soát dưới 2 ngày).
    - `5 < remainingHours < 24` (trong 24 giờ cuối, còn trên 5 giờ): **`CHUA_DAP_UNG`** (*Chưa đáp ứng được* — Nộp ngày cuối, rủi ro sai sót).
    - `0 <= remainingHours <= 5` (trong vòng 5 giờ cuối trước giờ đóng thầu): **`YEU`** (*Yếu* — Quá sát giờ kết thúc nộp thầu).
    - `remainingHours < 0` (sau giờ đóng thầu): **`QUA_HAN`** (*Quá hạn*).
  - Khi **CHƯA đủ 100% file bắt buộc**: `slaRating = 'CHUA_HOAN_THANH'`; hệ thống tính thêm `projectedRating` dựa trên `now` để phản ánh mức xếp loại nếu hoàn tất ngay tại thời điểm hiện tại.
- **Hệ thống Cảnh báo đa tầng & Gợi ý khuyến khích (`alerts[]` & `encouragementMessage`):**
  1. **`ENCOURAGE` (`remainingHours >= 48` và chưa đủ file):** Banner khuyến khích hoàn tất và tải đủ các file còn thiếu trước mốc `T - 48h` (hiển thị theo định dạng `X ngày Y giờ` và thời gian còn lại tới mốc 2 ngày) để bảo đảm đủ 2 ngày kiểm tra, sửa sai sót.
  2. **`WARNING_48H` (`24 <= remainingHours < 48` và chưa đủ file):** Cảnh báo mức 1 (Vàng) — Đã quá mốc khuyến khích trước 2 ngày, liệt kê rõ các hồ sơ còn thiếu.
  3. **`WARNING_24H` (`5 < remainingHours < 24` và chưa đủ file):** Cảnh báo mức 2 (Cam) — Cảnh báo ngày cuối (`< 24h`), nhắc nhở nguy cơ bị xếp loại *Chưa đáp ứng được*.
  4. **`CRITICAL_5H` (`0 <= remainingHours <= 5` và chưa đủ file):** Cảnh báo tối khẩn (Đỏ) — Còn `≤ 5` giờ trước đóng thầu, nguy cơ xếp loại *Yếu* hoặc trễ hạn.
  5. **`OVERDUE` (`remainingHours < 0` và chưa đủ file / chưa nộp):** Cảnh báo quá hạn nộp thầu.
  6. **`DOC_BUFFER_TOO_SHORT`:** Cảnh báo khi cấu hình `targetDueAt` của một bộ hồ sơ dù `< submissionDeadline` nhưng nằm trong vùng 48 giờ cuối trước đóng thầu (không bảo đảm đủ 2 ngày kiểm tra & sửa lỗi).
  7. **`DOC_DUE_SOON`:** Cảnh báo sớm cho từng hạng mục chưa tải file khi chỉ còn `<= 24 giờ` trước `targetDueAt` để nhắc `ownerId` hoàn tất đúng hạn nội bộ.
  8. **`DOC_OVERDUE`:** Cảnh báo riêng từng hạng mục trong checklist khi `now > item.targetDueAt` mà `item.status === 'missing'` (hiển thị thời gian trễ theo `X ngày Y giờ` nếu `>= 24h`).
  9. **`GOOD_BUFFER` (đã đủ 100% file và `slaRating === 'HOAN_THANH_TOT'`):** Thẻ xác nhận đạt chuẩn sớm trước 2 ngày và gợi ý rà soát/duyệt từng hạng mục (`reviewing`).

### `F6` — Bước 4: Ký hợp đồng & Chuyển giao sang Dự án Triển khai (`Step 4 — Contract Signing & Handover`)
- **Điều kiện vào:** Bước 3 đạt `result === 'duyet'`.
- Quản lý thông tin:
  - `signerId`: Người ký hợp đồng (chọn từ `User` đang `active: true`).
  - `counterpartyName`: Tên Chủ đầu tư / đơn vị ký đối ứng (tùy chọn).
  - `expectedSignDate`: Ngày dự kiến ký (tùy chọn).
  - `signedAt`: Thời gian ký thực tế (bắt buộc khi `signStatus === 'da_ky'`).
  - `contractValue`: Giá trị hợp đồng đã ký (tùy chọn, `>= 0`).
  - `files[]`: File hợp đồng (`.pdf`, `.doc`, `.docx`; bắt buộc có ít nhất 1 file khi `signStatus === 'da_ky'`).
  - `signStatus`: `cho_ky` (*Chờ ký*) | `da_ky` (*Đã ký*).
  - `note`: Ghi chú ký kết.
- **Chuyển giao sang `SPEC-001` (`linkedProjectId`):**
  - Khi `signStatus === 'da_ky'`, gói thầu chuyển `overallStatus = 'won_contract_signed'`.
  - Hỗ trợ chuyển đổi gói thầu đã ký thành một Dự án triển khai (`Project` trong `SPEC-001`) và lưu liên kết 1-1 qua `linkedProjectId` (chặn tạo trùng dự án từ cùng 1 gói thầu).

### `F7` — Giao diện Web ReactJS cho Phân hệ Đấu thầu (`Bidding UI`)
- Bổ sung mục điều hướng **Đấu thầu & Nhận dự án** trên Left Sidebar (đồng bộ giao diện Jira/Linear của `SPEC-001`).
- **Màn hình Danh sách Gói thầu:** Thẻ KPI tổng hợp, bộ lọc theo `folderPeriod` (`MM/YYYY`), trạng thái, cột **Trạng thái** hiển thị theo bước đang thực hiện (Bước 1 / 2 / 3 / 4); khi bấm vào ô Trạng thái sẽ mở Modal xem nhanh đầy đủ thông tin của đúng bước đang đứng.
- **Màn hình Chi tiết Gói thầu (Stepper 4 Bước):**
  - Hiển thị trạng thái khóa/mở của 4 bước; thao tác trực tiếp trên từng bước khi đủ điều kiện cổng.
  - **Màn hình Bước 3 (Trọng tâm):** Banner khuyến khích/cảnh báo đa tầng, thẻ **Tóm tắt Thời gian Đấu thầu** (số ngày CĐT cho, thời gian còn lại để nộp thầu, thời gian tới mốc sớm 2 ngày và thời gian còn lại của 6 bộ hồ sơ theo định dạng `X ngày Y giờ`), bảng Checklist **6 bộ hồ sơ bắt buộc** (người phụ trách, hạn nội bộ `< submissionDeadline`, badge `docDeadlineStatus`, khóa sửa khi `Đã duyệt` kèm nút **Báo Leader mở khóa** / **Leader mở khóa**, tải bản sửa `v2+`).

---

## 3. Hợp đồng Input / Output & Cấu trúc Dữ liệu

### 3.1 Cấu trúc các thực thể JSON chính

- **`DocumentAttachment`:**
  `{ id, fileName, extension, mimeType, sizeBytes, version, uploadedAt, uploadedBy, note, storageRef }`
- **`BidPackage`:**
  `{ id, code, baseName, folderPeriod, displayName, createdAt, createdBy, overallStatus, linkedProjectId, step1, step2, step3, step4 }`
- **`Step1Quotation`:**
  `{ assigneeId, startDate, dueDate, executedAt, files: DocumentAttachment[], sendStatus, result, resultNote }`
- **`Step2Estimation`:**
  `{ assigneeId, startDate, dueDate, completedAt, estimatedAmount, files: DocumentAttachment[], status, note }`
- **`BidDocumentItem`:**
  `{ id, docType, name, isRequired, ownerId, targetDurationDays, targetDueAt, docDeadlineStatus, lateHours, status, firstUploadedAt, files: DocumentAttachment[], reviewNote, unlockRequest, unlockedHistory }`
- **`Step3Bidding`:**
  `{ assigneeId, biddingStartAt, biddingDurationDays, submissionDeadline, requiredDocuments: BidDocumentItem[], stepStatus, firstCompleteAt, submittedAt, slaRating, result, resultNote }`
- **`Step3EvaluationResult` (Output pure function đánh giá Bước 3 tại thời điểm `now`):**
  `{ allRequiredUploaded, missingDocTypes, isUrgentBid, biddingDurationDays, remainingHoursToDeadline, remainingHoursToTwoDayBuffer, slaRating, projectedRating, alertLevel, documentStatuses: [{ docId, docType, targetDueAt, remainingHoursToDocDue, docDeadlineStatus, lateHours }], alerts: [{ code, severity, message, docType? }], encouragementMessage }`
- **`Step4Contract`:**
  `{ signerId, counterpartyName, expectedSignDate, signedAt, contractValue, files: DocumentAttachment[], signStatus, note }`

### 3.2 Khung REST API trên NestJS (`backend/src/modules/bidding/`)
- `GET / POST / PATCH /api/bid-packages` — Tạo, liệt kê, lọc và cập nhật thông tin chung gói thầu.
- `PATCH /api/bid-packages/:id/step1` & `POST /api/bid-packages/:id/step1/files` — Cập nhật Bước 1 & tải file báo giá.
- `PATCH /api/bid-packages/:id/step2` & `POST /api/bid-packages/:id/step2/files` — Cập nhật Bước 2 & tải file dự toán.
- `PATCH /api/bid-packages/:id/step3` — Cập nhật thông tin chung, thời gian đấu thầu và kết quả Bước 3.
- `POST /api/bid-packages/:id/step3/documents` — Thêm hạng mục hồ sơ bổ sung trong Bước 3.
- `PATCH /api/bid-packages/:id/step3/documents/:docId` — Cập nhật `ownerId`, `department`, `targetDueAt` / `targetDurationDays` của từng bộ hồ sơ.
- `POST /api/bid-packages/:id/step3/documents/:docId/files` — Tải file lần đầu hoặc tải phiên bản chỉnh sửa cho từng hồ sơ.
- `PATCH /api/bid-packages/:id/step3/documents/:docId/review` — Cập nhật trạng thái rà soát (`approved` / `revision_needed`) và ghi chú.
- `POST /api/bid-packages/:id/step3/documents/:docId/request-unlock` — Gửi yêu cầu báo Leader mở khóa hồ sơ đã duyệt.
- `POST /api/bid-packages/:id/step3/documents/:docId/unlock` — Leader mở khóa hồ sơ đã duyệt về trạng thái `revision_needed`.
- `GET /api/bid-packages/:id/step3/evaluation` — Tính và trả về `Step3EvaluationResult` theo thời gian thực.
- `PATCH /api/bid-packages/:id/step4` & `POST /api/bid-packages/:id/step4/files` — Cập nhật Bước 4 & tải file hợp đồng.
- `POST /api/bid-packages/:id/convert-to-project` — Chuyển gói thầu đã ký thành `Project` của `SPEC-001`.

### 3.3 HTTP Status & Mã lỗi chuẩn
- `400 Bad Request`: `INVALID_INPUT`, `INVALID_DATE_RANGE`, `INVALID_DOC_DEADLINE`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `MISSING_REQUIRED_FILE`, `INVALID_BIDDING_DURATION`, `INVALID_ENUM_VALUE`
- `404 Not Found`: `ENTITY_NOT_FOUND`, `DOCUMENT_ITEM_NOT_FOUND`
- `409 Conflict`: `DUPLICATE_CODE`, `STEP_PREREQUISITE_NOT_MET`, `INVALID_STATE_TRANSITION`, `INCOMPLETE_REQUIRED_DOCUMENTS`, `DOCUMENT_LOCKED_APPROVED`, `ALREADY_CONVERTED_TO_PROJECT`, `USER_INACTIVE`

---

## 4. Ràng buộc & Edge Cases

1. **Input Validation bắt buộc:**
   - Từ chối `null`, `undefined`, sai kiểu, chuỗi rỗng hoặc chỉ khoảng trắng đối với các trường bắt buộc (`baseName`, `code`, `fileName`, `assigneeId`, `signerId`, `reason`).
   - `biddingDurationDays` phải là số nguyên `>= 1` (từ chối `0`, số âm, `NaN`, số thập phân).
   - `estimatedAmount >= 0`, `contractValue >= 0`; `sizeBytes > 0` và `<= MAX_FILE_SIZE_BYTES` (`25MB`).
   - Kiểm tra định dạng file cho phép theo từng bước (VD Bước 1: `.doc`, `.docx`, `.pdf`, `.xlsx`; từ chối các file thực thi như `.exe`, `.bat`, `.sh`, `.js`).
   - Kiểm tra khoảng thời gian hợp lệ: `dueDate >= startDate`; `submissionDeadline > biddingStartAt`; mọi hồ sơ bắt buộc đều phải có `targetDueAt` (không `null`/rỗng) và thỏa ràng buộc chặt **`biddingStartAt < targetDueAt < submissionDeadline`** (nếu `targetDueAt >= submissionDeadline` hoặc `targetDueAt <= biddingStartAt` trả `400 INVALID_DOC_DEADLINE`; nếu nhập theo `targetDurationDays` trên gói từ 2 ngày trở lên thì bắt buộc `1 <= targetDurationDays < biddingDurationDays`).

2. **Tự động định dạng thư mục `MM/YYYY`:**
   - `createdAt` không hợp lệ → trả `400 INVALID_INPUT`.
   - Tháng `1..9` luôn đệm số `0` (`01/2026`..`09/2026`) và tính theo múi giờ `Asia/Ho_Chi_Minh` (UTC+7) để không bị lệch tháng ở ranh giới đầu tháng UTC.
   - Nếu `baseName` đã có hậu tố `– MM/YYYY` hoặc `- MM/YYYY` trùng `folderPeriod` thì giữ nguyên, không ghép lặp thành `Gói thầu Phúc Lộc – 12/2026 – 12/2026`.

3. **Toàn vẹn tham chiếu Nhân sự:**
   - Mọi `assigneeId`, `ownerId`, `authorId`, `signerId` phải tồn tại trong danh mục `User` (`404 ENTITY_NOT_FOUND` nếu không có) và phải có `active: true` (`409 USER_INACTIVE` nếu đã ngừng hoạt động).

4. **Cổng chuyển bước nghiêm ngặt (State Machine Gates):**
   - Chặn thao tác Bước 2 khi Bước 1 chưa `result === 'thanh_cong'` (`409 STEP_PREREQUISITE_NOT_MET`).
   - Chặn chuyển Bước 1 sang `da_gui` khi chưa có file báo giá (`400 MISSING_REQUIRED_FILE`); chặn chốt `result` Bước 1 khi `sendStatus !== 'da_gui'` (`409 INVALID_STATE_TRANSITION`).
   - Chặn thao tác Bước 3 khi Bước 2 chưa `status === 'completed'` hoặc thiếu file dự toán (`409 STEP_PREREQUISITE_NOT_MET`).
   - Chặn chốt `result = 'duyet'` Bước 3 nếu còn bất kỳ hồ sơ bắt buộc (`isRequired: true`) nào chưa có file (`409 INCOMPLETE_REQUIRED_DOCUMENTS`).
   - Chặn thao tác Bước 4 khi Bước 3 chưa `result === 'duyet'` (`409 STEP_PREREQUISITE_NOT_MET`).
   - Chặn chuyển Bước 4 sang `signStatus = 'da_ky'` khi thiếu `signedAt`, thiếu `signerId` hoặc chưa có file hợp đồng (`400 INVALID_INPUT` / `400 MISSING_REQUIRED_FILE`).
   - Chặn `convert-to-project` nếu Bước 4 chưa `da_ky` hoặc gói thầu đã có `linkedProjectId !== null` (`409 ALREADY_CONVERTED_TO_PROJECT`).

5. **Giá trị biên thời gian SLA, sửa file trong vùng đệm & gói thầu gấp (Bước 3):**
   - Phân chia biên toán học rõ ràng, không chồng lấn:
     - `remainingHours >= 48`: `HOAN_THANH_TOT` (đúng mốc tròn `48.0h` vẫn tính `HOAN_THANH_TOT`).
     - `24 <= remainingHours < 48`: `HOAN_THANH`.
     - `5 < remainingHours < 24`: `CHUA_DAP_UNG`.
     - `0 <= remainingHours <= 5`: `YEU` (đúng mốc `5.0h` và `0.0h` tính `YEU`).
     - `remainingHours < 0`: `QUA_HAN`.
   - **Gói thầu gấp (`biddingDurationDays <= 2` ngày, kể cả gói 1 ngày):** `targetDueAt` của từng hồ sơ vẫn bắt buộc **ngắn hơn** `submissionDeadline` (hệ thống tự động đặt mặc định tại điểm giữa `biddingStartAt + 50% * (submissionDeadline - biddingStartAt)`, luôn đảm bảo `biddingStartAt < targetDueAt < submissionDeadline`), đồng thời gắn cờ `isUrgentBid: true` và bật cảnh báo mức tương ứng ngay từ khi bắt đầu Bước 3.
   - **Rút ngắn `submissionDeadline` của Bước 3:** Nếu cập nhật rút ngắn `submissionDeadline` làm cho `targetDueAt` hiện có của bất kỳ hồ sơ nào trở thành `>= submissionDeadline` mới, hệ thống chặn (`400 INVALID_DOC_DEADLINE`) hoặc yêu cầu cập nhật lại `targetDueAt` các hồ sơ đó ngắn hơn hạn mới.
   - **Sửa lỗi trong 2 ngày đệm:** Tải phiên bản mới (`v2`, `v3`) cho hạng mục đã có file **không** ghi đè `firstUploadedAt` và **không** làm giảm `slaRating` nếu bản sửa được tải trước `submissionDeadline`.
   - **Xóa sạch file của hạng mục bắt buộc:** Nếu xóa hết file của một hạng mục bắt buộc, `firstUploadedAt` của hạng mục đó và `firstCompleteAt` của Bước 3 bị reset về `null` cho đến khi tải đủ lại.
   - **Khóa hồ sơ đã duyệt:** Khi `status === 'approved'`, mọi thao tác sửa/tải/xóa trên hồ sơ đó bị từ chối (`409 DOCUMENT_LOCKED_APPROVED`) cho đến khi được Leader mở khóa.

6. **Chống trùng mã gói thầu:**
   - Không cho phép tạo trùng `code` gói thầu (so sánh không phân biệt hoa/thường sau khi `trim()`, trả `409 DUPLICATE_CODE`).

---

## 5. Tiêu chí hoàn thành (DoD)

- [x] Tất cả chức năng `F1`–`F6` có pure domain logic trong `src/domain/` và đầy đủ unit test (bao gồm các biên `48h` / `24h` / `5h` / `0h`, ràng buộc `biddingStartAt < targetDueAt < submissionDeadline`, `DOC_DUE_SOON`, `DOC_OVERDUE`, `DOC_BUFFER_TOO_SHORT`, `docDeadlineStatus`, sửa file trong 2 ngày đệm, gói thầu gấp `<= 2` ngày, cổng chuyển 4 bước) chạy `npm test` PASS 100%.
- [x] Module Backend NestJS (`backend/src/modules/bidding/`) đầy đủ DTO validation, lưu trữ JSON local, endpoint REST và unit test PASS 100%, build thành công.
- [x] Giao diện Frontend ReactJS (`frontend/`) hiển thị đầy đủ Danh sách gói thầu, Stepper 4 bước, màn hình Bước 3 với Checklist 5 hồ sơ, Timeline/Nhật ký theo từng ngày, Banner khuyến khích & Cảnh báo đa tầng, Xếp loại SLA tự động và build thành công.
- [x] Không tồn tại placeholder (`// TODO`, `// TBD`, hàm rỗng), tuân thủ Input Validation và Clean Code trong `AGENTS.md`.
- [x] Đã đánh dấu `[x]` toàn bộ trong `PLAN-002` và cập nhật trạng thái trong `docs/INDEX.md`.
