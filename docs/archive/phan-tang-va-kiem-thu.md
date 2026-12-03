# Phân tầng và kiểm thử dự án Bếp Than *(Tài liệu lịch sử)*

> **Lưu ý:** Đây là tài liệu thiết kế chuyển đổi ban đầu. Bản đồ cấu trúc, ranh giới module/feature và cổng AST hiện hành chính thức được duy trì tại [cấu trúc dự án](../engineering/project-structure.md), [catalog tái sử dụng](../engineering/reuse-catalog.md) và [bộ lọc yêu cầu](../engineering/change-process.md).

## Cấu trúc ứng dụng

Backend tổ chức theo module nghiệp vụ của NestJS. Mỗi module công bố các service cần dùng cho module khác qua exports. AppModule ghép các module, DatabaseModule cung cấp kết nối và UnitOfWork dùng chung.

```text
apps/api/src/
├── main.ts
├── app.module.ts
├── printer.ts
├── common/
│   ├── filters/api-exception.filter.ts
│   ├── pipes/zod-validation.pipe.ts
│   ├── utils/
│   ├── validation/
│   └── tests/
├── infrastructure/
│   └── database/
│       ├── database.module.ts
│       ├── database.service.ts
│       ├── unit-of-work.service.ts
│       ├── schema.sql
│       └── tests/integration/
└── modules/
    ├── dining/
    ├── staff/
    ├── operations/
    ├── admin/
    ├── engagement/
    ├── printing/
    ├── roles/          # Bao gồm guards, decorators và kiểu actor request
    ├── shifts/
    ├── stations/
    ├── health/
    └── web/
```

Cấu trúc bên trong module được tạo theo trách nhiệm thực tế. Dining có controller, DTO, service, repository, types, utils và tests. Printing có thêm adapter CUPS và transport để tách thiết bị bên ngoài. Operations, roles, shifts và stations cung cấp nghiệp vụ được gọi qua service. Phạm vi màn hình hiện hành xem README.

```mermaid
flowchart LR
    HTTP[Yêu cầu HTTP] --> Guard[Guard]
    Guard --> Pipe[DTO và validation pipe]
    Pipe --> Controller[Controller]
    Controller --> Service[Service nghiệp vụ]
    Service --> Repository[Repository]
    Repository --> DB[DatabaseService]
    DB --> SQLite[(SQLite)]
    Service --> UOW[UnitOfWork]
    UOW --> DB
    Service --> Adapter[Adapter thiết bị]
```

## Trách nhiệm và ràng buộc

| Thành phần | Trách nhiệm |
|---|---|
| Controller | Khai báo route rõ ràng, đọc header/query/body qua DTO, gọi service và trả kết quả. |
| DTO và pipe | Kiểm tra cấu trúc, kiểu và giới hạn dữ liệu. Chuyển thông tin hợp lệ sang service, trả lỗi theo trường trong issues. |
| Service | Áp quy tắc buffet, gọi lại đơn, giá, voucher, điểm, trạng thái và quyền. Chọn phạm vi giao dịch của use case. |
| Repository | Viết SQL có tham số, đọc/ghi bảng và trả các kiểu dữ liệu đã định nghĩa. Các phương thức biểu đạt nghiệp vụ như previousOrder, createOrder hoặc closeEmptySession. |
| UnitOfWork | Mở transaction dùng chung giữa các repository trong một use case, dùng savepoint khi lồng, hoàn tác tạm tính bằng preview. |
| DatabaseService | Quản lý kết nối SQLite, schema khởi tạo, khóa ngoại, WAL và timeout. |
| Guard | Xác thực điều kiện truy cập trước khi thực thi route nội bộ. |
| Exception filter | Đổi lỗi nghiệp vụ, DTO, JSON và lỗi cơ sở dữ liệu thành phản hồi HTTP thống nhất. |
| Utils | Hàm có trách nhiệm hẹp như tạo ID, fingerprint tương thích và định dạng phiếu. Hàm đặc thù nằm trong module, hàm dùng chung nằm trong common. |
| Adapter | Kết nối tài nguyên ngoài ứng dụng, ví dụ gửi nội dung tới CUPS bằng lp. |
| Module | Đăng ký controller, service, repository và export service cần dùng bên ngoài. |

Controller chỉ phụ thuộc service và DTO. Service truy cập dữ liệu qua repository. SQL tập trung tại repository hoặc hạ tầng khởi tạo cơ sở dữ liệu. Một module gọi service được export của module khác khi cần phối hợp. Bộ kiểm thử kiến trúc phân tích AST TypeScript để phát hiện các phụ thuộc vi phạm quy tắc này.

Các repository được Nest tiêm vào service. Unit test thay repository bằng đối tượng giả có cùng các phương thức cần kiểm tra. Integration test dùng chính repository trên SQLite để kiểm tra câu lệnh, ràng buộc và trạng thái ghi thực tế.

## Giao dịch trong luồng quan trọng

Khi khách gọi món, DiningService mở transaction, kiểm tra phiên và lần gọi trước, xác nhận giá cùng tình trạng bán, ghi đơn và dòng món, sau đó tạo việc in. Mọi lỗi trong giao dịch đều hoàn tác phần đã ghi.

Khi thu ngân xem tạm tính, StaffService đặt checkout trong preview. Kết quả tiền được trả về sau khi toàn bộ thay đổi biên nhận, điểm, voucher và trạng thái bàn đã được hoàn tác. Khi xác nhận thu, service mở transaction, tính lại tiền và so với expected. Chênh lệch sẽ hủy giao dịch để thu ngân xem lại.

Worker in nhận một việc và đổi trạng thái sang sending trong giao dịch ngắn. Lệnh tới CUPS chạy sau khi giao dịch đã hoàn tất. Kết quả được ghi trong một giao dịch tiếp theo. Kết quả chưa rõ chuyển thành uncertain để nhân viên đối chiếu giấy.

Callback UnitOfWork phải chạy đồng bộ. Điều này giữ ranh giới transaction nhất quán với DatabaseSync của node:sqlite. Nếu đổi sang PostgreSQL bất đồng bộ, cần triển khai lại repository và UnitOfWork cùng kiểm thử cạnh tranh.

## Các nhóm kiểm thử

| Nhóm | Nội dung |
|---|---|
| Unit | Quy tắc service với repository giả, dữ liệu DTO, guard, định dạng và tiện ích. |
| Integration | SQLite thật, khóa ngoại, rollback, savepoint, snapshot biên nhận, đổi điểm và các kết nối cạnh tranh. Module tiếp đón có cả kiểm thử HTTP Nest trên cổng ngẫu nhiên. |
| Architecture | Phát hiện SQL hoặc DatabaseService trong service/controller, repository bị controller gọi trực tiếp và service dùng xuyên module chưa export. |
| E2E | Playwright thao tác giao diện và HTTP thật, đọc ảnh QR, gọi món, bếp, thu ngân, quản trị, DTO và phân quyền. |
| Docker | Build multi-stage chạy kiểm thử, khởi động image production và chạy E2E qua cổng container. |

```sh
npm run build
npm run test:unit
npm run test:integration
npm run test:architecture
npm run test:e2e
```

Lệnh npm test chạy toàn bộ kiểm thử Node đã biên dịch. Build dọn dist trước khi biên dịch để loại file cũ sau khi đổi đường dẫn module. GitHub Actions chạy từng nhóm kiểm thử Node, E2E trên Nest và E2E trên Docker. Các bài liên quan máy in giấy cần nghiệm thu với thiết bị của quán.

## Quy trình thêm một chức năng

1. Tìm mã/caller/test theo [bộ lọc yêu cầu](../engineering/change-process.md), ghi quyết định reuse/extend/extract/domain-local và đặt use case vào module nghiệp vụ liên quan.
2. Định nghĩa DTO và schema kiểm tra cho HTTP đầu vào.
3. Thêm phương thức repository nếu cần dữ liệu mới và quy tắc service cho use case.
4. Chọn transaction bao phủ đầy đủ những thay đổi phải thành công cùng nhau.
5. Khai báo route cụ thể trong controller và guard tương ứng.
6. Thêm unit test cho quy tắc mới, integration test cho truy vấn/giao dịch mới và E2E cho hành trình có thay đổi.
7. Chạy build cùng các nhóm kiểm thử có liên quan trước khi tạo image.

Schema SQLite đang tương thích với dữ liệu đã có trong volume. Thiết kế PostgreSQL nhiều chi nhánh tiếp tục nằm trong db/target.sql và tài liệu dữ liệu.
