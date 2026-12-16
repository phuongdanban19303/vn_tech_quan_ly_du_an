---
id: SPEC-001
title: ""
status: draft # draft | approved | done
updated_at: YYYY-MM-DD
---

# Đặc Tả Kỹ Thuật: SPEC-001 — <Tên tính năng>

## 1. Mục tiêu
- Mô tả ngắn gọn bài toán cần giải quyết và giá trị đầu ra.

## 2. Danh sách chức năng chính
- `F1`: ...
- `F2`: ...

## 3. Hợp đồng Input / Output
- **Input:** Kiểu dữ liệu, cấu trúc tham số hoặc nguồn file đầu vào.
- **Output:** Cấu trúc dữ liệu trả về hoặc kết quả đầu ra.
- **Lỗi / Mã trạng thái:** Các lỗi trả về khi dữ liệu không hợp lệ.

## 4. Ràng buộc & Edge Cases
- Đầu vào `null`, `undefined`, sai kiểu dữ liệu.
- Chuỗi rỗng hoặc chỉ có khoảng trắng.
- Danh sách rỗng, số âm / bằng 0, giá trị biên hoặc dữ liệu trùng lặp.

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Tất cả chức năng `F1..Fn` có test trong `tests/` và chạy `npm test` PASS 100%.
- [ ] Code trong `src/` tuân thủ Input Validation, No-Placeholder và Clean Code trong `AGENTS.md`.
- [ ] Đã cập nhật trạng thái trong `PLAN-###` và `docs/INDEX.md`.
