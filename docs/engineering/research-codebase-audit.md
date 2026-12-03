# Research & Architecture Audit: Tổng kiểm toán, Phương án Refactor & Khắc phục Hiện trạng Bếp Than

- **Trạng thái:** Đã triển khai các phương án Recommended (`G1`, `B-Opt1`, `F-Opt1`, `T1`) và cài Node `24.19.0`; còn `D1` (hợp nhất DDL vào `schema.sql`) và `Phase 0` (Git commit) chờ xác nhận riêng trước khi chạm DB/Git.
- **Ngày lập:** 2026-12-03
- **Baseline kiểm toán:** Commit `3e6980b` (`first commit`) + trạng thái working tree hiện tại (`45` modified, `10` deleted, `81` untracked files)
- **Tài liệu chuẩn tham khảo:** Google Engineering Design/Research Doc, RFC Pattern (*Findings → Blast Radius → Options & Remediation → Roadmap*), `matklad ARCHITECTURE.md`, C4 Model

---

## 1. Executive Summary & Objective

### Bối cảnh & Vì sao dự án vẫn thấy "linh tinh"
Dự án **Bếp Than** (`bep-than`) đã trải qua nhiều đợt phát triển và một đợt chuẩn hóa bước đầu. Về chức năng, hệ thống chạy ổn định và pass toàn bộ test (`25/25` tooling, `86/86` API unit/integration, `12/12` Playwright E2E).

Tuy nhiên, nhìn tổng thể vẫn còn rời rạc vì **hai lớp vấn đề song song**:
1. **Di sản tích tụ chưa dọn dẹp:** Working tree có `136` thay đổi chưa commit; `docs/` có `15` file `.md` chồng chéo và có thông tin lỗi thời; schema SQLite bị chia ở 3 nơi; môi trường dev Node mặc định sai phiên bản (`v14.16.1` thay vì `24.19.0`).
2. **Những chỗ ĐÃ LÀM RỒI nhưng chưa triệt để / phát sinh bất nhất mới:** Một phần refactor vừa làm (cơ chế click ở web, hằng số `ORDER_STAGES`, tên file util, boundary check trong `checker.mjs`, tài liệu chồng lặp) tạo ra trạng thái "nửa cũ nửa mới" khiến cấu trúc chưa thật sự sạch.

### Mục tiêu tài liệu này
Tổng hợp đầy đủ **những chỗ cần sửa mới + những chỗ đã làm nhưng cần khắc phục**, phân tích **phạm vi ảnh hưởng (Blast Radius)**, đưa ra **nhiều cấp độ phương án (Nhanh / Chuẩn cân bằng / Triệt để)** và phân loại rõ **việc nào làm được ngay — việc nào cần cân nhắc — việc nào không nên làm**.

---

## 2. Scope & Boundaries

### In-Scope (Đưa vào đánh giá & phương án)
- Sắp xếp lại Git, dọn `docs/`, `.local/` và môi trường Node 24.
- Hợp nhất schema SQLite và quy ước seed dữ liệu.
- Khắc phục các điểm còn gượng/bất nhất trong phần đã refactor ở Backend, Frontend, AST Gate và Tooling.
- Đề xuất các phương án refactor theo từng mức độ (giữ tương thích HTTP vs tái cấu trúc sâu).

### Out-of-Scope (Không đụng nếu chưa có yêu cầu nghiệp vụ riêng)
- Dữ liệu bán hàng thật và volume Docker `bep-than_restaurant-data`.
- Định dạng mật khẩu PBKDF2, thuật toán fingerprint Python, idempotency keys, cơ chế xác nhận món `< 60s`.
- Di chuyển sang React/Vue, PostgreSQL production (`db/target.sql`) hoặc tách microservices.

---

## 3. As-Is Audit Findings (Toàn cảnh hiện trạng)

### 3.1. Di sản & Bố cục dự án còn lộn xộn

| Mã | Vấn đề | Bằng chứng thực tế | Hệ quả |
|---|---|---|---|
| **A1** | **Working tree dồn 136 thay đổi chưa commit** | `git log` chỉ có `3e6980b first commit`; working tree có `45 M`, `10 D`, `81` file mới. | Không có điểm rollback rõ ràng; thay đổi mới/cũ trộn lẫn. |
| **A2** | **15 file `.md` trong `docs/` chồng chéo & lỗi thời** | 10 file rời ở `docs/` (`thiet-ke-ung-dung.md`, `van-hanh-kiem-thu.md`, `phan-tang-va-kiem-thu.md`, `kien-truc.md`, `du-lieu.md`, `api-van-hanh.md`, `ke-hoach-hoan-thien.md`, `nghien-cuu-gogi.md`, `chong-spam-qr.md`, `nguon-anh.md`) + 5 file ở `docs/engineering/`. | `thiet-ke-ung-dung.md:8,14` vẫn ghi *"mã 6 chữ số"* và *"dùng chung mã nhân viên"*; `van-hanh-kiem-thu.md:21` ghi 3 service mới *"chưa có màn hình và HTTP"* dù đã làm xong; `phan-tang-va-kiem-thu.md` & `kien-truc.md` trùng vai trò với `project-structure.md`. |
| **A3** | **Môi trường Node dev lệch `.nvmrc`** | `package.json` đòi `>=24.19.0 <25`, `.nvmrc` là `24.19.0`, nhưng `nvm` mặc định `v14.16.1` (Node 24 nằm trong cache `_npx`). | Mở shell mới chạy thẳng `npm run build` hoặc `npm test` bị lỗi cú pháp JS. |
| **A4** | **File tạm & backup trong `.local/`** | `.local/backups/before-architecture-20261203.tar.gz`, `.local/qa/*.png` (5 ảnh chụp kiểm tra). | Tuy đã `.gitignore`, nhưng cần quy ước dọn sau khi chốt Git. |
| **B1** | **Schema SQLite chia làm 3 nơi** | `schema.sql` giữ 18 mục lõi; `RolesRepository` (`roles.repository.ts:8-18`) tự `CREATE TABLE staff_accounts, staff_tokens`; `StationsRepository` (`stations.repository.ts:19-36`) tự `CREATE TABLE` 4 bảng trạm bếp. Ngoài ra `DatabaseService` seed cứng 12 bàn + 6 món trong constructor, `schema.sql` seed `NUONG50`, `StationsRepository` seed 3 trạm. | Không có một nguồn DDL duy nhất; công cụ/test tạo DB từ `schema.sql` sẽ thiếu 6 bảng. |
| **B2** | **Ranh giới `StaffModule` ↔ `DiningModule` ↔ `AdminModule` chưa sạch** | `StaffController` (`staff.controller.ts`) vừa gọi `StaffService`, vừa gọi thẳng `DiningService` và import chéo `dining.dto.ts`. Nghiệp vụ hội viên chia ở `/api/staff/balance` (qua `StaffService`) và `/api/staff/admin/rewards*` (qua `AdminService` bọc `OperationsService`). | Caller phân tán ở 3 controller; `StaffModule` vừa là facade vừa để controller gọi trực tiếp module khác. |
| **B3** | **Route prefix & Legacy endpoint không đều** | `/api/staff/auth/*`, `/shifts/*`, `/stations/*`, `/admin/*` theo module; còn `StaffController` ôm 9 route phẳng (`/open`, `/advance`, `/quote`, `/checkout`...); `EngagementController` trộn route khách & staff chung `/api/engage/*`; `POST /api/join` (PIN) + `tablePin()` vẫn chạy dù UI bỏ PIN. | Khó cấu hình guard/middleware theo nhóm route; tồn tại code legacy ít giá trị. |
| **B4** | **Validation trùng & Hằng số hardcode** | `admin.dto.ts:57` để `redeemSchema` lỏng (`z.string()`) rồi `operations.service.ts:113` check regex tay; `shifts.service.ts:8-23` lặp rule của `shifts.dto.ts`; `DiningController.join:41` tự xử lý `{ error }`. Buffet `299000` & `includedItems` hardcode ở `dining.service.ts:13,54` và text ở `tables.ts:70`. | Sửa validation hoặc giá gói dễ lệch giữa backend/frontend/DTO. |
| **B5** | **Module hạ tầng siêu nhỏ** | `health/` (`module`, `controller`, `service`, `repository` ~9–10 dòng/file) và `web/` (`module`, `controller` ~11 dòng). | Nhiều thư mục cho 2 endpoint hạ tầng đơn giản. |

### 3.2. Kiểm toán những cái ĐÃ LÀM RỒI nhưng còn lỗi / dở dang cần khắc phục

| Mã | Cái đã làm ở đợt refactor | Vấn đề còn tồn tại ngay trong phần đã làm | Cách khắc phục đúng |
|---|---|---|---|
| **R1** | **Tạo `bindActionClick` & `bindFormSubmit` ở `apps/web/src/shared/`** | ① Chỉ chuyển 4 feature (`accounts`, `admin`, `stations`, `engagement`) sang `bindActionClick` (`mount.onclick`), trong khi 4 feature (`ordering`, `tables`, `kitchen`, `billing`) vẫn chạy qua `document.addEventListener("click", "[data-act]")` ở `bootstrap.ts` → **2 luồng click song song**. ② `bindActionClick` không dùng khóa `working` toàn cục và không ghi lỗi vào `dialog [role=alert]` nếu dialog đang mở. ③ Dùng `.onclick = ...` / `.onsubmit = ...` nên nếu 1 `mount` gắn 2 selector khác nhau sẽ **âm thầm ghi đè lẫn nhau**. | Hợp nhất về **1 cơ chế dispatch sự kiện** (hoặc `addEventListener` trên từng `mount` mới tạo trong `mountView()`, dùng chung lock + hàm báo lỗi theo ngữ cảnh modal/notice). |
| **R2** | **Tạo `selectInput` mới ở `shared/forms.ts`** | `selectInput` dùng biến đếm toàn cục `let nextSelectId = 0;` và xuất markup `<label for="...">...</label><select>`, còn `textInput`, `moneyInput`, `textareaInput` xuất `<label>...<input></label>` (không `for/id`). Hai kiểu HTML field không đồng nhất. | Chuẩn hóa đồng bộ helper sinh field (dùng chung quy ước `for/id` hoặc tham số `id` optional rõ ràng cho mọi input helper). |
| **R3** | **Tách `shared/ui.ts` & `features/*` (chưa hết hẳn)** | `kitchen.ts`, `billing.ts`, `tables.ts`, `menu.ts`, `ordering.ts` vẫn giữ kiểu nối chuỗi `'<div>' + ...` cũ, đối lập với template literal ở 5 feature còn lại; vẫn tồn tại **3 pattern feature** (IIFE / Factory / Function) và **2 cơ chế polling** (`bootstrap.ts` 4s vs `shared/poll.ts` 5s); `apps/web/src/app.ts` là shim 1 dòng thừa. | Gom về **1 chuẩn Feature Module**, 1 cơ chế `poll` gắn với vòng đời màn hình, bỏ `app.ts` shim và đồng bộ template literal. |
| **R4** | **Đưa `ORDER_STAGES` vào `stations.types.ts` để `dining` dùng chung** | Về ngữ nghĩa domain, **Đơn gọi món (`dining`)** có trước và điều phối **Chia trạm (`stations`)**, nhưng hiện `dining.dto.ts` & `dining.service.ts` lại phải import ngược vào `modules/stations/types/stations.types.ts`. | Chuyển `ORDER_STAGES` / `PREVIOUS_ORDER_STAGE` về một module domain hợp lý hơn (vd. `dining` hoặc `kitchen-workflow` contract nếu không muốn `stations` phụ thuộc ngược `dining` — chi tiết ở Mục 5). |
| **R5** | **Đặt `tablePin` chung file `order-fingerprint.util.ts`** | `apps/api/src/modules/dining/utils/order-fingerprint.util.ts` chứa cả `orderFingerprint` lẫn `tablePin` (hai nghiệp vụ khác nhau trong cùng một file mang tên fingerprint). | Tách `tablePin` sang `table-pin.util.ts` (hoặc xóa luôn nếu bỏ `/api/join`). |
| **R6** | **`@Global() RolesModule` ẩn đồ thị phụ thuộc** | `AdminModule`, `ShiftsModule`, `StationsModule`, `EngagementModule`, `StaffModule` đều dùng `StaffGuard` nhưng không khai báo `imports: [RolesModule]`, khiến đồ thị phụ thuộc NestJS bị ẩn; `StaffGuard` dùng `@Optional() roles?` nên nếu module test quên import `RolesModule`, nó âm thầm fallback sang chỉ chấp nhận master key. | Cân nhắc bỏ `@Global()` và import `RolesModule` tường minh ở các module cần bảo vệ (hoặc giữ `@Global()` nhưng ghi chú rõ quy tắc test). |
| **R7** | **`checker.mjs` & `find-reuse.mjs` mới dừng ở mức cơ bản** | `checker.mjs` chưa chặn module A import `dto/` của module B (`StaffController` đang import `dining.dto.ts`), chưa có quy ước explicit public boundary (`public/` hoặc whitelist). `find-reuse.mjs` chưa có `--unused` để phát hiện dead exports / orphan files và `--similar` mới quét cả hàm, chưa hỗ trợ khối con. | Bổ sung `--unused` (dead exports/files), bổ sung rule `api-cross-dto` (sau khi dọn `StaffController`), ghi rõ contract public giữa module. |

---

## 4. Blast Radius & Impact Analysis (Phạm vi ảnh hưởng)

| Hạng mục sửa | Files chịu tác động | Ảnh hưởng Runtime / HTTP / DB / E2E | Mức rủi ro |
|---|---|---|---|
| **1. Git commit & Dọn `docs/` + `.local/`** | `docs/**`, `README.md`, `.local/` | Không ảnh hưởng runtime, HTTP, DB hay test. Chỉ cần giữ đúng link nội bộ trong `README.md`, `AGENTS.md`, `SKILL.md`. | **Thấp** |
| **2. Hợp nhất DDL SQLite về `schema.sql`** | `schema.sql`, `database.service.ts`, `roles.repository.ts`, `stations.repository.ts` | Mọi integration test dựng `RolesRepository` / `StationsRepository` độc lập qua `DatabaseService` vẫn tự tạo đủ bảng do `DatabaseService` chạy `schema.sql`. Volume SQLite cũ giữ nguyên dữ liệu nhờ `CREATE TABLE IF NOT EXISTS`. | **Trung bình - Thấp** |
| **3. Khắc phục `R4, R5, R6` + Làm sạch `StaffModule` / DTO** | `dining/*`, `stations/*`, `staff/*`, `roles/*`, `admin/*`, `shifts/*`, `engagement/*` | Nếu **giữ nguyên URL HTTP**, 0 breaking change với Web & E2E. Nếu **đổi URL** (`/api/staff/open` → `/api/staff/dining/open` hoặc xóa `/api/join`), phải sửa Web API calls, `dining.test.ts`, `order.spec.js`, `docs/api-van-hanh.md`. | **Thấp** (giữ URL) / **Cao** (đổi URL) |
| **4. Thống nhất kiến trúc Web + Khắc phục `R1, R2, R3`** | `scripts/build-web.mjs`, `apps/web/src/app/*`, toàn bộ `features/*`, `shared/*` | Chạm toàn bộ UI nên có thể ảnh hưởng locator Playwright (`getByLabel`, `dialog [role=alert]`, button `disabled`, auto-refresh 4s/5s). Cần giữ nguyên text/class/selector phục vụ E2E. | **Trung bình** |
| **5. Chuyển cấu hình Buffet/Rewards ra DB** | `schema.sql`, `dining.service.ts`, `operations.service.ts`, `tables.ts`, `admin/*` | Đụng trực tiếp schema SQLite & giao diện Admin/Tables; đòi hỏi viết migration an toàn và thêm unit/integration/E2E tests. | **Cao** |
| **6. Tooling (`--unused`, `checker.mjs`, Node 24 nvm)** | `scripts/find-reuse.mjs`, `scripts/architecture/checker.mjs`, `package.json` | Chỉ tác động bước `build` / `test:tooling` / CI; không ảnh hưởng logic ứng dụng. | **Thấp** |

---

## 5. Các Phương án Làm & Phương án Refactor (Options Matrix)

Mỗi khu vực đưa ra **nhiều cấp độ phương án** để lựa chọn theo khẩu vị rủi ro và thời gian:

### 5.1. Phương án về Tài liệu (`docs/`) & Lịch sử Git

| Phương án | Cách làm chi tiết | Ưu điểm | Nhược điểm | Khuyến nghị |
|---|---|---|---|---|
| **G1 · Đóng gói & Phân loại sạch (Archive)** | ① Commit working tree hiện tại thành các commit theo chủ đề rõ ràng. ② Chia `docs/` làm 4 thư mục gọn: `docs/engineering/` (chuẩn dev & gate), `docs/architecture/` (`kien-truc.md`, `du-lieu.md`, `api-van-hanh.md`), `docs/operations/` (`nguon-anh.md`, `chong-spam-qr.md`), `docs/archive/` (cất `nghien-cuu-gogi.md`, `ke-hoach-hoan-thien.md`, phần nhật ký cũ của `van-hanh-kiem-thu.md`; gộp/gỡ thông tin lỗi thời ở `thiet-ke-ung-dung.md` và `phan-tang-va-kiem-thu.md`). | Gọn ngay lập tức mà **không mất lịch sử tri thức**; AI agent & người mới nhìn vào biết ngay tài liệu nào đang còn hiệu lực. | Còn 4 thư mục trong `docs/`. | **Khuyên dùng** |
| **G2 · Rút gọn tối đa (Prune mạnh)** | Chỉ giữ `README.md`, `docs/engineering/*`, `docs/du-lieu.md`, `docs/api-van-hanh.md`, `docs/nguon-anh.md`; xóa toàn bộ file khảo sát GoGi, kế hoạch cũ, nhật ký nghiệm thu cũ. | Thư mục `docs/` cực nhẹ (~6 file tổng cộng). | Mất bối cảnh lịch sử nếu cần tra lại lý do nghiệp vụ trước đây (như khảo sát GoGi hoặc benchmark Docker cũ). | Tùy chọn nếu thích tối giản tuyệt đối |

### 5.2. Phương án về Database Schema & Seed

| Phương án | Cách làm chi tiết | Ưu điểm | Nhược điểm | Khuyến nghị |
|---|---|---|---|---|
| **D1 · Hợp nhất DDL về `schema.sql`** | Chuyển 6 bảng từ `RolesRepository` và `StationsRepository` vào `apps/api/src/infrastructure/database/schema.sql`. Giữ seed dữ liệu mặc định (bàn, món mẫu, 3 trạm, `NUONG50`) chạy idempotent ở tầng seed khởi tạo DB (hoặc `DatabaseService` + `StationsRepository.initStations` chỉ chạy `INSERT OR IGNORE`). | Single Source of Truth cho toàn bộ 23 bảng SQLite; dễ đọc ER diagram và dễ viết script kiểm tra schema. | Cần đảm bảo `schema.sql` vẫn giữ `CREATE TABLE IF NOT EXISTS` 100% tương thích DB cũ. | **Khuyên dùng** |
| **D2 · Thêm cấu hình động Buffet/Rewards vào DB** | Tạo bảng `app_settings` / `buffet_plans` trong SQLite + API Admin để sửa giá buffet (`299.000đ`), danh sách món trong gói và tỷ lệ điểm/đổi quà (`20 điểm -> 10.000đ`). | Không phải sửa code khi đổi giá/chính sách quán. | Scope lớn, phải thiết kế thêm UI Admin + test tương thích + thao tác thay đổi schema DB. | **Làm ở đợt tính năng riêng sau** |

### 5.3. Phương án Refactor Backend (`apps/api/src`)

| Phương án | Cách làm chi tiết | Ưu điểm | Nhược điểm | Khuyến nghị |
|---|---|---|---|---|
| **B-Opt1 · Khắc phục nhẹ, giữ nguyên 100% API & URL** | ① Khắc phục `R5` (tách `tablePin` khỏi `order-fingerprint.util.ts`). ② Khắc phục `B4` (siết `redeemSchema` ở `admin.dto.ts` khớp với `OperationsService`, bỏ trùng validation không cần thiết; chuyển `join` lỗi sang `BadRequestException`). ③ Giữ nguyên URL HTTP hiện có, tách phần ủy quyền ở `StaffController` sang `StaffService` (hoặc đưa `open/advance/availability/close-empty/print-confirm` vào controller riêng thuộc `DiningModule` dùng chung prefix `/api/staff` nhưng không import chéo `dining.dto.ts` ở `StaffModule`). ④ Giữ `Health`/`Web` hoặc gộp nhẹ vào `app` module. | **0 breaking change**, sửa an toàn, dọn hết import chéo giữa `StaffModule` và `DiningModule`, AST gate siết được `api-cross-dto`. | Vẫn còn một vài route phẳng kiểu `/api/staff/open`, `/api/staff/quote` (do tương thích client cũ). | **Khuyên dùng** |
| **B-Opt2 · Tái cấu trúc sâu (Full Bounded Context + RESTful + Bỏ Legacy)** | ① Hợp nhất schema (`D1`). ② Bỏ `@Global()` ở `RolesModule`, khai báo `imports: [RolesModule]` tường minh ở mọi module có guard. ③ Tách `KitchenStages` thành contract sạch hoặc tách `Dining` ↔ `Stations` qua tầng điều phối (`Staff`/`OrderWorkflow`) giải quyết `R4`. ④ Xóa `POST /api/join` + `tablePin` + bảng `join_attempts` (hoặc giữ đọc). ⑤ Chuẩn hóa lại toàn bộ URL RESTful (`/api/staff/dining/*`, `/api/staff/cashier/*`, `/api/public/engage/*` vs `/api/staff/engage/*`). | Kiến trúc Backend chuẩn mực 100%, không còn nợ kỹ thuật hay URL lộn xộn. | Đụng chạm nhiều file API + Web + toàn bộ E2E + tài liệu API; phá tương thích nếu có script ngoài đang gọi URL cũ hoặc `/api/join`. | Cân nhắc nếu muốn "làm sạch từ gốc" và chấp nhận cập nhật test/client |
| **B-Opt3 · Khắc phục tối thiểu** | Chỉ hợp nhất `schema.sql` (`D1`) và tách `tablePin` (`R5`), giữ nguyên toàn bộ module/controller/DTO như hiện tại. | Rất ít rủi ro. | Vẫn còn `StaffController` gọi chéo `DiningService` + `dining.dto.ts` và lỗi validation lệch tầng. | Chỉ dùng nếu muốn chốt nhanh |

### 5.4. Phương án Refactor Frontend (`apps/web/src`) & Khắc phục `R1, R2, R3`

| Phương án | Cách làm chi tiết | Ưu điểm | Nhược điểm | Khuyến nghị |
|---|---|---|---|---|
| **F-Opt1 · Chuẩn hóa 1 Event Pipeline + 1 Poll Pipeline + 1 Feature Contract (Recommended)** | ① Hợp nhất cơ chế click về **1 đường duy nhất** (`R1`): bỏ `.onclick =` ghi đè trong `bindActionClick` / `.onsubmit =` trong `bindFormSubmit`, chuyển sang `addEventListener` gắn vào `mount` hoặc hợp nhất vào action dispatcher hỗ trợ khóa `working` toàn cục và ghi lỗi vào `dialog [role=alert]` khi modal đang mở. ② Đồng nhất **1 chuẩn `FeatureScreen`** cho cả 10 feature (`render(ctx)` / `onAction?` / `poll?`), bỏ kiểu IIFE tự đóng lẫn lộn Factory lẫn Function trần. ③ Gom polling ở `bootstrap.ts` (4s) về dùng chung `shared/poll.ts` theo từng màn hình (và bật poll cho màn hình Lễ tân nếu cần). ④ Đồng nhất `<label for/id>` trong `shared/forms.ts` (`R2`), xóa `app.ts` shim 1 dòng (trỏ `build-web.mjs` thẳng vào `app/bootstrap.ts`), chuyển các chỗ nối chuỗi `+` dài ở `kitchen`/`billing`/`tables`/`menu` sang template literal. | Giao diện sạch đồng đều từ gốc tới ngọn; thêm tính năng mới cực kỳ dễ theo 1 khuôn mẫu duy nhất; hết lỗi ghi đè event hay thiếu khóa modal. | Phải chạm 10 file feature + `bootstrap.ts` + `build-web.mjs`, cần chạy kỹ lại toàn bộ E2E. | **Khuyên dùng** |
| **F-Opt2 · Chỉ khắc phục `R1` + `R2`, giữ nguyên 3 kiểu Feature** | Sửa `bindActionClick`/`bindFormSubmit` dùng `addEventListener` + hỗ trợ modal `[role=alert]`, đồng bộ `for/id` trong `forms.ts`, bỏ `app.ts` shim, nhưng giữ nguyên 3 pattern (IIFE / Factory / Function) hiện tại ở 10 feature. | Phạm vi sửa hẹp hơn (`shared/` + `bootstrap.ts`), ít rủi ro. | 10 feature vẫn theo 3 kiểu viết khác nhau (`C1`), khó áp 1 mẫu chuẩn khi dự án to dần. | Phương án dự phòng an toàn |

### 5.5. Phương án Tooling, Gate & Môi trường

| Phương án | Cách làm chi tiết | Ưu điểm | Nhược điểm | Khuyến nghị |
|---|---|---|---|---|
| **T1 · Nâng cấp script nội bộ (Zero new dependencies)** | ① Cài Node `24.19.0` qua `nvm`. ② Thêm cờ `--unused` vào `scripts/find-reuse.mjs` bằng TypeScript Compiler API để báo export/file không ai dùng (và tích hợp cảnh báo vào `test:tooling` hoặc review). ③ Nếu áp dụng `B-Opt1`, thêm rule `api-cross-dto` vào `scripts/architecture/checker.mjs`. ④ Thêm `.editorconfig` (không tự động format hàng loạt nếu chưa cho phép). | Không phình `package.json`/`node_modules`, chạy cực nhanh (< 500ms). | Tự bảo trì logic quét `--unused` thay vì dùng thư viện lớn. | **Khuyên dùng** |
| **T2 · Dùng thêm bộ công cụ chuẩn công nghiệp (`knip` + `prettier`)** | Cài `knip` kiểm tra dead code/dependencies và `prettier` chuẩn hóa format code toàn repo. | Chuẩn mực cao, ít phải tự viết script scan dead code. | Thêm `devDependencies`, lần chạy Prettier đầu tiên tạo diff lớn trên toàn repo (cần user cho phép rõ ràng theo rule hiện hành). | Tùy chọn nếu anh đồng ý format lại toàn bộ repo 1 lần |

---

## 6. Bảng phân loại Khả thi: Cái nào LÀM ĐƯỢC NGAY vs KHÔNG NÊN LÀM

| Nhóm | Hạng mục cụ thể | Lý do |
|---|---|---|
| **LÀM ĐƯỢC NGAY** *(An toàn cao, giải quyết triệt để cảm giác lộn xộn)* | 1. Cài Node `24.19.0` qua `nvm` & chốt commit Git theo phase.<br>2. Dọn & phân loại `docs/` (`engineering/`, `architecture/`, `operations/`, `archive/`) + xóa thông tin lỗi thời ở `thiet-ke-ung-dung.md`, `van-hanh-kiem-thu.md`.<br>3. Hợp nhất toàn bộ DDL vào `schema.sql` (giữ `IF NOT EXISTS`).<br>4. Khắc phục `R1` (1 luồng click + `addEventListener` + hỗ trợ modal alert), `R2` (`for/id` thống nhất ở `forms.ts`), `R3` (1 `FeatureScreen` pattern + 1 `poll` + bỏ `app.ts` shim + template literal).<br>5. Khắc phục `R5` (tách `tablePin`), `B2` (tách `StaffController` không import chéo `dining.dto.ts`), `B4` (đồng bộ `redeemSchema`), thêm `find:reuse --unused` và rule `api-cross-dto`. | Không làm đổi hợp đồng HTTP hoặc hành vi người dùng; test `unit`/`integration`/`E2E` bảo vệ toàn bộ; giảm mạnh sự rời rạc giữa các file cũ và mới. |
| **LÀM CÓ ĐIỀU KIỆN** *(Cần anh chốt chủ trương vì chạm nghiệp vụ hoặc API cũ)* | 1. Gỡ bỏ hoàn toàn `POST /api/join` + `tablePin` + bảng `join_attempts`.<br>2. Đổi URL HTTP RESTful đồng bộ (`/api/staff/open` → `/api/staff/dining/open`, tách route public/staff ở `engage`).<br>3. Bỏ `@Global()` trên `RolesModule` (phải sửa thêm các integration test như `EngagementTestApp` để import `RolesModule`).<br>4. Đưa giá buffet (`299.000đ`), danh sách món gói, điểm thưởng ra DB + màn hình Admin.<br>5. Chạy Prettier format lại toàn bộ codebase 1 lượt. | Đòi hỏi thay đổi hợp đồng test/API/DB hoặc tạo diff format lớn toàn dự án; không nên tự ý làm khi chưa chốt scope. |
| **KHÔNG NÊN LÀM** *(Over-engineering, lợi bất cập hại ở quy mô hiện tại)* | 1. Chuyển frontend sang React/Next/Tailwind hoặc áp full Feature-Sliced Design 6 tầng (`entities`/`widgets`/`pages`).<br>2. Tách microservices hoặc event bus Redis/Kafka thay cho Modular Monolith SQLite.<br>3. Viết `BaseRepository<T>` / `BaseService<T>` generic che giấu SQL của từng module.<br>4. Tách `shared/contracts` thành workspace npm package riêng khi chỉ có 1 app duy nhất. | Thêm độ phức tạp khổng lồ mà không giải quyết vấn đề kinh doanh hiện tại; đi ngược lại [ADR 0001](decisions/0001-modular-monolith.md). |

---

## 7. Lộ trình thực thi đề xuất (Phased Execution Plan)

Mỗi phase kết thúc bằng **Git commit riêng** và chạy trọn bộ gate (`npm run check:architecture`, `npm run typecheck`, `npm run build`, `npm test`, `CHROME_CHANNEL=chrome npm run test:e2e`):

- **Phase 0 — Chốt mốc Git & Môi trường:** Cài Node `24.19.0` qua `nvm`; commit toàn bộ trạng thái đạt kiểm thử hiện tại làm mốc nền.
- **Phase 1 — Dọn `docs/` & `.local/`:** Phân loại tài liệu, sửa/lưu trữ nội dung lỗi thời, cập nhật link ở `README.md` và `project-structure.md`.
- **Phase 2 — Khắc phục & Chuẩn hóa Backend + DB:** Hợp nhất `schema.sql` (`D1`), áp dụng `B-Opt1` (hoặc `B-Opt2` nếu anh chọn), sửa `R4`/`R5` và siết `checker.mjs`.
- **Phase 3 — Chuẩn hóa Frontend:** Áp dụng `F-Opt1` (hoặc `F-Opt2`), khắc phục triệt để `R1`, `R2`, `R3`, chạy toàn bộ E2E chứng minh UI/modal/retry/poll giữ nguyên hành vi.
- **Phase 4 — Hoàn thiện Tooling:** Thêm `find:reuse --unused`, cập nhật lần cuối `project-structure.md` & `reuse-catalog.md` để khớp 100% thực tế.

---

## 8. Checklist Review & Chốt quyết định

Anh xem và chọn giúp em phương án cho 7 mục dưới đây trước khi em bắt tay sửa:

1. **Mốc Git (Phase 0):** Đồng ý cài `nvm install 24.19.0` và commit phần hiện tại thành mốc sạch trước khi dọn tiếp?
2. **Tài liệu `docs/`:** Chọn **G1** (phân 4 thư mục + cất lịch sử vào `docs/archive/`) hay **G2** (xóa hẳn các tài liệu cũ/nhật ký nghiệm thu)?
3. **Database Schema:** Chọn **D1** (gom 6 bảng ở `RolesRepository`/`StationsRepository` về `schema.sql`, giữ nguyên `IF NOT EXISTS`)? Và ở tương lai có làm **D2** (cấu hình buffet/điểm trong DB) không?
4. **Backend Refactor:** Chọn **B-Opt1** (làm sạch nội bộ, sửa `R5`/`B2`/`B4`, giữ nguyên URL & `/api/join`), **B-Opt2** (sửa sâu cả URL RESTful, bỏ `@Global() RolesModule`, bỏ `/api/join`), hay **B-Opt3** (chỉ gom `schema.sql` + tách `tablePin`)?
5. **Frontend Refactor:** Chọn **F-Opt1** (thống nhất cả 10 feature về 1 pattern + 1 luồng click có lock/modal + 1 `poll` + template literal + bỏ `app.ts` shim) hay **F-Opt2** (chỉ vá `R1`/`R2` ở `shared/`, giữ nguyên 3 kiểu feature)?
6. **Xử lý `R4` (`ORDER_STAGES`):** Giữ `ORDER_STAGES` ở `stations.types.ts` (vì `dining` vốn đã import `StationsService`), hay chuyển vào một module/contract trung tâm (vd. `dining` cung cấp còn `stations` chỉ nhận tham số, hoặc chuyển phần điều phối sang `Staff`)?
7. **Tooling & Formatting:** Chọn **T1** (thêm `--unused` nội bộ + `.editorconfig`, không format code cũ) hay **T2** (cài `knip` + `prettier` và format đồng bộ 1 lượt)?
