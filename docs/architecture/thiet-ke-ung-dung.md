# Thiết kế ứng dụng Bếp Than tại một cơ sở

## Vai trò và luồng màn hình

| Người dùng | Điểm vào | Việc hoàn thành |
|---|---|---|
| Khách đặt chỗ | Trang chủ | Gửi tên, số liên hệ, giờ đến và số khách. Lễ tân gọi xác nhận. |
| Khách tại quán | QR cố định tại bàn (`/#table=...`) hoặc QR riêng của phiên (`/#ban=...`) | Xem giá theo hình thức ăn, gọi thêm nhiều lượt (có cảnh báo gọi lại dưới 60 giây), theo dõi món chung của bàn, gọi hỗ trợ và yêu cầu tính tiền. |
| Lễ tân | Mục Lễ tân, Sơ đồ bàn | Xác nhận hoặc hủy đặt chỗ, tiếp nhận khách, chọn bàn, mở phiên gọi lẻ hoặc số suất buffet, giao mã cho khách và xử lý yêu cầu tại bàn. |
| Bếp và phục vụ | Mục Bếp, Trạm bếp | Xem số bàn, mã lượt, giờ, số phần và ghi chú. Bắt đầu làm, báo sẵn sàng, xác nhận đã phục vụ theo tổng đơn hoặc từng trạm. Kiểm tra phiếu giấy khi có sự cố. |
| Thu ngân | Sơ đồ bàn → Tính tiền, Ca và quỹ | Kiểm đơn, nhập mã hội viên và voucher, xem tiền cần thu, nhận tiền rồi xác nhận; mở/đóng ca và đối soát quỹ. Báo cáo lấy số liệu từ các phiếu đã chốt. |
| Quản lý | Quản trị, Nhân viên | Thêm/sửa món và voucher, mở/tắt bán, đổi điểm, tạo/khóa tài khoản nhân viên, duyệt hoàn tiền và xem lịch sử phiếu. Đơn đã gửi giữ đơn giá tại thời điểm khách xác nhận. |

Tài khoản nhân viên phân quyền theo vai trò (`waiter`, `kitchen`, `cashier`, `manager`) qua `RolesModule`; mã quản lý chung (`NUONG_STAFF_KEY`) dùng cho khởi tạo ban đầu và khôi phục truy cập. Chi tiết route mở rộng xem [api-van-hanh.md](api-van-hanh.md); kiến trúc đích nhiều chi nhánh xem [kien-truc.md](kien-truc.md).

## Quy tắc giao diện

- Điện thoại hiển thị một cột. Tên bàn nằm ở đầu màn hình, giỏ hiện số phần và tiền trước khi gửi. Ghi chú thuộc toàn bộ lượt gọi. Cùng một bàn có thể dùng nhiều điện thoại, mỗi điện thoại giữ giỏ riêng.
- Menu buffet gắn nhãn “Trong gói” cho món đã bao gồm. Khi mở bàn, hệ thống tính số suất một lần. Mọi lượt gọi tiếp theo đều áp chính sách đó. Bếp chỉ nhận các lượt gọi chế biến.
- Màn hình bếp và lịch sử khách cập nhật khoảng bốn giây khi đang mở. Trạng thái in và trạng thái chế biến được theo dõi độc lập. “Đã gọi món” xuất hiện sau khi máy chủ đã lưu đơn; “Đã phục vụ” do nhân viên xác nhận.
- Các biểu mẫu có nhãn tiếng Việt, giá bằng đồng, trạng thái hiện bằng chữ. Nhân viên có thể in từ trình duyệt trên trang phiếu. Khi kết nối CUPS, worker đảm nhiệm việc gửi phiếu tự động.
- Bản in dán bàn dùng URL chứa số bàn. Mã vào bàn đổi theo lượt khách; nhân viên đọc mã trong mục Mã QR. QR phiên cho phép vào thẳng thực đơn. Mỗi lượt khách mới có token độc lập.
- Khi bếp gửi máy in mà kết quả chưa rõ, trưởng ca kiểm tra mã phiếu trên giấy và hàng in trước khi in thủ công. Việc in lại bằng trình duyệt thuộc trách nhiệm của nhân viên đứng máy.

## Hợp đồng HTTP của bản chạy thử

JSON UTF-8, tiền VND là số nguyên. Khách tại bàn gửi token trong header `X-Table-Token`. Trình duyệt đặt token trong phần fragment của đường dẫn vào bàn. API nhân viên dùng `Authorization: Bearer <mã>`. Một lỗi nghiệp vụ trả trường `error` với thông báo tiếng Việt.

| Phương thức và đường dẫn | Dữ liệu / kết quả chính |
|---|---|
| POST /api/join | table, code → token phiên đang mở. Giới hạn 10 lần sai mỗi bàn mỗi phút. |
| GET /api/menu | Thông tin bàn, menu theo gói, lịch sử lượt gọi của phiên. |
| POST /api/order | items là ánh xạ mã món → số phần, prices là đơn giá khách vừa thấy, note và key. Kết quả chứa id của lượt đã ghi nhận. |
| GET /api/staff/dashboard | Sơ đồ bàn, menu, phiếu bếp và tổng hợp đã thu. |
| POST /api/staff/open | table, guests. Giá trị 0 mở bàn gọi lẻ, 1–30 mở số suất buffet tương ứng. |
| POST /api/staff/advance | id, status. Chuyển đúng một bước received → cooking → ready → served. |
| POST /api/staff/availability | id, available. Kiểm tra lại tình trạng bán khi nhận lượt gọi. |
| POST /api/staff/print-confirm | id. Nhân viên xác nhận đã kiểm tra giấy. |
| POST /api/staff/close-empty | session. Chỉ đóng phiên chưa phát sinh đơn. |
| POST /api/staff/quote | session, member, voucher. Mô phỏng chốt tiền trong savepoint và hoàn tác toàn bộ. |
| POST /api/staff/checkout | Các trường như quote và expected là số tiền nhân viên vừa xác nhận. Sai số tiền sẽ hoàn tác. Gửi lại cùng phiên đã thu trả phiếu cũ. |
| GET /api/staff/balance | member → số điểm hiện có. |
| /api/staff/admin/* | Danh mục, chiến dịch và tra cứu biên nhận. Các route và kiểm thử ở apps/api/src/modules/admin/controllers/admin.controller.ts và modules/admin/tests. |
| /api/engage/* | Đặt chỗ, xác nhận, hàng đợi hỗ trợ và xử lý yêu cầu. Các route ở apps/api/src/modules/engagement/controllers/engagement.controller.ts. |

Ví dụ khách gọi hai phần ba chỉ bò tại bàn gọi lẻ. Giá hợp lệ được lấy lại từ máy chủ rồi so với giá khách đã thấy.

```json
{"key":"dien-thoai-luot-0001","items":{"beef":2},"prices":{"beef":89000},"note":"Ít sốt"}
```

## Dữ liệu vận hành tại quán

| Nhóm bảng SQLite | Khóa và mục đích |
|---|---|
| dining_tables, sessions, join_attempts | Mã bàn cố định, token ngẫu nhiên cho mỗi phiên, chỉ mục duy nhất cho phiên đang mở, giới hạn thử mã ghép. |
| products, buffet_sessions | Giá hiện hành và tình trạng bán, số khách đã mở gói. Bản chạy thử định nghĩa một gói mẫu trong apps/api/src/modules/dining/services/dining.service.ts. |
| orders, order_items | Lượt và dòng món, tên và giá chụp tại thời điểm đặt. Cặp session_id và request_id duy nhất. Lượt tính suất buffet có dòng thu tiền và không tạo việc in. |
| jobs | Một việc in cho mỗi lượt bếp. Các trạng thái pending, sending, spooled, uncertain, confirmed phục vụ đối chiếu. |
| reservations, service_requests | Đặt chỗ theo giờ, số khách và trạng thái; mỗi phiên chỉ có một yêu cầu đang chờ cùng loại. |
| receipts, receipt_items | Một phiếu mỗi phiên, tiền món, chiết khấu, tổng, phương thức, số điểm, thời gian và các dòng giá cố định. |
| meal_reviews | Đánh giá một lần theo biên nhận, gồm số sao và góp ý cho quán. |
| point_redemptions | Lịch sử trừ điểm đổi voucher cá nhân, chủ sở hữu và khóa chống phát lặp. |
| members, vouchers | Mã hội viên, cấu hình mức giảm, ngưỡng và hạn mức chiến dịch. |
 
DDL SQLite được khởi tạo từ các module trong kho mã. DDL PostgreSQL ở db/target.sql mô tả mô hình đích nhiều chi nhánh. Chuyển dữ liệu từ SQLite sang PostgreSQL cần ánh xạ khóa, đối chiếu tiền và điểm trên từng biên nhận, diễn tập phục hồi rồi mới chuyển quán sang hệ thống mới.
