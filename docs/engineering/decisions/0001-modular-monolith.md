# ADR 0001: Giữ modular monolith, tách feature web và kiểm soát dependency

- Trạng thái: Chấp nhận và triển khai
- Ngày: 03/12/2026
- Phạm vi: Bếp Than, NestJS/TypeScript, một cơ sở SQLite

## Bối cảnh

Backend đã có module nghiệp vụ và test giao dịch, nhưng guard nhân viên đặt trong common kéo phụ thuộc ngược về roles. Web có file app lớn chứa menu/giỏ, QR/bàn, bếp, thu ngân và bootstrap; các primitive request ID, form, datetime và xử lý submit bị lặp. Các tính năng đang chạy cần giữ nguyên HTTP, dữ liệu và hành trình người dùng.

## Quyết định

Giữ controller/service/repository theo module Nest. Đưa guard/quyền/request nhân viên về roles. Common chỉ chứa primitive kỹ thuật có hợp đồng thật sự dùng chung.

Web giữ TypeScript/esbuild hiện tại. App ghép feature qua callback/context; feature sở hữu model và render nội bộ; shared không import app/feature. Tách giỏ và gọi món thành model/use case để kiểm retry độc lập với DOM.

Đưa AST architecture gate vào build/CI. Lưu AGENTS.md, catalog và quy trình tìm mã trước khi viết; skill cục bộ hướng agent đọc các tài liệu này thay vì sao chép quy tắc nhiều nơi.

## Lựa chọn chưa dùng

- Chuyển sang React hoặc áp đầy đủ một framework frontend chỉ để đổi cấu trúc.
- Tách microservices, event bus hoặc package contracts khi chưa có nhu cầu phân phối độc lập.
- Generic base repository/service và barrel khắp dự án.
- Gom validation nghiệp vụ khác nhau vì giống cú pháp, hoặc đặt ngưỡng dòng code để buộc chia file.

## Hệ quả

Có thêm file và import rõ trách nhiệm; đổi một use case chủ yếu nằm trong feature tương ứng. Shared được kiểm thử theo consumer và gate chặn phụ thuộc ngược/vòng import. Repository vẫn là một ứng dụng cần build và kiểm thử đồng bộ; test tĩnh không thể tự xác định mọi trùng lặp ngữ nghĩa.

Khi nhiều chi nhánh, worker bất đồng bộ hoặc hợp đồng API cần phân phối riêng xuất hiện thực sự, viết ADR tiếp theo với yêu cầu đo được; không chuẩn bị sẵn các tầng rỗng ở đợt này.
