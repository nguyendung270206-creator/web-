# Mây Beauty

Website kinh doanh và quản lý cửa hàng mỹ phẩm, dùng **Node.js + Express + SQL Server 2022**. Giao diện HTML/CSS/JavaScript chia theo từng chức năng, tông hồng phấn, kem và đào, với các chi tiết hoa nhỏ và thẻ bo tròn. Tiêu đề dùng cùng font với nội dung; icon thao tác là SVG cục bộ. Hộp thoại có thanh cuộn mảnh bên trong; bảng Admin có nút Chỉnh sửa/Chi tiết và ô tìm kiếm liền khối.

## Chạy trên máy

Cần cài **Node.js 20 trở lên** và **SQL Server 2022** (Developer / Express Edition trên Windows hoặc qua Docker). Công cụ **SQL Server Management Studio (SSMS)** dùng để xem dữ liệu, chạy câu lệnh T-SQL và vẽ **Database Diagram**.

Lần đầu, mở terminal tại thư mục dự án (`web`):

```sh
npm install
npm run db:setup
npm run dev
```

Những lần sau chỉ chạy:

```sh
npm run dev
```

Mở địa chỉ hiển thị trên terminal (mặc định **http://localhost:3333** hoặc theo `PORT` trong `.env`). Nhấn `Ctrl+C` để dừng website.

**Giữ terminal `npm run dev` mở khi sử dụng website.** Nếu dừng lệnh hoặc đóng terminal, trang đã mở vẫn hiện nhưng giỏ hàng, đăng nhập và các chức năng lấy dữ liệu sẽ mất kết nối. Chạy lại lệnh rồi nhấn **Thử tải lại giỏ hàng** hoặc tải lại trang. Mở website tại cổng của backend, không mở `index.html` trực tiếp hay bằng Live Server.

### Kết nối SQL Server 2022 & Xem trên SSMS

Ứng dụng kết nối tới **SQL Server 2022** theo cấu hình trong `.env` (tự tạo từ `.env.example` nếu thiếu):

```dotenv
SQL_AUTH=sql
SQL_SERVER=127.0.0.1
SQL_PORT=1433
SQL_INSTANCE=
SQL_DATABASE=may_beauty
SQL_USER=sa
SQL_PASSWORD=MayBeauty@2026
SQL_ENCRYPT=0
SQL_TRUST_CERT=1
PORT=3333
```

- **Chế độ SQL Server Authentication (mặc định, `SQL_AUTH=sql`)**:
  - Mở **SQL Server Management Studio (SSMS)**:
    - **Server name**: `127.0.0.1,1433` (hoặc `localhost,1433`)
    - **Authentication**: `SQL Server Authentication`
    - **Login**: `sa`
    - **Password**: `MayBeauty@2026` (hoặc mật khẩu `sa` bạn đặt trong `.env`)
    - Chọn **Trust server certificate** rồi nhấn **Connect**.
- **Chế độ Windows Authentication (`SQL_AUTH=windows`)**:
  - Đổi `SQL_AUTH=windows` trong `.env` (cần cài thêm `npm i msnodesqlv8` nếu dùng Windows Auth trực tiếp).
- **Tạo Database Diagram trên SSMS**:
  - Trong SSMS, mở **Databases → may_beauty → Database Diagrams → New Database Diagram**, chọn toàn bộ **29 bảng** để SSMS tự động vẽ sơ đồ quan hệ đầy đủ khóa chính (PK) và khóa ngoại (FK).
  - File [`server/schema.sql`](./server/schema.sql) chứa toàn bộ lệnh T-SQL tạo CSDL và 29 bảng chuẩn 3NF; bạn có thể mở trực tiếp file này trong SSMS và nhấn `F5` (Execute).

## Tài khoản đăng nhập local

| Nhóm quyền | Tên đăng nhập nhanh | Email đăng nhập | Mật khẩu | Họ tên hiển thị | Quyền hạn trong hệ thống |
| --- | --- | --- | --- | --- | --- |
| **Quản trị viên** | `admin` | `admin@may.local` | `admin@123` | Admin Mây | Toàn quyền quản trị, cấu hình, báo cáo doanh thu/lợi nhuận, tài khoản |
| **Nhân viên 1** | `nhanvien1` | `nhanvien1@may.local` | `demo@123` | Nhân viên minh họa 1 | Xử lý đơn hàng, nhập kho, kiểm kho, duyệt đánh giá, đổi trả, hỗ trợ |
| **Nhân viên 2** | `nhanvien2` | `nhanvien2@may.local` | `demo@123` | Nhân viên minh họa 2 | Xử lý đơn hàng, nhập kho, kiểm kho, duyệt đánh giá, đổi trả, hỗ trợ |
| **Nhân viên 3** | `nhanvien3` | `nhanvien3@may.local` | `demo@123` | Nhân viên minh họa 3 | Xử lý đơn hàng, nhập kho, kiểm kho, duyệt đánh giá, đổi trả, hỗ trợ |
| **Khách hàng** | `user1` | `user1@may.local` | `user1@123` | User 1 | Mua hàng, giỏ hàng, mã ưu đãi, theo dõi/hủy đơn, đổi trả, đánh giá |
| **Khách hàng mẫu 1** | `khach1` | `khach1@may.local` | `demo@123` | Khách minh họa 1 | Đã có sẵn đơn hàng mẫu, đánh giá, yêu cầu đổi trả & hỗ trợ |
| **Khách hàng mẫu 2** | `khach2` | `khach2@may.local` | `demo@123` | Khách minh họa 2 | Đã có sẵn đơn hàng mẫu, đánh giá, yêu cầu đổi trả & hỗ trợ |
| **Khách hàng mẫu 3** | `khach3` | `khach3@may.local` | `demo@123` | Khách minh họa 3 | Đã có sẵn đơn hàng mẫu, đánh giá, yêu cầu đổi trả & hỗ trợ |

Chọn **Tài khoản → Đăng nhập**, nhập **Email đăng nhập** (hoặc **Tên đăng nhập nhanh** trong bảng trên) và mật khẩu tương ứng.
- **Quản trị viên (`admin`)** và **Nhân viên (`nhanvien1`..`3`)** đều có nút **Quản trị** trên đầu trang. Khi đăng nhập bằng tài khoản Nhân viên, thanh menu Quản trị chỉ hiển thị các chức năng nghiệp vụ được phân quyền cho nhân viên (không thấy phần Quản lý Khách hàng/Nhân viên, Cấu hình cửa hàng và Báo cáo tài chính).
- **Khách hàng (`user1`, `khach1`..`3`)** chỉ sử dụng chức năng mua sắm, không thấy nút Quản trị và bị chặn nếu gọi API quản trị.

Hai tài khoản này được tạo tự động nếu chưa tồn tại khi ứng dụng kết nối SQL Server 2022 trên máy cá nhân. Khởi động lại không đặt lại mật khẩu hay thay đổi quyền của tài khoản đã có. Có thể đổi mật khẩu trong **Tài khoản → Đổi mật khẩu**.

Tạo tài khoản nhân viên ở **Quản trị → Nhân viên → Thêm mới**. Quản lý danh sách khách hàng và xem lịch sử mua hàng ở **Quản trị → Khách hàng**. Khách hàng khác tự đăng ký bằng email trên website.

## Dữ liệu mẫu cho Admin

Để thêm bộ dữ liệu minh họa liên kết cho toàn bộ các bảng trong SQL Server 2022:

```sh
npm run seed:demo
```

Lệnh thêm 3 khách hàng, 3 nhân viên, 3 nhà cung cấp, 3 kho (gồm kho chính), 3 phiếu nhập (kèm chi tiết `purchase_items`), 3 sản phẩm mini tồn thấp/gần hết hạn, 6 đơn ở các trạng thái (kèm `order_items`, `order_allocations`, `order_history`), 3 mã khuyến mãi, 3 đánh giá, 3 yêu cầu đổi trả, 3 yêu cầu hỗ trợ, 3 banner và 3 bài viết. Đơn đã giao/thanh toán trải trên 3 ngày để xem báo cáo và sản phẩm bán chạy. Nhập hàng và xuất hàng có lịch sử kho (`movements`) tương ứng.

Tài khoản minh họa: `khach1@may.local` đến `khach3@may.local`, `nhanvien1@may.local` đến `nhanvien3@may.local`; mật khẩu chung **`demo@123`**. Hai tài khoản `admin`/`user1` giữ nguyên mật khẩu trong bảng trên.

Dữ liệu mẫu được thêm trong một SQL Transaction và có dấu ghi nhận (`demo-data-v1`); chạy lại không tạo trùng, không xóa hay ghi đè dữ liệu đã có.

## Chức năng

- **Khách hàng**: đăng ký, đăng nhập, hồ sơ, đổi mật khẩu; tìm kiếm và lọc sản phẩm theo tên, giá, danh mục, thương hiệu, loại da; chi tiết, ảnh, yêu thích và đánh giá sau mua.
- **Giỏ hàng và đặt hàng**: cập nhật số lượng, mã giảm giá, quà tặng, địa chỉ giao hàng, COD/chuyển khoản, lịch sử đơn, theo dõi trạng thái, hủy đơn chờ xác nhận và yêu cầu đổi/trả.
- **Quản trị**: tài khoản và phân quyền, sản phẩm, danh mục, thương hiệu, loại da, nhà cung cấp, phiếu nhập, kho và lô/hạn dùng; đơn hàng, thanh toán, ưu đãi, đánh giá, đổi trả, hỗ trợ, banner và bài viết.
- **Báo cáo**: doanh thu, lợi nhuận gộp theo ngày/tháng/năm, số đơn/khách mua, sản phẩm bán chạy, cảnh báo tồn ít và gần hết hạn.

Các quy tắc nghiệp vụ cốt lõi:

- Mã **SINHNHAT** giảm **50%**, tối đa **100.000đ**, dùng **một lần mỗi năm trong tháng sinh nhật**. Ngày sinh khách tự ghi nhận một lần; cần sửa thì Admin chỉnh. Hủy đơn không cấp lại lượt dùng.
- Đơn từ **100.000đ sau giảm giá**, chưa gồm phí vận chuyển, được tặng **một combo mẫu thử khi còn quà**. Quà được trừ kho cùng đơn; hủy đơn hoàn lại tồn kho.
- Giá, giảm giá và tồn kho do backend tính lại. Đặt hàng, nhập hàng và đổi trả dùng **SQL Server Transaction (`READ COMMITTED` + `UPDLOCK, ROWLOCK`)** để dữ liệu cập nhật cùng nhau theo chuẩn ACID.

## Cấu trúc code

```text
index.html              Khung giao diện
app.js                  Khởi tạo và điều hướng
assets/css/             Nền tảng, cửa hàng, form, quản trị
assets/icons.svg        Bộ icon SVG dùng chung
assets/js/              Tài khoản, sản phẩm, giỏ hàng, quản trị, tiện ích chung
server/start.js         Điểm khởi động
server/app.js           Express, middleware, static files, xử lý lỗi
server/config.js        Cấu hình kết nối SQL Server 2022 (.env)
server/local-sql.js     Kiểm tra kết nối và tự động khởi tạo database may_beauty
server/schema.sql       Script T-SQL tạo 29 bảng chuẩn 3NF + PK/FK cho SSMS
scripts/setup-sql.ps1   Thiết lập / khởi động dịch vụ hoặc container SQL Server 2022
server/database.js      Connection Pool mssql, Transaction, ORM/Adapter 29 bảng
server/security.js      Mật khẩu scrypt, phiên đăng nhập, CSRF, phân quyền
server/routes/          API tài khoản, cửa hàng, quản trị, báo cáo
server/services/        Nghiệp vụ đơn hàng, tồn kho FEFO, kiểm tra dữ liệu
```
