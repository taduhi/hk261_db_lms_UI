# LMS_UI

Giao diện web cho hệ thống quản lý học tập (LMS) môn Hệ cơ sở dữ liệu (CO2013 / CO2014), Trường Đại học Bách khoa - ĐHQG-HCM. Giao diện dựa trên theme Boost của Moodle 4, phân quyền đầy đủ theo 3 vai trò (**Quản trị viên**, **Giảng viên**, **Sinh viên**) và đã đồng bộ 100% với **25 bảng CSDL (`CO2014/01_schema.sql` – `27_Sync_derived_attributes.sql`)** cùng tầng **`window.LMS_DAL` (11 module theo `Data_Access_Layer_Updated.docx`)**.

## Chạy thử ở local

Không cần cài đặt hay build. Chạy một server tĩnh trong thư mục này:

```bash
python -m http.server 8080
# mở http://127.0.0.1:8080/
```

- Mở `/` (`index.html`) sẽ vào thẳng màn hình **Đăng nhập** (hoặc tự chuyển về trang chủ vai trò nếu đang có phiên đăng nhập).
- Sơ đồ trang dành cho nhà phát triển nằm ở `sitemap.html`.
- Có nút **Khôi phục dữ liệu mẫu** ở menu tài khoản và chân trang để reset toàn bộ thay đổi trên `localStorage`.

## Tài khoản đăng nhập mẫu (khớp `02_Data_nguoi_dung.sql`)

Hệ thống hỗ trợ đăng nhập bằng **Tên tài khoản**, **Email** hoặc **Mã định danh** (`MaCanBo` 5 số / `MaGiangVien` 6 số / `MSSV` 6 số):

| Vai trò | Tên tài khoản (Mã số) | Mật khẩu | Họ tên | Trạng thái & Phạm vi |
|---|---|---|---|---|
| Quản trị viên | `phuong.buimilsia` (`00001`) | `19BichPhuong_Cynthia` | Bùi Thị Bích Phương | `Active` — Quản trị viên cấp cao (quản lý `CO2013`, `CO3005`) |
| Quản trị viên | `quoc.nguyencaoanhquocad` (`00002`) | `England+44AnhQuoc` | Nguyễn Cao Anh Quốc | `Active` — Quản lý `CO1005`, `CO2003`, `CO2013` |
| Quản trị viên | `admin.demo` (`00006`) | `disabled-demo-only` | Quản trị Demo | **`Inactive`** — Test chặn đăng nhập QTV bị khóa |
| Giảng viên | `phong.vuvan12` (`180115`) | `Aquila1719+nightquill` | Vũ Văn Phong | `Active` — Phụ trách `CO2013_251_A01`, `CO2013_261_A01` |
| Giảng viên | `lap.maidoclaproi` (`180042`) | `DocLap-tudo-hanhphuc111` | Mai Độc Lập | `Active` — Phụ trách `CO1005_261_A01`, `CO2013_261_A02` |
| Giảng viên | `hung.lengvietcs` (`200018`) | `HungLe_CS91!` | Lê Nguyễn Viết Hưng | `Active` — Phụ trách `CO2003_252_A01`, `CO3005_253_A01` |
| Sinh viên | `nguyen.nguyentrungvjp37` (`230420`) | `zhongli05_main` | Nguyễn Trung Nguyên | `Active` — Học `CO2013_251_A01`, `CO3005_253_A01`, `CO2013_261_A01` |
| Sinh viên | `anh.trannguyentramanh` (`240019`) | `8TramAnhthephiet8` | Trần Nguyễn Trâm Anh | `Active` — Học `CO2013_251_A01`, `CO1005_261_A01`, `CO2013_261_A01` |
| Sinh viên | `dieu.nguyenhuyendieu1009` (`240305`) | ``m`lady24_bkhcm`` | Nguyễn Huyền Diệu | `Active` — Học `GT1003_251_A01`, `CO2003_252_A01`, `CO3005_253_A01`, `CO2013_261_A01` |
| Sinh viên | `thong.huynhduythong2k7` (`250742`) | `no01+Satoshi` | Huỳnh Duy Thông | **`Inactive`** — Dùng test chặn đăng nhập (vào Admin để mở khóa) |

*(Ngoài ra toàn bộ 19 tài khoản trong `02_Data_nguoi_dung.sql` đều có sẵn nút **Điền nhanh / Vào ngay** ngay trên trang `login.html`).*

## Cấu trúc

```
index.html, login.html     cổng đăng nhập (vào thẳng login / chuyển trang chủ theo role)
sitemap.html               sơ đồ toàn bộ trang cho nhà phát triển
admin/      9 trang        quản trị viên
student/   14 trang        sinh viên
lecturer/  13 trang        giảng viên
assets/
  app.js                   dữ liệu mẫu chuẩn 25 bảng, window.LMS_DAL (11 module DAL), Route Guard & render 39 trang
  lms.css                  hệ thống giao diện BK-LMS đặt trên theme Boost
  cha-do.jpg               ảnh logo hệ thống và avatar người dùng các vai trò
  moodle/boost.css         CSS rút gọn từ theme Boost của Moodle
  fonts/                   Be Vietnam Pro (hỗ trợ đủ dấu tiếng Việt)
```

Mỗi file HTML chỉ chứa thẻ `<body data-role="..." data-page="..." data-root="...">` và nạp `assets/app.js`.

## Tính năng theo vai trò & Đồng bộ CSDL / BTL2

- **Phân quyền (Route Guard)**: Chưa đăng nhập tự chuyển về `login.html`; truy cập sai vai trò hiển thị *Không có quyền truy cập*; kiểm tra khóa ghép lớp `(MaMon, HocKy, TenLop)` qua `?c=<MaMon>_<HocKy>_<TenLop>`.
- **Quản trị viên**: Thống kê hệ thống & sĩ số lớp học phần (`SiSo` dẫn xuất + lọc `minSiSo` cho SP 2.3), tạo/sửa/xóa môn học (`QUAN_LY_MON` tối thiểu 1 QTV), tạo lớp 2 bước / sửa / xóa lớp (`Đang học` / `Đã kết thúc`), quản lý đủ 3 vai trò (`Ho`, `Ten`, SĐT chuẩn `+84...`, chống chu trình `QUAN_LY_QTV`).
- **Giảng viên**: Tìm kiếm/lọc/sắp xếp bài tập (`sp_TimKiemBaiTapTheoLop`), tạo/sửa/xóa bài tập kèm trọng số `TrongSo` (tổng lớp `<= 100%`), tệp đính kèm `TEP_BAI_TAP`, cấu hình `QUIZ` (`ThoiLuong >= 0`, `SoLanLamToiDa >= 1`, `CachTinhDiem`), chấm điểm hàng loạt tự đồng bộ `THAM_GIA.DiemTrungBinh`, bảng điểm trọng số & diễn đàn nhiều tầng.
- **Sinh viên**: Xem lớp học kèm `DiemTrungBinh`, mốc thời gian lớp `Đang học`, làm Quiz theo từng lượt (`LAM_QUIZ`), nộp file đa dòng (`NOP_BAI`, `NOI_DUNG_BAI_NOP`), bảng điểm chi tiết có trọng số & GPA tích lũy, cập nhật hồ sơ (`Ho`, `Ten`, SĐT `+84...`, mật khẩu).

## Giấy phép và nguồn

- `assets/moodle/boost.css` được rút gọn từ theme Boost của [Moodle](https://github.com/moodle/moodle) (GPL-3.0-or-later, xem `assets/moodle/COPYING.txt`) và Bootstrap 5.3 (MIT).
- Font [Be Vietnam Pro](https://fonts.google.com/specimen/Be+Vietnam+Pro) theo SIL Open Font License 1.1.
- Nhật ký các lần chỉnh sửa trước nằm ở `WORKLOG.md`.
