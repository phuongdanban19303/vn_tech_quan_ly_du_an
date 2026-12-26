# Tổng hợp Ánh xạ Dữ liệu Hồ sơ → Hệ thống Quản lý Dự án (Yên Bài 04)

> **Mục đích:** Đối chiếu **từng trường dữ liệu trong từng bước** của hệ thống (Giai đoạn 1: Đấu thầu 4 bước → Giai đoạn 2: Triển khai 4 bước + Danh mục nền) với **bộ hồ sơ gốc tại `Document\Dự án Yên Bài\`**, chỉ rõ:
> - Trường nào **có sẵn**, **có một phần**, hay **chưa có** (cần nhập tay / phân công nội bộ).
> - Lấy chính xác ở **file nào, sheet nào, trang nào**.
> - Giá trị thực tế đã kiểm chứng trực tiếp từ hồ sơ gốc.

---

## 0. Bảng Ký hiệu & Ghi chú Nguồn

| Ký hiệu | Ý nghĩa |
|---|---|
| ✅ Có sẵn | Có dữ liệu trực tiếp, chính xác trong tài liệu gốc |
| 🟡 Một phần / Cần rà soát | Có dữ liệu nhưng cần chọn lọc, tách dòng, hoặc kiểm tra sai lệch |
| ❌ Không có (nhập tay) | Dữ liệu vận hành nội bộ (nhân sự phụ trách, lịch giờ nội bộ, chi phí thợ/xe…), không nằm trong hồ sơ gốc |

- **Gốc dữ liệu:** `Document/Dự án Yên Bài/` *(chỉ đọc, không chỉnh sửa file gốc)*.
- **File `.rar` không cần mở** cho dữ liệu mẫu cơ bản: `Nháp.rar`, `HSNL HẢI SƠN.rar`, `HSNL VN TECH.rar`, `Hồ sơ đáp ứng.rar`, `Tài liệu tham chiếu.rar` (toàn bộ số liệu & hồ sơ chính đều có file rời `.pdf`, `.xlsx`, `.docx`).

---

## 1. Danh mục File Cốt lõi Cần Dùng (Bỏ qua file nháp)

| Nhóm | File nên dùng | Ghi chú |
|---|---|---|
| **TBMT & GĐ1** | `Bộ HSDT/Dữ liệu làm HSDT/_Thông báo mời thầu - Yên Bài.pdf` | Đủ mã TBMT, KHLCNT, CĐT, giá/ngày đóng mở, bảo đảm dự thầu |
| **Dự toán / Khái toán** | `Gói Yên Bài/TMDT - khai toan thiet bi - chot 25.09.xlsx` | Bản chốt `25.09` (mới hơn bản không có `- chot 25.09`); dùng sheet `TONG MUC`, `BANG TONG HOP` và 4 sheet thiết bị |
| **Giá dự thầu** | `Bộ HSDT/xem ktra/vn0108061657_Mẫu số 11.1 Bảng tổng hợp giá dự thầu.xlsx` | Tổng giá dự thầu `6.046.800.000 VNĐ` |
| **Chi tiết giá dự thầu** | `Bộ HSDT/xem ktra/vn0108061657_Mẫu số 12.1A. Bảng giá dự thầu của hàng hóa.xlsx` | Chi tiết đơn giá dự thầu từng dòng hàng hóa |
| **Liên danh** | `Phụ lục kèm theo thỏa thuận liên danh.docx` | Phân chia phạm vi công việc giữa VN Tech & Hải Sơn |
| **Trúng thầu** | `Bộ HS Thanh toán/1287_QĐ trung thau_0001.pdf` | Scan 3 trang — QĐ số `1287/QĐ-BDA` ngày `08/12/2026` |
| **Hợp đồng chính** | `HĐ số 176_2026 LD VNT _HS gói Yên Bài.pdf` | Scan 52 trang — đầy đủ pháp nhân Bên A, Bên B (liên danh), điều khoản |
| **Bảo lãnh** | `Bộ HSDT/BL Hợp đồng gói Yên Bài.pdf` & `Bộ HSDT/BL Tạm ứng gói Yên Bài.pdf` | BLTHHĐ `NN 650646` & BL tạm ứng `NN 650647` (Agribank CN Phúc Thọ) |
| **Bảng kê hàng & NCC** | `Bộ HS Thanh toán/Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx` | Bản mới hơn file không có số `04`. Gồm 5 sheet: `Bố trí vị trí triển khai`, `VN Tech nhập hàng` (82 dòng), `Tổng hợp gộp`, `Hải Sơn nhập hàng` (85 dòng), `Chi tiết 159 dòng` |
| **Báo giá NCC (đợt MN)** | `Bộ HS Thanh toán/Danh mục Gói MN yên bài .xlsx` | Sheet `Sheet2` có tên & đơn giá báo giá của nhiều NCC (`Mẫn`, `Nhung`, `Thành Cảnh`, `Thiên Bình`, `An Việt Phát`, `Hữu Nghị`) |
| **Phân bổ & BBBG đợt 1** | `BBBG/TH giao TB gói Yên Bài.xlsx` | Sheet `Tong_Hop_Cac_Truong` (8 điểm trường + người nhận + SĐT) + 8 sheet từng trường + `Chua_Xac_Dinh` |
| **BBBG đã ký (PDF)** | `BBBG/BBBG Lần 1/*.pdf` | 6 file scan BBBG Lần 1 của các điểm trường |
| **Tổng hợp bàn giao** | `Bộ HS Thanh toán/Lần 1(12-2026)/Bộ HS chất lương/Danh_Muc_Hang_Hoa_Da_Ban_Giao.xlsx` | 2 sheet: `Tong_Hop_Ban_Giao`, `Phan_Bo_Theo_Truong` |
| **HS Chất lượng / NT** | `Bộ HS Thanh toán/Lần 1(12-2026)/Bộ HS chất lương/{1-NT vật liệu đầu vào, 2-Hoàn thiện, 3-Chạy thử, Các quyển đóng ngoài, Pháp lý}` | Đầy đủ phiếu yêu cầu NT, BBNT lắp đặt, chạy thử, bàn giao, nhật ký thi công |
| **HS Thanh toán** | `Bộ HS Thanh toán/Lần 1(12-2026)/HS Thanh toán/HSTT gói Yên Bài.xlsx` | ⚠️ **Đang lẫn mẫu cũ Phúc Thọ/Phụng Thượng** — cần sửa lại trước khi đính kèm |

---

## 2. Danh mục Nền (Master Data — Nhập trước khi chạy GĐ2)

### 2.1. Danh mục Sản phẩm (`Sản phẩm gốc`)

| Trường trên hệ thống | Có dữ liệu? | File & Sheet nguồn | Ghi chú / Giá trị mẫu |
|---|---|---|---|
| Mã SP (`sku`) | ✅ | `Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx` → sheet `VN Tech nhập hàng` (cột D), `Hải Sơn nhập hàng` (cột C), `Chi tiết 159 dòng` | VD: `DTL01`, `M24P12482W93`, `T12400i`, `BANGBS01`, `BANBS01`, `BANBS02`, `DEM01`, `HCC01`, `FQC-10528` |
| Tên sản phẩm (`name`) | ✅ | Same (cột B) | 82 dòng VN Tech (`2.641` SP, `3.022.518.100đ`), 85 dòng Hải Sơn (`2.713` SP, `3.024.281.900đ`) |
| Nhóm / Danh mục | ✅ | `VN Tech nhập hàng` (cột C) | VD: `YTE`, `MT`, `KHAC`, `G-B` |
| Hãng / Thương hiệu (`brand`) | ✅ | `VN Tech nhập hàng` (cột E), `Hải Sơn nhập hàng` (cột D) | VD: `DTQ`, `MCC`, `FPT ELEAD`, `Bảo Sơn`, `VSM`, `Microsoft` |
| Xuất xứ (`originType`) | ✅ | `VN Tech nhập hàng` (cột G), `Hải Sơn nhập hàng` (cột F) | Quy đổi `Việt Nam` → `DOMESTIC_VN`, khác (VD `Mỹ`) → `IMPORTED` |
| ĐVT (`unit`) | ✅ | `VN Tech nhập hàng` (cột H), `Hải Sơn nhập hàng` (cột G) | VD: `Chiếc`, `bộ`, `cái` |
| Số lượng (`qty`) | ✅ | `VN Tech nhập hàng` (cột I), `Hải Sơn nhập hàng` (cột H) | Tổng cộng VN Tech `2.641`, Hải Sơn `2.713` |
| Đơn giá VAT (`unitPriceVat`) | ✅ | `VN Tech nhập hàng` (cột J), `Hải Sơn nhập hàng` (cột I) | Tổng thành tiền 2 bên = `3.022.518.100 + 3.024.281.900 = 6.046.800.000đ` (khớp HĐ!) |
| Có lắp đặt mặc định (`defaultRequiresInstallation`) | ❌ | Không có cột riêng | Tự phân loại theo loại hàng (bàn ghế/tivi/bảng/bếp công nghiệp = Có; bát/thìa/cốc/hộp thuốc = Không) |

### 2.2. Danh mục Đối tác (`Nhà cung cấp`, `Chủ đầu tư`, `Thợ`, `Vận chuyển`)

| Loại đối tác | Trường | Có dữ liệu? | File nguồn | Giá trị đã trích |
|---|---|---|---|---|
| **Chủ đầu tư** | Tên, Địa chỉ, MST, Tài khoản, Người đại diện | ✅ | `HĐ số 176_2026 LD VNT _HS gói Yên Bài.pdf` (trang 6, Phần 1) | **Ban Quản lý dự án đầu tư - hạ tầng xã Yên Bài** · ĐD: Ông **Nguyễn Hải Đăng** (Giám đốc) · ĐC: Số 35A, đường ĐT 416, thôn Yên Hòa, xã Yên Bài, TP. Hà Nội · MST: `0111127308` · TK: `9552.4.8235563` tại KBNN KV I - PGD số 14 |
| **Thành viên Liên danh 1** | Tên, MST, ĐD, TK, ĐC | ✅ | Same (trang 6) | **Công ty TNHH Phát triển VN Tech** · ĐD: Bà **Nguyễn Thị Thu Vân** (Giám đốc) · MST: `0108061657` · TK: `2212201014728` Agribank CN Phúc Thọ · ĐC: Số 352 đường Lạc Trị, thôn 6, xã Phúc Thọ, TP. Hà Nội |
| **Thành viên Liên danh 2** | Tên, MST, ĐD, SĐT, Email, TK | ✅ | Same (trang 6) | **Công ty TNHH Tổng hợp Hải Sơn** · ĐD: Bà **Nguyễn Thương Huyền** (Giám đốc) · MST: `0110279925` · SĐT: `0963118822` · Email: `haison.vpp@gmail.com` · TK: `5826688888` MB PGD Văn Phú · ĐC: SH48-T2, Tòa LaCasta, P. Kiến Hưng, TP. Hà Nội |
| **Nhà cung cấp (`SUPPLIER`)** | Tên NCC | ✅ | `Thông tin theo dõi...04.xlsx` (sheet `VN Tech nhập hàng` cột F, `Hải Sơn nhập hàng` cột E) | VD: `HKD Dương Thị Quyên`, `MCC Việt Nam`, `Công ty TNHH Phân phối Synnex FPT`, `Công ty TNHH Thiết bị GD&ĐC Bảo Sơn`, `Công ty TNHH Kết nối VSM`, `Microsoft Corporation`… |
| **Nhà cung cấp báo giá MN** | Tên NCC | ✅ | `Danh mục Gói MN yên bài .xlsx` (sheet `Sheet2`, hàng 3) | `Mẫn (Hoài Đức)`, `Nhung (Hàng Khoai)`, `Thành Cảnh (84 Hàng Khoai)`, `Thiên Bình`, `An Việt Phát`, `Hữu Nghị` |
| **SĐT / Tài xế NCC** | Người liên hệ, SĐT | ❌ | Không có trong hồ sơ | Nhập tay trên hệ thống |
| **Đội thợ (`INSTALLER`)** | Tên, SĐT | ❌ | Không có trong hồ sơ | Nhập tay (hoặc xem `01- Quyết định TL ban chỉ huy Công trình.docx` nếu có tên tổ trưởng) |
| **Đơn vị vận chuyển (`CARRIER`)** | Tên, SĐT | ❌ | Không có trong hồ sơ | Nhập tay |

### 2.3. Cây Địa điểm Triển khai (`Locations`)

| Trường | Có dữ liệu? | File nguồn | Dữ liệu thực tế (8 điểm trường đợt 1) |
|---|---|---|---|
| Tên điểm trường / Điểm nhận + Người nhận + SĐT | ✅ *(trừ 1 dòng)* | `BBBG/TH giao TB gói Yên Bài.xlsx` → sheet `Tong_Hop_Cac_Truong` (A1:E12) | 1. **MN Vân Hòa - PH2** — Cô Hồng (Hiệu phó, `0988373071`) · `398` TB / `611.009.500đ`<br>2. **MN Yên Bài - CSC** — Cô Nhàn (Hiệu trưởng, `0978237887`) · `220` TB / `986.663.100đ`<br>3. **MN Yên Bài - PH2** — Cô Kết (Hiệu phó, `0988615576`) · `1` TB / `10.845.000đ`<br>4. **TH Yên Bài - CSC** — Thầy Nam (Hiệu trưởng, `0979881671`) · `2` TB / `47.707.000đ`<br>5. **TH Yên Bài - PH1** — Cô Thu (Hiệu phó PH1, `0392527780`) · `10` TB / `57.750.000đ`<br>6. **TH Yên Bài - PH2** — Thầy Hải (Hiệu phó PH2, `0387151517`) · `108` TB / `197.505.000đ`<br>7. **THCS Yên Bài - PH2** — Thầy Lợi (Hiệu phó PH2, `0978510775`) · `160` TB / `219.200.000đ`<br>8. **THCS Yên Bài - PH3** — Cô Nga (Hiệu phó PH3, `0387151517` ⚠️ *trùng SĐT*) · `140` TB / `191.800.000đ` |

---

## 3. Giai đoạn 1 — Đấu thầu & Nhận Dự án (4 Bước)

### 3.0. Khởi tạo Gói thầu (`BidPackageList.jsx`)

| Trường trên UI | Có dữ liệu? | File nguồn | Giá trị gợi ý |
|---|---|---|---|
| Mã gói thầu (`code`) | ✅ | `_Thông báo mời thầu - Yên Bài.pdf` (trang 1) | `BP2601054995` (hoặc mã nội bộ `YB04-2026`) |
| Tên gói thầu (`baseName`) | ✅ | Same / `1287_QĐ trung thau_0001.pdf` (trang 1–2) | `Gói thầu số 04: Mua sắm lắp đặt thiết bị các trường học` |
| Người tạo (`createdBy`) | ❌ | Nhập tay | Chọn tài khoản Leader / nhân sự phụ trách |
| Thời điểm tạo (`createdAt`) | 🟡 | `_Thông báo mời thầu - Yên Bài.pdf` | Gợi ý mốc đăng TBMT: `23/11/2026 17:17` |

### 3.1. Bước 1: Báo giá (`Step1QuotationPanel.jsx`)

| Trường trên UI | Có dữ liệu? | File nguồn | Giá trị / Ghi chú |
|---|---|---|---|
| Người báo giá (tối đa 2 người) | ❌ | Nội bộ | Tự chọn nhân sự trên web |
| Ngày & giờ bắt đầu | ❌ | Nội bộ | Không ghi trong hồ sơ (có thể tham chiếu mốc chốt khái toán `25/09/2026`) |
| Hạn thực hiện | ❌ | Nội bộ | Tự đặt |
| Ghi chú báo giá / lý do kết quả | 🟡 | `Gói Yên Bài/Rà soát HS - Yên Bài ngày 01-10.xlsx` | Ghi chú rà soát hồ sơ ngày 01/10/2026 |
| **File báo giá** (`.doc/.docx/.pdf/.xlsx`) | ✅ | `Gói Yên Bài/BG Loa.docx`, `Gói Yên Bài/BG Loa. MN yên bài PH 1docx.docx` *(và bảng báo giá NCC `Bộ HS Thanh toán/Danh mục Gói MN yên bài .xlsx`)* | Đính kèm làm mẫu báo giá |
| Trạng thái gửi / Kết quả | ❌ | Nội bộ | Chọn `Đã gửi` → `Chốt Thành công` để mở Bước 2 |

### 3.2. Bước 2: Lập dự toán (`Step2EstimationPanel.jsx`)

| Trường trên UI | Có dữ liệu? | File nguồn | Giá trị / Ghi chú |
|---|---|---|---|
| Người lập dự toán (tối đa 2 người) | ❌ | Nội bộ | Tự chọn nhân sự |
| Ngày & giờ bắt đầu | ❌ | Nội bộ | Tự đặt |
| Hạn hoàn thành | ❌ | Nội bộ | Tự đặt |
| **Giá trị dự toán** (`estimatedAmount`) | ✅ | `Gói Yên Bài/TMDT - khai toan thiet bi - chot 25.09.xlsx` → sheet `BANG TONG HOP` (ô `E10`) | Tổng sau thuế: **`7.210.140.700`** VNĐ (gồm: GD Mầm non `1.219.927.500`, Bán trú MN `3.488.718.500`, Tiểu học `1.676.494.700`, THCS `825.000.000`).<br>*Lưu ý:* Giá gói thầu duyệt tại `1287_QĐ` là **`6.077.219.434`** VNĐ — chọn 1 trong 2 mốc tùy mục đích theo dõi (khái toán ban đầu vs giá gói thầu duyệt). |
| Ghi chú lập dự toán | 🟡 | `TMDT - khai toan thiet bi - chot 25.09.xlsx` | Ghi rõ số trước thuế `6.566.709.000đ` + VAT `643.431.700đ` |
| **File dự toán** (`.xlsx/.pdf/.docx`) | ✅ | `Gói Yên Bài/TMDT - khai toan thiet bi - chot 25.09.xlsx` & `Gói Yên Bài/Rà soát HS - Yên Bài ngày 01-10.xlsx` | Đính kèm bản chốt `25.09` |

### 3.3. Bước 3: Thực hiện đấu thầu (`Step3BiddingPanel.jsx` & `Step3DocumentChecklist.jsx`)

#### A. Thông tin chung & Khung thời gian
| Trường trên UI | Có dữ liệu? | File nguồn | Giá trị thực tế |
|---|---|---|---|
| Người đấu thầu | ❌ | Nội bộ | Tự chọn nhân sự |
| **Ngày & giờ bắt đầu dự thầu** | ✅ | `_Thông báo mời thầu - Yên Bài.pdf` (trang 1) | `23/11/2026 17:17` *(ngày đăng tải TBMT)* |
| **Ngày & giờ kết thúc dự thầu** | ✅ | `_Thông báo mời thầu - Yên Bài.pdf` (trang 1) | `02/12/2026 10:00` *(thời điểm đóng/mở thầu)* |
| Kết luận / Ghi chú kết quả đấu thầu | ✅ | `Bộ HS Thanh toán/1287_QĐ trung thau_0001.pdf` (trang 2) | Trúng thầu theo QĐ `1287/QĐ-BDA` ngày `08/12/2026` — Liên danh VN Tech - Hải Sơn, giá **`6.046.800.000 VND`** (đối thủ Hưng Phát MST `0106550010`: Không đạt) |

#### B. Checklist 6 Bộ Hồ sơ Bắt buộc (`DEFAULT_BIDDING_DOCS`)
| # | Bộ hồ sơ trên hệ thống | Người PT / Hạn nội bộ | File tương ứng trong `Document\Dự án Yên Bài\` | Trạng thái |
|---|---|---|---|---|
| 1 | **Hồ sơ pháp lý** | ❌ Tự gán | `Phụ lục kèm theo thỏa thuận liên danh.docx`, `Bộ HSDT/Dữ liệu làm HSDT/Thỏa thuận liên danh.docx`, `Thoa_thuan_lien_danh_kem_Phu_luc_VNTech_HaiSon_6046800000.docx`, `_Thông báo mời thầu - Yên Bài.pdf`, `Chương_II__Bảng_dữ_liệu (1).pdf`, `Chương_III__Tiêu_chuẩn_đánh_giá_HSDT.pdf`, `Chương_IV__Biểu_mẫu_mời_thầu_và_dự_thầu.pdf` | ✅ |
| 2 | **File phân bổ chi phí** | ❌ Tự gán | `Bộ HSDT/xem ktra/vn0108061657_Mẫu số 11.1 Bảng tổng hợp giá dự thầu.xlsx`, `vn0108061657_Mẫu số 12.1A. Bảng giá dự thầu của hàng hóa.xlsx` | ✅ |
| 3 | **Bảo lãnh ngân hàng** | ❌ Tự gán | `Bộ HSDT/xem ktra/BL gói Yên Bài.pdf` *(BL dự thầu — `70.000.000 VND` theo TBMT)*. *(Ngoài ra BL Hợp đồng & BL Tạm ứng nộp ở Bước 4)* | ✅ |
| 4 | **Hồ sơ năng lực** | ❌ Tự gán | `Bộ HSDT/xem ktra/HSNL VN TECH.rar` & `HSNL HẢI SƠN.rar` *(file nén `.rar` — cần giải nén nếu muốn upload từng file PDF lên web)* | 🟡 (`.rar`) |
| 5 | **Hồ sơ kỹ thuật** | ❌ Tự gán | `Bộ HSDT/Dữ liệu làm HSDT/BẢNG TUYÊN BỐ ĐÁP ỨNG TSKT.docx`, `Chương V - Yên Bài.docx`, `Mục 3.docx` *(+ `Hồ sơ đáp ứng.rar`, `Tài liệu tham chiếu.rar`)* | ✅ |
| 6 | **Hồ sơ cam kết** | ❌ Tự gán | Nằm lẫn trong `Chương_IV__Biểu_mẫu_mời_thầu_và_dự_thầu.pdf` / `Hồ sơ đáp ứng.rar` — không có file rời riêng tên cam kết | 🟡 |

*(Hồ sơ bổ sung gợi ý thêm bằng nút **"Thêm hồ sơ bổ sung"**: `1287_QĐ trung thau_0001.pdf` — QĐ phê duyệt KQLCNT.)*

### 3.4. Bước 4: Ký hợp đồng (`Step4ContractPanel.jsx`)

| Trường trên UI | Có dữ liệu? | File nguồn | Giá trị thực tế |
|---|---|---|---|
| Người ký đại diện (`signerId`) | ✅ *(đối chiếu user nội bộ)* | `HĐ số 176_2026 LD VNT _HS gói Yên Bài.pdf` (trang 6) | Đại diện đứng đầu liên danh: **Bà Nguyễn Thị Thu Vân** (Giám đốc VN Tech) |
| Chủ đầu tư / Đối tác ký (`counterpartyName`) | ✅ | Same (trang 6) | `Ban Quản lý dự án đầu tư - hạ tầng xã Yên Bài` (ĐD: Ông Nguyễn Hải Đăng - Giám đốc) |
| **Giá trị hợp đồng** (`contractValue`) | ✅ | `1287_QĐ trung thau_0001.pdf` (trang 2) & `Mẫu số 11.1` | **`6.046.800.000`** VNĐ |
| **Thời gian ký thực tế** (`signedAt`) | ✅ | `HĐ số 176_2026 LD VNT _HS gói Yên Bài.pdf` (trang 6) | **`11/12/2026`** *(giờ ký không ghi — điền mặc định `09:00` hoặc `00:00`)* |
| Ghi chú hợp đồng (`note`) | ✅ | `HĐ` + `BL Hợp đồng` + `BL Tạm ứng` | Số HĐ `176/2026/HĐ-MSTB` · Thời gian thực hiện `90 ngày` · BLTHHĐ Agribank Phúc Thọ `NN 650646` (`16/12/2026`, `90.676.000 VND`) · BL tạm ứng `NN 650647` (`15/12/2026`, `900.000.000 VND`) |
| **File hợp đồng** | ✅ | `HĐ số 176_2026 LD VNT _HS gói Yên Bài.pdf` *(đính kèm thêm `BL Hợp đồng gói Yên Bài.pdf`, `BL Tạm ứng gói Yên Bài.pdf`)* | PDF gốc đầy đủ 52 trang |

→ Bấm **Xác nhận Đã ký Hợp đồng** → **Chuyển sang Dự án triển khai** để sang GĐ2 (hệ thống tự kế thừa các file từ B1–B4 sang mục Nghiệm thu B4 GĐ2).

---

## 4. Giai đoạn 2 — Triển khai (4 Bước)

### 4.1. Bước 1: Nhập mua / Đặt hàng NCC (`Step1OrderFormModal.jsx`)

> **Cách nhập nhanh nhất:** Tách đơn theo **từng Nhà cung cấp** dựa trên cột `Nhà cung cấp` (cột F) trong `Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx` → sheet `VN Tech nhập hàng` (82 dòng, `3.022.518.100đ`) — hoặc dùng nút **Import Excel vào Đơn**!

| Trường trên UI | Có dữ liệu? | File nguồn | Ghi chú |
|---|---|---|---|
| Mã đơn (`code`) | ❌ Tự sinh | Hệ thống tự tạo `NM-<MãDA>-01…` | Không có mã PO trong hồ sơ gốc |
| Tên đơn (`batchName`) | 🟡 | Đặt theo tên NCC + đợt | VD: `Đơn Bảo Sơn - Bảng & Bàn ghế (VN Tech)` |
| Người đảm nhận (`assigneeId`) | ❌ | Nội bộ | Tự chọn nhân sự phụ trách mua hàng |
| Nhà cung cấp (`supplierId`) | ✅ | `Thông tin theo dõi...04.xlsx` (cột F sheet `VN Tech nhập hàng` / cột E sheet `Hải Sơn nhập hàng`) | Chọn đúng NCC đã tạo ở Mục 2.2 |
| Ngày đặt (`orderedAt`) | ❌ | Nội bộ | Không có ngày đặt PO trong hồ sơ (có thể đặt sau ngày ký HĐ `11/12/2026`) |
| NCC hẹn giao (`supplierPromisedAt`) | ❌ | Nội bộ | Không có trong hồ sơ (tham khảo ngày BBBG đợt 1 `21/12/2026`) |
| Địa điểm NCC bàn giao (TH1 / TH2 / TH3) | 🟡 | `Thông tin theo dõi...04.xlsx` → sheet `Bố trí vị trí triển khai` & `BBBG/TH giao TB gói Yên Bài.xlsx` | Chọn TH1 (nếu giao thẳng 1 trong 8 điểm trường) hoặc TH2/TH3 (nếu tập kết kho công ty rồi phân phát) |
| Ghi chú địa điểm / giao nhận (`routeNote`) | ❌ | Nội bộ | Tự điền nếu cần |
| **Danh sách mặt hàng (`items`)**: Mã SP, SL, Đơn giá | ✅ | `VN Tech nhập hàng` (82 dòng) / `Hải Sơn nhập hàng` (85 dòng) / `Chi tiết 159 dòng` | Tổng VN Tech `2.641 SP` = `3.022.518.100đ`; Tổng Hải Sơn `2.713 SP` = `3.024.281.900đ` |
| **Thuế từng SP** (`VAT` / `TRUC_TIEP` / `KHONG_CO`) | 🟡 | `TMDT - khai toan thiet bi - chot 25.09.xlsx` (có cột trước thuế / VAT / sau thuế) | Đa số `VAT` (10%); kiểm tra từng mặt hàng nếu cần |
| **Chứng từ dự kiến từng SP** (`HD_VAO`, `CO_CQ`, `GTCNXX`, `KHAC`) | 🟡 | `Bộ HS chất lương/COCQ/` & `SCAN0382.pdf` | Đánh dấu theo thực tế từng mặt hàng |
| **Có bảo hành (`hasWarranty`)** | 🟡 | `HĐ số 176_2026 LD VNT _HS gói Yên Bài.pdf` | Đọc điều khoản bảo hành trong HĐ 52 trang |

### 4.2. Bước 2: Giao nhận & Bước 2.1 Chuyển đến điểm lắp đặt (`Step2DeliveryPanel.jsx`)

| Trường trên UI | Có dữ liệu? | File nguồn | Giá trị / Ghi chú |
|---|---|---|---|
| Người phụ trách giao nhận (`assigneeId`) | ❌ | Nội bộ | Tự chọn nhân sự |
| Điểm nhận hàng (TH1 / TH2 / TH3) | ✅ | `BBBG/TH giao TB gói Yên Bài.xlsx` (8 sheet từng trường) & `Danh_Muc_Hang_Hoa_Da_Ban_Giao.xlsx` | VD: `MN Vân Hòa - PH2`, `MN Yên Bài - CSC`, `THCS Yên Bài - PH2`… |
| Người giao / Tài xế NCC & SĐT | ❌ | Không có trong hồ sơ | Nhập tay |
| **Người nhận tại điểm trường & SĐT** | ✅ *(7/8 rõ ràng)* | `BBBG/TH giao TB gói Yên Bài.xlsx` → `Tong_Hop_Cac_Truong` (cột C) | Xem bảng ở Mục 2.3 *(nhớ rà lại SĐT Cô Nga)* |
| Ngày giao dự kiến / Thực tế | ✅ | Tên file trong `BBBG/` & `TH giao hàng đến ngày 24-12.docx` | Mốc đợt 1: **`21/12/2026`** (và tổng hợp đến `24/12/2026`) |
| Số lượng thực nhận / gửi kho tạm | 🟡 | `BBBG/TH giao TB gói Yên Bài.xlsx` & `Danh_Muc_Hang_Hoa_Da_Ban_Giao.xlsx` | Đợt 1 đã giao `1.041` TB / `2.437.999.600đ` (có VAT) |
| **Chi phí vận chuyển & phát sinh** (`shippingCost`, `extraCosts`) | ❌ | Không có trong hồ sơ | Nhập tay |
| **File Biên bản bàn giao (`handoverReceiptFiles`)** | ✅ | `BBBG/BBBG Lần 1/*.pdf` (6 PDF đã ký) & `BBBG/*.docx` (các bản Word từng trường) | Gắn đúng file vào đúng điểm trường:<br>• `1- BBBG MN Yên bài - Cô Nhàn.pdf`<br>• `2-BBBG MN Vân Hòa - Cô Hồng.pdf`<br>• `3 - BBBG TH yên bài CSC - Thầy Nam.pdf`<br>• `4 - BBBG TH yên bài 1 - Cô Thu.pdf`<br>• `5 - BBBG THCS yên bài 2 - Thầy Lợi.pdf`<br>• `6 - BBBG THCS yên bài 3 - Cô Nga.pdf` |
| **Bước 2.1 (Chuyển từ kho công ty/điểm tập kết → điểm LĐ)**: Đơn vị VC, SĐT, chi phí, ngày chuyển | ❌ | Không có trong hồ sơ | Chỉ dùng khi đơn Bước 1 chọn TH2/TH3 |

### 4.3. Bước 3: Thi công & Lắp đặt (`Step4ConstructionPanel.jsx`)

| Trường trên UI | Có dữ liệu? | File nguồn | Ghi chú |
|---|---|---|---|
| Mã phiếu thi công (`code`) | ❌ Tự sinh | `TC-<MãDA>-01…` | Hệ thống tự sinh |
| Tiêu đề công việc (`workTitle`) | 🟡 | Tạo theo điểm trường / hạng mục | VD: `Lắp đặt thiết bị MN Yên Bài CSC` |
| Giám sát phụ trách (`assigneeId`) | 🟡 | `Bộ HS chất lương/Pháp lý/01- Quyết định TL ban chỉ huy Công trình.docx` | Đối chiếu tên nhân sự trong Ban chỉ huy để gán user nội bộ |
| Điểm thi công (`locationNodeId`) | ✅ | `BBBG/TH giao TB gói Yên Bài.xlsx` | Chọn từ 8 điểm trường |
| Đối tác thi công / Đội thợ (`installerId`) | ❌ | Không có trong hồ sơ | Nhập tay |
| Có thuê NCTM (`usesExternalWorkers`) + tên/SĐT thợ + cam kết TT | ❌ | Không có trong hồ sơ | Nhập tay nếu có |
| Ngày cam kết bàn giao / Ngày hoàn thành | 🟡 | `Bộ HS chất lương/Các quyển đóng ngoài/NHẬT KÝ THI CÔNG.docx` & `2-Hoàn thiện/` | Tham chiếu mốc nghiệm thu thực tế |
| **Chi phí thuê thợ & phụ cấp phát sinh** (`laborCost`, `allowanceExtraCosts`) | ❌ | Không có trong hồ sơ | Nhập tay |
| Sản phẩm & tiến độ lắp (`qty`, `completedQty`) | ✅ | Gộp từ Bước 2 (`Danh_Muc_Hang_Hoa_Da_Ban_Giao.xlsx` / `BBBG`) | Hệ thống tự gộp theo mặt hàng Có lắp đặt |
| **Xuất biên bản bàn giao (`.docx`)** | — | Nút trên từng phiếu thi công | Tự sinh từ thông tin phiếu & danh sách sản phẩm |

### 4.4. Bước 4: Bàn giao & Nghiệm thu (`Step5AcceptancePanel.jsx`)

| Trường / Hạng mục hồ sơ | Có dữ liệu? | File nguồn trong `Document\Dự án Yên Bài\` | Ghi chú |
|---|---|---|---|
| Người phụ trách BGNThu (`assigneeId`) | ❌ | Nội bộ | Tự chọn 1 user |
| Đại diện các bên liên quan (`stakeholderNotes`) | ✅ | `HĐ số 176_2026` (trang 6) + `BBBG/TH giao TB` | CĐT Ông Nguyễn Hải Đăng (Ban QLDA xã Yên Bài), Liên danh VN Tech (Bà Nguyễn Thị Thu Vân) – Hải Sơn (Bà Nguyễn Thương Huyền), BGH 8 điểm trường |
| **Hợp đồng** *(kế thừa từ B4 GĐ1)* | ✅ | `HĐ số 176_2026 LD VNT _HS gói Yên Bài.pdf` | Tự kế thừa nếu chuyển từ GĐ1 sang GĐ2 |
| **Biên bản bàn giao / Nghiệm thu** *(Bắt buộc)* | ✅ | `BBBG/BBBG Lần 1/*.pdf`, `Bộ HS chất lương/1-NT vật liệu đầu vào/*`, `2-Hoàn thiện/*`, `3-Chạy thử/*`, `Các quyển đóng ngoài/*` | Đầy đủ bộ HS chất lượng Word + BBBG scan đã ký |
| **Bộ chứng từ CO-CQ** *(Bắt buộc)* | ⚠️ *Kiểm tra* | `Bộ HS chất lương/COCQ/COCQ gói TV 75 Phụng Thượng .pdf`, `Bộ HS chất lương/SCAN0382.pdf` | **Cảnh báo:** tên file CO-CQ đang ghi **Phụng Thượng**, kiểm tra trước khi dùng! |
| **Hồ sơ bổ sung: Thanh toán / Pháp lý / Nhật ký** | ⚠️ *Kiểm tra* | `Bộ HS chất lương/Pháp lý/*`, `Các quyển đóng ngoài/NHẬT KÝ THI CÔNG.docx`, `HS Thanh toán/HSTT gói Yên Bài.xlsx`, `HS Thanh toán/PL03C (Phát sinh).xlsx` | **Cảnh báo:** `HSTT gói Yên Bài.xlsx` sheet `03a mới ` đang còn thông tin dự án cũ (`THCS Phụng Thượng`, HĐ `154/2025`, xã `Phúc Thọ`) |

---

## 5. Tóm tắt các Trường KHÔNG có trong Hồ sơ (Phải nhập tay)

Khi nhập dữ liệu mẫu lên hệ thống, các thông tin sau **không tồn tại trong `Document\Dự án Yên Bài\`** nên bạn cứ tự điền mẫu:
1. **Phân công nhân sự nội bộ** ở mọi bước (`assigneeId`, `secondaryAssigneeId`, người phụ trách 6 hồ sơ B3 GĐ1).
2. **Mốc giờ nội bộ** (bắt đầu/hạn nội bộ của B1 Báo giá, B2 Dự toán, hạn nộp nội bộ từng hồ sơ B3 GĐ1).
3. **SĐT tài xế NCC, danh sách đội thợ (`INSTALLER`), đơn vị vận chuyển (`CARRIER`), thợ NCTM**.
4. **Mã đơn mua hàng (PO), ngày đặt PO, ngày NCC hẹn giao**.
5. **Chi phí vận hành thực tế**: chi phí vận chuyển (`shippingCost`), chi phí phát sinh (`extraCosts`), chi phí thuê thợ & phụ cấp (`laborCost`, `allowanceExtraCosts`).
6. **Chứng từ nội bộ**: hóa đơn đầu vào thực tế (`HD_VAO`), cam kết thanh toán NCTM (nếu thuê thợ ngoài).

---

## 6. Cảnh báo Sai lệch Phát hiện trong Hồ sơ Gốc

| # | Mức độ | Phát hiện | Hành động đề xuất |
|---|---|---|---|
| 1 | 🔴 Cao | **`HSTT gói Yên Bài.xlsx` → sheet `03a mới `** vẫn còn thông tin cũ: *Trường THCS Phụng Thượng (mã `8100898`), HĐ số `154/2025/HĐTB/BQLDAPT` ngày `30/12/2025`, CĐT xã Phúc Thọ* | Sửa lại thành dự án Yên Bài 04 / HĐ `176/2026/HĐ-MSTB` trước khi đính kèm làm mẫu |
| 2 | 🔴 Cao | **`Bộ HS chất lương/COCQ/COCQ gói TV 75 Phụng Thượng .pdf`** ghi tên gói Phụng Thượng | Xác nhận lại xem có bị copy nhầm dự án khác không |
| 3 | 🟡 TB | **`BBBG/TH giao TB gói Yên Bài.xlsx` → sheet `Chua_Xac_Dinh`** có **2 chiếc Tivi 85 inch (`115.520.000đ`)** chưa ghi trường/người nhận | Hỏi lại phụ trách hiện trường để gán đúng trường |
| 4 | 🟡 TB | **Giá treo tivi (`GTTV01`)**: phân bổ đợt 1 tổng `19` chiếc (14 MN Vân Hòa PH2 + 5 MN Yên Bài CSC) vs bảng kê gốc `18` chiếc | Rà soát lại số lượng trước khi chốt nghiệm thu |
| 5 | 🟡 TB | **SĐT Cô Nga (THCS Yên Bài PH3) và Thầy Hải (TH Yên Bài PH2)** đều ghi `0387151517` | Kiểm tra lại SĐT đúng của Cô Nga |
| 6 | ℹ️ Nhỏ | Có 2 file gần trùng tên: `Theo dõi quản lý dự án Yên Bài.xlsx` và `Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx` | Dùng bản **`...04.xlsx`** (khớp chính xác tổng HĐ `6.046.800.000đ`) |

---

## 7. Thứ tự Nhập Dự án Mẫu Khuyên dùng (Nhanh nhất)

1. **Danh mục nền:** Import SP từ `Thông tin theo dõi...04.xlsx` (bắt đầu với **82 dòng VN Tech** = `3.022.518.100đ`, hoặc cả 159 dòng) → tạo **Chủ đầu tư**, **NCC** (từ cột F), **8 điểm trường** + người nhận/SĐT (từ `TH giao TB gói Yên Bài.xlsx`).
2. **GĐ1 B1 → B2 → B3 → B4:** Tạo gói `BP2601054995` → upload file báo giá mẫu (`BG Loa.docx`) → nhập dự toán `7.210.140.700` (hoặc `6.077.219.434`) + đính kèm `TMDT - chot 25.09.xlsx` → cấu hình khung thầu `23/11/2026 17:17 → 02/12/2026 10:00` + upload 6 bộ hồ sơ → chốt duyệt → ký HĐ `176/2026/HĐ-MSTB` ngày `11/12/2026`, giá trị `6.046.800.000đ` + đính kèm HĐ & 2 thư bảo lãnh.
3. **Chuyển sang Dự án triển khai (GĐ2):** Hệ thống tự kế thừa file GĐ1 sang B4.
4. **GĐ2 B1:** Tạo các **Đơn nhập mua** theo từng NCC từ sheet `VN Tech nhập hàng` (tích chọn `Có lắp đặt` / `Không lắp đặt`).
5. **GĐ2 B2:** Giao nhận đợt 1 ngày `21/12/2026` theo từng điểm trường + đính kèm 6 file PDF trong `BBBG/BBBG Lần 1/`.
6. **GĐ2 B3 → B4:** Tạo phiếu thi công cho các mặt hàng cần lắp (dùng thử nút **Xuất biên bản bàn giao**) → kiểm tra danh mục SP & hồ sơ tại B4 Nghiệm thu.
