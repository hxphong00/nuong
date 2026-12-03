# Bếp Than

Ứng dụng quán nướng viết bằng TypeScript, chạy trên Node.js 24 và NestJS 11. NestJS phục vụ cả API và giao diện khách/nhân viên. Frontend TypeScript được esbuild đóng gói thành JavaScript cho trình duyệt. Docker multi-stage biên dịch, kiểm tra kiểu dữ liệu, chạy kiểm thử và tạo image production.

## Chạy bằng Docker

Cài và mở Docker Desktop, sau đó chạy tại thư mục dự án.

```sh
docker compose up --build -d
docker compose ps
```

Để tự cấu hình QR dùng được trong mạng quán, trên máy có Node.js 24 chạy `npm run docker:up`. Lệnh này chọn địa chỉ LAN của máy, lưu `NUONG_PUBLIC_URL` vào `.env`, build và chờ container khỏe. Bạn có thể mở quầy bằng `localhost`; QR vẫn dùng địa chỉ khách đã cấu hình.

Nếu chỉ dùng Docker, đặt `NUONG_PUBLIC_URL=http://IP-CUA-MAY:8077` trong `.env` rồi chạy Compose như trên. Khi đổi địa chỉ máy, cập nhật biến này và in lại QR. Muốn công cụ chọn lại địa chỉ tự động, xóa dòng `NUONG_PUBLIC_URL` khỏi `.env` rồi chạy lại `npm run docker:up`.

Mở [quầy nhân viên](http://localhost:8077/staff) hoặc [trang đặt bàn](http://localhost:8077/). Lấy mã đăng nhập do ứng dụng tự tạo trong volume dữ liệu.

```sh
docker compose exec app cat /data/staff.key
```

Có thể đặt mã riêng bằng biến NUONG_STAFF_KEY trong tệp .env theo .env.example. PORT chọn cổng ngoài máy. Khi cấu hình NUONG_STAFF_KEY, sử dụng chính giá trị đó để đăng nhập.

Mã này cấp quyền quản lý ban đầu. Trong **Nhân viên**, tạo tài khoản riêng cho phục vụ, bếp, thu ngân và quản lý. Nhân viên dùng **Đăng nhập tài khoản** trên quầy; các mục và thao tác hiển thị theo quyền. Khóa tài khoản thu hồi các phiên đã cấp, mở lại tài khoản cần đăng nhập mới. Đăng xuất ở quầy thu hồi token của phiên hiện tại. Mã quản lý chung vẫn dùng được để khôi phục truy cập.

```sh
docker compose logs -f app
docker compose stop
docker compose up -d
```

Dữ liệu được giữ trong volume restaurant-data qua các lần stop, restart và build lại. Lệnh docker compose down gỡ container. Thao tác down -v xóa cả dữ liệu trong volume, chỉ dùng khi chủ quán muốn xóa dữ liệu.

Khách quét **QR cố định dán trên bàn** để vào thực đơn và tự gửi món, không đăng nhập, không nhập PIN và không cần nhân viên mở bàn trước. Nếu bàn đang trống, hệ thống tự mở phiên gọi món lẻ; các điện thoại cùng bàn dùng chung phiên. Nếu nhân viên đã mở buffet, khách thấy đúng thực đơn trong gói đang dùng. Bếp cập nhật tiến độ, thu ngân xem tiền cần thu rồi xác nhận đã nhận tiền mặt.

Thực đơn có ảnh minh họa cho sáu món mẫu, tải từ Wikimedia Commons và phục vụ ngay từ ứng dụng; tác giả, nguồn và giấy phép được hiển thị cùng ảnh và ghi tại [nguồn ảnh](docs/operations/nguon-anh.md). Nếu gọi lại món đã được bất kỳ điện thoại nào trong cùng bàn gửi dưới 60 giây trước, hệ thống hiện món/số phần/thời gian vừa gọi và yêu cầu khách chọn **Quay lại giỏ** hoặc **Vẫn gọi thêm**. Từ đúng 60 giây trở đi không yêu cầu xác nhận; gửi lại cùng mã yêu cầu sau mất mạng không tạo đơn mới.

Đề xuất duyệt thiết bị, giới hạn tần suất và xử lý QR bị sao chép khi mở qua 4G/Internet nằm trong [phương án chống spam QR](docs/operations/chong-spam-qr.md). Các chính sách này cần được lựa chọn và triển khai riêng; xác nhận món dưới một phút chỉ giúp tránh gọi nhầm.

Trong quầy, chọn **Sơ đồ bàn → QR cố định dán bàn → In QR dán bàn** cho từng bàn, kể cả bàn đang trống. QR có dạng `http://DIA-CHI-MAY:8077/#table=B01` và dùng lại sau mỗi lượt khách. Sau thanh toán, phiên cũ ngừng nhận món; lần quét mới vào lượt khách kế tiếp. Điện thoại cần cùng mạng LAN với máy chạy Docker. QR ưu tiên địa chỉ `NUONG_PUBLIC_URL`; nếu chưa cấu hình, QR dùng địa chỉ đang mở quầy và nhắc khi địa chỉ đó là `localhost`.

## Chạy khi phát triển

```sh
npm ci
npm run build
npm start
```

Node.js yêu cầu phiên bản 24.19 trở lên trong nhánh 24. Tệp mặc định khi chạy trực tiếp là .local/restaurant.sqlite3 và mã đăng nhập ở .local/staff.key. Có thể đặt DATABASE_PATH, DATA_DIR, HOST, PORT và NUONG_STAFF_KEY qua môi trường. Docker dùng /data cho cả tệp SQLite và mã.

Nếu dùng nvm, chạy `nvm use` theo tệp `.nvmrc` trước khi cài và build. Trên Ubuntu cũ không hỗ trợ Chromium đi kèm Playwright, có thể dùng Chrome đã cài với `CHROME_CHANNEL=chrome npm run test:e2e`.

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
| apps/api/src/common | Validation pipe, exception filter và tiện ích kỹ thuật dùng chung; guard nhân viên thuộc modules/roles |
| apps/api/src/infrastructure | Kết nối cơ sở dữ liệu, schema và UnitOfWork điều phối giao dịch |
| apps/web/src | TypeScript strict: app điều phối, features theo nghiệp vụ, shared kỹ thuật dùng chung |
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

Các màn hình hiện có gồm đặt chỗ, QR theo bàn, gọi món lẻ/buffet, bếp, yêu cầu hỗ trợ, thu ngân tiền mặt, voucher, điểm, đổi điểm, danh mục, báo cáo, biên nhận và đánh giá.

Các module phân quyền, ca/quỹ/hoàn tiền và trạm bếp đã có HTTP và giao diện:

- **Ca và quỹ**: mở ca, nộp/chi quỹ có lý do, xem tiền dự kiến, kiểm đếm và đóng ca. Quản lý có thể ghi hoàn tiền theo mã phiếu thu; người thực hiện và người duyệt lấy từ tài khoản đăng nhập. Tiền thực tế lệch dự kiến phải có ghi chú.
- **Trạm bếp**: đơn mới tự chia vào trạm thịt nướng, bếp nóng và quầy nước. Quản lý đổi phân công cho các đơn tiếp theo. Trạng thái đơn chung theo tiến độ chậm nhất của các trạm; bếp tổng cũng đồng bộ các phiếu trạm khi cập nhật.
- **Nhân viên**: quản lý tạo/khóa/mở tài khoản. API kiểm tra quyền ngay trên máy chủ, dashboard không gửi báo cáo cho vai trò nhân viên và không gửi token/PIN bàn cho thu ngân.
- **Báo cáo**: tách thực thu trên phiếu gốc, tiền đã hoàn và số tiền còn lại sau hoàn. Hoàn tiền không tự điều chỉnh điểm/voucher; chính sách này cần chủ quán xác nhận.

Chính sách mẫu gồm buffet 299.000đ/suất, voucher NUONG50 giảm 50.000đ cho phiếu từ 300.000đ với 100 lượt, một điểm cho mỗi 10.000đ thực thu và 20 điểm đổi một voucher 10.000đ. Cần xác nhận các mức này với chủ quán trước khi bán.

Bản hiện tại dùng SQLite cho một cơ sở. Nhiều chi nhánh, thanh toán ngân hàng, hóa đơn điện tử và nghiệm thu giấy in thực tế là các phần triển khai tiếp. Token cá nhân hiện có hiệu lực đến khi đăng xuất hoặc tài khoản bị khóa; giới hạn đăng nhập sai áp dụng trong từng process. [Kiến trúc](docs/architecture/kien-truc.md), [thiết kế dữ liệu](docs/architecture/du-lieu.md), [API và màn hình](docs/architecture/thiet-ke-ung-dung.md), [vận hành](docs/operations/van-hanh-kiem-thu.md), [kế hoạch lưu trữ](docs/archive/ke-hoach-hoan-thien.md) và [khảo sát GoGi](docs/archive/nghien-cuu-gogi.md) mô tả chi tiết.

Sơ đồ thư mục hiện hành nằm trong [cấu trúc dự án](docs/engineering/project-structure.md). Trước khi thêm hoặc sửa hành vi, tuân thủ [AGENTS.md](AGENTS.md) và [bộ lọc yêu cầu](docs/engineering/change-process.md), tra [catalog dùng chung](docs/engineering/reuse-catalog.md). Chạy `npm run find:reuse -- <từ-khóa>` để tìm symbol (`--similar` để tìm cấu trúc lặp) và `npm run check:architecture` để kiểm ranh giới import; build tự chạy gate này, CI còn kiểm thử chính checker.

Skill riêng [`nuong-change-gate`](.agents/skills/nuong-change-gate/SKILL.md) nằm trong repository và đã được đăng ký trên máy phát triển. [Khảo sát skill](docs/engineering/skills-research.md) ghi các nguồn đã đọc và lựa chọn áp dụng. Skill hỗ trợ quy trình; gate/kiểm thử vẫn là bằng chứng kỹ thuật.

Hợp đồng HTTP mới và quy tắc quyền nằm trong [API tài khoản và vận hành](docs/architecture/api-van-hanh.md).
