# Bổ sung tri thức cho MIA

Chỉ đưa lên GitHub bản được phép công bố. Bất kỳ ai cũng có thể đọc tài liệu được lập chỉ mục. Nội dung đã xóa có thể còn trong lịch sử Git hoặc bản lưu trình duyệt.

1. Mở [thư mục approved](https://github.com/DieuNgocCamlycoin/MIA/tree/main/knowledge/approved) trên GitHub và chọn **Add file → Upload files** hoặc **Create new file**.
2. Dùng tệp văn bản UTF-8 có đuôi .txt hoặc .md, mỗi tài liệu một tệp. Dòng đầu là tiêu đề. Đặt tên dạng ten-bai.vi.md hoặc ten-bai.en.md. Các tệp không ghi ngôn ngữ mặc định là tiếng Việt. Thêm tác giả, nguồn, phiên bản, ngày hiệu lực và quyền sử dụng ngay trong văn bản. Tách đoạn bằng cách xuống dòng. Không đưa bản nháp, dữ liệu cá nhân hay bí mật vào kho.
3. Có thể tải nhiều tệp cùng lúc. Xem lại thay đổi rồi chọn **Commit changes** vào main khi đã duyệt, hoặc tạo nhánh và yêu cầu duyệt trước khi gộp. Mỗi lần cập nhật main, GitHub Integration sẽ yêu cầu Cloudflare Pages dựng lại trang.
4. Khi triển khai thành công, mở [Kho tri thức](https://mia.fun.rich/knowledge/) và tìm một cụm từ đặc trưng của bài trong [MIA Chat](https://mia.fun.rich/chat/). Chọn **Xem đoạn nguồn** để đối chiếu.

Để sửa, cập nhật cùng tệp. Để rút tài liệu, xóa tệp trong approved rồi commit. Để khôi phục, hoàn tác commit. Không sửa public/knowledge, thư mục này được tạo lại từ đầu. Các tệp nền tảng có sẵn lấy từ public/foundation. Nếu thay đổi nguồn cũ ở đó, cần đồng bộ trang HTML đọc riêng tương ứng.

## Cơ chế

Node 24 chạy npm run knowledge trước khi build và dev. Đọc trực tiếp các tệp .md và .txt ở hai thư mục nguồn, bỏ trùng theo SHA-256, tạo danh mục, đoạn văn, trang đọc và 16 nhóm chỉ mục từ khóa. Trình duyệt tìm theo từ có dấu hoặc không dấu và ưu tiên ngôn ngữ giao diện. Không gọi dịch vụ embedding, huấn luyện, AI máy chủ hoặc cơ sở dữ liệu. GitHub và Cloudflare vẫn áp dụng hạn mức dịch vụ. Đoạn hiển thị được bỏ một số ký hiệu Markdown. Số § là vị trí cục bộ, không phải số của sách. Liên kết gắn với phiên bản có thể hết hiệu lực khi nguồn thay đổi.

Chạy node knowledge/check.mjs để thử quy trình thêm và thay tệp trong thư mục tạm. Chạy npm run build rồi npm run e2e để thử giao diện. Phiên bản này chưa nhập nguyên văn The Urantia Book. Muốn nhập cần xác minh quyền sử dụng từng bản và giữ tham chiếu Paper, Section, Paragraph từ nguồn.
