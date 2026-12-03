# Phương án chống gọi phá qua QR công khai

Đây là đề xuất cho giai đoạn mở truy cập bằng Internet. Bản chạy LAN hiện tại chưa bật cơ chế duyệt thiết bị hoặc hạn mức mới trong tài liệu này.

## Phân biệt gọi nhầm và gọi phá

Xác nhận gọi lại trong vòng 60 giây giúp khách tránh gửi thêm món do bấm nhầm hoặc không biết người cùng bàn vừa gọi. Máy chủ kiểm tra món theo phiên bàn, không phụ thuộc lịch sử của một trình duyệt. Cùng mã yêu cầu gửi lại sau mất mạng vẫn trả về đơn cũ.

Người cố ý có thể tự xác nhận hoặc gọi món khác. Vì vậy xác nhận dưới một phút không thay thế cơ chế kiểm soát đơn phá. Đây là dạng lạm dụng luồng nghiệp vụ được [OWASP API6](https://api-security.owasp.org/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows/) mô tả.

## Phương án đề nghị: xem tự do, duyệt thiết bị mới

1. QR dán cố định chỉ định danh bàn và mở thực đơn, không chứa quyền gửi món lâu dài. Không đưa token phiên ăn vào QR cố định.
2. Khi mở thực đơn, máy chủ cấp phiên thiết bị ngẫu nhiên, gắn với bàn và lượt ăn hiện tại. Khách không tạo tài khoản hoặc đăng nhập.
3. Lần gọi đầu từ **mỗi thiết bị mới** đi vào hàng chờ xác nhận của nhân viên. Chưa in phiếu bếp, chưa đưa món vào chế biến hoặc tính vào số tiền phải thu.
4. Nhân viên nhìn bàn thực tế, đối chiếu món và bấm chấp nhận. Thiết bị được phép gọi thêm trong lượt ăn đó. Thiết bị mới khác vẫn cần xác nhận riêng; không phê duyệt toàn bàn chỉ vì một thiết bị đã được duyệt.
5. Sau thanh toán, đóng bàn hoặc khóa thiết bị, mọi quyền gọi của lượt ăn đó hết hiệu lực. QR bàn vẫn dùng lại, thiết bị phải được xác nhận cho lượt ăn mới.

Phương án giữ trải nghiệm không đăng nhập và không bắt khách nhập PIN. Đổi lại nhân viên cần xác nhận một lần cho mỗi thiết bị gọi món. Nếu muốn hoàn toàn tự động mà QR cố định có thể xem qua Internet, không có cách chắc chắn phân biệt khách ở bàn với người ở xa chỉ từ QR đã bị sao chép.

## Các lớp giới hạn đi kèm

Các con số sau là mức thử ban đầu, cần điều chỉnh theo số bàn và giờ cao điểm trước khi áp dụng:

| Phạm vi | Mức khởi đầu đề nghị | Khi vượt |
|---|---|---|
| Thiết bị đã duyệt | Một lần gọi mỗi 10 giây | Trả 429 và thời gian được thử lại; giữ giỏ |
| Cả bàn | Tối đa 10 lần gọi trong một phút | Tạm ngừng gửi, cho nhân viên xem và mở lại |
| Yêu cầu duyệt mới | Tối đa 3 thiết bị chờ trên một bàn, tự hết hạn sau 3 phút | Gộp thông báo theo bàn; không tạo phiếu in |
| Giỏ món | Hạn mức số phần theo số khách và loại món | Yêu cầu nhân viên duyệt giỏ lớn |
| IP nguồn | Hạn mức rộng hơn, áp vào quét bàn, gọi món và yêu cầu phục vụ | Chặn đợt bắn API, không khóa cả quán vì nhiều khách dùng chung Wi-Fi |

Giới hạn và kiểm tra phải thực hiện trên máy chủ, áp dụng cả API trực tiếp. Khi chạy nhiều process/máy chủ, bộ đếm cần dùng kho chung hoặc giao dịch cơ sở dữ liệu; bộ đếm trong RAM từng process không đủ.

Các yêu cầu gửi lại cùng mã sau mất mạng không trừ hạn mức lần nữa. Không tự động gửi lại giỏ chưa biết đã thành công với mã mới. Cảnh báo món gần đây và giới hạn tần suất phải nằm trong cùng giao dịch với thao tác tạo đơn để tránh hai thiết bị vượt qua đồng thời.

## Công cụ cho nhân viên

- Xem các thiết bị đang gọi ở bàn, thời gian hoạt động và đơn gần nhất.
- Khóa riêng thiết bị, tạm khóa gọi món của bàn, thu hồi phiên ăn và ghi lý do.
- Phân biệt rõ đơn chờ duyệt, đơn bếp đã nhận và yêu cầu bị từ chối.
- Ghi nhật ký thay đổi quyền, người duyệt/hủy, mã yêu cầu và số lần bị giới hạn để đối chiếu.
- Không đổ chuông hoặc in phiếu cho từng lần quét QR; gộp cảnh báo và giới hạn số bản ghi chờ.

## Khi đưa ra Internet

Dùng tên miền HTTPS và cấu hình `NUONG_PUBLIC_URL` theo tên miền. Giữ giao diện nhân viên và các API quản trị được bảo vệ; nếu đặt reverse proxy, chỉ tin IP chuyển tiếp từ proxy đã cấu hình. Không dựa vào giá trị IP do client tự khai báo.

Có thể thêm Turnstile khi tạo yêu cầu duyệt thiết bị hoặc khi có dấu hiệu tự động hóa, thay vì bắt mọi lần thêm món phải làm thử thách. Token thử thách phải được kiểm tra ở máy chủ bằng Siteverify theo [tài liệu Cloudflare](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/). Thử thách chống bot không chứng minh khách đang ngồi tại quán và không thay thế quyền gọi theo thiết bị/lượt ăn.

GPS và dấu vân tay trình duyệt không dùng làm bằng chứng quyết định khách có ở bàn: có thể bị giả mạo hoặc gây nhầm cho khách hợp lệ. Nếu cần xác minh tự động tại chỗ, có thể cân nhắc mã thay đổi tại bàn; QR in cố định vẫn chỉ mở thực đơn.

## Tiêu chí kiểm thử trước bật chế độ Internet

- Sao chép QR rồi gọi từ thiết bị chưa duyệt: chỉ vào hàng chờ; không tạo phiếu bếp và không thu tiền.
- Nhân viên duyệt điện thoại A không làm điện thoại B được tự động gửi.
- Gửi lại cùng mã yêu cầu, đổi IP hoặc dùng API trực tiếp không vượt hạn mức theo thiết bị/bàn.
- Gọi đồng thời từ nhiều thiết bị vẫn giữ đúng hạn mức và không nhân đôi đơn.
- Đóng bàn, thanh toán hoặc khóa thiết bị làm quyền cũ hết hiệu lực ngay.
- Một nhóm khách dùng chung IP không bị chặn nhầm ở mức hoạt động bình thường.
- Mất mạng lúc nhân viên duyệt hoặc khách gửi không in lặp và không làm mất giỏ.
