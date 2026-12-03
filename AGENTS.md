# Quy tắc phát triển Bếp Than

Áp dụng cho toàn bộ repository. Đọc [cấu trúc](docs/engineering/project-structure.md), [catalog tái sử dụng](docs/engineering/reuse-catalog.md) và [bộ lọc yêu cầu](docs/engineering/change-process.md) trước khi thêm/sửa hành vi hoặc mở rộng module.

## Bộ lọc bắt buộc trước khi viết mã

1. Xác định hành vi cần đổi, module/feature sở hữu và phần ngoài phạm vi.
2. Tìm mã hiện có theo tên nghiệp vụ, từ đồng nghĩa, endpoint, type và helper (`grep`/`rg`, `npm run find:reuse -- <từ-khóa>`, và `npm run find:reuse -- --similar` khi kiểm trùng cấu trúc). Đọc cả caller và test trước khi kết luận.
3. Ghi preflight ngắn (đường dẫn/symbol đã tìm, quyết định trong 5 nhánh dưới đây, lý do và phạm vi caller cũ):
   - **Reuse**: Đã có đúng hợp đồng -> gọi lại trực tiếp API công khai/service export, không viết thêm hoặc bọc wrapper.
   - **Extend**: Đúng owner nhưng thiếu nhánh nhỏ -> mở rộng owner, giữ tương thích caller cũ và thêm test.
   - **Extract-New**: Chưa có nhưng xác định rõ sẽ hay gặp ở >= 2 nơi -> đặt vào `common/` (kỹ thuật thuần API) hoặc `shared/` (UI/trình duyệt) với tên rõ trách nhiệm + unit test.
   - **Extract-Keep-Legacy / Extract-Migrate**: Thấy logic đã có ở chỗ khác nhưng chưa tách `common`/`shared`. Nếu ngoài phạm vi sửa code cũ: tách bản `common`/`shared` sạch sẽ cho phạm vi mới (nếu là nghiệp vụ thì gọi service owner, không kéo nghiệp vụ vào `common`), **không sửa caller cũ**, ghi rõ legacy chưa chuyển vào catalog/báo cáo và không tuyên bố đã hết trùng lặp. Chỉ chuyển caller cũ khi nằm trong phạm vi yêu cầu.
   - **Domain-Local**: Mới dùng 1 chỗ và chưa rõ tái sử dụng -> giữ trong feature sở hữu; tách model/render/use-case nội bộ khi feature lớn lên.

## Ranh giới mã

- API: `controller → service → repository → database`. Controller không gọi repository/SQLite; SQL ở repository hoặc `infrastructure/database`.
- `apps/api/src/common` chỉ chứa kỹ thuật thuần dùng chung; không import `modules/` hoặc `infrastructure/`. Phân quyền thuộc `modules/roles`.
- Module API dùng service/types công khai của module khác qua Nest `exports`/`imports`; không import `repositories/`, `utils/`, `adapters/`, `controllers/` hoặc `dto/` của module khác; không tạo vòng phụ thuộc giữa các module.
- Web: `app/` ghép feature; `features/<tên>/` sở hữu hành vi; `shared/` thuần hạ tầng/UI primitive và không import `app/` hoặc `features/`. Các feature không deep-import nội bộ của nhau và không tạo vòng phụ thuộc.
- Cấm tạo file chung chung (`utils.ts`, `helpers.ts`, `helper.ts`, `common.ts`, `common.service.ts`, `shared.ts`, `misc.ts`). Đặt tên theo trách nhiệm cụ thể.
- Không tạo barrel `index.ts` hàng loạt; không thêm generic base repository, hệ thống plugin, cache hay package mới chỉ để giảm số dòng.

## Giữ tương thích & Kiểm chứng

- Không tự ý đổi HTTP routes, nhãn UI phục vụ E2E, schema SQLite, token, fingerprint/idempotency, PBKDF2 format, transaction đồng bộ hoặc file `.env` / dữ liệu bán hàng.
- Áp dụng TDD khi viết/tách code: test chứng minh trước/cùng lúc với cài đặt.
- Chạy `npm run check:architecture`, `npm run build` và nhóm test liên quan (`test:tooling`, `test:unit`, `test:integration`, `test:e2e` khi đổi luồng UI/HTTP chính). Không nới rule hoặc bỏ gate để build qua.
- Cập nhật `project-structure.md` nếu đổi thư mục/phụ thuộc; cập nhật `reuse-catalog.md` nếu thêm API dùng chung hoặc để lại legacy chưa chuyển.
