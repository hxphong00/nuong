# Catalog mã tái sử dụng và owner

Đọc cùng [cấu trúc](project-structure.md) và [bộ lọc yêu cầu](change-process.md). Đây là bản đồ API hiện có, không phải danh sách mọi hàm. Trước khi tạo bản sao, tìm thêm caller/test bằng `grep`/`rg` hoặc `npm run find:reuse -- <từ-khóa> | --similar`.

## Kỹ thuật API dùng chung (`apps/api/src/`)

| Nhu cầu | Owner/API hiện có | Điều kiện giữ nguyên |
|---|---|---|
| So sánh secret UTF-8 | `common/utils/crypto.util.ts` → `secretsEqual` | So byte-length trước `timingSafeEqual`; không so prefix hoặc đổi encoding |
| Đọc Bearer header | `common/utils/auth-header.util.ts` → `bearerToken` | Giữ cách xử lý whitespace và scheme không phân biệt hoa thường đã kiểm thử |
| ID hex/base64url/UUID không dấu | `common/utils/id.util.ts` | Consumer chọn entropy/format theo domain, không dùng một kích thước mặc định cho mọi token |
| Timestamp audit UTC giây | `common/utils/date-time.util.ts` → `utcTimestampSeconds` | Giữ dấu `+00:00`, không bỏ precision ở dòng đơn hàng cần milliseconds |
| Primitive ID trim 1–200 ký tự | `common/validation/identifier.schema.ts` → `identifierSchema` | Chỉ dùng cho ID kỹ thuật; không dùng thay schema mã khách/voucher |
| Chuẩn hóa mã hội viên/voucher | `common/utils/normalized-code.util.ts` → `normalizeCode` | Giữ contract null/trim/chữ hoa/regex `1–32` ký tự ASCII |
| URL khách trên QR | `common/utils/guest-url.util.ts` → `guestUrl` | Chỉ origin HTTP(S), không mật khẩu/path/query/hash |
| Credential bootstrap tồn tại qua restart | `common/utils/credentials.util.ts` → `loadStaffCredential` | File tạo một lần (`wx`), không ghi đè key/volume |
| Validation đầu vào HTTP | `common/pipes/zod-validation.pipe.ts` | Trả lỗi theo trường trong `issues` |
| Chuyển lỗi HTTP | `common/filters/api-exception.filter.ts` | Chỉ công bố trường lỗi được chọn; giữ contract xác nhận món 409 |
| Transaction/preview | `infrastructure/database/unit-of-work.service.ts` | Callback đồng bộ; rollback và nested savepoint giữ nguyên |

## Nghiệp vụ API có owner, không chuyển vào `common`

| Nhu cầu | Owner cần tìm trước |
|---|---|
| Đăng nhập, quyền, guard, actor request | `modules/roles/services/roles.service.ts`, `guards/staff.guard.ts`, `decorators/`, `types/staff-request.types.ts` |
| Hash/verify mật khẩu và token nhân viên | `modules/roles/utils/credentials.util.ts`; tương thích PBKDF2 đã có |
| Chuỗi trạng thái & bước chuyển bếp | `modules/stations/types/stations.types.ts` → `ORDER_STAGES`, `ADVANCEABLE_ORDER_STAGES`, `PREVIOUS_ORDER_STAGE` (dùng chung giữa `dining` và `stations`) |
| Mở/join bàn, gửi món, xác nhận dưới một phút | `modules/dining/services/dining.service.ts` và repository cùng module |
| Token khách/fingerprint/PIN legacy | `modules/dining/utils/`; `guest-token.util.ts`, `order-fingerprint.util.ts` và `table-pin.util.ts` |
| Parse thời gian đơn legacy | `modules/dining/utils/stored-timestamp.util.ts`; hiện chỉ có consumer dining |
| Thu tiền, voucher, điểm, đổi điểm | `modules/operations/services/operations.service.ts` |
| Tạm tính/so tiền đã xác nhận & dashboard | `modules/staff/services/staff.service.ts` điều phối UnitOfWork |
| Ca/quỹ/hoàn tiền | `modules/shifts/services/shifts.service.ts` |
| Trạm bếp và đồng bộ tiến độ | `modules/stations/services/stations.service.ts` |
| Đặt chỗ, hỗ trợ, biên nhận khách | `modules/engagement/services/engagement.service.ts` |
| In và xử lý kết quả không chắc chắn | `modules/printing/`; không gọi lại máy in trong helper generic |

Không dùng repository hoặc util nội bộ của owner khác làm API chia sẻ. Nếu cần khả năng mới, mở rộng service hoặc contract public của owner và khai báo Nest `exports`/`imports`.

## Shared Web (`apps/web/src/shared/`)

| Nhu cầu | API | Consumer điển hình |
|---|---|---|
| HTTP và lỗi có code/status/details | `api.ts` → `configureApi`, `api`, `ApiError` | Các feature; context được app cấu hình, shared không đọc bootstrap |
| Quyền/trạng thái đăng nhập UI | `auth.ts` → `auth`, `can` | Navigation và màn hình nhân viên; không thay thế guard máy chủ |
| Truy xuất node, thông báo, mount view, giữ DOM & khóa nút | `dom.ts` → `element`, `esc`, `notice`, `mountView`, `setHtmlIfChanged`, `setViewText`, `runWithDisabledButton`, `isActionBusy` | Toàn bộ màn hình render async và xử lý submit/click, giữ DOM ổn định khi poll nền |
| Tiền, lỗi, thời gian Việt Nam (UTC SQLite/ISO) | `format.ts` → `money`, `message`, `dateTime`, `timeOnly` | Thu ngân, admin, bếp, tiếp đón |
| Primitive form + lifecycle submit | `forms.ts` → `textInput`, `moneyInput`, `textareaInput`, `selectInput`, `booleanSelect`, `bindFormSubmit` | Admin, tài khoản, ca/quỹ, trạm, tiếp đón, đăng nhập (dùng `addEventListener` + `<label for>`) |
| Hợp đồng màn hình, button, modal, thẻ, lọc nhóm & click delegation | `ui.ts` → `FeatureScreen`, `FeatureContext`, `dataButton`, `actionButton`, `modal`, `itemLines`, `receiptLines`, `statCards`, `submitButton`, `resolveCategoryFilter`, `bindActionClick` | Đặt món, thu ngân, bếp, admin, ca/quỹ, trạm, tiếp đón, tài khoản |
| Quy trình bước bếp & kiểm quyền chuyển bước | `order-workflow.ts` → `NEXT_ORDER_STATUS`, `ADVANCE_ORDER_LABEL`, `canAdvanceOrder` | Màn hình bếp tổng (`kitchen`) và trạm bếp (`stations`) |
| Poll theo vòng đời mount & nền | `poll.ts` → `poll`, `startBackgroundPoll` | Ca, trạm, bàn và bếp; tạm dừng khi hidden/modal mở/đang bận |
| Mã yêu cầu & lưu idempotency theo phiên | `request-id.ts` → `requestId`, `persistedRequestKey`, `clearRequestKey` | Đặt món, đặt chỗ, đổi điểm (`admin`), hoàn tiền (`shifts`) |
| Hình dạng payload giữa các feature web | `contracts.ts` | Chỉ type web đang cần; không tự đồng nhất với mọi type DB/API nội bộ |

## Owner Web (`apps/web/src/features/`)

- `ordering/cart-model.ts`: giỏ, snapshot giá/key, reset sau lỗi xác định và giữ khi mất phản hồi. Không tạo giỏ thứ hai trên bootstrap.
- `ordering/ordering.ts`: gọi món và xác nhận 409; `menu.ts` render menu; `menu-images.ts` attribution.
- `tables/tables.ts`: vào bàn/QR (`qrModalHtml` nội bộ feature); không đưa thuật toán QR hoặc lựa chọn phiên ăn vào `shared`.
- Các feature khác (`accounts`, `admin`, `auth`, `billing`, `engagement`, `kitchen`, `shifts`, `stations`) sở hữu riêng màn hình tương ứng. `app/bootstrap.ts` chỉ ghép callback/context, điều hướng và refresh.

## Các phần cố ý chưa gom (giữ ranh giới ngữ nghĩa)

- **Schema `key`/`requestId` giữa các DTO API**: `dining` (`min 8–100`), `engagement` (`16–80` regex), `operations` (`8–100` regex), `shifts` (`trim 8–200`) có giới hạn và kiểm tra legacy khác nhau; gom chung sẽ làm thay đổi hợp đồng lỗi hiện có.
- **Validation tiền & chữ trong `shifts.service.ts` và `admin.dto.ts`**: `admin` cần thông báo lỗi thân thiện cho UI form; `shifts` giữ helper `required`/`cash` cục bộ vì chỉ có một module sử dụng và giữ hợp đồng test unit gọi trực tiếp service.
- **Truy vấn `receipt_items` giữa `admin.repository.ts` và `engagement.repository.ts`**: hai module nghiệp vụ độc lập đọc cùng bảng cho hai mục đích khác nhau (tra cứu thu ngân vs biên nhận khách); không ghép phụ thuộc giữa 2 module chỉ vì một câu `SELECT`.
- **Token khách, token nhân viên, mã đặt chỗ**: entropy/format khác nhau theo domain; chỉ primitive ngẫu nhiên (`id.util.ts`) được dùng chung.
- **Parser thời gian đơn legacy**: `stored-timestamp.util.ts` hiện chỉ có một consumer `dining`.

`find:reuse --duplicates` chỉ so khớp thân hàm giống hệt nhau; `find:reuse --similar` tìm cấu trúc Type-2 sau chuẩn hóa tên biến/literal. Cả hai chỉ là công cụ gợi ý đọc/review, không tự động kết luận phải gộp.
