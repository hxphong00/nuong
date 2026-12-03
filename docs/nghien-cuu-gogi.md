# Khảo sát trải nghiệm GoGi House và Golden Gate cho dự án quán nướng

Ngày đối chiếu nguồn công khai: 01/12/2026. Đối tượng sử dụng tài liệu gồm chủ quán, người thiết kế sản phẩm, đội phát triển và người nghiệm thu. Khảo sát dựa trên website, báo cáo của doanh nghiệp và lịch sử phát hành do nhà phát triển đăng. Chưa có quan sát tại bàn, tài khoản thành viên để thử giao dịch, hoặc quyền truy cập hệ thống của chuỗi.

GoGi công bố thực đơn và điểm đặt bàn của từng nhà hàng. Ở cấp tập đoàn, Golden Gate mô tả gọi món bằng QR, máy tính bảng và chuyển đơn tới màn hình bếp theo thời gian thực. Yêu cầu của chủ quán bổ sung hai kết quả cần kiểm tra trực tiếp khi nghiệm thu: khách nhìn thấy món vừa gọi và bếp nhận được phiếu giấy. Các nguồn công khai chưa cho biết từng chi nhánh GoGi dùng loại máy in nào, nội dung từng phiếu hay thời điểm ứng dụng thông báo cho khách. [GoGi House](https://gogi.com.vn/dat-ban) · [Báo cáo thường niên 2025, trang PDF 16](https://ggg.com.vn/wp-content/uploads/2026/04/Bao-cao-thuong-nien-2025-Updated_signed.pdf#page=16)

## Ma trận tính năng và phạm vi bằng chứng

Cột cuối là phương án phát triển cho quán. Mốc A phục vụ một ca ăn tại chỗ, B phát triển quản lý và chăm sóc khách, C mở rộng khi quán kinh doanh thêm dịch vụ. Các mốc là ưu tiên thiết kế, tình trạng thực thi cần đối chiếu với README và mã nguồn.

| Điểm chạm | Quan sát và nguồn | Thiết kế đích cho quán |
|---|---|---|
| Tìm nhà hàng, đặt chỗ | GoGi hiển thị địa chỉ, số điện thoại, giờ hoạt động và nút đặt bàn theo cơ sở. [GoGi](https://gogi.com.vn/dat-ban) | B · Chọn cơ sở, ngày, giờ và số người. Lễ tân xác nhận, tiếp nhận khách, gán bàn và mở phiên ăn. |
| Chọn hình thức ăn | GoGi mô tả combo, nhiều nhóm món và buffet. Trang buffet nêu giá theo người, lưu ý thuế và khả năng giá khác giữa các nhà hàng. [Thực đơn](https://gogi.com.vn/buffet) · [Giới thiệu của GoGi](https://gogi.com.vn/tin-tuc-chi-tiet?id=728) | A · Hiển thị giá theo phần hoặc người. Nếu bán buffet, nhân viên xác nhận số suất và gói; mỗi lần gọi thêm cho thấy món đã gồm trong gói và phụ thu. |
| Gọi món tại bàn | Golden Gate nêu QR và máy tính bảng là các kênh số hóa gọi món ở cấp tập đoàn. [Báo cáo](https://ggg.com.vn/wp-content/uploads/2026/04/Bao-cao-thuong-nien-2025-Updated_signed.pdf#page=16) | A · QR riêng cho bàn dẫn đến phiên đang phục vụ. Khách gọi nhiều lượt ngay trên trình duyệt; nhân viên nhập hộ khi khách cần. |
| Điều phối bếp và in giấy | Báo cáo mô tả đơn đến màn hình bếp theo thời gian thực. Việc in phiếu chế biến trên giấy là yêu cầu trực tiếp của chủ quán. [Báo cáo](https://ggg.com.vn/wp-content/uploads/2026/04/Bao-cao-thuong-nien-2025-Updated_signed.pdf#page=16) | A · Mỗi trạm nhận đúng món. Khách thấy lượt gọi ngay khi quán ghi nhận. Bếp thấy lỗi máy in, có thể in lại và nhận biết bản sao. |
| Hóa đơn và phản hồi | Lịch sử phát hành ghi chức năng tạm tính, xem/tải hóa đơn VAT và gửi đánh giá. [Nhà phát hành trên App Store](https://apps.apple.com/vn/app/golden-gate/id1141620783) | A · Tạm tính theo bàn, chốt thanh toán, đóng phiên. B · Đánh giá sau bữa ăn. Tích hợp hóa đơn điện tử là hạng mục có nhà cung cấp và kiểm thử riêng. |
| Hội viên | Golden Gate Rewards giới thiệu đăng ký bằng số điện thoại và OTP, hai hạng Member/Elite cùng ưu đãi sinh nhật. Tài liệu The Golden Spoon cũ dùng bộ hạng Silver/Gold/Diamond. [Golden Gate Rewards](https://rewards.ggg.com.vn/about) · [Điều khoản The Golden Spoon](https://tgscms.ggg.com.vn/term-of-service/) | B · Gắn thành viên tại quầy bằng xác thực riêng. Lưu phiên bản chính sách và ngày có hiệu lực để giải thích số điểm của từng hóa đơn. |
| Ưu đãi và đổi điểm | Rewards giới thiệu coupon tiền, tặng món, buffet, đồ uống, giảm giá và ưu đãi đối tác. Một chương trình tại GoGi Steak House từng giới hạn cơ sở và điều kiện kết hợp ưu đãi. [Golden Gate Rewards](https://rewards.ggg.com.vn/about) · [Thể lệ chương trình cụ thể](https://offer.ggg.com.vn/ggnkt/) | B · Mỗi chiến dịch có hạn dùng, cơ sở, nhóm món, ngưỡng chi, lượt dùng và thứ tự áp dụng. Hiện lý do từ chối trước khi khách chốt hóa đơn. |
| Ví voucher và giao dịch | Lịch sử bản 5.1.0 mô tả chọn nhiều loại voucher khi quét tích điểm và hiển thị chi tiết giao dịch. [App Store](https://apps.apple.com/vn/app/golden-gate/id1141620783) | B · Xem điều kiện voucher còn dùng được, lịch sử tiêu/hoàn và điểm theo hóa đơn. Việc cộng dồn phụ thuộc thể lệ từng chiến dịch. |
| Tương tác thành viên | Nhà phát hành ghi nhận chức năng quản lý thông báo, giới thiệu bạn bè, đăng ký nhận voucher trước, mua gói đặc quyền và trò chơi nhận thưởng trong lịch sử cập nhật. [App Store](https://apps.apple.com/vn/app/golden-gate/id1141620783) | C · Tách thành các yêu cầu marketing có ngân sách, hạn mức và chỉ số sử dụng riêng. |
| Đặt món ngoài nhà hàng | Golden Gate giới thiệu dịch vụ giao món GDeli và đi chợ iCook. [Golden Gate Rewards](https://rewards.ggg.com.vn/about) | C · Đơn giao có địa chỉ, giờ giao, phí, trạng thái giao nhận và quy trình xử lý hoàn tiền. |
| Điều hành chuỗi | Tập đoàn mô tả theo dõi hiệu suất theo ca và nhà hàng, điều phối lao động và sử dụng robot tại một số điểm. [Báo cáo](https://ggg.com.vn/wp-content/uploads/2026/04/Bao-cao-thuong-nien-2025-Updated_signed.pdf#page=16) | B · Theo dõi lượt mở bàn, doanh thu thực thu, món bị hủy, thời gian bếp và số phiếu lỗi theo ca. C · Năng lực nhân sự, công suất nhiều cơ sở và tích hợp thiết bị. |

## Đặc tả trải nghiệm tại bàn đề xuất

| Màn hình hoặc thao tác | Nội dung phục vụ quyết định | Khi có sự cố hoặc nhiều thiết bị |
|---|---|---|
| Vào bàn | Tên quán, số bàn, tình trạng mở bàn và nút xem thực đơn. Khách vãng lai có thể gọi món ngay. | QR sai hoặc phiên đã đóng dẫn đến hướng dẫn liên hệ nhân viên. Khi đổi lượt khách, điện thoại của lượt trước hết quyền truy cập lịch sử và gửi món. |
| Chọn món | Nhóm thịt, rau, món ăn kèm, nước; mỗi món có đơn vị, giá hoặc nhãn “Trong gói”, tình trạng bán. Khách chỉnh số phần, xem phụ thu rồi thêm. | Nếu bếp vừa báo hết hoặc giá đổi, giữ giỏ và đánh dấu đúng dòng cần xác nhận lại. |
| Xem giỏ | Hiện tên bàn, số phần, ghi chú từng món và tổng phát sinh của lượt. Nút gửi ghi số phần. | Hai người có giỏ riêng trên hai máy. Hai lượt gọi chủ động cùng món vẫn là hai lượt hợp lệ. |
| Gửi và nhận xác nhận | Khi máy chủ ghi nhận, trả số lượt và giờ, hiển thị “Đã gọi” cùng từng món. Lịch sử chung của bàn sắp lượt mới nhất lên đầu. | Nếu mất mạng sau khi gửi, giữ mã yêu cầu, tra kết quả rồi gửi lại cùng mã khi cần. Khách thấy trạng thái đang kiểm tra; thao tác lặp không sinh phiếu mới. |
| Theo dõi và phục vụ | Bếp cập nhật món đang làm và sẵn sàng; phục vụ xác nhận đã giao. Khách thấy từng dòng khi đồ uống ra trước thịt. | Màn hình hiển thị giờ cập nhật gần nhất khi mất kết nối. Nếu cần sửa món đã gửi, nhân viên ghi lý do và điều chỉnh có dấu vết. |
| Thanh toán | Tạm tính gom nhiều lượt; phân biệt suất buffet, gọi lẻ, phụ thu, giảm giá và thực trả. Chỉ hiện thông tin hội viên cho người được xác thực. | Đóng bàn khóa gọi thêm. Nếu giao dịch chưa rõ kết quả, thu ngân tra cứu trước khi thu lại. |

**Phiếu bếp mẫu** cho một lượt gồm số bàn, số lượt, thời gian nhận, tên trạm, số lượng, đơn vị, tên món và ghi chú. Ví dụ bàn 08 đặt hai phần ba chỉ, một phần ít sốt và một lon nước. Trạm thịt nhận hai dòng ba chỉ nếu cách chế biến khác nhau, quầy nước nhận một dòng nước. Cùng số lượt cho phép phục vụ ghép món khi giao. Phiếu in lại có chữ “BẢN IN LẠI”, số lần và cùng mã phiếu. Nhân viên kiểm tra tại máy khi thiết bị mất kết nối ngay sau lúc gửi lệnh in.

## Kịch bản quan sát khi chạy thử tại quán

1. Mời hai người dùng hai điện thoại quét cùng bàn. Một người gọi món đầu, người kia gọi bổ sung. Đối chiếu số lượt, giờ nhận và tổng tiền trên cả hai máy với phiếu tại từng trạm.
2. Chặn kết nối điện thoại ngay sau gửi, sau đó mở lại trang. Ghi số đơn và số phiếu thực tế để kiểm tra khả năng phục hồi. Rút giấy máy in trong một lượt khác và quan sát cảnh báo, thao tác xử lý và dấu bản sao.
3. Mở gói buffet cho hai khách, gọi lại một món trong gói và thêm đồ uống tính riêng. Thu ngân đối chiếu hai suất, số món bếp nhận và khoản tiền cần thu.
4. Áp dụng voucher gần hết hạn, hoàn một giao dịch, rồi đóng bàn. Đối chiếu lịch sử voucher, điểm trước và sau hoàn, tổng thực thu và nhật ký nhân viên.
5. Mở lượt khách mới tại cùng bàn. Thử mở lịch sử bằng điện thoại của lượt cũ; người mới chỉ thấy món thuộc lượt của mình.

Các phép thử này là tiêu chí nghiệm thu đề xuất. Việc xác nhận in giấy, độ trễ khách nhìn thấy món và thao tác của nhân viên cần diễn ra trên đúng thiết bị, mạng và cách bố trí trạm của quán.
