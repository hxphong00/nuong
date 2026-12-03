# Kiến trúc & Sơ đồ Cấu trúc Dự án Bếp Than

Tài liệu này là bản đồ cấu trúc nguồn (code map theo chuẩn `ARCHITECTURE.md` kết hợp C4) của repository `bep-than`. Quyết định nền tảng xem [ADR 0001](decisions/0001-modular-monolith.md); quy trình lọc thay đổi xem [change-process.md](change-process.md); danh mục API dùng chung xem [reuse-catalog.md](reuse-catalog.md).

## 1. Bối cảnh & Container (C4 Level 1–2)

Hệ thống chạy dạng **Modular Monolith** trên Node.js 24 + NestJS 11 + SQLite, phục vụ cả API JSON và giao diện TypeScript thuần đóng gói bằng `esbuild`.

```mermaid
flowchart LR
    Guest["Khách tại bàn / Đặt bàn\n(Mobile Browser)"] -->|HTML/JS/CSS & HTTP /api| API["API & Web Host\n(NestJS 11 · main.ts)"]
    Staff["Phục vụ · Bếp · Thu ngân · Quản lý\n(Desktop / Tablet Browser)"] -->|HTML/JS/CSS & HTTP /api/staff| API
    API -->|Sync SQL & Savepoints| DB[("SQLite WAL\n(restaurant.sqlite3)")]
    Printer["Worker In Độc lập\n(NestJS Context · printer.ts)"] -->|Poll & Lease Jobs| DB
    Printer -->|lp CLI / IPP| CUPS["Máy chủ CUPS"]
```

## 2. Kiến trúc được chọn

- **Backend (`apps/api/src`) — NestJS Modular Monolith**: chia theo domain module (`modules/<tên>`), bên trong tách `controllers → services → repositories → database`. Hạ tầng kỹ thuật thuần đặt tại `common/` (không phụ thuộc domain/DB); persistence đặt tại `infrastructure/database/`.
- **Frontend (`apps/web/src`) — Feature-First TypeScript**: `app/` ghép màn hình và điều hướng; `features/<tên>/` sở hữu model, render và xử lý sự kiện của từng mảng; `shared/` cung cấp HTTP client, DOM, form, UI primitive và hợp đồng dữ liệu dùng lại.

## 3. Sơ đồ cây thư mục chuẩn

```text
nuong/
├── AGENTS.md                              # Quy tắc bắt buộc cho AI agent trước khi sửa mã
├── .agents/skills/nuong-change-gate/      # Skill dự án (SKILL.md + agents/openai.yaml)
├── apps/
│   ├── api/
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── main.ts                    # Bootstrap HTTP, Helmet/CSP, static web, filter
│   │       ├── printer.ts                 # Bootstrap worker in độc lập
│   │       ├── app.module.ts              # Ghép toàn bộ module NestJS
│   │       ├── common/                    # Kỹ thuật thuần dùng chung (không domain, không DB)
│   │       │   ├── filters/               # ApiExceptionFilter (chuẩn hóa lỗi HTTP & 409)
│   │       │   ├── pipes/                 # ZodValidationPipe (lỗi theo trường issues)
│   │       │   ├── utils/                 # auth-header, credentials, crypto, date-time, guest-url, id, normalized-code
│   │       │   ├── validation/            # identifier.schema.ts
│   │       │   └── tests/                 # architecture.test.ts + unit/ (technical-utils, guest-url)
│   │       ├── infrastructure/
│   │       │   └── database/              # DatabaseModule, DatabaseService, UnitOfWork, schema.sql + integration tests
│   │       └── modules/
│   │           ├── dining/                # Phiên bàn, QR, gọi món, buffet, xác nhận 409 (DiningController + DiningStaffController)
│   │           ├── staff/                 # Dashboard tổng hợp, tra điểm và điều phối quote/checkout
│   │           ├── operations/            # Thu tiền, hóa đơn, voucher, tích/đổi điểm, báo cáo
│   │           ├── roles/                 # Tài khoản, phân quyền, StaffGuard, @RequirePermission, actor request
│   │           ├── shifts/                # Mở/đóng ca, thu chi quỹ và hoàn tiền
│   │           ├── stations/              # Chia trạm bếp, phiếu trạm và đồng bộ tiến độ
│   │           ├── admin/                 # Quản lý món, chiến dịch voucher, đổi điểm, tra cứu phiếu
│   │           ├── engagement/            # Đặt bàn, hỗ trợ tại bàn, biên nhận sau bữa và đánh giá
│   │           ├── printing/              # Hàng đợi in, CUPS adapter và định dạng phiếu bếp
│   │           ├── health/                # Healthcheck DB
│   │           └── web/                   # Phục vụ index.html cho / và /staff
│   └── web/
│       ├── tsconfig.json
│       ├── public/                        # index.html, style.css, images/, vendor/
│       └── src/
│           ├── app/
│           │   ├── bootstrap.ts           # Entry duy nhất cho esbuild: ghép FeatureScreen, state vòng ngoài, polling
│           │   └── navigation.ts          # Danh sách menu theo vai trò & quyền
│           ├── features/
│           │   ├── accounts/accounts.ts   # Tạo/khóa/mở tài khoản nhân viên
│           │   ├── admin/admin.ts         # Danh mục, chiến dịch voucher, đổi điểm, lịch sử phiếu
│           │   ├── auth/auth.ts           # Đăng nhập tài khoản/mã quản lý & đăng xuất
│           │   ├── billing/billing.ts     # Tạm tính, thu tiền mặt và báo cáo
│           │   ├── engagement/engagement.ts # Đặt bàn, gọi phục vụ, biên nhận và đánh giá
│           │   ├── kitchen/kitchen.ts     # Màn hình bếp tổng và in phiếu
│           │   ├── ordering/              # Thực đơn, CartModel, ảnh món, gọi món & xác nhận 409
│           │   ├── shifts/shifts.ts       # Mở/đóng ca, quỹ và hoàn tiền
│           │   ├── stations/stations.ts   # Phiếu trạm và phân công món vào trạm
│           │   └── tables/tables.ts       # Sơ đồ bàn, mở bàn, QR phiên & QR cố định
│           └── shared/
│               ├── api.ts                 # HTTP client cấu hình bằng context + ApiError
│               ├── auth.ts                # Lưu phiên & can(permission) phía UI
│               ├── contracts.ts           # Hợp đồng kiểu dữ liệu web dùng giữa nhiều feature
│               ├── dom.ts                 # element, esc, notice, mountView, runWithDisabledButton, isActionBusy
│               ├── format.ts              # money, message, dateTime, timeOnly
│               ├── forms.ts               # textInput, moneyInput, textareaInput, selectInput, booleanSelect, bindFormSubmit
│               ├── order-workflow.ts      # NEXT_ORDER_STATUS, ADVANCE_ORDER_LABEL, canAdvanceOrder
│               ├── poll.ts                # poll gắn vòng đời mount & startBackgroundPoll dùng chung
│               ├── request-id.ts          # requestId, persistedRequestKey, clearRequestKey
│               └── ui.ts                  # FeatureScreen, FeatureContext, dataButton, actionButton, modal, itemLines, receiptLines, statCards, bindActionClick
├── scripts/
│   ├── architecture/                      # checker.mjs (AST gate) + checker.test.mjs
│   ├── tests/                             # find-reuse.test.mjs, web-api.test.mjs, web-cart.test.mjs, web-shared.test.mjs
│   ├── check-architecture.mjs             # CLI gate ranh giới kiến trúc
│   ├── find-reuse.mjs                     # Tìm symbol, trùng (--duplicates), Type-2 (--similar) và export thừa (--unused)
│   ├── test.mjs                           # Chạy unit/integration/architecture tests đã biên dịch
│   ├── build-web.mjs / clean.mjs / copy-schema.mjs
│   ├── serve-e2e.mjs / start-lan.mjs / import-local.mjs
├── tests/order.spec.js                    # Playwright E2E qua trình duyệt và HTTP
├── docs/
│   ├── engineering/                       # project-structure.md, reuse-catalog.md, change-process.md, skills-research.md, research-codebase-audit.md, decisions/
│   ├── architecture/                      # kien-truc.md, du-lieu.md, api-van-hanh.md, thiet-ke-ung-dung.md
│   ├── operations/                        # van-hanh-kiem-thu.md, chong-spam-qr.md, nguon-anh.md
│   └── archive/                           # nghien-cuu-gogi.md, ke-hoach-hoan-thien.md, phan-tang-va-kiem-thu.md, lich-su-nghiem-thu.md
├── db/target.sql                          # Thiết kế PostgreSQL đích (nhiều chi nhánh)
└── .github/workflows/test.yml             # CI Node, Docker và kiểm tra DDL PostgreSQL
```

`node_modules`, `dist`, `test-results`, `.env` và `.local/` là dữ liệu sinh ra hoặc cục bộ, không thuộc kiến trúc mã nguồn.

## 4. Cấu trúc chuẩn bên trong Module & Feature

### Module API (`apps/api/src/modules/<feature>/`)

```text
<feature>/
├── <feature>.module.ts    # Chỉ export service công khai (và guard/decorator nếu là roles)
├── controllers/           # Route, guard, ZodValidationPipe và gọi service
├── dto/                   # Zod schema và DTO cho đầu vào HTTP
├── services/              # Nghiệp vụ use case và điều phối UnitOfWork.transaction
├── repositories/          # SQL có tham số và ánh xạ dữ liệu của riêng owner
├── types/                 # Kiểu nghiệp vụ và hằng số domain (vd ORDER_STAGES)
├── utils/                 # Helper thuần nội bộ chỉ module này sở hữu (*.util.ts)
└── tests/
    ├── unit/              # Test logic service/util với repository giả lập
    └── integration/       # Test SQLite thật, rollback và/hoặc HTTP Nest
```

Chỉ tạo thư mục khi có mã thực tế. Không tạo file chung chung tên `utils.ts`, `helpers.ts`, `common.ts`, `shared.ts` (đã bị AST gate chặn). Khi một service lớn lên, tách thành các sub-service theo use case hoặc policy thuần trong `services/` / `utils/`, giữ API công khai trong `<feature>.module.ts` nhỏ gọn.

### Feature Web (`apps/web/src/features/<feature>/`)

- Mọi feature xuất hàm factory trả về hợp đồng thống nhất `FeatureScreen` (`{ render, handleAction? }`).
- Feature nhỏ: một file `<feature>.ts` trùng tên thư mục (ví dụ `accounts/accounts.ts`, `auth/auth.ts`).
- Feature phức tạp (như `ordering/`): tách nội bộ thành model thuần có thể unit-test độc lập (`cart-model.ts`), phần render (`menu.ts`), dữ liệu tĩnh (`menu-images.ts`) và bộ điều phối sự kiện (`ordering.ts`).

## 5. Biểu đồ phụ thuộc tầng & giữa các Module

### Chiều phụ thuộc các tầng

```mermaid
flowchart TD
    WA["Web app (bootstrap · navigation)"] --> WF["Web features/*"]
    WA --> WS["Web shared/*"]
    WF --> WS
    WF -.->|HTTP JSON /api| CT["API controller + StaffGuard + ZodValidationPipe"]
    CT --> SV["Feature service"]
    SV --> RP["Feature repository"]
    SV --> UOW["UnitOfWork"]
    RP --> DB["DatabaseService"]
    UOW --> DB
    CT --> CM["API common kỹ thuật"]
    SV --> CM
    SV --> PUB["Service/Types công khai của module khác"]
    DB --> SQL[("SQLite")]
```

### Quan hệ phụ thuộc giữa các NestJS Modules hiện hành

```mermaid
flowchart LR
    App["AppModule"] --> Staff["StaffModule"]
    App --> Admin["AdminModule"]
    App --> Dining["DiningModule"]
    App --> Operations["OperationsModule"]
    App --> Stations["StationsModule"]
    App --> Roles["RolesModule (@Global)"]
    App --> Shifts["ShiftsModule"]
    App --> Engagement["EngagementModule"]
    App --> Health["HealthModule"]
    App --> Web["WebModule"]
    Staff --> Dining
    Staff --> Operations
    Admin --> Operations
    Dining --> Stations
    Printer["Printer Context"] --> Printing["PrintingModule"]
```

`DatabaseModule` và `RolesModule` là `@Global()`: mọi controller dùng `StaffGuard` và `@RequirePermission` của `RolesModule`, mọi repository dùng `DatabaseService` và service dùng `UnitOfWork` của `DatabaseModule`.

## 6. Ma trận Ownership (Nghiệp vụ ↔ API ↔ Web ↔ Kiểm thử)

| Nghiệp vụ | API Module | Web Feature | Kiểm thử chính |
|---|---|---|---|
| Bàn, QR, gọi món, buffet, xác nhận 409 | `modules/dining` | `features/tables`, `features/ordering`, `features/kitchen` | `dining/tests/*`, `web-cart.test.mjs`, `order.spec.js` |
| Chia trạm & phiếu trạm bếp | `modules/stations` | `features/stations` | `stations/tests/*`, `order.spec.js` |
| Thu ngân, voucher, điểm, báo cáo | `modules/operations`, `modules/staff` | `features/billing` | `operations/tests/*`, `staff/tests/*`, `order.spec.js` |
| Danh mục, chiến dịch voucher, đổi điểm, lịch sử phiếu | `modules/admin` | `features/admin` | `admin/tests/*`, `order.spec.js` |
| Ca làm việc, thu chi quỹ, hoàn tiền | `modules/shifts` | `features/shifts` | `shifts/tests/*`, `order.spec.js` |
| Tài khoản nhân viên & phân quyền | `modules/roles` | `features/auth`, `features/accounts` | `roles/tests/*`, `order.spec.js` |
| Đặt bàn, yêu cầu phục vụ, biên nhận & đánh giá | `modules/engagement` | `features/engagement` | `engagement/tests/*`, `order.spec.js` |
| Hàng in CUPS độc lập | `modules/printing` | (xem trạng thái qua `kitchen`) | `dining/tests/integration/dining.test.ts` |

## 7. Bất biến kiến trúc & Cổng kiểm tra tự động (`npm run check:architecture`)

AST checker (`scripts/architecture/checker.mjs`) và test Nest (`apps/api/src/common/tests/architecture.test.ts`) chặn các vi phạm sau ngay ở bước `npm run build` và CI:

1. `api-common-feature` & `api-common-infrastructure`: `common/` không import module nghiệp vụ hoặc `infrastructure/`.
2. `api-cross-repository`, `api-cross-internal` & `api-cross-dto`: module A không import `repositories/`, `utils/`, `adapters/`, `controllers/`, hoặc `dto/` của module B (kể cả qua barrel/alias).
3. `api-controller-repository`, `api-direct-database`, `api-persistence-symbol`, `api-inline-sql`: controller chỉ gọi service; SQL và `DatabaseService` chỉ nằm ở `repository` hoặc `infrastructure`.
4. `api-module-cycle`, `web-feature-cycle`, `import-cycle`: không có vòng phụ thuộc ở cấp file hoặc cấp module/feature.
5. `web-shared-feature`, `web-feature-private`, `web-feature-app`: `shared/` không import `app/` hoặc `features/`; các feature không import nội bộ của nhau (trừ gateway `index.ts` nếu được thiết kế công khai).
6. `generic-bucket-filename`: cấm tạo các file tên chung chung (`utils.ts`, `helpers.ts`, `helper.ts`, `common.ts`, `common.service.ts`, `shared.ts`, `misc.ts`).
7. Kiểm tra NestJS `@Module`: mọi service dùng liên module phải nằm trong `exports` của module sở hữu.
