# Bếp Than

Ứng dụng quán nướng viết bằng TypeScript, chạy trên Node.js 24 và NestJS 11. NestJS phục vụ cả API và giao diện khách/nhân viên. Frontend TypeScript được esbuild đóng gói thành JavaScript cho trình duyệt. Docker multi-stage biên dịch, kiểm tra kiểu dữ liệu, chạy kiểm thử và tạo image production.

## Chạy bằng Docker

Cài và mở Docker Desktop, sau đó chạy tại thư mục dự án.

```sh
docker compose up --build -d
docker compose ps
```

Mở [quầy nhân viên](http://localhost:8077/staff) hoặc [trang đặt bàn](http://localhost:8077/). Lấy mã đăng nhập do ứng dụng tự tạo trong volume dữ liệu.

```sh
docker compose exec app cat /data/staff.key
```

Có thể đặt mã riêng bằng biến NUONG_STAFF_KEY trong tệp .env theo .env.example. PORT chọn cổng ngoài máy. Khi cấu hình NUONG_STAFF_KEY, sử dụng chính giá trị đó để đăng nhập.

```sh
docker compose logs -f app
docker compose stop
docker compose up -d
```

Dữ liệu được giữ trong volume restaurant-data qua các lần stop, restart và build lại. Lệnh docker compose down gỡ container. Thao tác down -v xóa cả dữ liệu trong volume, chỉ dùng khi chủ quán muốn xóa dữ liệu.

Thử một bữa ăn bằng **Sơ đồ bàn → Mở bàn → Gọi món lẻ/Buffet → Mở thực đơn**. Khách gửi giỏ món, bếp cập nhật tiến độ, thu ngân xem tiền cần thu rồi xác nhận đã nhận tiền mặt. Để dùng điện thoại, mở quầy bằng IP LAN của máy chạy Docker trên cùng mạng Wi-Fi trước khi in QR.

## Chạy khi phát triển

```sh
npm ci
npm run build
npm start
```

Node.js yêu cầu phiên bản 24.19 trở lên trong nhánh 24. Tệp mặc định khi chạy trực tiếp là .local/restaurant.sqlite3 và mã đăng nhập ở .local/staff.key. Có thể đặt DATABASE_PATH, DATA_DIR, HOST, PORT và NUONG_STAFF_KEY qua môi trường. Docker dùng /data cho cả tệp SQLite và mã.

Backend mở được cơ sở dữ liệu SQLite từ phiên bản trước. Đơn đã gửi, biên nhận, điểm và mật khẩu nhân viên giữ định dạng tương thích. Trước khi chuyển một tệp vào Docker, dừng máy chủ cũ, tạo snapshot nhất quán rồi nhập vào volume trống bằng script.

```sh
node scripts/import-local.mjs
docker compose up -d
```

Script import chỉ chép vào volume chưa có tệp restaurant.sqlite3. Nó giữ snapshot ở .local/backups và dừng khi volume đã có dữ liệu, giúp tránh ghi đè một quán đang hoạt động.

## In phiếu bếp

Worker in cũng viết bằng TypeScript, dùng cùng image và volume với API. Cấu hình PRINTER_QUEUE và CUPS_SERVER trong .env để kết nối máy chủ CUPS có sẵn.

```sh
docker compose --profile printer up -d
docker compose logs -f printer
```

Mặc định CUPS_SERVER là host.docker.internal:631 cho Docker Desktop. Khi chạy trên Linux, đặt địa chỉ máy chủ CUPS truy cập được từ container. Hàng in phải được chia sẻ và cho phép client trong mạng Docker. Worker kiểm tra tên hàng in trước khi nhận việc.

Nếu máy in gặp lỗi hoặc lệnh in hết thời gian chờ, công việc chuyển sang uncertain để nhân viên đối chiếu phiếu giấy. Nếu worker dừng giữa lúc gửi, dừng toàn bộ worker rồi chạy một lần lệnh phục hồi và theo dõi tiếp.

```sh
docker compose --profile printer stop printer
docker compose --profile printer run --rm printer node dist/api/printer.js --recover
```

Khi chưa có máy in, **Bếp → Phiếu bếp** hiển thị phiếu và cho phép in thủ công. Chỉ xác nhận đã kiểm tra phiếu sau khi đối chiếu giấy. Việc gửi thành công tới CUPS cần được kiểm tra tiếp với máy in thực tế.

## Cấu trúc mã nguồn

| Thư mục | Trách nhiệm |
|---|---|
| apps/api/src/modules | Module nghiệp vụ, controllers, DTO, services, repositories, types, utils và kiểm thử từng module |
| apps/api/src/common | Guard, validation pipe, exception filter và tiện ích dùng chung |
| apps/api/src/infrastructure | Kết nối cơ sở dữ liệu, schema và UnitOfWork điều phối giao dịch |
| apps/web/src | TypeScript strict cho màn hình khách, nhân viên, quản trị và hỗ trợ |
| apps/web/public | HTML, CSS và giấy phép QR |
| scripts | Build frontend, sao chép schema, máy chủ E2E và nhập dữ liệu cũ |
| tests | Kịch bản Playwright qua trình duyệt và HTTP |
| docs | Khảo sát GoGi, thiết kế API, kiến trúc, dữ liệu và vận hành |
| db/target.sql | Thiết kế PostgreSQL cho giai đoạn nhiều chi nhánh |
| Dockerfile, compose.yaml | Build và chạy ứng dụng, worker tùy chọn, healthcheck và volume |

NestJS chạy ở phía máy chủ. Trình duyệt chạy bundle được biên dịch từ TypeScript và nhận HTML từ WebModule. Cấu trúc này dùng cùng Node.js/TypeScript cho quá trình phát triển cả hai phần.

## Kiểm thử và CI

```sh
npm run build
npm run test:unit
npm run test:integration
npm run test:architecture
npx playwright install chromium
npm run test:e2e
```

Trên máy đã cài Chrome có thể đặt CHROME_CHANNEL=chrome khi chạy E2E. Bộ E2E tự khởi tạo NestJS với SQLite tạm trên cổng 18077. Có thể đặt E2E_BASE_URL để chạy trên container thử nghiệm riêng với NUONG_STAFF_KEY=e2e-staff và dữ liệu trống.

GitHub Actions chạy build strict TypeScript, kiểm thử nghiệp vụ gồm cạnh tranh nhiều kết nối, Playwright và kiểm tra DDL PostgreSQL. Job Docker build image, khởi động container và chạy lại Playwright qua cổng container. Pipeline tự động triển khai lên máy chủ production cần địa chỉ đích và thông tin truy cập.

## Phạm vi nghiệp vụ

Các màn hình hiện có gồm đặt chỗ, QR theo bàn, gọi món lẻ/buffet, bếp, yêu cầu hỗ trợ, thu ngân tiền mặt, voucher, điểm, đổi điểm, danh mục, báo cáo, biên nhận và đánh giá. Các service nội bộ phân quyền, quản lý ca/hoàn tiền và chia trạm bếp đã chuyển sang TypeScript và có kiểm thử. Điểm tích hợp HTTP và màn hình cho các service nội bộ này cần triển khai tiếp.

Chính sách mẫu gồm buffet 299.000đ/suất, voucher NUONG50 giảm 50.000đ cho phiếu từ 300.000đ với 100 lượt, một điểm cho mỗi 10.000đ thực thu và 20 điểm đổi một voucher 10.000đ. Cần xác nhận các mức này với chủ quán trước khi bán.

Bản hiện tại dùng SQLite một cơ sở và mã nhân viên chung cho các màn hình nội bộ. Xác thực riêng từng vai trò, nhiều chi nhánh, thanh toán ngân hàng, hóa đơn điện tử và nghiệm thu giấy in thực tế là các phần triển khai tiếp. [Kiến trúc](docs/kien-truc.md), [thiết kế dữ liệu](docs/du-lieu.md), [API và màn hình](docs/thiet-ke-ung-dung.md), [vận hành](docs/van-hanh-kiem-thu.md) và [khảo sát GoGi](docs/nghien-cuu-gogi.md) mô tả chi tiết.

Thiết kế các tầng, hướng phụ thuộc và quy trình thêm tính năng được mô tả trong [phân tầng và kiểm thử](docs/phan-tang-va-kiem-thu.md).
