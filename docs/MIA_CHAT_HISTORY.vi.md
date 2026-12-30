# Lịch sử hội thoại MIA

Bé Ngọc chốt ngày 30/12/2026: các cuộc hội thoại phải được ghi nhớ vào lịch sử; dù có bản nâng cấp, mở bản nâng cấp vẫn mở được cuộc trò chuyện đang nói để chat tiếp.

## MIA làm thế nào

- MIA tự lưu mọi cuộc trò chuyện, gồm câu trả lời trực tiếp từ AI Cloud Angel, vào bộ nhớ trình duyệt trên **cùng tên miền**. Không cần bấm lưu tay.
- Khi tải lại trang hoặc mở bản nâng cấp trên cùng tên miền, MIA mở lại cuộc trò chuyện đang nói gần nhất. Danh sách **Lịch sử** cho chọn cuộc cũ, đổi tên hoặc xóa.
- Lịch sử tách theo tài khoản đã đăng nhập; khách chưa đăng nhập có lịch sử riêng trên trình duyệt đó. Lịch sử không tự gửi lên máy chủ MIA.
- Giải pháp bền nhất là dùng tên miền ổn định **mia.fun.rich** cho mọi người. Nâng cấp trên cùng tên miền này giữ nguyên lịch sử trong trình duyệt.

## Vì sao đổi bản Preview là không thấy lịch sử cũ

Mỗi địa chỉ Preview như `abc123.mia999.pages.dev` và `xyz789.mia999.pages.dev` là một tên miền khác nhau. Trình duyệt tách bộ nhớ theo tên miền để bảo vệ riêng tư, nên bản Preview mới không tự đọc được lịch sử của bản Preview cũ.

Để chuyển qua tên miền khác, trong panel **Lịch sử**:

1. Ở bản cũ bấm **Xuất lịch sử** để tải một tệp.
2. Ở bản mới bấm **Nhập lịch sử**, chọn tệp đó.
3. MIA nhập toàn bộ, mở lại cuộc gần nhất để chat tiếp ngay.

Tệp xuất chứa nội dung hội thoại của người dùng, cần giữ riêng tư như một bản sao lưu cá nhân.

## Khách và tài khoản miễn phí (bé Ngọc chốt 30/12/2026)

Mô hình ChatGPT điều chỉnh cho MIA, không ép đăng ký:

- **Khách chưa đăng ký:** trò chuyện ngay, nhiều cuộc trò chuyện, lịch sử tự lưu trên máy/trình duyệt đó, MIA nhớ tên và cách gọi thân thiết trong cuộc trò chuyện.
- **Tài khoản miễn phí:** lưu tên hiển thị và ngôn ngữ ưu tiên trong hồ sơ, ghi chú bộ nhớ tự thêm (sửa/xóa được), và đồng bộ lịch sử giữa các thiết bị khi bảng `mia_chat_threads` trên Supabase được bật.

Trạng thái thật: mã đồng bộ lịch sử tài khoản đã nối (kéo về, hợp nhất bản mới nhất, đẩy lên, xóa đồng bộ, RLS chỉ chủ tài khoản). Migration `supabase/migrations/20261230153000_mia_chat_threads.sql` cần được áp trên Supabase production thì đồng bộ mới sống; trước lúc đó giao diện ghi rõ "đồng bộ đang chờ bật trên máy chủ, lịch sử vẫn lưu trên máy này", không hứa đồng bộ chưa thật. Đăng ký tài khoản hoàn toàn miễn phí, trải nghiệm trước đăng ký sau cũng được.
