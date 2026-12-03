# API tài khoản và vận hành

Các API nhân viên dưới đây, trừ đăng nhập, yêu cầu `Authorization: Bearer <token>`. Token là phiên cá nhân hoặc mã quản lý `NUONG_STAFF_KEY`. Lỗi quyền trả 401/403; đầu vào hoặc chuyển trạng thái sai trả 400 theo exception filter chung. Các trường tiền dùng số nguyên đồng.

## Khách quét mã bàn

`POST /api/table/enter` với `{table:"B01"}` trả `{token}` và không yêu cầu tài khoản, PIN hoặc header nhân viên. Chỉ bàn có trong danh sách của quán được chấp nhận. Trong một giao dịch, hệ thống lấy phiên đang mở hoặc tạo phiên gọi món lẻ nếu bàn trống; nhiều điện thoại quét cùng bàn nhận cùng token. Phiên buffet đã mở không bị tạo lại hoặc đổi gói.

Trang `/#table=B01` tự gọi API trên rồi chuyển sang `/#ban=<token>`. Các API thực đơn, gọi món, hỗ trợ và biên nhận vẫn kiểm tra `X-Table-Token` của đúng phiên. Sau khi thanh toán, token cũ không gọi món được; quét lại QR cố định tạo phiên mới. API `/api/join` dùng PIN vẫn giữ để tương thích với client cũ, giao diện QR mới không dùng API này.

### Xác nhận món vừa gọi

`POST /api/order` vẫn nhận `{items,prices,key,note}`. Máy chủ kiểm tra các món trùng trong cùng phiên với thời gian đã qua `0 <= elapsed < 60000` ms, loại đơn hủy và dòng thu gói buffet. Nếu cần xác nhận, trả 409 với `code:"RECENT_ORDER_CONFIRMATION"`, `recentItems:[{productId,name,qty,secondsAgo,orderId}]` và `recentOrderIds:string[]`; chưa ghi đơn hoặc phiếu in.

Sau khi khách xác nhận, gửi lại giỏ với `confirmRecentOrderIds` chứa các mã đơn đã được khách xem. Nếu có đơn trùng mới phát sinh từ thiết bị khác, máy chủ yêu cầu xác nhận mới. Từ đúng 60 giây không hỏi; retry cùng `key` và cùng giỏ đã ghi nhận vẫn trả mã đơn gốc, không yêu cầu xác nhận lại hoặc tạo thêm đơn. Trường xác nhận không thay thế kiểm tra giá, tình trạng món hoặc phiên bàn còn mở.

## Tài khoản

| Phương thức | Đường dẫn | Nội dung / quyền |
|---|---|---|
| POST | `/api/staff/auth/login` | `{username,password}` → `{token,staff}`; giới hạn 10 lần sai/IP/phút |
| GET | `/api/staff/auth/me` | `{staff,permissions}` của phiên hiện tại |
| POST | `/api/staff/auth/logout` | Thu hồi token cá nhân hiện tại |
| GET | `/api/staff/auth/accounts` | `{accounts}`; quản lý |
| POST | `/api/staff/auth/accounts` | `{username,display_name,role,password}`; quản lý; trả 201 |
| POST | `/api/staff/auth/accounts/:id/active` | `{active:boolean}`; quản lý; khóa sẽ thu hồi mọi token của tài khoản |

Vai trò gồm `waiter`, `kitchen`, `cashier`, `manager`. Mã quản lý chung không phải token có thể thu hồi bằng logout; đổi cấu hình mã nếu cần vô hiệu hóa mã chung. Phiên cá nhân chưa có thời hạn tự hết hạn.

Dashboard `/api/staff/dashboard` trả `report:null` cho nhân viên, `tables:[]` cho bếp; thu ngân nhận dữ liệu bàn với `token:null` và `pin:null`.

## Ca và quỹ

| Phương thức | Đường dẫn | Nội dung / quyền |
|---|---|---|
| GET | `/api/staff/shifts/current` | Ca đang mở hoặc JSON `null`; thu ngân/quản lý |
| GET | `/api/staff/shifts/:id` | Tổng hợp bán tiền mặt, nộp/chi, hoàn, tiền dự kiến; thu ngân/quản lý |
| POST | `/api/staff/shifts/open` | `{openingCash}`; thu ngân/quản lý |
| POST | `/api/staff/shifts/movements` | `{kind:"in"|"out",amount,reason}`; thu ngân/quản lý |
| POST | `/api/staff/shifts/close` | `{actualCash,varianceNote?}`; thu ngân/quản lý; ghi chú bắt buộc khi lệch |
| POST | `/api/staff/shifts/refunds` | `{receiptId,amount,reason,requestedBy,requestId}`; quản lý |

Người mở/đóng/ghi quỹ và người duyệt hoàn lấy từ phiên xác thực. Các trường tương ứng `openedBy`, `closedBy`, `createdBy`, `approvedBy` còn được chấp nhận để tương thích, nhưng không thay thế danh tính từ token. `requestedBy` ghi người đề nghị hoàn; người duyệt là quản lý đang đăng nhập.

Hoàn tiền hỗ trợ gửi lại cùng `requestId` với nội dung giống nhau, trả đúng bút toán trước. Nội dung khác bị từ chối. Giao dịch SQLite kiểm tổng đã hoàn và ghi bút toán cùng lúc để tránh vượt thực thu. Nếu có ca đang mở, tiền hoàn trừ quỹ ca đó; nếu không thì bút toán không thuộc ca.

## Trạm bếp

| Phương thức | Đường dẫn | Nội dung / quyền |
|---|---|---|
| GET | `/api/staff/stations` | Danh sách trạm; bếp/quản lý |
| GET | `/api/staff/stations/tickets` | Danh sách phiếu; query tùy chọn `stationId`, `sessionId`; bếp/quản lý |
| GET | `/api/staff/stations/slip/:ticketId` | `{text}` nội dung phiếu; bếp/quản lý |
| POST | `/api/staff/stations/route` | `{orderId}`; bếp/quản lý; chia đơn cũ hoặc lấy lại phiếu đã chia |
| POST | `/api/staff/stations/advance` | `{ticketId,status}`; `cooking`/`ready` cho bếp, `served` cho phục vụ; quản lý có mọi quyền |
| GET | `/api/staff/stations/product/:productId` | `{stationId}`; quản lý |
| POST | `/api/staff/stations/assignment` | `{productId,stationId}`; quản lý; áp dụng đơn mới |

Trạm mặc định: `grill`, `hot`, `bar`. Đơn mới tự tạo phiếu trong cùng giao dịch với dòng món và hàng in. Trạng thái đi lần lượt `received → cooking → ready → served`; mỗi trạm tiến độc lập. Đơn tổng tiến theo bước thấp nhất trong các trạm, không lùi; thao tác bếp tổng cập nhật các trạm chậm hơn cùng bước. Gói buffet thu tiền không sinh phiếu chế biến.
