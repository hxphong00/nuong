# Bộ lọc yêu cầu và quy trình thay đổi

Mục tiêu là tìm đúng nơi sửa, tái sử dụng đúng ngữ nghĩa, cô lập legacy ngoài phạm vi khi tách `common`/`shared`, và giữ kiến trúc sạch khi dự án lớn dần. Quy trình này áp dụng cho mọi người phát triển và AI agent; [AGENTS.md](../../AGENTS.md) là điểm vào bắt buộc của repository.

## 1. Luồng xử lý qua Bộ lọc 5 nhánh

```mermaid
flowchart TD
    A["Yêu cầu mới / Thay đổi chức năng"] --> B["1. Xác định hành vi, owner và phần ngoài phạm vi"]
    B --> C["2. Tìm mã hiện có: catalog + grep/rg + find:reuse --similar"]
    C --> D{"3. Đánh giá tái sử dụng & ngữ nghĩa"}
    D -->|"Đã có đúng hợp đồng"| E["Nhánh 1 · REUSE: Gọi lại API hiện có"]
    D -->|"Có owner đúng nhưng thiếu nhánh nhỏ"| F["Nhánh 2 · EXTEND: Mở rộng owner + test tương thích"]
    D -->|"Chưa có, xác định hay gặp (>= 2 nơi)"| G["Nhánh 3 · EXTRACT NEW: Tách common/shared mới + test"]
    D -->|"Đã có ở chỗ khác nhưng chưa tách common"| H{"Phạm vi cho phép sửa caller cũ?"}
    H -->|"Có"| I["Nhánh 4a · EXTRACT + MIGRATE: Tách shared/common + chuyển caller + regression test"]
    H -->|"Không (khóa code cũ)"| J["Nhánh 4b · EXTRACT + ISOLATE LEGACY: Tạo common/shared cho phần mới, GIỮ NGUYÊN code cũ + ghi catalog"]
    D -->|"Mới dùng 1 chỗ, chưa rõ tái sử dụng"| K["Nhánh 5 · DOMAIN-LOCAL: Giữ trong feature (tách file nội bộ nếu lớn)"]
    E --> L["4. Chạy gate kiến trúc + TDD/tests + cập nhật docs nếu đổi cấu trúc"]
    F --> L
    G --> L
    I --> L
    J --> L
    K --> L
```

## 2. Preflight bắt buộc trước khi viết mã

Ghi ngắn gọn trong cập nhật công việc, PR hoặc phản hồi trước khi sửa mã (không tạo thêm file tài liệu riêng cho từng yêu cầu):

```text
Hành vi cần đổi:
Feature/owner:
Đã tìm: từ khóa + đường dẫn:symbol + caller/test liên quan
Quyết định: reuse | extend | extract-new | extract-migrate | extract-keep-legacy | domain-local
Lý do và ranh giới ngữ nghĩa:
Caller cũ được chuyển (trong phạm vi):
Caller cũ giữ nguyên (legacy ngoài phạm vi):
Kiểm thử cần chạy:
```

Ví dụ: “Thêm xác nhận gọi lại” phải kiểm `DiningService.order`, fingerprint/idempotency, repository đọc món cũ và `CartModel` trước khi thêm endpoint hoặc bộ nhớ lịch sử mới.

## 3. Bảng quyết định chọn vị trí mã

| Tình huống thực tế | Quyết định | Hành động chuẩn |
|---|---|---|
| Đã có hàm/service/primitive đúng hợp đồng | **Reuse** | Dùng trực tiếp qua API công khai (hoặc Nest `exports`), không viết lại hay tạo wrapper đổi tên |
| Có owner đúng nhưng thiếu option/nhánh nhỏ | **Extend** | Mở rộng ở owner hiện có, giữ tương thích ngược cho caller cũ, viết test cho nhánh mới |
| Chưa có trong repo nhưng xác định rõ sẽ hay gặp ở >= 2 nơi | **Extract-New** | Đặt vào `apps/api/src/common/` (kỹ thuật thuần) hoặc `apps/web/src/shared/` với tên theo trách nhiệm cụ thể + unit test |
| Thấy logic đã có ở feature A (hoặc 2 chỗ khác), nhưng yêu cầu KHÔNG cho sửa code cũ | **Extract-Keep-Legacy** | Nếu là kỹ thuật thuần: tạo helper ở `common`/`shared`, test đầy đủ, **giữ nguyên feature A** và ghi rõ caller chưa migrate trong [reuse-catalog.md](reuse-catalog.md). Nếu là nghiệp vụ của feature A: gọi API công khai của A, không rút nghiệp vụ lên `common` |
| Thấy logic trùng ở >= 2 nơi và phạm vi cho phép dọn dẹp | **Extract-Migrate** | Tách ra `common`/`shared`, chuyển các caller đã xác minh, chạy lại test toàn bộ caller bị ảnh hưởng |
| Logic chỉ phục vụ 1 feature hiện tại, mới phỏng đoán "có thể dùng sau" | **Domain-Local** | Giữ ngay trong `modules/<feature>` hoặc `features/<feature>` (YAGNI). Không dựng trước abstraction chung |
| Hai đoạn code nhìn giống nhau nhưng khác giới hạn/thông báo/ràng buộc bảo mật | **Domain-Local** | Giữ riêng ở từng domain; chỉ chia sẻ primitive thuần túy phía dưới nếu thật sự đồng nhất |

## 4. Chiến lược khi tính năng lớn hoặc phức tạp dần

Khi một tính năng phình to, tuyệt đối không dồn tất cả vào 1 file service hay 1 file UI khổng lồ, nhưng cũng không chia máy móc theo số dòng:

1. **Backend (NestJS Module)**:
   - Giữ `Controller` mỏng (chỉ route, guard, pipe, gọi service).
   - Tách nghiệp vụ lớn thành các sub-service theo use-case trong `services/` hoặc các quy tắc tính toán thuần (pure domain policies) trong `utils/` nội bộ module.
   - Giữ `<feature>.module.ts` `exports` càng ít càng tốt (chỉ facade service công khai cho module khác).
2. **Frontend (Feature-First)**:
   - Tách `model` thuần TypeScript (không phụ thuộc DOM, test được bằng `node --test` qua `esbuild` như `cart-model.ts`).
   - Tách hàm dựng HTML/view (`menu.ts`) khỏi phần gọi API và xử lý sự kiện (`ordering.ts`).
   - State nghiệp vụ phức tạp giữ trong feature hoặc `app/bootstrap.ts`; **không đẩy state/nghiệp vụ feature vào `shared/`**.
3. **Thay đổi kiến trúc lớn**:
   - Nếu tách module mới, đổi luồng phụ thuộc hoặc đổi cơ sở lưu trữ, viết thêm ADR ngắn trong `docs/engineering/decisions/` (vấn đề, lựa chọn, quyết định, hệ quả).

## 5. Cổng tự động hóa & Kiểm chứng

- `npm run find:reuse -- <từ-khóa>`: tìm symbol theo tên/đường dẫn.
- `npm run find:reuse -- --duplicates`: tìm các thân hàm giống hệt nhau (Type-1).
- `npm run find:reuse -- --similar`: tìm các thân hàm giống cấu trúc dù đổi tên biến/chuỗi/số (Type-2 AST clone).
- `npm run find:reuse -- --unused`: phát hiện các export không có importer trong production và tests.
- `npm run check:architecture`: chạy trong `npm run build` và CI; kiểm tra AST ranh giới tầng (bao gồm `api-cross-dto`, `api-cross-internal`), module/feature cycles và cấm file tên chung chung (`utils.ts`, `helpers.ts`, `common.ts`, `shared.ts`).
- Không công cụ tĩnh nào tự quyết định thay ngữ nghĩa nghiệp vụ: vẫn bắt buộc đọc caller/test và chạy `npm run test:tooling`, `npm test`, và `npm run test:e2e` khi đụng luồng giao diện/HTTP quan trọng.
