---
id: SPEC-029
title: "Tự Động Tạo Đơn Giao Nhận Bước 2 Khi Tạo Đơn Bước 1 & Gom Đợt Nhỏ Trong Cùng 1 Đơn Bước 2"
status: done # draft | approved | done
updated_at: 2026-12-29
---

# Đặc Tả Kỹ Thuật: SPEC-029 — Tự Động Tạo Đơn Giao Nhận Bước 2 & Gom Đợt Nhỏ Trong 1 Đơn

## 1. Mục tiêu
- Khi tạo bất kỳ **Đơn nhập mua (Bước 1)** nào (tạo tay hoặc Import Excel), hệ thống tự động tạo sẵn **1 Đơn giao nhận mặc định (Bước 2)** tương ứng (`1-1` mặc định, kế thừa mặt hàng, SL 100%, tuyến giao nhận & đầu mối liên hệ) để người nhận ở Bước 2 chỉ việc mở ra chỉnh sửa/cập nhật thông tin thay vì tạo lại từ đầu.
- Ở giao diện **Bước 2 (Giao nhận)**, thay vì hiển thị nhiều card rời cho cùng 1 đơn Bước 1 (`Đợt 1`, `Đợt 2`... tách thành nhiều card bên ngoài dễ rối và nhầm trùng lặp), toàn bộ các đợt giao nhận thuộc cùng 1 đơn Bước 1 được **gom vào đúng 1 card đơn cha duy nhất** bên ngoài; các đợt nhỏ nằm gọn bên trong đơn đó và cho phép tạo thêm đợt nhỏ ngay bên trong khi đơn còn SL chưa giao hết.

## 2. Danh sách chức năng chính
- `F1` (**Tự động sinh Đơn Giao nhận B2 mặc định từ B1 — Frontend & Backend**):
  - Trong `FulfillmentService.createProcurement` (Backend Java) và `dataStore.addProcurement` (Frontend): ngay sau khi tạo đơn Bước 1 thành công, tự động sinh kèm 1 bản ghi `DeliveryBatch` (`code` theo chuỗi `GN-...`, `procurementBatchId = proc.id`, `status = 'scheduled'`, kế thừa `batchName` dạng Đợt 1, `deliveryDestinationType`, `locationNodeId` / `hubLocationNote`, `requiresInstallation`, `items` = 100% SL từng mặt hàng của B1, liên hệ lái xe NCC & người nhận tại điểm LĐ nếu đã cấu hình).
  - Hỗ trợ tùy chọn nội bộ bỏ qua tự động tạo nếu cần trong test cũ hoặc khi đã có đợt B2 đi kèm.
- `F2` (**Chuẩn hóa danh sách Bước 2 theo Đơn cha — `buildStep2GroupedEntries`**):
  - Viết hàm pure trong `domain/fulfillment-pull-through.js` gom danh sách `deliveries` theo `procurementBatchId` (với đơn B2 lẻ không gắn B1 thì mỗi đơn là 1 nhóm riêng; giữ tương thích fallback nếu còn dữ liệu B1 cũ chưa có đợt B2 nào).
  - Trả về thông tin tổng hợp cho từng nhóm đơn: `groupId`, `linkedProc`, `waves` (mảng các đợt con `Đợt 1..N` xếp theo thứ tự), `totalOrderedQty`, `totalDeliveredQty`, `remainingQty`, `overallStatus` (`delivered` chỉ khi mọi đợt con đã `delivered` và `remainingQty === 0`), và `totalCost`.
- `F3` (**Giao diện Card Gom Đơn Bước 2 & Quản lý Đợt Nhỏ bên trong (`Step2DeliveryPanel.jsx`)**):
  - **Mặt ngoài danh sách Bước 2:** Mỗi đơn Bước 1 chỉ hiển thị **1 card duy nhất** (2 dòng gọn):
    - Nếu đơn hiện có **1 đợt duy nhất** (`waves.length === 1`): hiển thị trực tiếp thông tin & nút thao tác nhanh (`Xem chi tiết`, `Sửa`, `Đã nhận / Đã bàn giao`, `Người phụ trách nhận`, thanh `Chuyển hàng` nếu TH2/TH3/kho tạm) ngay trên card giống hiện tại, kèm nút **`+ Tạo đợt nhỏ`** (nếu muốn tách thêm đợt) và pill tiến độ (`Đã giao hết` / `Còn X SP chưa giao`).
    - Nếu đơn đã chia **>= 2 đợt nhỏ** (`waves.length >= 2`): mặt ngoài gộp thành **1 card tổng của đơn** hiện `N đợt giao`, tổng tiến độ (`Đã giao A/B SP` · `Còn C SP chưa giao` hoặc `Đã giao hết`), `Tổng CP giao nhận`, nút **`+ Thêm đợt nhỏ`** (khi `remainingQty > 0`); bấm mũi tên `>` mở card sẽ hiển thị danh sách **từng đợt nhỏ** (`Đợt 1`, `Đợt 2`, ...) bên trong với đầy đủ `Xem chi tiết`, `Sửa`, `Xóa`, `Đã nhận / Đã bàn giao`, `Người phụ trách nhận`, `Biên bản bàn giao` và `Chuyển hàng`.
  - Tạo thêm đợt nhỏ bên trong (`+ Tạo đợt nhỏ` / `+ Thêm đợt nhỏ`): mở modal tạo đợt mới gán sẵn `procurementBatchId` và tự động điền SL **còn lại chưa giao** (`remainingQty`) của từng mặt hàng để người dùng giao tiếp phần còn lại (hoặc chia nhiều điểm/nhiều lần).
- `F4` (**Tương thích Sơ đồ cây, Phân trang & Bước 3**):
  - Phân trang Bước 2 (`10 / 20 / 50`) tính theo số card nhóm ở Bước 2; `focusTarget` trỏ tới ID đợt B2 nào sẽ tự mở đúng trang chứa nhóm đơn đó và tự mở rộng (`expand`) nhóm nếu đợt đó nằm trong nhóm nhiều đợt.
  - Sơ đồ cây B1 (`Step1OrderTreeModal`), Quản lý tài liệu và Bước 3 (`Step4ConstructionPanel`) giữ nguyên liên kết theo từng `deliveryBatch.id`.

## 3. Hợp đồng Input / Output
- **Input khi tạo B1 (`createProcurement`):** `procurementPayload` (`code`, `batchName`, `assigneeId`, `supplierId`, `orderedAt`, `deliveryDestinationType`, `destinationLocationNodeId` / `hubLocationNote`, `items[]`).
- **Output khi tạo B1:** Bản ghi `ProcurementBatch` kèm bản ghi `DeliveryBatch` mặc định trong DB / store (`delivery.procurementBatchId === procurement.id`, `delivery.items` khớp 100% SL B1).
- **Output của `buildStep2GroupedEntries({ procurements, deliveries, searchQuery })`:**
  - Mảng các group entry `{ kind: 'group' | 'pending', key, proc, waves, totalOrderedQty, totalDeliveredQty, remainingQty, totalGroupCost }`.

## 4. Ràng buộc & Edge Cases
- Nếu `items` của đơn B1 rỗng (`[]`): vẫn tạo 1 đơn B2 mặc định với `items: []`, `siteReceivedPercent: 100`, `offsiteStoredPercent: 0`.
- Tránh trùng mã `code` `GN-...` khi sinh tự động (cả Backend & Frontend dùng bộ sinh mã không trùng với `delivery_batches` hiện có trong dự án).
- Khi `waves.length >= 2` và xóa bớt đợt con chỉ còn 1 đợt: card tự quay về chế độ hiển thị trực tiếp 1 đợt; khi sửa SL đợt 1 nhỏ hơn tổng SL B1 (`remainingQty > 0`): hiện ngay nút `+ Thêm đợt nhỏ` để chia tiếp.
- Kiểm tra chặt quyền RBAC: Leader hoặc người phụ trách có quyền sửa/tạo đợt nhỏ theo quy tắc hiện hành.
- Giữ nguyên toàn bộ test hiện có (trường hợp unit test gọi trực tiếp `createProcurement` mà không truyền cờ tạo/không tạo B2 thì kiểm tra cẩn thận để không làm sai lệch kỳ vọng dữ liệu sạch).

## 5. Tiêu chí hoàn thành (DoD)
- [ ] `SPEC-029` được duyệt (`status: approved`) và `PLAN-029` được lập.
- [ ] Tất cả chức năng `F1..F4` có unit/UI test TDD (RED -> GREEN) pass 100% (`npx vitest run` & `./mvnw test` / build).
- [ ] Backend Java 21 (`./mvnw -B package -DskipTests`) + Frontend (`npx vite build`) build sạch không lỗi.
- [ ] Đã đẩy nhánh `feature/step1-step2-flow` vào nhánh `dev` để test trên môi trường dev (không đẩy `main`).
