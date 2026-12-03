# Khảo sát skill và chuẩn kiến trúc

Khảo sát ngày 03/12/2026 từ nguồn tài liệu gốc và các chuẩn cộng đồng cho kiến trúc dự án & quy trình chống trùng lặp của AI coding agent.

| Nguồn / Chuẩn tham khảo | Nguyên tắc cốt lõi | Cách áp dụng cho Bếp Than |
|---|---|---|
| [matklad: ARCHITECTURE.md](https://matklad.github.io/2021/02/06/ARCHITECTURE.md.html) & **C4 Model** | Bản đồ mã nguồn (codemap) ổn định ở cấp container/module, giải thích ranh giới và bất biến kiến trúc ít bị lỗi thời | Chuẩn hóa [project-structure.md](project-structure.md) gồm C4 container, cây thư mục, ma trận ownership, biểu đồ module và AST invariants |
| [NestJS Modular Monolith](https://docs.nestjs.com/modules) & [Circular Dependency](https://docs.nestjs.com/fundamentals/circular-dependency) | Module đóng gói theo bounded context; giao tiếp liên module qua `exports`/`imports` của service; cấm vòng phụ thuộc | Giữ controller/service/repository theo module; tách `RolesModule` (`StaffGuard`) khỏi `common`; AST gate chặn vòng file & vòng module |
| [Feature-Sliced Design (FSD)](https://feature-sliced.design/) | Phân tầng frontend một chiều `app → features → shared`, cô lập theo feature, `shared` thuần hạ tầng | Áp dụng biến thể gọn cho TypeScript thuần (`app/`, `features/`, `shared/`) không thêm framework/entities rỗng |
| [reuse-before-build pattern](https://github.com/agentskills) & [wshobson/agents: refactor-clean](https://github.com/wshobson/agents/blob/main/plugins/code-refactoring/commands/refactor-clean.md) | Quy trình **Take / Borrow / Build** (tìm mã cục bộ trước khi viết), trích xuất nhỏ kèm regression test | Chuẩn hóa thành bộ lọc 5 nhánh trong [change-process.md](change-process.md), có nhánh cô lập legacy khi không được phép sửa code cũ |
| [mblode/agent-skills: codebase-architecture](https://github.com/mblode/agent-skills/blob/main/skills/codebase-architecture/SKILL.md) & [obra/superpowers](https://github.com/obra/superpowers) | Kết hợp guardrail, Single Source of Truth, DRY, YAGNI và TDD Red/Green | Giữ `AGENTS.md` ngắn dưới 50 dòng trỏ vào `docs/engineering/`; skill `nuong-change-gate` đọc docs thay vì nhân bản rule |
| [Agent Skills Specification](https://agentskills.io/specification) & Antigravity `agy-customizations` | Progressive disclosure (`SKILL.md` ngắn, nạp theo nhu cầu qua `description` + `references/`) | Đặt skill dự án tại `.agents/skills/nuong-change-gate/SKILL.md` (tương thích cả Antigravity và symlink `~/.codex/skills/`) |
| `dependency-cruiser`, `jscpd`, `knip` | Kiểm đồ thị phụ thuộc, clone Type-1/Type-2, mã thừa | Tự triển khai gọn nhẹ ngay trên TypeScript Compiler API sẵn có trong `scripts/architecture/checker.mjs` (ranh giới + vòng module) và `scripts/find-reuse.mjs` (`--duplicates` + `--similar` Type-2) để không phình dependencies |

## Quyết định giữ gọn & không áp dụng quá mức

1. **Không tách microservices, package monorepo riêng hoặc generic base repository** khi vẫn đang chạy một tiến trình SQLite và chưa có nhu cầu phân phối độc lập ([ADR 0001](decisions/0001-modular-monolith.md)).
2. **Không nhân bản nội dung rule giữa `AGENTS.md`, `SKILL.md` và tài liệu**: `AGENTS.md` giữ nguyên tắc lõi luôn bật; `docs/engineering/*` là Single Source of Truth; `SKILL.md` kích hoạt quy trình tra cứu và preflight.
3. **Gate thực thi bằng AST + Test thay cho lời nhắc thuần túy**: Tài liệu Markdown định hướng tư duy, còn `npm run check:architecture`, `npm run find:reuse -- --similar` và `npm test` mới là bằng chứng kiểm chứng kỹ thuật.
