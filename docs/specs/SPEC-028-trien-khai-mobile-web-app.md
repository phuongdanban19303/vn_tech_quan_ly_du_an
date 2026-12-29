---
id: SPEC-028
title: "Ứng dụng Mobile Web-App Độc Lập (webapp/) — Toàn diện Quản lý Công việc Hàng ngày"
status: approved
updated_at: 2026-12-28
---

# Đặc Tả Kỹ Thuật: SPEC-028 — Mobile Web-App Độc Lập (`webapp/`)

## 1. Mục tiêu
- Xây dựng **ứng dụng Mobile Web-App riêng biệt hoàn toàn trong thư mục `webapp/`** (không sửa đổi code web desktop trong `frontend/`), **không bao gồm phần Dự án & Hợp đồng**.
- Tập trung cung cấp **đầy đủ 100% các chức năng Quản lý Công việc & Tạo Công việc Hàng ngày** trên giao diện tối ưu cho điện thoại (Mobile-First, PWA cài lên màn hình chính iOS/Android, mở được trong Telegram Mini App), kết nối trực tiếp Backend Java 21 + PostgreSQL.

## 2. Công nghệ & Cấu trúc thư mục `webapp/`
- **Ngôn ngữ & Stack:** TypeScript + React 18 + Vite 5 + TailwindCSS + `vite-plugin-pwa` + `@twa-dev/sdk`.
- **Cấu trúc màn hình (5 tab chính ở BottomTabBar):**
  1. **Tổng quan (`HomePage.tsx`):** Thống kê theo 4 trạng thái (`Tồn đọng`, `Đang làm`, `Hoàn thành`, `Hủy`), thanh tiến độ gộp, bấm vào từng trạng thái để xem danh sách, bảng tiến độ theo nhân sự.
  2. **Việc của tôi (`MyTasksPage.tsx`):** Lọc nhanh (`Tất cả`, `Đang làm`, `Quá hạn`, `Hoàn thành`), đổi trạng thái, bấm **Xong**, mở popup **Chỉnh sửa** cập nhật kết quả, tệp đính kèm và **Giấy tờ nhận lại**.
  3. **Giao việc (`DailyTasksPage.tsx`):** Toàn bộ tính năng giao & nhận việc hàng ngày:
     - Tìm kiếm, lọc theo phạm vi (`Tất cả`, `Chờ nhận việc`, `Việc của tôi`), trạng thái (`Tồn đọng`, `Đang làm`, `Hoàn thành`, `Quá hạn`), mức độ (`Khẩn cấp`, `Trung bình`), nhân sự thực hiện, khoảng ngày (`Tất cả`, `Hôm nay`, `Hôm qua`, chọn ngày).
     - Thẻ công việc hiển thị đầy đủ: Tiêu đề, trạng thái, mức độ, mô tả, ngày tạo, hạn kết thúc (`HH:mm dd/MM/yyyy`), badge quá hạn, người thực hiện, kết quả/ghi chú, tệp đính kèm (bấm xem), **Giấy tờ nhận lại** (bấm cập nhật), nút **Nhận việc**, **Chỉnh sửa**, **Xóa**.
     - Modal **Thêm công việc hàng ngày** & **Chi tiết / Cập nhật công việc**: chọn **nhiều người thực hiện**, ngày giờ tạo & hạn kết thúc, tải tệp đính kèm + đánh dấu **Đã nhận (Bản cứng)** (tối đa 1 lần), danh sách **Giấy tờ nhận lại** (tên, trạng thái, thời gian, ghi chú, tệp đính kèm + nút **Đã nhận** 1 lần), và nút **Lưu việc và nhân bản**.
  4. **Tài liệu (`DailyDocumentsPage.tsx`):** Tổng hợp **Tệp đính kèm** và **Giấy tờ nhận lại** của toàn bộ công việc hàng ngày, lọc `Chưa nhận` / `Đã nhận`, bấm xem file hoặc xác nhận đã nhận ngay.
  5. **Thêm (`MoreMenuDrawer` + `NotificationsPage.tsx`):** Chuông thông báo realtime/danh sách thông báo (chuẩn `HH:mm dd/MM/yyyy`), thông tin tài khoản & Đăng xuất.

## 3. Ràng buộc & Edge Cases
- Tuyệt đối không đưa phần Dự án / Hợp đồng vào `webapp/`.
- Tuyệt đối không sửa giao diện web desktop trong `frontend/`.
- Tệp upload qua `POST /api/files/upload` (multipart/form-data) để lưu thật trên server; ngày giờ gửi API chuẩn ISO VN `+07:00`, hiển thị chuẩn `HH:mm dd/MM/yyyy`.
- Nút **Đã nhận** (bản cứng) trên tệp đính kèm & từng giấy tờ chỉ bấm được 1 lần, không sinh bản sao thứ 2.
