# Kế hoạch hoàn thiện Bếp Than

Chú ý: Tài liệu lưu trữ từ giai đoạn hoàn thiện ban đầu. Trạng thái kiến trúc hiện hành xem [cấu trúc dự án](../engineering/project-structure.md).

Phạm vi đợt này là hoàn thiện bản chạy một quán: nối các module nội bộ với HTTP và giao diện, kiểm thử các nghiệp vụ mới, sau đó chạy Docker tại máy phát triển. Các chức năng đòi hỏi nhà cung cấp hoặc thiết bị thực tế có tiêu chí riêng ở cuối tài liệu.

## Phân công

| Nhóm | Trách nhiệm | Điều kiện nghiệm thu |
|---|---|---|
| Agent tài khoản | Đăng nhập cá nhân, quản lý nhân viên, guard theo quyền, bảo vệ dữ liệu dashboard | Phục vụ/bếp/thu ngân/quản lý chỉ thực hiện được thao tác đúng quyền; khóa tài khoản và đăng xuất thu hồi phiên |
| Agent nghiệp vụ | HTTP ca làm, thu/chi quỹ, hoàn tiền, cấu hình và tiến độ trạm bếp | Từ chối dữ liệu sai, hoàn vượt tiền gốc, chuyển trạng thái sai; lưu người thực hiện từ phiên đăng nhập |
| Agent giao diện | Đăng nhập và tài khoản, vận hành ca/quỹ/hoàn, hàng chờ theo trạm | Thao tác được qua trình duyệt, tiếng Việt, hiển thị quyền phù hợp và lỗi nghiệp vụ |
| Agent tích hợp | Tạo phiếu trạm cùng giao dịch gọi món, đồng bộ trạng thái, báo cáo sau hoàn, tài liệu, build và Docker | Lỗi chia trạm hoàn tác cả đơn/phiếu in; thử lại không nhân đôi; các bộ kiểm thử đạt |

Các agent dùng chung workspace và phân chia quyền sửa theo module. Agent tích hợp chịu trách nhiệm kiểm tra bản kết hợp cuối cùng.

## Luồng chấp nhận

1. Quản lý đăng nhập bằng mã cấu hình ban đầu, tạo tài khoản theo vai trò; từng nhân viên đăng nhập bằng tài khoản riêng.
2. Thu ngân mở ca với quỹ đầu, ghi thu/chi kèm lý do; người thực hiện lấy từ phiên đăng nhập.
3. Khách quét QR cố định tại bàn để vào thực đơn không đăng nhập/PIN; bàn trống tự mở phiên gọi món lẻ, bàn đã mở dùng chung phiên. Với buffet, nhân viên mở gói trước. Khi khách gửi món, hệ thống ghi đơn, phiếu in và phiếu theo trạm trong cùng giao dịch SQLite.
4. Bếp cập nhật từng trạm. Đơn khách chỉ tiến đến bước chung khi mọi trạm đạt bước đó. Cập nhật đơn từ màn hình bếp tổng cũng đồng bộ các trạm.
5. Thu ngân tạm tính rồi xác nhận thực thu; gửi lại cùng yêu cầu không tạo hóa đơn mới.
6. Quản lý duyệt hoàn theo hóa đơn và lý do. Tổng hoàn không vượt thực thu; mã yêu cầu đã dùng cho nội dung khác bị từ chối.
7. Thu ngân đối chiếu quỹ cuối ca; nếu chênh lệch phải ghi lý do. Báo cáo tách thực thu ban đầu, tiền hoàn và số còn lại sau hoàn.
8. Đăng xuất hoặc khóa tài khoản khiến token cũ không còn dùng được.

## Kiểm tra trước bàn giao

```sh
nvm use
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:e2e
docker compose build
```

Kiểm thử Docker dùng project/volume riêng cùng `NUONG_STAFF_KEY=e2e-staff`, rồi chạy Playwright với `E2E_BASE_URL` trỏ tới container. Không chạy các kịch bản tạo đơn/hoàn tiền trên dữ liệu bán hàng thật. Bản chạy thử bàn giao dùng project Compose mặc định, mã nhân viên tự sinh trong volume.

## Công việc cần đầu vào bên ngoài

| Hạng mục | Đầu vào cần có | Cách nghiệm thu |
|---|---|---|
| Máy in bếp thực tế | Máy in/CUPS, tên queue, khổ giấy | Chữ Việt, ghi chú, mất mạng và chống in lặp theo tài liệu vận hành |
| Thanh toán ngân hàng | Nhà cung cấp, tài khoản thử, webhook có xác minh | Đối soát số tiền, gửi lại webhook và hoàn tiền qua nhà cung cấp |
| Hóa đơn điện tử | Nhà cung cấp, thông tin thuế và chính sách quán | Đối chiếu hóa đơn hợp lệ với phiếu thu và điều chỉnh |
| Nhiều chi nhánh | Quyền theo chi nhánh, hạ tầng và kế hoạch chuyển dữ liệu | Tách dữ liệu, giao dịch đồng thời và diễn tập phục hồi PostgreSQL |
| Triển khai production | Máy chủ, tên miền, TLS, sao lưu và chính sách truy cập | Khôi phục bản sao lưu, kiểm tra mạng và nghiệm thu tại quán |
| Chính sách hội viên sau hoàn | Quy tắc thu hồi điểm/voucher đã dùng | Kiểm thử hoàn một phần/toàn phần và trường hợp điểm đã được đổi |

Hoàn tiền hiện là bút toán riêng liên kết phiếu gốc; không sửa dòng hóa đơn, điểm đã tích hoặc lượt voucher. Cần chốt chính sách hội viên trước khi tự động điều chỉnh các quyền lợi đó.
