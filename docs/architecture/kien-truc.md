# Kiến trúc triển khai cho quán nướng

## Kiến trúc đang chạy

Khách gọi món, nhân viên xử lý bàn và bếp nhận phiếu qua ứng dụng TypeScript. Trình duyệt tải giao diện từ WebModule của NestJS. Controller tiếp nhận HTTP dưới /api. DTO và pipe xác thực dữ liệu đầu vào. Service áp quy tắc nghiệp vụ và chọn ranh giới giao dịch, còn repository đọc ghi qua DatabaseService dùng node:sqlite trên Node.js 24. Khi gọi món thành công, đơn và việc in đã được lưu vào cùng tệp SQLite. [Mã nguồn API](../../apps/api/src) · [Mã nguồn web](../../apps/web/src)

```mermaid
flowchart LR
  Browser[Khách · nhân viên · bếp] -->|trang web| Web[WebModule]
  Web --> Assets[HTML · CSS · JS từ esbuild]
  Browser -->|HTTP /api| API[NestJS controller]
  API -->|DTO đã kiểm tra| Services[Service nghiệp vụ]
  Services --> Work[UnitOfWork]
  Services --> Repo[Repository theo module]
  Work --> DB[DatabaseService]
  Repo --> DB
  DB --> SQLite[(SQLite · volume tại quán)]
  Print[Worker in tùy chọn] --> SQLite
  Print --> CUPS[Hàng đợi máy in]
```

| Thành phần | Trách nhiệm hiện tại |
|---|---|
| UI TypeScript | Màn hình khách, vận hành và tiếp đón dùng chung kiểu dữ liệu và mã gọi API. tsc kiểm tra kiểu, esbuild đóng gói JavaScript vào dist/web; WebModule phục vụ tài nguyên cùng origin với API. [Tài liệu esbuild](https://esbuild.github.io/content-types/#typescript) |
| API NestJS | Module tập hợp controller, service và repository, công bố service nghiệp vụ khi module khác cần gọi. Controller ánh xạ từng route vào một hành động. Các route chỉ dành cho nhân viên áp StaffGuard. [NestJS Modules](https://docs.nestjs.com/modules) |
| Persistence | DatabaseService khởi tạo schema tương thích với bản Python cũ, bật khóa ngoại, WAL và busy_timeout. Lệnh ghi dùng BEGIN IMMEDIATE; savepoint cho phép lồng thao tác nghiệp vụ vào giao dịch đang mở. Chỉ chạy callback đồng bộ trong giao dịch. [DatabaseService](../../apps/api/src/infrastructure/database/database.service.ts) |
| Đóng gói | Docker multi-stage biên dịch API và bundle giao diện ở tầng build. Container ứng dụng chạy bản đã biên dịch. Container in tùy chọn đọc công việc qua cùng volume dữ liệu trên một máy chủ. [Docker Multi-stage Builds](https://docs.docker.com/build/building/multi-stage/) |
| Kiểm thử | node:test chạy unit test service với repository giả và integration test với SQLite tạm. Playwright đi qua giao diện và HTTP thật. Xem lệnh khởi động và báo cáo kiểm thử trong [README](../../README.md). |

### Một lượt đặt bàn đi qua các tầng

1. EngagementController nhận POST /api/engage/reserve. ZodValidationPipe đọc reservationSchema, chuẩn hóa số điện thoại và giờ đến theo múi giờ Việt Nam, trả lỗi 400 khi trường sai. Dữ liệu từ controller tới service có kiểu ReservationDto. [Controller](../../apps/api/src/modules/engagement/controllers/engagement.controller.ts) · [DTO](../../apps/api/src/modules/engagement/dto/engagement.dto.ts)
2. EngagementService gọi UnitOfWork.transaction, tra yêu cầu theo khóa và đối chiếu nội dung đã chuẩn hóa. Nếu khóa trùng với lần đặt trước, service trả mã đặt bàn và trạng thái hiện tại. Nếu là lần đặt mới, service kiểm tra giờ đến còn ở tương lai rồi yêu cầu ghi. [Service](../../apps/api/src/modules/engagement/services/engagement.service.ts)
3. EngagementRepository triển khai reservationByKey và addReservation bằng câu SQL có tham số. DatabaseService giữ kết nối, UnitOfWork phối hợp commit hoặc rollback. Khi xuất biên nhận cho khách, repository chỉ lấy những cột được phép công khai. [Repository](../../apps/api/src/modules/engagement/repositories/engagement.repository.ts) · [UnitOfWork](../../apps/api/src/infrastructure/database/unit-of-work.service.ts)

StationsModule cung cấp service nội bộ để nhóm món theo trạm. StationsService kiểm tra trạng thái trước đó và giữ nguyên phiếu khi retry. StationsRepository quản lý cấu hình trạm, ánh xạ món, phiếu và chi tiết phiếu. Phiếu gốc cho bếp trong luồng HTTP hiện tại vẫn đi qua hàng đợi jobs của lượt gọi. [Module trạm bếp](../../apps/api/src/modules/stations/stations.module.ts)

### Kiểm thử các tầng

| Phạm vi | Trường hợp cụ thể | Cách kiểm chứng |
|---|---|---|
| Unit | Khách thử lại sau giờ đến; trạng thái phiếu bếp phải tiến đúng một bước | Gọi service trực tiếp với repository giả. Quan sát kết quả và các tham số truyền sang repository. [Unit tiếp đón](../../apps/api/src/modules/engagement/tests/unit/engagement.service.test.ts) · [Unit trạm bếp](../../apps/api/src/modules/stations/tests/unit/stations.service.test.ts) |
| Integration HTTP + SQLite | Đặt bàn, xác thực staff, gọi phục vụ, biên nhận và đánh giá riêng tư | Khởi chạy Nest trên cổng ngẫu nhiên với SQLite trong bộ nhớ. Gửi HTTP thật qua guard, pipe, service và repository. Kiểm tra mã HTTP, trạng thái nghiệp vụ, trường thông tin trả về. [Kiểm thử tiếp đón](../../apps/api/src/modules/engagement/tests/integration/engagement.test.ts) |
| Integration dữ liệu | Chia một đơn gồm thịt, cơm, nước; một dòng món lỗi khi chia phiếu | Dùng DiningRepository, StationsRepository và UnitOfWork thật với SQLite tạm. Kiểm tra số phiếu, lọc trạm, nội dung in và rollback toàn bộ. [Kiểm thử trạm bếp](../../apps/api/src/modules/stations/tests/integration/stations.test.ts) |
| E2E | Khách hoặc nhân viên thao tác bằng trình duyệt | Playwright tương tác với bundle của web và API đang chạy. Danh sách kịch bản và lệnh chạy xem [README](../../README.md). |

### Đặt bàn, hỗ trợ và đánh giá trong API đang chạy

| API | Quyền truy cập và kết quả |
|---|---|
| POST /api/engage/reserve | Khách gửi tên, số liên hệ, giờ đến theo giờ Việt Nam, số người và khóa yêu cầu. Khi thử lại cùng nội dung, API trả mã đã cấp và trạng thái hiện tại. |
| GET hoặc POST /api/engage/requests | Phiên bàn đang mở đọc lịch sử của chính bàn hoặc tạo yêu cầu help/bill. Một loại yêu cầu đang chờ có thể gửi lại an toàn. |
| GET /api/engage/queue | Nhân viên xem yêu cầu còn chờ, đặt bàn đang tiếp nhận và tối đa 100 đánh giá mới nhất. |
| POST /api/engage/booking-state và /api/engage/resolve | Nhân viên xác nhận/hủy/hoàn tất đặt bàn hoặc kết thúc yêu cầu hỗ trợ. Cập nhật có điều kiện ngăn hai lần xử lý cùng một trạng thái. |
| GET hoặc POST /api/engage/receipt | Token của phiên đã trả tiền cho phép xem số tiền, món và gửi đánh giá một lần. Khách thấy cờ reviewed. Chỉ hàng đợi nhân viên hiển thị nội dung nhận xét. |

## Kiến trúc đích cho nhiều chi nhánh

Thiết kế sau mở rộng giao dịch PostgreSQL, nhận dạng nhân viên qua IdP và agent in tại quán kết nối API qua TLS. Các route /v1, cơ chế ghép điện thoại một lần, chỉ tiêu tải và chính sách vận hành dưới đây là hợp đồng đề xuất cho giai đoạn này.

```mermaid
flowchart LR
  Guest[Khách trên điện thoại] -->|HTTPS| App[API và web]
  KDS[Màn hình bếp] -->|HTTPS| App
  Staff[Phục vụ và thu ngân] -->|HTTPS| App
  Manager[Quản lý chi nhánh] -->|HTTPS| App
  App --> PG[(PostgreSQL)]
  Bridge[Agent in tại quán] -->|HTTPS xác thực thiết bị| App
  Bridge -->|IPP qua CUPS| Printer[Máy in bếp]
  App --> IdP[Nhà cung cấp danh tính nhân viên]
```

## Quyết định kiến trúc

| Mã | Quyết định | Lý do và điều kiện xem lại |
|---|---|---|
| ADR-01 | Modular monolith, một API và một cơ sở dữ liệu quan hệ. Các mô-đun gồm bàn và phiên, thực đơn, gọi món, bếp và in, thu ngân, thành viên, báo cáo. | Chốt đơn, tạo phiếu bếp và tạo việc in cần cùng một giao dịch. Chỉ tách dịch vụ khi đã đo được tải, điểm nghẽn hoặc có nhu cầu triển khai độc lập. |
| ADR-02 | Web responsive truy cập bằng QR. API đích dùng HTTP JSON phiên bản v1. Ban đầu khách và bếp đọc trạng thái bằng polling, trả ETag hoặc dữ liệu thay đổi; đọc lại ngay sau thao tác. | Cho phép nhiều thiết bị theo dõi cùng bàn, dễ phục hồi khi mất sóng. Đánh giá SSE khi polling tạo tải lớn hoặc thời gian cập nhật không đạt cam kết. |
| ADR-03 | Chạy thử bằng SQLite, triển khai nhiều tiến trình bằng PostgreSQL. Khóa bản ghi phiên khi gọi món và thanh toán. | SQLite tuần tự hóa thao tác ghi, phù hợp một tiến trình tại quán thử nghiệm. Bộ test cạnh tranh cần chạy lại trên PostgreSQL khi thay bộ lưu trữ. [SQLite Isolation](https://www.sqlite.org/isolation.html) |
| ADR-04 | Hàng đợi in bền vững ngay trong PostgreSQL, agent chủ động kết nối ra ngoài qua TLS. | Giữ đơn và phiếu đồng bộ khi mất mạng tới máy in. Worker tranh việc bằng khóa hàng, chỉ dùng SKIP LOCKED cho hàng đợi. [PostgreSQL SELECT](https://www.postgresql.org/docs/current/sql-select.html) |
| ADR-05 | Giao việc in cho hàng đợi hệ điều hành và lưu mã công việc nếu thiết bị hỗ trợ IPP. | IPP cho phép truy vấn trạng thái máy và việc in. Chọn driver sau khi thử đúng model, khổ giấy, dấu tiếng Việt và tín hiệu hết giấy. [RFC 8011](https://www.rfc-editor.org/rfc/rfc8011.html) |

API dự kiến phụ thuộc vào tầng nghiệp vụ. Tầng nghiệp vụ gọi repository và adapter in qua giao diện hẹp. Module bếp đọc nội dung phiếu đã chốt, module thành viên nhận bản ghi thu tiền trong cùng giao dịch. Cấu hình giá và trạm mới chỉ ảnh hưởng lần gọi tiếp theo. DDL đích và quy ước giao dịch nằm trong [thiết kế dữ liệu](du-lieu.md).

## Luồng gọi món và thanh toán

1. Phục vụ mở phiên. QR cố định nhận diện bàn qua mã ngẫu nhiên. Với quán cần ngăn người giữ ảnh QR gọi từ xa, phục vụ đưa QR phiên dùng một lần để ghép điện thoại, hoặc duyệt thiết bị trên màn hình bàn. API chỉ cấp quyền gọi sau khi ghép thành công. Cho phép ghép thêm máy trong cùng bữa. Quyền hết hạn khi đóng bàn.
2. Khách chọn món, đơn vị, số lượng và ghi chú. Khi nhấn gửi, trình duyệt giữ nguyên khóa yêu cầu và nội dung tới lúc nhận kết quả cuối. Máy chủ tra giá, tình trạng bán và revision của từng món. Khi hết món hoặc đổi giá, trả danh sách cần chọn lại để khách xác nhận.
3. Trong một giao dịch, khóa phiên, trả kết quả cũ cho yêu cầu đã ghi nhận, kiểm tra phiên còn mở, chụp giá và tên, tạo một lượt và một phiếu cho mỗi trạm, lưu từng dòng và việc in. Chỉ sau commit, khách thấy “Đã gọi món”. Khi mất phản hồi, thiết bị gửi lại cùng khóa.
4. Màn hình bếp thấy phiếu ngay cả khi máy in hết giấy. Bếp nhận, làm, báo xong theo từng phiếu. Phục vụ đánh dấu đã đưa ra bàn. Khách thấy trạng thái theo trạm, tránh việc món nước ra sớm khiến màn hình hiển thị cả lượt đã phục vụ.
5. Thu ngân bắt đầu tính tiền, đặt phiên ở trạng thái checkout để ngăn lượt mới. Nếu còn món chưa phục vụ thì hiển thị danh sách và yêu cầu xử lý trước khi chốt. Khi tiền mặt hoặc giao dịch terminal đã được xác nhận, chốt biên nhận, voucher, điểm, đóng phiên và thu hồi quyền khách trong một commit. Hủy quá trình tính tiền đưa phiên về open khi chưa có biên nhận.

## Giao diện API đích

URI mô tả hợp đồng thiết kế, có thể khác với route chạy thử. Phạm vi chi nhánh được suy từ quyền đã xác thực. Định dạng lỗi chung gồm code, message_vi, correlation_id và danh sách lỗi theo dòng khi cần.

| Hành động | Request | Thành công | Trường hợp cần xử lý |
|---|---|---|---|
| Vào bàn | POST /v1/guest-access, mã ghép do quán cấp | 201, cookie phiên và tên bàn | 410 hết phiên, 429 thử quá nhiều lần |
| Xem thực đơn | GET /v1/menu | 200, món, đơn vị, giá VND, revision, còn bán | Menu cũ được kiểm tra lại lúc gọi |
| Gọi lượt | POST /v1/rounds, Idempotency-Key, lines gồm dish_id, revision, qty, note | 201 round_id và ticket_ids, replay trả kết quả cũ | 409 bàn đóng, giá đổi, hết món hoặc dùng lại khóa với nội dung khác; 422 số lượng sai |
| Xem món đã gọi | GET /v1/visit/rounds | 200, các lượt và trạng thái phiếu trong phiên | 401 quyền hết hạn |
| Chuyển trạng thái bếp | PATCH /v1/tickets/{id}, expected_status, next_status | 200 trạng thái hiện tại | 403 sai trạm hoặc chi nhánh, 409 cập nhật từ trạng thái cũ |
| Agent nhận và báo in | POST /v1/print/claims, POST /v1/print/jobs/{id}/events | 200 việc in hoặc 204 hết việc | 409 lease cũ, trạng thái mâu thuẫn |
| Xem báo giá | POST /v1/visits/{id}/quote, voucher và member tùy chọn | 200 tổng và lý do voucher hợp lệ | Báo giá có thời hạn, chưa sử dụng voucher |
| Thu tiền | POST /v1/visits/{id}/settle, Idempotency-Key, tổng đã duyệt, phương thức | 201 biên nhận, giảm giá và điểm | 409 voucher hết suất, tổng đổi hoặc đã chốt bằng yêu cầu khác |

## In bếp tại quán

Agent tại quán có danh sách trạm được phép truy cập, cấu hình ánh xạ queue_name tới hàng đợi cục bộ và nhật ký bền vững theo print_job.id. Phiếu gồm chi nhánh, trạm, bàn, lượt, mã phiếu, giờ địa phương, số lượng, đơn vị, tên và ghi chú tách dòng. Nội dung đầu vào được render như văn bản, bỏ ký tự điều khiển trước khi đưa vào driver.

| Điểm gián đoạn | Xử lý tiếp |
|---|---|
| Trước khi gửi driver | Worker đánh dấu leased rồi ghi nhận dispatching trước khi gọi driver. Khi lease ở leased hết hạn, đưa lại waiting. Tăng khoảng chờ theo lần thử, đưa dead sau giới hạn cấu hình và báo trưởng ca. |
| Sau khi bắt đầu gửi driver, chưa nhận mã spool | Khi hết lease ở dispatching, chuyển uncertain. Tra nhật ký cục bộ và hàng đợi theo mã phiếu. Nếu chưa xác định được kết quả, trưởng ca kiểm phiếu tại bếp trước khi cho in lại. |
| Driver đã trả mã spool | Ghi nhận accepted và spool_ref. Truy vấn IPP cho tới kết quả hoàn thành hoặc lỗi. Bật cảnh báo cho lỗi kẹt giấy, hết giấy hoặc mất heartbeat. |
| Cần bản sao | Trưởng ca chọn lý do, tạo job mới tăng copy_no, in rõ “IN LẠI”, lưu người yêu cầu vào audit. Phiếu bếp và số lượng món giữ nguyên. |

Khóa lease ngăn worker cũ ghi đè kết quả worker mới. Không thể bảo đảm giấy chỉ ra đúng một lần nếu máy mất điện ngay trước tín hiệu xác nhận. Dùng mã phiếu, màn hình bếp và bước đối chiếu tại quán để tránh chế biến hai lần.

## Vận hành và phân quyền

| Chủ thể | Quyền tại chi nhánh được cấp |
|---|---|
| Khách | Xem thực đơn, gửi lượt và đọc lịch sử phiên đã ghép |
| Phục vụ | Mở bàn, ghép thiết bị, xem tiến độ, báo đã phục vụ |
| Bếp | Xem phiếu của trạm được cấu hình, xác nhận chế biến |
| Thu ngân | Tính tiền, xem quyền lợi hội viên đã xác minh, xác nhận thu |
| Quản lý | Giá món, tình trạng bán, voucher, in lại, điều chỉnh điểm có lý do, doanh thu và đối soát |
| Agent in | Nhận payload và báo kết quả tại các trạm được cấp |

Xác thực nhân viên bằng IdP, MFA cho quản lý. Cấp tài khoản riêng cho agent với credential có thể thu hồi. Kiểm tra chi nhánh và phạm vi đối tượng phía máy chủ trước mỗi thao tác. Ghép thiết bị qua pairing_code có thời hạn, thu hồi sau một lần sử dụng. Quản lý phân trạm qua station_access cho nhân viên bếp và danh tính agent do quán cấp. Dùng cookie HttpOnly, Secure, SameSite, kiểm tra Origin/CSRF cho thao tác thay đổi, HTTPS và giới hạn tốc độ ghép bàn. Tách quyền migration và quyền chạy ứng dụng. Dùng mã thành viên nội bộ trong biên nhận, tránh ghi số điện thoại, mã ghép và token vào log.

Đề xuất chỉ tiêu thử tải cho một chi nhánh 40 bàn, 3 điện thoại/bàn và 2 trạm bếp. Đo p95 xác nhận gọi dưới 1 giây ở 10 lượt/giây trong 5 phút; p95 phiếu có trên màn hình bếp trong 5 giây khi mạng bình thường. Ghi nhận độ trễ từ commit đến claim và từ claim đến spool, độ dài hàng đợi theo trạm, số job uncertain/dead, lỗi checkout và tỷ lệ replay. Cảnh báo trưởng ca khi job cũ nhất chờ quá 30 giây hoặc agent mất heartbeat 60 giây. Các ngưỡng là mục tiêu cần hiệu chỉnh bằng tải và thiết bị thực tế.

Triển khai staging cùng loại PostgreSQL với production. CI áp migration lên CSDL trống và bản sao đã ẩn danh, test nghiệp vụ, cạnh tranh hai kết nối, browser E2E, sau đó thử mất mạng và hết giấy trên máy thật. Khi thay đổi bảng lớn, thêm cột tương thích trước, backfill theo lô, cập nhật ứng dụng rồi mới áp ràng buộc. Rollback ứng dụng về phiên bản đọc được cả hai cấu trúc. Sao lưu mã hóa, lưu WAL để khôi phục theo thời điểm, kiểm tra phục hồi sang cơ sở dữ liệu riêng mỗi tháng. Mục tiêu đề xuất RPO 5 phút, RTO 60 phút; nghiệm thu bằng số đo phục hồi.

Khi mất mạng tới dịch vụ trung tâm, khách giữ giỏ ở thiết bị và thấy yêu cầu chưa được xác nhận. Phục vụ dùng phiếu tay có số, bếp ghi số trên phiếu. Khi mạng về, trưởng ca đối chiếu theo lượt và chỉ nhập phần chưa ghi nhận. Chế độ chi nhánh tự vận hành hoàn toàn offline sẽ cần thiết kế đồng bộ và phân bổ voucher riêng.

## Đặt bàn, buffet và chăm sóc sau bữa

| Module | Giao diện đích | Hành vi nghiệp vụ |
|---|---|---|
| Tiếp đón | POST /v1/reservations, PATCH /v1/reservations/{id} | Khách gửi thông tin liên hệ, thời điểm đến và số khách; nhân viên kiểm sức chứa, xác nhận rồi xếp khách vào bàn. |
| Buffet | POST /v1/visits kèm plan_id, guests | Chốt phiên bản gói khi mở phiên. Khách thấy món đã gồm trong gói và giá món gọi thêm. Bếp vẫn nhận đủ số lượng; quầy tính một lần phí gói nhân số suất. |
| Phục vụ tại bàn | POST /v1/service-requests, PATCH /v1/service-requests/{id} | Một yêu cầu chờ cho mỗi loại hỗ trợ/lấy hóa đơn trên bàn. Khi nhân viên hoàn tất, khách thấy trạng thái mới. |
| Đổi điểm | POST /v1/members/me/rewards/{offer_id}/redeem kèm Idempotency-Key | Xác minh hội viên, kiểm số dư rồi cấp mã cá nhân và trừ điểm trong một giao dịch. Thu ngân chỉ áp mã khi hội viên trên biên nhận trùng chủ voucher. |
| Sau bữa | POST /v1/meal-reviews với token đánh giá | Một biên nhận nhận một đánh giá từ 1–5 sao và nhận xét. Quản lý đọc theo chi nhánh. |

Khi từ demo chuyển sang triển khai đích, đối soát riêng phí gói buffet, các món bao gồm giá 0, điểm đã cộng theo biên nhận và điểm đã dùng đổi quà. Giữ mã quà đã phát hành cùng thông tin chủ sở hữu, hạn dùng và lịch sử sử dụng. [Ánh xạ dữ liệu](du-lieu.md)
