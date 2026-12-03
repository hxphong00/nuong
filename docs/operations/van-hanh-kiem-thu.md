# Thu ngân, quản trị và kiểm thử vận hành

## Quy trình thu tiền có trong bản chạy cục bộ

1. Nhân viên đối chiếu bàn, các lượt gọi và số lượng món với khách. Một phiên bàn có thể có nhiều lượt gọi. Món ở lượt đã hủy được loại khỏi tiền món. Nhân viên cần kiểm tra món bếp đang làm trước khi thu tiền.
2. Khách có thể cung cấp mã thành viên và mã ưu đãi. Mã thành viên dùng cho dữ liệu thử, được tạo ở lần tính điểm đầu tiên. Mã chấp nhận từ 1 đến 32 ký tự ASCII gồm chữ, số, dấu gạch ngang và gạch dưới, được chuẩn hóa thành chữ hoa. Bỏ trống mã để thanh toán vãng lai.
3. Thu ngân xác nhận đã nhận đủ tiền mặt. Máy chủ tính lại tiền từ giá và số lượng đã lưu khi gọi món. Với voucher mẫu **NUONG50**, bàn có tiền món từ 300.000 đồng được giảm 50.000 đồng. Hạn mức của chiến dịch mẫu là 100 hóa đơn cho toàn bộ cơ sở dữ liệu. Mỗi hóa đơn dùng tối đa một mã.
4. Máy chủ lập phiếu thu, chụp lại từng dòng món, ghi điểm và đóng phiên trong cùng giao dịch. Cứ đủ 10.000 đồng thực thu được 1 điểm. Ví dụ hai suất bò 150.000 đồng thành tiền 300.000 đồng, dùng NUONG50 còn 250.000 đồng và tích 25 điểm.
5. Nếu phản hồi bị mất sau khi tiền đã được ghi nhận, thu ngân tra lại phiên vừa đóng hoặc gửi lại yêu cầu với cùng mã phiên. Máy chủ trả lại phiếu thu gốc. Thay đổi mã voucher hay mã hội viên trên yêu cầu gửi lại không tạo điều chỉnh.
6. Quản lý đối chiếu số phiếu và thực thu với tiền mặt. Báo cáo hiện tổng lũy kế của các phiếu đã thu, tổng giảm giá, điểm đã phát và 10 món có tổng số lượng cao nhất. Doanh số mỗi món là giá trước giảm trên phiếu thu. Báo cáo chưa phân bổ chiết khấu từ hóa đơn về từng món.

### Hợp đồng service NestJS và SQLite

| Service | Trách nhiệm và điều kiện |
| --- | --- |
| DatabaseService | Khởi tạo schema, khóa ngoại, WAL và giao dịch đồng bộ. Callback transaction phải hoàn thành trong cùng lượt event loop, savepoint hỗ trợ lồng. |
| OperationsService.checkout | Tính tiền, lưu biên nhận, cộng điểm và đóng bàn trong transaction của controller. Trả Receipt có số tiền nguyên VND và thời gian UTC. |
| OperationsService.memberBalance / report | Tính điểm khả dụng sau đổi quà và tổng hợp biên nhận đã chốt. |
| AdminService | Kiểm tra danh mục, hạn mức chiến dịch, tra cứu biên nhận và phát voucher cá nhân. |
| DiningService / EngagementService | QR theo phiên, đơn hàng, buffet, phiếu bếp, đặt chỗ, hỗ trợ và đánh giá sau bữa. |
| RolesService / ShiftsService / StationsService | Tài khoản và phân quyền theo vai trò, ca/quỹ/hoàn tiền và phân trạm bếp (xem [API vận hành](../architecture/api-van-hanh.md)). |

Máy chủ dùng thời điểm UTC cho `paid_at` và lưu số tiền nguyên theo đồng. Khóa duy nhất trên `receipts.session_id` đảm bảo tối đa một phiếu thu trên mỗi phiên. Lượt dùng mã nằm trên phiếu đã thu, số dư hội viên bằng tổng điểm trên các phiếu thu trừ tổng điểm đã đổi trong bảng point_redemptions. Từ chối thu tiền trên một phiên rỗng, chưa tồn tại hoặc đã đóng mà thiếu phiếu thu. Một bàn vật lý có thể tạo phiên mới cho nhóm khách kế tiếp.

## Thiết kế quản trị cho triển khai tại quán

Các màn hình và tiêu chí dưới đây là đặc tả mở rộng. Xem README và mã nguồn để xác định phần giao diện đã có.

| Vai trò | Màn hình và thao tác | Điều kiện chấp nhận |
| --- | --- | --- |
| Khách tại bàn | Danh mục theo nhóm, gói buffet đang dùng, số phần, ghi chú, gửi gọi, lịch sử lượt gọi và trạng thái; gọi phục vụ. | Chỉ xem và gọi trong phiên được cấp. Mạng chập chờn giữ giỏ hàng đến khi nhận xác nhận có mã lượt gọi. |
| Phục vụ | Sơ đồ bàn, mở phiên, số người lớn/trẻ em, chuyển/gộp bàn, món hết, thêm món hộ, bàn yêu cầu hỗ trợ. | Chuyển/gộp cần đối chiếu phiếu chưa thu, bảo toàn mã lượt gọi và tách quyền truy cập của khách cũ. |
| Bếp và bar | Hàng chờ theo trạm, giờ gọi, số bàn, số lượng và ghi chú; xác nhận làm/xong; lịch sử in và in lại. | Mỗi phiếu ghi mã lượt gọi và trạm. Bản in lại có dấu bản sao. Khi máy in mất mạng, bếp xem hàng chờ trên màn hình. |
| Thu ngân | Chi tiết phiên bàn, tạm tính, xác minh hội viên, kiểm tra ưu đãi, tiền khách đưa và tiền thừa, xác nhận thanh toán, tra cứu phiếu cũ. | Phân biệt tạm tính với phiếu thu. Khi số tiền thay đổi từ lúc tạm tính, yêu cầu thu ngân kiểm tra số mới trước xác nhận. |
| Trưởng ca | Duyệt hủy món đã làm, mở/đóng ca, đối chiếu quỹ, duyệt in lại và hoàn tiền, xem lỗi thiết bị. | Ghi người đề nghị, người duyệt, lý do, thời gian và giao dịch liên quan. Phiếu điều chỉnh liên kết phiếu gốc. |
| Quản lý | Danh mục, giá theo chi nhánh/khung giờ, buffet và món tính riêng, bàn và trạm in, phân quyền, chiến dịch ưu đãi, báo cáo. | Thay đổi thực đơn có hiệu lực theo lịch. Phiếu thu cũ giữ nguyên tên, giá và ưu đãi đã áp. |

### Các quy tắc cần chốt với chủ quán

- **Buffet**. Mỗi phiên lưu số suất của từng loại giá và phiên bản gói. Món nằm trong gói có giá tăng thêm bằng 0. Phụ thu món ngoài gói và nước uống cần hiển thị trước khi gửi yêu cầu. Kiểm thử giá trẻ em, đổi gói giữa bữa và thêm khách đến muộn.
- **Voucher**. Màn hình phát hành cần khoảng hiệu lực theo giờ Việt Nam, cửa hàng, đối tượng, đơn tối thiểu, kiểu tiền hoặc phần trăm, trần giảm, tổng lượt và giới hạn mỗi hội viên. Bản cục bộ chỉ xử lý giảm số tiền cố định, đơn tối thiểu, bật/tắt và tổng lượt. Quy tắc cộng dồn phải do quản lý lựa chọn trước khi phát hành.
- **Thành viên**. Trước khi liên kết hồ sơ thật, xác định cơ chế xác minh chủ tài khoản, đồng ý nhận tin, chính sách hết hạn, đổi điểm và hoàn điểm. Nhân viên điều chỉnh điểm phải có lý do, quyền duyệt và bút toán đối ứng.
- **Ca và tiền mặt**. Thu ngân nhập quỹ đầu, ghi thu/chi ngoài bán hàng và kiểm đếm cuối ca. Tiền dự kiến cuối ca bằng quỹ đầu cộng bán tiền mặt và thu khác, trừ hoàn và chi khác. Chênh lệch cần lý do và người duyệt.
- **Đối chiếu tài chính**. Xác định giá niêm yết, thuế, phí dịch vụ, chiết khấu và nhà cung cấp hóa đơn điện tử trước khi triển khai. Phiếu thu nội bộ trong bản cục bộ ghi nhận tiền mặt. Thanh toán chuyển khoản/thẻ cần mã giao dịch đối soát và xác nhận tin cậy từ nhà cung cấp.
- **Báo cáo vận hành**. Chọn ngày kinh doanh, chi nhánh và ca. Tách tiền món, giảm giá, thực thu, hoàn tiền và doanh thu sau hoàn. Chi tiết hóa đơn phải khớp tổng theo ca. Khi một ca qua 0 giờ, dùng ngày kinh doanh của ca.

## Kiểm thử tự động đã chạy

Chạy `npm run build && npm test` từ thư mục gốc. Bộ kiểm thử dùng tệp SQLite tạm riêng cho mỗi ca với khóa ngoại bật, tạo kết nối độc lập khi mô phỏng hai thu ngân.

| Nhóm | Bài kiểm thử và kết quả mong đợi |
| --- | --- |
| Tính tiền | Hai suất 150.000, NUONG50, thực thu 250.000, tích 25 điểm; đóng đúng phiên. |
| Khách vãng lai | Không mã hội viên, không điểm; loại lượt gọi đã hủy. |
| Điểm | Tích theo số tiền thực trả, làm tròn xuống từng hóa đơn, cộng dồn cho cùng một mã. |
| Điều kiện ưu đãi | Đơn thiếu 1 đồng, mã không tồn tại, mã tắt và sai kiểu dữ liệu đều bị từ chối. Không tạo phiếu thu hay hội viên khi lỗi. |
| Trạng thái bàn | Phiên rỗng, phiên đã đóng thiếu phiếu thu, mã phiên không tồn tại đều bị từ chối. |
| Gửi lại | Hai kết nối thanh toán cùng phiên đồng thời nhận cùng mã phiếu thu, điểm chỉ cộng một lần. |
| Tranh lượt voucher | Hai phiên tranh lượt cuối cùng, một phiên dùng được, một phiên vẫn mở. |
| Lỗi giữa giao dịch | Kích hoạt lỗi khi ghi dòng phiếu. Sau rollback, phiên vẫn mở và không còn phiếu/hội viên ghi dở. |
| Báo cáo | Chỉnh tên/giá trên dòng món nguồn sau thu tiền vẫn giữ đúng doanh thu và tên món đã bán trong báo cáo. |

## Kịch bản nghiệm thu tại quán trước ngày khai trương

| Bài diễn tập | Cách kiểm chứng | Người nghiệm thu |
| --- | --- | --- |
| Đi hai vòng gọi món | Hai điện thoại cùng bàn gọi món hai lần. Đối chiếu mã lượt, số phần và tổng tiền; quét lại sau khi bàn đã được giao cho nhóm khác. | Phục vụ, thu ngân |
| Đứt mạng khi gửi | Ngắt mạng ngay sau khi bấm gửi, kết nối lại và gửi lại. So mã lượt gọi, số phiếu bếp và số dòng hóa đơn. | Kỹ thuật, bếp |
| Máy in không phản hồi | Tắt nguồn trước khi gửi, thử lại sau khi mở máy. Diễn tập trường hợp máy đã in nhưng phản hồi mất và xử lý phiếu nghi trùng. | Bếp, trưởng ca |
| Kiểm tra bản in vật lý | In chữ có dấu, tên món dài, ghi chú dị ứng, nhiều dòng và bản sao. Đọc ở khoảng cách vị trí bếp và kiểm tra cắt giấy. | Bếp |
| Giờ cao điểm | Đo lượt gọi/phút từ số bàn, tỷ lệ lấp đầy và số vòng gọi. Chạy thử ở mức đỉnh dự kiến rồi tăng gấp đôi. Ghi p95 xác nhận đơn, thời gian chờ bếp và số lỗi. | Kỹ thuật, quản lý |
| Mất điện và phục hồi | Sao lưu rồi phục hồi vào máy riêng. Đối chiếu phiên đang mở, phiếu đã thu, điểm và phiếu bếp chờ xử lý. | Kỹ thuật |
| Kết ca | Chạy ca giả lập với phiếu giảm giá, phiếu vãng lai, hoàn và chênh lệch quỹ khi các nghiệp vụ tương ứng đã triển khai. | Thu ngân, chủ quán |

Cần ghi thiết bị, phiên bản phần mềm, người thực hiện, ngày chạy và bằng chứng đối chiếu cho từng lần nghiệm thu. Các bài diễn tập phần cứng và quy trình tại quán cần thực hiện ở điểm bán thực tế.

## Sử dụng mục Quản trị trong bản cục bộ

- **Danh mục món**. Chọn *Thêm món* hoặc *Chỉnh sửa*, nhập tên, nhóm, mô tả, giá một phần và trạng thái đang bán. Giá mới áp dụng từ lần gọi tiếp theo. Đơn đã gửi giữ giá và tên lúc gọi.
- **Chiến dịch voucher**. Đặt mã, số tiền giảm, giá trị đơn tối thiểu và tổng lượt. Có thể chỉnh các điều kiện hoặc tắt chiến dịch. Mã đã tạo giữ nguyên để đối chiếu phiếu cũ. Hệ thống hiển thị số lượt đã dùng và từ chối hạ hạn mức xuống thấp hơn số lượt này.
- **Đổi điểm**. Tra mã hội viên, kiểm tra số dư, rồi chọn *Đổi 20 điểm lấy voucher*. Chính sách mẫu trừ 20 điểm khi phát mã cá nhân giảm 10.000 đồng cho đơn từ 10.000 đồng. Voucher dùng một lần, cần điền đúng mã hội viên ở bước thu tiền. Tra lại hội viên để xem ngày đổi, mã voucher và phiếu thu đã sử dụng. Bấm gửi lại cùng mã yêu cầu trả về lần đổi đã có. Hai yêu cầu khác nhau xử lý lần lượt theo số dư còn lại. Chính sách mẫu chưa đặt ngày hết hạn.
- **Lịch sử phiếu thu**. Tra theo mã phiếu đầy đủ, mã bàn hoặc mã hội viên. Mỗi trang tối đa 25 phiếu mới nhất theo thứ tự ghi nhận. Chi tiết hiển thị tên món, số lượng, tiền món, giảm giá, thực thu, hội viên và điểm tại thời điểm thanh toán.

Chạy `npm run build && npm test` để kiểm tra thay đổi danh mục sau khi có đơn, thay điều kiện chiến dịch đã sử dụng, dữ liệu sai đầu vào và phân trang lịch sử trong lúc thêm hóa đơn mới.

Bảng `point_redemptions` ghi mã yêu cầu duy nhất, hội viên, voucher riêng duy nhất, số điểm trừ và thời điểm phát hành. Phiếu thu liên kết mã voucher để truy được trạng thái sử dụng. Tạm tính bằng voucher chưa chiếm lượt dùng. Các bài test đổi điểm kiểm tra gửi lại, hai quầy tranh số dư, đúng chủ sở hữu, rollback khi tạm tính và chỉ trừ lượt khi thu tiền thành công.

Nhật ký các đợt nghiệm thu trước (02/12–03/12/2026) được lưu tại [lịch sử nghiệm thu](../archive/lich-su-nghiem-thu.md). Phương án bảo vệ khi mở QR ra Internet xem [chống spam QR](chong-spam-qr.md).
