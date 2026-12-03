# Thiết kế cơ sở dữ liệu nhà hàng

## Cơ sở dữ liệu đang dùng

Ứng dụng NestJS trên Node.js 24 mở tệp SQLite qua DatabaseService. Mặc định tệp là .local/restaurant.sqlite3; DATABASE_PATH chọn vị trí khác. Docker gắn cùng một volume vào ứng dụng và worker in tùy chọn để cả hai thấy cùng hàng đợi. Node mở tệp theo schema của ứng dụng Python trước đây, bảo toàn mã bàn, phiên, đơn, việc in, đặt bàn, biên nhận, điểm và đánh giá cũ. Tham khảo [schema SQLite](../../apps/api/src/infrastructure/database/schema.sql) và [mã kết nối](../../apps/api/src/infrastructure/database/database.service.ts).

| Nhóm | Các bảng SQLite vận hành |
|---|---|
| Bàn và menu | dining_tables, products, sessions, join_attempts, buffet_sessions |
| Lượt gọi và in | orders, order_items, jobs |
| Trạm bếp nội bộ | kitchen_stations, product_stations, station_tickets, station_ticket_items; khởi tạo idempotent trong [StationsRepository](../../apps/api/src/modules/stations/repositories/stations.repository.ts) |
| Biên nhận và quyền lợi | receipts, receipt_items, vouchers, members, point_redemptions |
| Tiếp đón và hậu mãi | reservations, service_requests, meal_reviews |

Phiên dùng token theo lần mở bàn. Khóa duy nhất của reservations và orders bảo vệ khi thiết bị gửi lại. Trigger end_session_requests đóng yêu cầu trợ giúp còn chờ lúc phiên đóng. Thời điểm đến của khách được lưu dạng ISO với +07:00; biên nhận và đánh giá dùng UTC. Trả biên nhận cho khách bằng danh sách trường tường minh, gồm món và tiền, để dữ liệu mã hội viên và nội dung đánh giá riêng của quán chỉ xuất hiện ở màn hình có quyền.

## Phương án PostgreSQL cho nhiều chi nhánh

DDL tạo 25 bảng trong schema grill và chạy trong một giao dịch. Để đánh giá trên PostgreSQL test trống, chạy `psql -v ON_ERROR_STOP=1 -d nuong_test -f db/target.sql` từ gốc dự án. Khi chuyển từ SQLite cần ánh xạ ID, kiểu thời gian, trạng thái, mã hội viên và số dư đầu kỳ, sau đó đối soát trước khi đổi kết nối. [DDL PostgreSQL](../../db/target.sql)

## Sơ đồ quan hệ nghiệp vụ

```mermaid
erDiagram
    BRANCH ||--o{ DINING_TABLE : co
    BRANCH ||--o{ STAFF_ACCESS : phan_quyen
    DINING_TABLE ||--o{ VISIT : phuc_vu
    VISIT ||--o{ PAIRING_CODE : cap_ma
    VISIT ||--o{ GUEST_ACCESS : cap_quyen
    VISIT ||--o{ ORDER_ROUND : nhan
    ORDER_ROUND ||--|{ TICKET : chia_tram
    STATION ||--o{ TICKET : xu_ly
    STATION ||--o{ DISH : chuan_bi
    STATION ||--o{ STATION_ACCESS : phan_cong
    TICKET ||--|{ TICKET_LINE : gom
    DISH ||--o{ TICKET_LINE : chot_gia
    TICKET ||--|{ PRINT_JOB : xuat_phieu
    VISIT ||--o| RECEIPT : thanh_toan
    VOUCHER o|--o{ RECEIPT : ap_dung
    MEMBER o|--o{ RECEIPT : tich_diem
    MEMBER ||--o{ POINT_ENTRY : lich_su
    RECEIPT o|--o{ POINT_ENTRY : nguon
    BRANCH ||--o{ BUFFET_PLAN : ban_goi
    BUFFET_PLAN ||--o{ BUFFET_DISH : gom
    DISH ||--o{ BUFFET_DISH : thuoc
    VISIT ||--o| VISIT_BUFFET : su_dung
    BUFFET_PLAN ||--o{ VISIT_BUFFET : chot_phien_ban
    BRANCH ||--o{ RESERVATION : tiep_nhan
    VISIT o|--o| RESERVATION : xep_khach
    VISIT ||--o{ SERVICE_REQUEST : goi_phuc_vu
    REWARD_OFFER o|--o{ VOUCHER : phat_hanh
    MEMBER o|--o{ VOUCHER : so_huu
    VOUCHER o|--o| POINT_ENTRY : doi_diem
    RECEIPT ||--o| MEAL_REVIEW : danh_gia
    BRANCH ||--o{ AUDIT_EVENT : nhat_ky
```

## Từ điển bảng

Khóa chính số dùng bigint identity. Các cột thời điểm dùng timestamptz. Chi nhánh giữ múi giờ kinh doanh để tính ngày báo cáo. Giá tính bằng đồng Việt Nam nguyên, không dùng số dấu phẩy động. FK mặc định chặn xóa bản ghi còn tham chiếu. Đánh dấu ngừng bán, ngừng dùng hoặc xây chính sách lưu trữ trước khi thanh lý dữ liệu.

| Bảng | Dữ liệu và vòng đời | Khóa và ràng buộc cần lưu ý |
|---|---|---|
| branch | Mã, tên, timezone của cơ sở. Tất cả nghiệp vụ tại bàn thuộc một chi nhánh. | code duy nhất toàn hệ thống |
| staff_access | Mỗi dòng cấp một vai trò cho một subject do IdP quản lý. | PK gồm branch_id, subject, role |
| dining_table | Tên hiện trên phiếu, trạng thái hoạt động, SHA-256 của mã QR ngẫu nhiên. Đổi QR bằng cách thay digest. | label duy nhất theo cơ sở, qr_digest duy nhất toàn hệ thống |
| visit | Một lần sử dụng bàn, giờ mở, giờ kết thúc và trạng thái open/checkout/closed. | FK kép chặn ghép bàn sai chi nhánh. Tối đa một phiên chưa kết thúc trên bàn. |
| pairing_code | Digest của bí mật ngẫu nhiên trong mã ghép một lần, hạn dùng và thời điểm tiêu thụ. | UPDATE có điều kiện chưa dùng và chưa hết hạn, cấp guest_access cùng giao dịch |
| guest_access | Digest token truy cập riêng cho mỗi điện thoại, visit_id, hạn dùng và thời điểm hủy. | Tra theo token hoặc phiên; mọi lệnh ghi còn kiểm tra phiên open |
| member | Mã hội viên nội bộ và subject đã được xác minh bởi hệ thống danh tính. | subject duy nhất, có thể dùng hội viên ở nhiều chi nhánh |
| station | Mã trạm và tên hàng đợi trên agent. | code duy nhất theo cơ sở |
| station_access | Phạm vi trạm của nhân viên bếp hoặc agent. | Khóa ghép gồm chi nhánh, trạm, loại và subject; với nhân viên còn yêu cầu staff_access tương ứng |
| dish | SKU, tên, nhóm, đơn vị, giá, còn bán, trạm chuẩn bị và revision. | SKU duy nhất theo cơ sở. Module catalog tăng revision khi chỉnh thông tin bán. |
| buffet_plan | Phiên bản gói theo cơ sở, tên và giá mỗi khách, trạng thái còn bán. | UNIQUE(branch_id,code,version); sau khi bán, tạo version mới khi thay giá hoặc đổi tập món. |
| buffet_dish | Tập món được gọi giá 0 theo một phiên bản gói. | PK(plan_id,dish_id), hai FK kép kiểm tra cùng chi nhánh |
| visit_buffet | Số suất, tên và giá gói tại lúc mở bàn. | Một dòng mỗi visit, liên kết phiên bản gói dùng suốt bữa |
| reservation | Yêu cầu đặt bàn, tên và điện thoại liên hệ, giờ đến, số khách, trạng thái, phiên được xếp nếu có. | Khóa replay theo chi nhánh, hàng đợi theo giờ đến, một phiên chỉ ghép tối đa một booking |
| service_request | Yêu cầu hỗ trợ hoặc lấy hóa đơn, giờ yêu cầu và giờ đóng. | Một yêu cầu pending mỗi loại cho một phiên |
| order_round | Lượt gọi của một phiên, khóa chống gửi lặp và SHA-256 của phần nội dung chuẩn hóa. | UNIQUE(visit_id,client_key). Cùng khóa khác hash trả 409. |
| ticket | Một phiếu chế biến của lượt tại một trạm. | UNIQUE(order_id,station_id). Worklist lọc trạm và trạng thái đang xử lý. |
| ticket_line | Mỗi dòng lưu dish_id cùng bản chụp tên, đơn vị, giá, số lượng và ghi chú. | Qty 1–999, ghi chú tối đa 250 ký tự. Trạm được xác định khi ghi nhận lượt. |
| print_job | Payload in bất biến, số bản, trạng thái giao driver, lần thử, lease, mã spool và lỗi gần nhất. | UNIQUE(ticket_id,copy_no). Bản gốc số 0; các bản sau cần lý do và người yêu cầu. |
| reward_offer | Quà đổi theo chi nhánh, chi phí điểm, mức giảm, tiền ăn tối thiểu, số ngày hiệu lực. | ID phần thưởng được đưa vào voucher cá nhân khi phát hành |
| voucher | Mã giảm tiền cố định của chi nhánh, mức tối thiểu, thời gian hiệu lực và hạn mức lượt dùng. Voucher cá nhân có owner_member_id và offer_id. | Mã viết hoa duy nhất trong cơ sở, ends_at lớn hơn starts_at, voucher cá nhân chỉ dùng một lần |
| receipt | Biên nhận nguyên bữa đã thu, phương thức, nhân viên, hội viên tùy chọn, mã voucher và tiền giảm thực tế. | UNIQUE(visit_id). total_vnd được tính từ subtotal_vnd trừ discount_vnd. |
| meal_review | Điểm 1–5 và nhận xét sau bữa, thời điểm gửi. | PK receipt_id giới hạn một đánh giá trên mỗi biên nhận, nhận xét tối đa 1.000 ký tự |
| point_entry | Sổ điểm cộng, đổi quà hoặc điều chỉnh. Ghi chính sách áp dụng, nguồn, nhân viên/hệ thống và lý do. | Một dòng earn mỗi biên nhận, source_key duy nhất. FK kép ràng buộc đúng hội viên của biên nhận và voucher phát hành. Mỗi voucher cá nhân chỉ có một bút toán đổi. |
| audit_event | Ai, lúc nào, ở cơ sở nào, hành động trên đối tượng nào, correlation_id và chi tiết tối thiểu. | Chỉ mục theo đối tượng và thời gian; object_type/object_id tham chiếu logic để lưu được sự kiện sau khi đối tượng hết vòng đời. |

## Ranh giới giao dịch

**Mở bàn.** Khóa hàng dining_table, kiểm tra enabled rồi tạo visit. Chỉ mục duy nhất có điều kiện bảo vệ cả khi có hai yêu cầu mở cùng bàn trùng thời điểm. Khi đổi ca, nhân viên đọc lại phiên đang hoạt động. [PostgreSQL Partial Indexes](https://www.postgresql.org/docs/current/indexes-partial.html)

**Đặt và phục vụ.** Mỗi yêu cầu đặt bàn có khóa replay. Xác nhận sức chứa do nhân viên thực hiện, tạo reservation trạng thái pending chưa giữ một bàn cụ thể. Chuyển pending → confirmed → completed hoặc hủy từ pending/confirmed bằng UPDATE có điều kiện trạng thái cũ. Lúc khách đến, có thể liên kết visit_id cùng chi nhánh. Điện thoại và tên chỉ hiện cho người nhận đặt bàn, mã hóa ổ lưu trữ, hạn chế xuất danh sách; cơ sở xác định thời gian lưu trước khi vận hành. Với trợ giúp hoặc yêu cầu thanh toán, khóa visit, kiểm tra còn mở và chèn service_request; khi có yêu cầu pending cùng loại thì trả lại yêu cầu hiện tại. Đóng bàn đồng thời đóng các yêu cầu còn chờ.

**Mở buffet.** Phục vụ chọn số suất và phiên bản gói còn bán tại cơ sở, ghi visit_buffet cùng giao dịch mở bàn. Khóa và chụp giá gói. Gói đã bán và tập buffet_dish của phiên bản đó phải bất biến, quyền sửa menu qua lệnh tạo phiên bản mới. Khi có visit_buffet, service lấy giá dòng món bằng 0 cho món trong buffet_dish, còn lại lấy giá dish. Gói thu một lần ở visit_buffet, món vẫn xuất bếp cả khi giá 0. Hai khách × 299.000đ + một nước ngoài gói 25.000đ = 623.000đ trước ưu đãi.

**Gửi lượt.** Khóa visit FOR UPDATE; tra khóa replay trước khi xét trạng thái. Tính hash trên mảng dòng chuẩn hóa đã kiểm kiểu, gồm số lượng, ghi chú, revision và món. Khóa chia sẻ các dòng dish theo id tăng dần để tránh thay giá giữa lúc kiểm và chụp. Kiểm món cùng chi nhánh, còn bán, revision khớp, số dòng hợp lệ. Trong cùng transaction chèn order_round, ticket theo station_id đã đọc, ticket_line, print_job cho bản gốc và audit_event. Chỉ service gọi món được phép ghi các bảng này. FK bảo vệ liên kết, còn điều kiện ít nhất một dòng mỗi lượt/phiếu do service kiểm tra trước commit.

**Nhận một việc in.** Ví dụ SQL dưới đây chạy trên kết nối đã đặt search_path=grill,public; tham số $1 là subject lấy từ chứng thư agent, $2 là chi nhánh đã xác thực. Commit rồi mới liên lạc agent. Mọi báo cáo trạng thái từ worker phải khớp id, lease_token và thời hạn. Sau accepted hoặc trạng thái kết thúc, xóa cả lease_token và lease_until.

```sql
WITH picked AS (
    SELECT j.id
    FROM print_job j
    JOIN ticket t ON t.id = j.ticket_id
    JOIN station_access a ON a.station_id = t.station_id
    WHERE j.state = 'waiting' AND j.next_attempt <= now()
      AND a.principal_type = 'print_agent' AND a.subject = $1
      AND a.branch_id = $2
    ORDER BY j.next_attempt, j.id
    FOR UPDATE OF j SKIP LOCKED
    LIMIT 1
)
UPDATE print_job j
SET state = 'leased', attempts = attempts + 1,
    lease_token = gen_random_uuid(), lease_until = now() + interval '45 seconds'
FROM picked
WHERE j.id = picked.id
RETURNING j.*;
```

**Tính tiền và điểm.** Khóa theo thứ tự visit → voucher → member trong toàn bộ luồng chốt. Trả kết quả đã ghi với cùng checkout_key, hash và phiên. Từ snapshot dòng món tính subtotal = tổng(qty × unit_price_vnd) + guests × price_per_guest_vnd nếu có buffet, so với tiền khách đã duyệt. Nếu có voucher thì kiểm tra chi nhánh, enabled, starts_at ≤ thời điểm chốt < ends_at, ngưỡng tiền và số receipt dùng voucher < max_uses. Tính discount = min(discount_vnd, subtotal), chỉ sử dụng voucher khi giảm được tiền. Ví dụ bữa 410.000đ, voucher 50.000đ, chính sách 1 điểm/10.000đ tính trên thực thu: thu 360.000đ, ghi +36 điểm. Quy tắc làm tròn xuống, hệ số và rule_version phải cấu hình rõ theo chính sách quán. Khi số điểm bằng 0, bỏ qua dòng earn. Chèn receipt, point_entry, audit_event; đóng visit và thu hồi guest_access trong cùng giao dịch. Câu truy vấn kiểm tra quota phải chạy sau khi đã giữ khóa voucher ở mức READ COMMITTED. Mọi nghiệp vụ cập nhật hạn mức hoặc ghi biên nhận phải theo cùng quy ước.

**Đổi điểm lấy voucher.** Xác minh hội viên và source_key, khóa reward_offer rồi khóa member. Sau khi có khóa, đọc lại bút toán với cùng source_key trước khi tính SUM(delta). Kiểm tra đủ điểm và quà còn hiệu lực; tạo mã voucher ngẫu nhiên duy nhất, chụp mức giảm, thời gian, owner_member_id và max_uses = 1. Ghi point_entry(kind=redeem,delta=-points_cost,issued_voucher_id) trong cùng transaction. Sai điều kiện thì rollback cả hai. Khi thu ngân áp mã, kiểm tra người sở hữu, thời hạn, ngưỡng mua và quota dưới khóa voucher; trigger kiểm tra lại chủ sở hữu khi chèn biên nhận. Khi đổi thất bại do lỗi mạng, replay trả mã đã cấp. Trong phiên bản này voucher hết hạn không hoàn điểm tự động.

**Đánh giá sau bữa.** Cấp token ký có phạm vi review, receipt_id và hạn dùng sau khi thu tiền. App xác minh chữ ký và hạn dùng, ghi meal_review theo receipt_id. Nếu đã gửi, trả kết quả hiện tại. Khách không cần dùng lại token truy cập phiên đã đóng. Quản lý đọc đánh giá bằng cách nối với receipt theo branch_id.

**Điều chỉnh điểm.** Khóa member, đọc SUM(delta) và chặn số dư âm trước khi ghi bút toán điều chỉnh. Dùng source_key để retry; so khớp nội dung khi khóa đã tồn tại. Quyền DB của tài khoản runtime chỉ cho INSERT, SELECT vào receipt, point_entry và audit_event. Cấp riêng quyền cần cho bảng còn lại và sequence, không cấp quyền sở hữu schema cho runtime.

## Báo cáo và đối soát

- Doanh thu theo ngày chi nhánh lấy SUM(total_vnd) và COUNT(*) từ receipt theo paid_at. Chuyển ranh giới ngày địa phương sang hai mốc thời gian UTC trước khi lọc để dùng chỉ mục (branch_id, paid_at).
- Số lượt dùng voucher đếm receipt theo voucher_id. Tiền ưu đãi đã cấp lấy SUM(discount_vnd), không tính lại theo chương trình hiện tại.
- Điểm thành viên tính SUM(delta); điều chỉnh và điểm thưởng đều truy nguyên được theo receipt_id hoặc source_key. Phiếu bếp tra theo mã lượt và trạm. Khối lượng bếp đếm ticket, không đếm các bản in lại.
- Khi ký sổ ca, đối chiếu biên nhận với tiền mặt/terminal, tổng chi tiết món cộng phí gói với subtotal_vnd, số phiếu bếp với số print_job bản gốc; điều tra chênh lệch theo correlation_id.

## Phạm vi phát triển tiếp

Mô hình đích chốt toàn bộ bàn một lần, một voucher tiền cố định mỗi biên nhận, có ưu đãi đổi điểm theo chủ sở hữu. Chia hóa đơn, hoàn tiền, cổng thanh toán trực tuyến, hóa đơn điện tử và nhóm giá suất trẻ em cần thiết kế thêm. Hoàn tiền cần chứng từ đảo và bút toán điểm bù để giữ lịch sử thu ban đầu.

### Ánh xạ từ bản chạy thử

| Nghiệp vụ | Dữ liệu SQLite và quy tắc demo | Mô hình PostgreSQL đích |
|---|---|---|
| Bàn, lượt, in | sessions lưu token theo phiên, orders và jobs theo lượt | visit, guest_access theo điện thoại; một ticket/print_job theo trạm |
| Buffet | buffet_sessions giữ số suất, giá và tập món do ứng dụng cấu hình. Phí gói ghi dưới dạng một dòng món đã phục vụ. | buffet_plan, buffet_dish và visit_buffet lưu giá và quyền lợi theo phiên bản. Khi chuyển dữ liệu, loại dòng phí gói khỏi tiền món sau khi đã ghi visit_buffet để tránh tính hai lần. |
| Đặt bàn và hỗ trợ | reservations, service_requests theo một nhà hàng | reservation có branch_id và liên kết phiên tùy chọn; service_request dùng FK visit_id |
| Thu ngân và hội viên | receipts, receipt_items giữ số liệu đã thu bằng tiền mặt, điểm thưởng lưu theo biên nhận | receipt giữ số tổng, ticket_line và visit_buffet giữ chi tiết bất biến; đổi điểm và cộng điểm vào point_entry |
| Đánh giá và quà cá nhân | meal_reviews theo biên nhận, xác thực bằng token phiên vừa đóng; point_redemptions gắn mã voucher, chủ sở hữu, chi phí điểm và khóa yêu cầu. Quà có mức đổi do ứng dụng cấu hình. | meal_review theo biên nhận, reward_offer và voucher theo chủ sở hữu, debit có issued_voucher_id |

Đã áp đủ 25 bảng lên PostgreSQL nhúng PGlite. Dữ liệu kiểm thử đi qua mở bàn, phiếu bếp, phí gói hai suất, đặt bàn, yêu cầu hỗ trợ, đổi điểm, dùng voucher cá nhân, chốt tiền và gửi đánh giá. Đã kiểm tra tám vi phạm bị từ chối: bàn sai chi nhánh, bản in gốc trùng, bản sao thiếu lý do, cộng điểm hai lần, hai phiên mở cùng bàn, dùng voucher của hội viên khác, gửi hai đánh giá cho một bữa và điểm đánh giá ngoài 1–5. Kiểm thử hai kết nối, backup/restore và quyền production cần thực hiện trên PostgreSQL server.
