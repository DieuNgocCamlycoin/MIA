# Nghiệm thu MIA

## Thử bản tĩnh trước

- Tại /#foundation, mở từng tài liệu, chọn mục lục rồi tải bản gốc. Kiểm tra /en/constitution/. Bốn tài liệu còn lại giữ tiếng Việt trong giao diện Anh. Master Plan V2 là bản tổng hợp hiện có.
- Tại /wisdom/ chọn bản Việt hoặc Anh, chọn bài hoặc tìm 1:0.1. Thử 10:0.1 để đối chiếu bản Anh khi bản Việt thiếu mã. Thử 31:10.21, 56:10.22 và 120:3.11 bằng tiếng Anh để xem các đoạn có mã trùng. Mở liên kết về đoạn được tô sáng, so lại với TXT và nguồn. § là vị trí cục bộ.
- Dữ liệu do chủ dự án cho phép sử dụng từ [Urantia](https://urantia.fun.rich/gioi-thieu) cho nghiên cứu và chia sẻ phi thương mại. Bản Việt dịch độc lập bằng AI. Kho lưu ảnh chụp dữ liệu công khai của bản đọc (variant read) trong knowledge/urantia/read.json.gz. Gồm paper_id, lang, content và updated_at. Mỗi ngôn ngữ có p1–p196 và foreword. Mục foreword chỉ giới thiệu các phần. Chưa có toàn văn Lời nói đầu. Không tự gán số đoạn còn thiếu. Để cập nhật, thay ảnh chụp có cùng cấu trúc sau khi duyệt nguồn, chạy build và kiểm tra lại. Tệp công khai lưu trong lịch sử Git, không dùng cho dữ liệu riêng tư.
- Tại /chat/ thử tra mã trực tiếp và xem nguồn dù chưa bật mô hình. Trên máy có WebGPU, bật AI nếu chấp nhận tải khoảng 1,2 GB. Thử nghiên cứu theo từ khóa Urantia, sáng tác, viết và lập kế hoạch. Kiểm định độ đúng của từng trích dẫn và câu trả lời. AI nhận tối đa hai trích đoạn ngắn. Thiếu nguồn thì chế độ nghiên cứu yêu cầu thêm dữ liệu. Trên thiết bị hỗ trợ Web Share, thử hủy duyệt chia sẻ bản nháp. Không cấp công cụ tự gửi hoặc tự hành động cho mô hình.
- governance/manifest.json kiểm tra SHA-256 hai bản Hiến pháp khi build. Chỉ cập nhật cùng phiên bản sau kiểm duyệt. governance/local.ts là chỉ dẫn tạm. Chờ Angel GPT cung cấp và kiểm định Master V1.0. Không đưa quyền điều khiển vào bài học.

## Quản trị và bộ nhớ

Chỉ sau khi duyệt môi trường đích, chạy supabase/migrations/20261225050000_mia_knowledge_memory.sql bằng chủ cơ sở dữ liệu. Xác minh UUID tài khoản rồi thêm user_id đó vào public.mia_admins bằng quyền chủ. Không cấp quyền theo email tự khai. Cấu hình VITE_SUPABASE_PUBLISHABLE_KEY và VITE_MIA_CLOUD=enabled rồi build lại. Không dùng khóa bí mật. Để tắt, bỏ cờ và build lại. Để ngừng truy cập trực tiếp qua API, thu hồi quyền execute của hàm mia_search và quyền trên các bảng mới. Giữ dữ liệu để phục hồi.

1. Đăng nhập và mở /admin/. Chọn bài mới, nhập trực tiếp hoặc đọc DOCX, TXT, MD, PDF có lớp chữ tối đa 12 MiB. Kiểm tra nội dung trích xuất, nguồn, chủ đề, ngôn ngữ, tối đa 200.000 ký tự. Hệ thống lưu văn bản, không lưu tệp gốc. Không hỗ trợ OCR hay DOC cũ.
2. Tìm cụm từ trong bản nháp. Lưu phiên bản, chọn lại từ danh sách, kiểm tra rồi duyệt. Phiên bản mới không thay bản đang công bố cho tới khi duyệt. Rút bài hoặc chọn phiên bản cũ rồi duyệt để khôi phục. Kiểm tra nhật ký. Tìm trong chat bằng tùy chọn trực tuyến, gửi tối đa 160 ký tự đầu tới Supabase, thử từ khóa có dấu. Chỉ mục PostgreSQL tự cập nhật. Không gọi API AI khi nhập bài. Hạn mức lưu trữ và truyền dữ liệu của dịch vụ vẫn áp dụng.
3. Tại /memory/ thử lưu, sửa, xóa và đổi tài khoản. Chat chỉ đọc khi bật ghi nhớ, tối đa 600 ký tự từ năm ghi chú mới nhất. Không lưu bản trò chuyện dùng ghi nhớ vào danh sách khách. Khi xuất tệp hay sao chép thủ công, người dùng cần bảo vệ bản sao.
4. Kiểm tra tài khoản thường không đọc nháp, không thể xuất bản, không thấy ghi chú của người khác. Trước khi phát hành, kiểm thử lại Auth, RLS, luồng đăng nhập thật và WebGPU trên thiết bị đích.

## Kiểm thử ngoại tuyến

Dùng Node 24. Chạy npm ci, npm run typecheck, npm run lint, npm test, node knowledge/check.mjs, node supabase/tests/knowledge.mjs, npm run build, node knowledge/urantia/check.mjs và npm run e2e. Kiểm thử SQL chạy trong PGlite. Để chạy riêng giao diện quản trị mô phỏng, build với VITE_MIA_CLOUD=enabled và khóa mẫu sb_publishable_mock_key_for_offline_test rồi chạy npx playwright test tests/cloud.spec.ts. Nếu đặt MIA_SAMPLE_DIR, cung cấp mia.pdf chứa MiaPdf và mia.docx chứa MiaDocx. Không phát hành bản build dùng khóa mẫu.
