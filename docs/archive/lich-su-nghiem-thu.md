# Lịch sử nghiệm thu các đợt trước *(Lưu trữ)*

Tài liệu này lưu lại nhật ký kiểm thử và bàn giao các đợt ngày 02/12–03/12/2026 được tách từ `van-hanh-kiem-thu.md`. Quy trình vận hành hiện hành xem [van-hanh-kiem-thu.md](../operations/van-hanh-kiem-thu.md).

## Kết quả tích hợp trên bản bàn giao

| Phép kiểm | Kết quả quan sát |
|---|---|
| Node.js node:test, 57 ca | Đạt các ca thu ngân, quản trị, quyền truy cập biên nhận, phản hồi sau bữa, buffet, mở/đóng bàn, thử lại yêu cầu, cạnh tranh ghi SQLite và trạng thái hàng in. |
| Chrome, ca gọi lẻ | Hai màn hình riêng cho quầy và khách. Bốn phần ba chỉ, ghi chú ít sốt, một phiếu bếp, cập nhật đến đã phục vụ. Từ 356.000 đ áp NUONG50 còn 306.000 đ, cộng 30 điểm, khách đọc biên nhận và gửi đánh giá. |
| Chrome, ca QR cố định và buffet | Đọc ảnh mã QR đã render bằng bộ giải mã độc lập, mở liên kết vừa đọc, nhập mã vào bàn, thấy món trong gói, gửi yêu cầu thanh toán và lễ tân xử lý. |
| DDL đích | Đã kiểm tra với PGlite. CI có job riêng áp db/target.sql vào PostgreSQL 16 khi kho mã chạy trên GitHub Actions. |
| Máy in | Máy phát triển chưa có hàng in được cấu hình. Đã kiểm mã phiếu trên giao diện và kiểm thử worker bằng bộ giả lập lệnh lp trả thành công hoặc hết thời gian chờ. Nghiệm thu giấy cần máy in của quán. |

## Nghiệm thu bản refactor NestJS và Docker (02/12/2026)

Đã build image `bep-than:local` bằng Docker multi-stage, chạy dưới tài khoản `node` UID 1000 và khởi động bằng Compose trên cổng 8077. Healthcheck `/api/health` đạt, ứng dụng khởi động lại thành công với volume dữ liệu còn nguyên. Mã nguồn Python cũ được lưu trong `.local/backups/legacy-python-source.tar.gz`.

- TypeScript strict kiểm tra cả API và frontend thành công; 33 ca `node:test` và 4 kịch bản Playwright đạt trực tiếp trên container thử nghiệm.

## Nghiệm thu phân tầng & hoàn thiện vận hành (03/12/2026)

- Bổ sung HTTP & giao diện cho tài khoản theo vai trò, ca/quỹ/hoàn tiền và trạm bếp (`67/67` backend tests, `7/7` Playwright).
- Bổ sung QR khách tự gọi món không PIN (`73/73` backend tests, `9/9` Playwright), cấu hình `NUONG_PUBLIC_URL` qua LAN (`74/74` backend, `10/10` Playwright), ảnh thực đơn Wikimedia Commons và xác nhận món trùng `< 60s` (`79/79` backend, `12/12` Playwright).
- Chi tiết lịch sử ảnh và phương án chống spam QR xem [nguồn ảnh](../operations/nguon-anh.md) và [chống spam QR](../operations/chong-spam-qr.md).
