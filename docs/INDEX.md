---
project: "Quản lý dự án Yên Bài 04"
last_updated: 2026-12-31
---

# Bảng Điều Hướng Dự Án (`docs/INDEX.md`)

> Điểm bắt đầu cho mọi phiên làm việc: đọc file này trước để biết trạng thái Spec & Plan hiện tại.

## 1. Dữ liệu gốc (Chỉ đọc)
- [15.12 Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx](../Document/15.12%20Th%C3%B4ng%20tin%20theo%20d%C3%B5i%20qu%E1%BA%A3n%20l%C3%BD%20d%E1%BB%B1%20%C3%A1n%20Y%C3%AAn%20B%C3%A0i%2004.xlsx)
- [Quy trình đấu thầu nhận dự án.docx](../Document/Quy%20tr%C3%ACnh%20%C4%91%E1%BA%A5u%20th%E1%BA%A7u%20nh%E1%BA%ADn%20d%E1%BB%B1%20%C3%A1n.docx)
- [Quy_Trinh_Quan_Ly_Hang_Hoa_Mua_Vao_Va_Cap_Du_An.docx](../Document/Quy_Trinh_Quan_Ly_Hang_Hoa_Mua_Vao_Va_Cap_Du_An.docx)

## 2. Bảng theo dõi Spec & Plan

| Mã | Tên chức năng | Spec | Plan | Trạng thái | Cập nhật lần cuối |
| :--- | :--- | :--- | :--- | :--- | :--- |
| SPEC-001 | Hệ thống Quản lý Dự án Phân phối & Triển khai Thiết bị | [SPEC-001](specs/SPEC-001-he-thong-quan-ly-du-an-phan-phoi-thiet-bi.md) | [PLAN-001](plans/PLAN-001-he-thong-quan-ly-du-an-phan-phoi-thiet-bi.md) | done | 2026-12-15 |
| SPEC-002 | Quy trình Đấu thầu & Nhận Dự án (4 Bước) | [SPEC-002](specs/SPEC-002-quy-trinh-dau-thau-nhan-du-an.md) | [PLAN-002](plans/PLAN-002-quy-trinh-dau-thau-nhan-du-an.md) | done | 2026-12-15 |
| SPEC-003 | Tái cấu trúc Không gian Dự án (5 Bước Cấp hàng–Thi công), Tổng quan & Báo cáo Tổng | [SPEC-003](specs/SPEC-003-quy-trinh-hang-hoa-du-an-va-bao-cao-tong-quan.md) | [PLAN-003](plans/PLAN-003-quy-trinh-hang-hoa-du-an-va-bao-cao-tong-quan.md) | done | 2026-12-16 |
| SPEC-004 | Chuyển đổi Backend sang Java 21 (Spring Boot 3 + Spring Data JPA + PostgreSQL) | [SPEC-004](specs/SPEC-004-chuyen-doi-backend-java-spring-boot-postgresql.md) | [PLAN-004](plans/PLAN-004-chuyen-doi-backend-java-spring-boot-postgresql.md) | done | 2026-12-16 |
| SPEC-005 | Tinh gọn Quy trình 5 Bước theo Lô hàng (Bỏ chọn sản phẩm lẻ) | [SPEC-005](specs/SPEC-005-tinh-gon-5-buoc-quan-ly-theo-lo-hang.md) | [PLAN-005](plans/PLAN-005-tinh-gon-5-buoc-quan-ly-theo-lo-hang.md) | done | 2026-12-16 |
| SPEC-006 | Bảng kê Hàng hóa Dự án (Import Excel) & Chi tiết SP theo Ngữ cảnh | [SPEC-006](specs/SPEC-006-bang-ke-hang-hoa-du-an-va-chi-tiet-theo-ngu-canh.md) | [PLAN-006](plans/PLAN-006-bang-ke-hang-hoa-du-an-va-chi-tiet-theo-ngu-canh.md) | done | 2026-12-16 |
| SPEC-007 | Import Excel & File Mẫu Toàn Hệ Thống + Trình Xem File Đính Kèm | [SPEC-007](specs/SPEC-007-import-excel-toan-he-thong-va-xem-file-dinh-kem.md) | [PLAN-007](plans/PLAN-007-import-excel-toan-he-thong-va-xem-file-dinh-kem.md) | done | 2026-12-16 |
| SPEC-008 | Đăng nhập & Phân quyền 2 Vai trò (Leader Dự án & Nhân viên) | [SPEC-008](specs/SPEC-008-dang-nhap-va-phan-quyen.md) | [PLAN-008](plans/PLAN-008-dang-nhap-va-phan-quyen.md) | done | 2026-12-16 |
| SPEC-009 | Luồng Kế thừa Hàng hóa 1 Lần (Bảng kê → B1 Tập kết → B2 Phân phát) | [SPEC-009](specs/SPEC-009-luong-ke-thua-bang-ke-tap-ket-phan-phat.md) | [PLAN-009](plans/PLAN-009-luong-ke-thua-bang-ke-tap-ket-phan-phat.md) | done | 2026-12-16 |
| SPEC-010 | Hoàn thiện Backend Java 21 (ApiResponse, JWT, RBAC, File thật) & Kết nối Frontend | [SPEC-010](specs/SPEC-010-hoan-thien-backend-jwt-api-response-va-ket-noi-frontend.md) | [PLAN-010](plans/PLAN-010-hoan-thien-backend-jwt-api-response-va-ket-noi-frontend.md) | done | 2026-12-16 |
| SPEC-011 | Chuyển 100% Nghiệp vụ sang Backend Java 21, Bỏ Mock-up Frontend & Chuẩn hóa SQL PostgreSQL | [SPEC-011](specs/SPEC-011-backend-100-phan-tram-bo-mockup-va-chuan-hoa-sql.md) | [PLAN-011](plans/PLAN-011-backend-100-phan-tram-bo-mockup-va-chuan-hoa-sql.md) | done | 2026-12-17 |
| SPEC-012 | URL Router Chuẩn SPA, Gọi REST API Theo Từng Màn Hình & Cấu hình Deploy | [SPEC-012](specs/SPEC-012-url-router-chuan-api-theo-tung-man-hinh-va-cau-hinh-deploy.md) | [PLAN-012](plans/PLAN-012-url-router-chuan-api-theo-tung-man-hinh-va-cau-hinh-deploy.md) | done | 2026-12-17 |
| SPEC-013 | Bước 1 Đơn Nhập Mua Đa Mặt Hàng (159 SP), Đối Soát Định Mức & 3 TH Bàn Giao | [SPEC-013](specs/SPEC-013-buoc1-don-nhap-mua-159-sp-gia-va-3-th-ban-giao.md) | [PLAN-013](plans/PLAN-013-buoc1-don-nhap-mua-159-sp-gia-va-3-th-ban-giao.md) | done | 2026-12-18 |
| SPEC-014 | Kế Hoạch Đầu Việc Dự Án (Khung Mẫu 5 Bước, Tự Nhận Việc) & Tài Khoản Gắn Quyền Trực Tiếp | [SPEC-014](specs/SPEC-014-ke-hoach-giao-viec-du-an-va-phan-quyen-tai-khoan.md) | [PLAN-014](plans/PLAN-014-ke-hoach-giao-viec-du-an-va-phan-quyen-tai-khoan.md) | done | 2026-12-18 |
| SPEC-015 | Kế Hoạch Giao Việc Toàn Trình (Đấu Thầu → Triển Khai) & Báo Cáo Hợp Nhất 2 Giai Đoạn | [SPEC-015](specs/SPEC-015-ke-hoach-giao-viec-toan-trinh-va-bao-cao-2-giai-doan.md) | [PLAN-015](plans/PLAN-015-ke-hoach-giao-viec-toan-trinh-va-bao-cao-2-giai-doan.md) | done | 2026-12-18 |
| SPEC-016 | Hợp Nhất Kế Hoạch Giao Việc Thành 1 Màn Duy Nhất & Tạo Việc Ngay Từ Đấu Thầu | [SPEC-016](specs/SPEC-016-hop-nhat-ke-hoach-giao-viec-vao-toan-trinh-dau-thau.md) | [PLAN-016](plans/PLAN-016-hop-nhat-ke-hoach-giao-viec-vao-toan-trinh-dau-thau.md) | done | 2026-12-18 |
| SPEC-017 | Modal Khung Mẫu 2 Giai Đoạn, Nút Thực Hiện Việc Trỏ Đúng Bước & Bảng Kanban | [SPEC-017](specs/SPEC-017-khung-mau-modal-thuc-hien-viec-va-kanban-board.md) | [PLAN-017](plans/PLAN-017-khung-mau-modal-thuc-hien-viec-va-kanban-board.md) | done | 2026-12-19 |
| SPEC-018 | Quản Lý Công Việc Hàng Ngày (Ngoài Dự Án): Giao & Nhận Việc, Việc Của Tôi & Tổng Quan | [SPEC-018](specs/SPEC-018-cong-viec-hang-ngay-va-tong-quan.md) | [PLAN-018](plans/PLAN-018-cong-viec-hang-ngay-va-tong-quan.md) | done | 2026-12-20 |
| SPEC-019 | Tối ưu Bước 1 (Thuế, Checklist Hồ Sơ NCC), Bỏ Chặn File Bước 1–4 & Quản Lý Tài Liệu Dự Án | [SPEC-019](specs/SPEC-019-quan-ly-tai-lieu-du-an-va-toi-uu-buoc1.md) | [PLAN-019](plans/PLAN-019-quan-ly-tai-lieu-du-an-va-toi-uu-buoc1.md) | done | 2026-12-21 |
| SPEC-020 | Sơ Đồ Cây Đơn Hàng Toàn Trình Từ Đơn Nhập Mua (B1 → B2 → Thi công → Nghiệm thu) | [SPEC-020](specs/SPEC-020-so-do-cay-don-hang-nhap-mua.md) | [PLAN-020](plans/PLAN-020-so-do-cay-don-hang-nhap-mua.md) | done | 2026-12-28 |
| SPEC-021 | Sơ Đồ Cây Phân Nhánh Tương Tác & Chia Số Lượng Sản Phẩm Khi Giao Nhận (Bước 2) | [SPEC-021](specs/SPEC-021-cay-don-hang-truc-quan-va-chia-sl-giao-nhan.md) | [PLAN-021](plans/PLAN-021-cay-don-hang-truc-quan-va-chia-sl-giao-nhan.md) | done | 2026-12-28 |
| SPEC-020 | Tích Hợp Telegram Bot Thông Báo Tự Động & Tra Cứu Công Việc (Group + Cá Nhân) | [SPEC-019 (Telegram)](specs/SPEC-019-tich-hop-telegram-bot-thong-bao-va-tra-cuu.md) | [PLAN-019 (Telegram)](plans/PLAN-019-tich-hop-telegram-bot-thong-bao-va-tra-cuu.md) | done | 2026-12-21 |
| SPEC-021 | Thông Báo Realtime (SSE), Icon Chuông Topbar, Email & Phân Luồng Telegram Chống Nhiễu | [SPEC-021](specs/SPEC-021-thong-bao-realtime-sse-email-va-telegram.md) | [PLAN-021](plans/PLAN-021-thong-bao-realtime-sse-email-va-telegram.md) | done | 2026-12-21 |
| SPEC-022 | Chuẩn Hóa Bước 1 (Mua Hàng) & Bước 2 (Giao Nhận Thực Tế, 3 TH & Kho Tạm Theo SL Từng SP) | [SPEC-022](specs/SPEC-022-chuan-hoa-luong-buoc1-mua-hang-va-buoc2-giao-nhan-theo-so-luong.md) | [PLAN-022](plans/PLAN-022-chuan-hoa-luong-buoc1-mua-hang-va-buoc2-giao-nhan-theo-so-luong.md) | done | 2026-12-21 |
| SPEC-023 | Chia Nhỏ Thi Công Lắp Đặt (Bước 4) Theo Từng Dòng Sản Phẩm & Nhiều Đội Thợ | [SPEC-023](specs/SPEC-023-chia-nho-thi-cong-theo-san-pham-va-nhieu-doi-tho.md) | [PLAN-023](plans/PLAN-023-chia-nho-thi-cong-theo-san-pham-va-nhieu-doi-tho.md) | done | 2026-12-21 |
| SPEC-024 | Phân Trang Dùng Chung (Pagination) Cho Toàn Hệ Thống | [SPEC-024](specs/SPEC-024-phan-trang-dung-chung-toan-he-thong.md) | [PLAN-024](plans/PLAN-024-phan-trang-dung-chung-toan-he-thong.md) | done | 2026-12-22 |
| SPEC-025 | Bỏ Chặn Bắt Buộc Tải File Khi Chuyển Bước & Tải Nhiều File / Thư Mục Thông Minh | [SPEC-025](specs/SPEC-025-bo-chan-file-chuyen-buoc-va-tai-nhieu-file-thu-muc.md) | [PLAN-025](plans/PLAN-025-bo-chan-file-chuyen-buoc-va-tai-nhieu-file-thu-muc.md) | done | 2026-12-23 |
| SPEC-026 | Workspace Dự Án 2 Tầng (Sidebar Ngữ Cảnh 1 Dự Án) & Kế Hoạch Giao Việc 2 Cột Song Song | [SPEC-026](specs/SPEC-026-workspace-2-tang-va-ke-hoach-2-cot.md) | [PLAN-026](plans/PLAN-026-workspace-2-tang-va-ke-hoach-2-cot.md) | done | 2026-12-23 |
| SPEC-027 | AI Chatbot Telegram Dùng Khung Agent Harness + Vercel AI SDK (Kiểm Soát Token & Khóa Phạm Vi) | [SPEC-027](specs/SPEC-027-ai-chatbot-telegram-harness-vercel-ai-sdk.md) | [PLAN-027](plans/PLAN-027-ai-chatbot-telegram-harness-vercel-ai-sdk.md) | done | 2026-12-23 |
| SPEC-028 | Xây dựng ứng dụng Mobile Web-App độc lập (`webapp/`) kết nối Backend Java 21 | [SPEC-028](specs/SPEC-028-trien-khai-mobile-web-app.md) | [PLAN-028](plans/PLAN-028-trien-khai-mobile-web-app.md) | done | 2026-12-28 |
| SPEC-029 | Tự Động Tạo Đơn Giao Nhận Bước 2 Khi Tạo Đơn Bước 1 & Gom Đợt Nhỏ Trong Cùng 1 Đơn | [SPEC-029](specs/SPEC-029-buoc1-tu-dong-tao-buoc2-va-gom-dot-giao-nhan.md) | [PLAN-029](plans/PLAN-029-buoc1-tu-dong-tao-buoc2-va-gom-dot-giao-nhan.md) | done | 2026-12-29 |
| SPEC-030 | Theo dõi Hành trình Đơn hàng Trực quan & Tồn Kho Tập Kết (Không gian Dự án) | [SPEC-030](specs/SPEC-030-theo-doi-hanh-trinh-don-hang-truc-quan.md) | [PLAN-030](plans/PLAN-030-theo-doi-hanh-trinh-don-hang-truc-quan.md) | done | 2026-12-30 |
| SPEC-031 | Tổng hợp Ticket Hàng ngày (Lưới ô chữ nhật, Kéo thả tạo ngay & Chuyển thành Công việc có Dẫn chứng) | [SPEC-031](specs/SPEC-031-tong-hop-ticket-cong-viec-hang-ngay.md) | [PLAN-031](plans/PLAN-031-tong-hop-ticket-cong-viec-hang-ngay.md) | done | 2026-12-31 |

## 3. Khuôn mẫu (Templates)
- Mẫu Spec: [T_Spec.md](templates/T_Spec.md)
- Mẫu Plan: [T_Plan.md](templates/T_Plan.md)
