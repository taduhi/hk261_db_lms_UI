# BK-LMS — bản thử TV6 với MySQL

<<<<<<< HEAD
Giao diện web cho hệ thống quản lý học tập (LMS) môn Hệ cơ sở dữ liệu (CO2013), Trường Đại học Bách khoa - ĐHQG-HCM. Giao diện dựa trên theme Boost của Moodle 4, phân quyền đầy đủ theo 3 vai trò (**Quản trị viên**, **Giảng viên**, **Sinh viên**) và hỗ trợ tương tác giả lập lưu tạm trên `localStorage`.
=======
Giao diện HTML/CSS/JavaScript của LMS, bổ sung backend cho TV6: xác thực, session, phân quyền API, quản trị người dùng và môn học. Backend dùng Node.js, Express, mysql2 và express-session.
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)

**Đây là schema và dữ liệu thử, chưa đối chiếu bộ SQL 01–27 chính thức của nhóm.** Server chỉ nhận database `lms_tv6_demo` có marker và cờ xác nhận. Không dùng bản này với dữ liệu thật.

## Chạy local

Cần Node.js 24 và MySQL 8.0.16 trở lên. Docker chỉ là một lựa chọn để chạy MySQL local.

1. Cài dependency bằng `npm.cmd ci` trong PowerShell (hoặc `npm ci` nếu PowerShell cho phép chạy npm.ps1).
2. Tạo database thử trống `lms_tv6_demo`, nhập lần lượt `01_tv6_demo_schema.sql`, `02_tv6_demo_seed.sql`, `30_tv6_demo_admin_triggers.sql` trong `sql/contributions/tv6/`.
3. Sao chép `.env.example` thành `.env`, điền kết nối và session secret riêng. Không commit `.env`.
4. Chạy `node --env-file=.env server/index.js` (hoặc `npm.cmd start`), mở địa chỉ được in ở terminal. Không mở HTML trực tiếp hoặc chạy Python static server cho chế độ MySQL.

Nếu đã có database thử cũ trước thay đổi mirror, chạy `node --env-file=.env scripts/install-tv6-demo-triggers.js` theo hướng dẫn trong `docs/tv6-demo-test.md`. Script chỉ chấp nhận database demo có marker và giữ dữ liệu hiện có.

Đọc [hướng dẫn schema và kiểm thử](docs/tv6-demo-test.md) trước khi nhập SQL. SQL thử không phải migration cho CSDL chính thức.

Môi trường đã chuẩn bị trên máy hiện tại dùng `http://localhost:3086`, MySQL ở `127.0.0.1:13306`, container `lms-tv6-demo-20261208`. Máy khác cần điền lại `.env` theo môi trường của mình.

## Tài khoản thử

Mật khẩu chung của các tài khoản seed là `Demo@12345`.

- `demo.admin01`: quản trị viên, mã `00001`.
- `demo.admin02`, `demo.admin03`, `demo.admin04`: quản trị viên thử bổ sung.
- `demo.teacher`: giảng viên, mã `180001`.
- `demo.student`: sinh viên, mã `230001`.
- `demo.inactive`: tài khoản bị khóa để kiểm tra chặn đăng nhập.

Tên, email và dữ liệu seed đều là giả lập. Mật khẩu lưu bằng scrypt; API đọc không trả password/hash. Session lưu trong bộ nhớ một tiến trình local và hết hiệu lực khi restart server.

## Phạm vi API

- Đăng nhập qua tài khoản/email/mã, đăng xuất và kiểm tra phiên/vai trò.
- Admin: xem, tạo, sửa, khóa/mở khóa và xóa người dùng theo ràng buộc.
- Admin: tạo, sửa, xóa môn, chọn khoa và QTV quản lý.
- Sinh viên: cập nhật họ/tên, điện thoại và mật khẩu cá nhân.
- Sinh viên/giảng viên: danh sách lớp đọc từ MySQL thử để kiểm tra phiên theo vai trò.
- Trigger: chống chu trình quản lý QTV và bảo vệ QTV quản lý cuối cùng của môn.

Bài tập, học liệu, nộp bài, quiz, bảng điểm, GPA, thống kê và CRUD lớp thuộc TV1–TV5. Các trang chưa tích hợp sẽ hiển thị thông báo rõ ràng. Giao diện không quay về localStorage khi API lỗi. Mã mock cũ còn trong `assets/app.js` để tham khảo; luồng ghi UI hiện dùng API.

## Kiểm thử

```powershell
npm.cmd test
# Chạy cả test MySQL khi .env cấu hình đúng và có TV6_TEST_DB=1:
node --env-file=.env --test --test-concurrency=1 tests/*.test.js
```

<<<<<<< HEAD
- Mở `/` (`index.html`) sẽ vào thẳng màn hình **Đăng nhập** (hoặc tự chuyển về trang chủ vai trò nếu đang có phiên đăng nhập).
- Sơ đồ trang dành cho nhà phát triển được chuyển sang `sitemap.html`.
- Có nút **Khôi phục dữ liệu mẫu** ở menu tài khoản và chân trang để reset toàn bộ thay đổi trên `localStorage`.

## Tài khoản đăng nhập mẫu

Hệ thống tự nhận diện vai trò từ tên tài khoản / mã cán bộ:

| Vai trò | Tài khoản / Mã | Mật khẩu | Họ và tên | Trạng thái & Phạm vi |
|---|---|---|---|---|
| Quản trị viên | `admin1` / `00001` | `Admin@123` | Nguyễn Quản Trị 1 (`00001`) | Active — Quản trị toàn hệ thống |
| Quản trị viên | `admin2` / `00002` | `Admin@123` | Trần Quản Trị 2 (`00002`) | Active — Quản trị toàn hệ thống |
| Giảng viên | `a.nguyen` | `Lecturer@123` | Nguyễn Văn A (`00001`) | Active — Phụ trách `MT2013_261_A1`, `MT2039_261_A3` |
| Giảng viên | `b.tran` | `Lecturer@123` | Trần Thị B (`00002`) | Active — Phụ trách `MT2003_261_A2`, `UD1001_251_A1` |
| Sinh viên | `c.le` | `Student@123` | Lê Văn C (`240001`) | Active — Tham gia `MT2013_261_A1`, `MT2003_261_A2`, `MT2039_261_A3` |
| Sinh viên | `d.pham` | `Student@123` | Phạm Thị D (`240002`) | Active — Tham gia `MT2013_261_A1`, `MT2003_261_A2`, `UD1001_251_A1` |
| Sinh viên | `f.do` | `Student@123` | Đỗ Thị F (`240004`) | Active — Tham gia `MT2013_261_A1`, `MT2003_261_A2`, `MT2039_261_A3` |
| Sinh viên | `e.vo` | `Student@123` | Võ Văn E (`240003`) | **Inactive** — Dùng test chặn đăng nhập (vào Admin mở khóa) |

## Cấu trúc

```
index.html, login.html     cổng đăng nhập (vào thẳng login / chuyển trang chủ theo role)
sitemap.html               sơ đồ toàn bộ trang cho nhà phát triển
admin/      9 trang        quản trị viên
student/   14 trang        sinh viên
lecturer/  13 trang        giảng viên
assets/
  app.js                   dữ liệu mẫu, store localStorage, xác thực/phân quyền, nội dung từng trang
  lms.css                  hệ thống giao diện BK-LMS đặt trên theme Boost
  cha-do.jpg               ảnh logo hệ thống và avatar người dùng các vai trò
  moodle/boost.css         CSS rút gọn từ theme Boost của Moodle
  fonts/                   Be Vietnam Pro (hỗ trợ đủ dấu tiếng Việt)
=======
Test tích hợp chỉ bật khi có đủ `DB_NAME=lms_tv6_demo`, `DEMO_SCHEMA_ACK=I_UNDERSTAND`, `TV6_TEST_DB=1` và marker schema. Test có sửa dữ liệu thử; không dùng database có dữ liệu cần giữ.

Các test UI hiện chạy bằng Node VM và DOM giả lập, kiểm tra render và payload thao tác TV6; đây chưa phải kiểm thử tương tác trên trình duyệt thật. Môi trường này chặn lệnh Chrome headless, nên chưa có kết quả browser E2E.

## Cấu trúc

- `server/`: Express, pool/transaction, session/quyền, route và DAL.
- `assets/api-client.js`: fetch cùng origin, CSRF và lỗi API.
- `assets/app.js`: template UI và tải dữ liệu bất đồng bộ TV6.
- `sql/contributions/tv6/`: schema, seed và trigger thử.
- `sql/tests/tv6/`, `tests/`: kịch bản SQL và kiểm thử Node/MySQL.
- `docs/`: hướng dẫn và hợp đồng tích hợp.

## Nguồn giao diện

Giao diện dùng Moodle Boost và Bootstrap; giấy phép trong `LICENSE`, `assets/moodle/COPYING.txt`. Font Be Vietnam Pro theo SIL Open Font License 1.1. Nhật ký giao diện cũ nằm trong `WORKLOG.md`.

## Bản sao SQL CO2014 để tích hợp TV6 (đang kiểm thử)

Nguồn nhóm được xác định tại `https://github.com/LeoKaito/CO2014.git`. Bản clone tham chiếu local nằm **ngoài repository LMS** ở `C:\Hieu\F\BK\HK261\Hệ cơ sở Dữ liệu\BTL\CO2014_TV6_REFERENCE`, commit `ad9ee8591e5e74aa7f124238ed3f6d48de5d2571`. Repository này có SQL 01–27, 29, 31, 33; chưa có 28, 30, 32 hoặc `Data_Access_Layer_Updated.docx`. Không sửa trực tiếp bản clone tham chiếu.

SQL 01–27 đã được import thành công vào database **bản sao thử riêng** `tv6_co2014_test_27424_1796722996984` trên MySQL 8.0.46. Dữ liệu ban đầu: 19 người dùng, 6 môn, 5 cạnh quản lý QTV, 9 liên kết QTV–môn. Tệp 29 và 31 đã cài thành công trên bản sao; hàm `fn_TinhDiemTrungBinhLop('240305','CO2013','261','A01')` trả `8.25`. Đây là kết quả trên bản sao, không phải database `group_project` của nhóm.

Schema CO2014 khác schema demo TV6: cột tài khoản ở ba bảng vai trò là `TenTaiKhoan_1/_2/_3`; quan hệ QTV dùng `MaCanBo_QuanLy/MaCanBo_BiQuanLy`; quan hệ môn dùng `MaCanBo_1/MaMon_1`; lớp và tham gia dùng cột mã môn có hậu tố. Schema này **không có bảng `KHOA`**. TV6 dùng 10 view tương thích trên bản sao, không đổi tên cột hoặc bảng nguồn. Script `scripts/install-co2014-tv6-test.js` tạo view, mutex, mirror, 13 trigger và marker `TV6_CO2014_TEST_COPY`; khi có `--reset-test-passwords`, script thay mật khẩu **chỉ trong bản sao thử** bằng hash scrypt của `Demo@12345`. SQL nguồn hiện lưu mật khẩu dạng plaintext, vì vậy không dùng nguyên dữ liệu mật khẩu nguồn để xác thực ứng dụng.

Các lệnh tái tạo bản sao mới (PowerShell, từ repository LMS con):

```powershell
git clone --depth 1 https://github.com/LeoKaito/CO2014.git ..\..\CO2014_TV6_REFERENCE
node --env-file=.env scripts/import-co2014-reference.js 'C:\Hieu\F\BK\HK261\Hệ cơ sở Dữ liệu\BTL\CO2014_TV6_REFERENCE'
# Lấy tên database tv6_co2014_test_<pid>_<timestamp> từ dòng JSON cuối của lệnh trên.
node --env-file=.env scripts/verify-co2014-sql.js 'C:\Hieu\F\BK\HK261\Hệ cơ sở Dữ liệu\BTL\CO2014_TV6_REFERENCE' <tên_database_bản_sao>
node --env-file=.env scripts/install-co2014-tv6-test.js <tên_database_bản_sao> --reset-test-passwords
$env:TV6_CO2014_TEST_DB='<tên_database_bản_sao>'
node --env-file=.env --test --test-concurrency=1 tests/tv6-co2014.integration.test.js
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
```

Nếu bản clone tham chiếu đã tồn tại, **không chạy lại `git clone` vào cùng đường dẫn**; kiểm tra commit/trạng thái trước. Hai script import và installer chỉ nhận database mới có tiền tố `tv6_co2014_test_`; không hướng vào `group_project`. Script import tạo database riêng và chỉ xóa database nó vừa tạo nếu import lỗi. Không reset database thử hiện có nếu chưa kiểm tra dữ liệu cần giữ.

<<<<<<< HEAD
## Tính năng theo vai trò & Phân quyền

- **Phân quyền (Route Guard)**: Chưa đăng nhập tự chuyển về `login.html`; truy cập sai vai trò hiển thị thông báo *Không có quyền truy cập*; truy cập lớp học không thuộc phạm vi của tài khoản sẽ bị chặn.
- **Quản trị viên**: Dashboard thống kê động + nhật ký hoạt động, thêm khoa, tạo/sửa/xóa môn học, tạo lớp 2 bước / sửa / xóa lớp, tạo/sửa/khóa–mở khóa/xóa người dùng, tìm kiếm & lọc trực tiếp.
- **Giảng viên**: Xem đúng các lớp phụ trách (`?c=<MaLop>`), quản lý học liệu & thông báo, tạo/sửa/xóa bài tập & quiz, chọn bài để chấm điểm (đồng bộ tức thì sang bảng điểm & điểm sinh viên), xem thành viên & chi tiết điểm từng sinh viên, tạo forum mới và quản lý bài viết.
- **Sinh viên**: Xem đúng các lớp đang theo học kèm điểm trung bình động, xem thông báo & học liệu, làm bài quiz (đếm ngược tự nộp, kiểm tra số lần làm tối đa, tính điểm theo lần cao nhất/trung bình), nộp/nộp lại bài tập (tự xác định Đã nộp / Nộp trễ), xem bảng điểm, đăng/phản hồi/sửa bài diễn đàn của mình, cập nhật hồ sơ & đổi mật khẩu.

## Giấy phép và nguồn

- `assets/moodle/boost.css` được rút gọn từ theme Boost của [Moodle](https://github.com/moodle/moodle) (GPL-3.0-or-later, xem `assets/moodle/COPYING.txt`) và Bootstrap 5.3 (MIT).
- Font [Be Vietnam Pro](https://fonts.google.com/specimen/Be+Vietnam+Pro) theo SIL Open Font License 1.1.
- Nhật ký các lần chỉnh sửa nằm ở `WORKLOG.md`.
=======
Trạng thái kiểm thử ở thời điểm bàn giao: suite demo MySQL đạt **21 test chạy, 21 pass, 0 fail**; suite CO2014 riêng có **1 smoke test chạy, 1 pass, 0 fail**. Khi không đặt `TV6_CO2014_TEST_DB`, suite CO2014 bị **SKIP** dù dòng tổng kết của Node không cộng suite đó vào số `skipped` test. Chưa chạy toàn bộ hồi quy đồng thời, snapshot cũ, nhiều hàng, rollback và CRUD ba vai trò trên bản sao CO2014; chưa chạy browser E2E. Lệnh khởi chạy Chrome headless từng bị hệ thống chặn; không dùng desktop hoặc Chrome đang mở của người dùng để thay thế.

Để khởi động server với **bản sao CO2014** trên cổng khác, đặt `TV6_SCHEMA_KIND=co2014`, `DB_NAME=<tên_database_bản_sao>`, `PORT=3087`, giữ `DEMO_SCHEMA_ACK=I_UNDERSTAND` trong môi trường local rồi chạy `node --env-file=.env server/index.js`. Guard chỉ cho tên bản sao đúng mẫu và marker đúng. Chưa coi đây là triển khai chính thức cho `group_project`; cần hoàn tất regression và tài liệu SQL TV6 cho schema nhóm trước khi kết luận tương thích.
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
