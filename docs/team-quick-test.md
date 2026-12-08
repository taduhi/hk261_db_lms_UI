# Hướng dẫn cài đặt `.env` & test nhanh cho cả nhóm (CO2014 — BK-LMS)

> **Tại sao không commit `.env` lên Git?**  
> Mỗi máy có mật khẩu và cổng MySQL riêng, nên file `.env` được liệt kê trong `.gitignore` (chỉ chia sẻ `.env.example`, script tạo tự động `scripts/init-env.js` và hướng dẫn này).

---

## Yêu cầu chuẩn bị

1. **Node.js >= 20.6** và **MySQL Server 8.0** cài trực tiếp trên máy (mặc định chạy ở `127.0.0.1:3306`, có thể quản lý bằng MySQL Workbench).
2. Đặt 2 repo cạnh nhau trong **cùng một thư mục cha**:
   ```text
   <thu_muc_chung>/
   ├── CO2014/
   └── hk261_db_lms_UI/
   ```

---

## Cách 1: Nạp SQL & chạy web nhanh bằng npm (khuyên dùng)

Mở PowerShell tại `hk261_db_lms_UI`:

```powershell
# Bước 1: Cài thư viện (chỉ cần chạy lần đầu)
npm.cmd install

# Bước 2: Tạo file .env (nhập Host/Port/User/Password MySQL 8.0 của máy bạn)
npm.cmd run setup:env

# Bước 3: Nạp toàn bộ SQL 01-27 + 28-32 vào database group_project
npm.cmd run setup:db

# Bước 4: Khởi động web server
npm.cmd start
```

Mở trình duyệt vào: **`http://127.0.0.1:3087/login.html`**

> Nếu muốn giữ nguyên mật khẩu gốc trong `02_Data_nguoi_dung.sql` thay vì đặt `Demo@12345`, thay Bước 3 bằng `npm.cmd run setup:db:original`.

---

## Cách 2: Nạp và chạy SQL trực tiếp bằng MySQL Workbench hoặc MySQL CLI

Nếu bạn muốn tự chạy file SQL trong `CO2014/` để kiểm tra hoặc demo SQL Phần 2:

1. **Chạy đúng thứ tự phụ thuộc** (trong MySQL Workbench mở từng file rồi bấm Execute ⚡, hoặc chạy qua `mysql.exe` CLI):
   - **Phần 1 (Schema & Dữ liệu mẫu):** chạy tuần tự `01_schema.sql` → `27_Sync_derived_attributes.sql` (`01_schema.sql` tự tạo và chọn database `group_project`).
   - **Phần 2 (SP, Function, Trigger):** bắt buộc chạy đúng thứ tự:
     1. `28_part2_1_sp_bai_tap.sql`
     2. `29_part2_4_functions.sql` *(phải chạy trước `31_` vì trigger dùng hàm)*
     3. `30_part2_2_1_triggers_business.sql`
     4. `31_part2_2_2_triggers_derived.sql`
     5. `32_part2_3_sp_queries.sql`
2. **Test demo SQL Phần 2:** mở `33_demo_test_part2.sql` (hoặc `34_demo_test_nhan.sql`) trong MySQL Workbench để chạy từng khối `CALL` / `SELECT` / trigger `SIGNAL 45000`.
3. **Nếu dùng `mysql.exe` bằng PowerShell (nạp nhanh cả thư mục `CO2014`, giữ chuẩn UTF-8 và hỗ trợ `DELIMITER`):**
   ```powershell
   # Chạy trong thư mục CO2014 (thay đường dẫn mysql.exe và mật khẩu root của máy bạn):
   Get-ChildItem 0[1-9]_*.sql, 1*_*.sql, 2*_*.sql, 3[0-2]_*.sql | Sort-Object Name | ForEach-Object {
     $p = $_.FullName -replace '\\', '/'
     & 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' --default-character-set=utf8mb4 -u root -p<mat_khau> -e "SOURCE $p"
   }
   ```
   *(Sau khi tự nạp SQL bằng tay, mở `.env` đảm bảo có `TV6_SCHEMA_KIND=official`, `DB_NAME=group_project`, `ALLOW_PLAINTEXT_SEED_PASSWORDS=1` rồi chạy `npm.cmd start` là đăng nhập được ngay bằng mật khẩu gốc trong `02_Data_nguoi_dung.sql`.)*

---

## Tài khoản test nhanh (sau khi chạy `npm.cmd run setup:db`)

Mật khẩu chung cho toàn bộ tài khoản: **`Demo@12345`**

| Vai trò | Tài khoản | Mã số |
| :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `phuong.buimilsia` | `00001` |
| **Giảng viên** | `phong.vuvan12` | `180115` |
| **Sinh viên** | `dieu.nguyenhuyendieu1009` | `240305` |
| **Tài khoản bị khóa (test chặn login)** | `thong.huynhduythong2k7` | `250742` |

---

## Lệnh chạy bộ test tự động

- **Test nhanh Unit / API / UI (không cần MySQL):**
  ```powershell
  npm.cmd test
  ```
- **Test tích hợp MySQL thật (tự tạo bản sao cách ly, chạy 5 suite `tv1`–`tv6` rồi tự xóa DB tạm, không đụng vào `group_project`):**
  ```powershell
  npm.cmd run test:integration
  ```
