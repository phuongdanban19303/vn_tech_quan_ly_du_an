# AGENTS.md — Quy Tắc Làm Việc Dự Án (Tinh Gọn)

---

## 1. Bối Cảnh Dự Án
- **Tên dự án:** Quản lý dự án Yên Bài 04
- **Tech Stack đã chốt:** Core Domain & Unit Test (`Node.js v22` / `node:test`) | Backend: **Java 21 + Spring Boot 3 (Maven Wrapper `mvnw.cmd`) + Spring Data JPA + PostgreSQL** | Frontend: ReactJS (Vite + TailwindCSS) chạy với dữ liệu mẫu JSON + `localStorage`.
- **Dữ liệu gốc (chỉ đọc trừ khi người dùng yêu cầu sửa):** `./Document/`
- **Tài liệu làm việc:**
  - Điểm bắt đầu & bảng theo dõi: `./docs/INDEX.md`
  - Đặc tả kỹ thuật: `./docs/specs/` (`SPEC-###`)
  - Kế hoạch & phân rã chức năng: `./docs/plans/` (`PLAN-###`)
  - Khuôn mẫu: `./docs/templates/`
- **Mã nguồn & kiểm thử:** `./src/`, `./tests/`, `./backend/`, `./frontend/`
- **Context Hygiene:** Bắt đầu từ `./docs/INDEX.md`; chỉ đọc đúng `SPEC-###`, `PLAN-###` và các file `src/` / `tests/` liên quan đến chức năng đang làm, không nạp lan man.

---

## 2. Quy Trình 5 Bước Bắt Buộc (Core Workflow)

1. **Spec (`docs/specs/SPEC-###-<ten>.md`)**
   - Dùng skill `/spec` soạn đặc tả ở trạng thái `status: draft` → dừng chờ người dùng duyệt (`status: approved`).
2. **Plan & Phân rã chức năng (`docs/plans/PLAN-###-<ten>.md`)**
   - Dùng skill `/plan` phân rã `SPEC-###` thành từng chức năng/task nguyên tử kèm file test, file code, lệnh kiểm chứng và checklist `[ ]` → dừng chờ người dùng duyệt.
3. **Viết file Test (`tests/`)**
   - Dùng skill `/test` viết test trước cho từng chức năng, chạy `npm test` xác nhận **RED** (fail đúng lý do).
4. **Code chức năng (`src/`)**
   - Viết code tối thiểu cho test chuyển **GREEN** (PASS 100%), sau đó **REFACTOR** sạch đẹp.
5. **Cập nhật lại**
   - Đánh dấu `[x]` các chức năng đã xong trong `PLAN-###`, cập nhật trạng thái `PLAN-###` / `SPEC-###` (`in-progress` hoặc `done`) và cập nhật bảng trong `docs/INDEX.md`.
   - Khi yêu cầu thay đổi, cập nhật ngược theo thứ tự: `SPEC-###` → `PLAN-###` → `tests/` → `src/`.

---

## 3. Hard Rules (4 Luật Bất Khả Xâm Phạm)

1. **Spec-First:** Tuyệt đối không viết code production vào `./src/` khi chưa có `SPEC-###` ở trạng thái `status: approved`.
2. **Test-First (TDD):** Viết test fail (`RED`) trong `./tests/` trước khi viết code trong `./src/`; chỉ báo hoàn thành khi `npm test` PASS 100%.
3. **No-Placeholder:** Cấm `// TODO`, `// TBD`, `// implement later` hoặc hàm rỗng chưa cài đặt logic.
4. **Input Validation & Clean Code:**
   - Mọi hàm public đều phải kiểm tra đầu vào (`null`, `undefined`, sai kiểu, chuỗi rỗng, giá trị biên).
   - Dùng Guard Clauses (thoát sớm, tối đa 2 tầng `if/else`).
   - Không Magic Numbers (tách hằng số có nghĩa).
   - Đặt tên biến rõ nghĩa (trừ biến đếm vòng lặp ngắn).
   - Tách pure logic khỏi side-effect (đọc/ghi file, DB, log).

---

## 4. Checkpoints Người–AI (3 Điểm Dừng Bắt Buộc)

1. **Checkpoint 0 — Diễn giải trước khi code (Luật mặc định cho mọi thay đổi):** Trước khi sửa code cho bất kỳ yêu cầu tính năng/chỉnh sửa nghiệp vụ nào, AI **phải diễn giải rõ** cách hiểu, giao diện/luồng dữ liệu dự kiến và các file sẽ sửa để người dùng duyệt trước; **tuyệt đối không tự ý code luôn** khi chưa được xác nhận.
2. **Checkpoint 1 — Duyệt Spec:** Sau khi tạo hoặc sửa `SPEC-###` (`status: draft`), dừng lại chờ người dùng xác nhận chuyển sang `status: approved`.
3. **Checkpoint 2 — Duyệt Plan:** Sau khi lập hoặc cập nhật `PLAN-###` phân rã các chức năng, dừng lại chờ người dùng xác nhận trước khi viết test và code.
