# MIA

Xem [hướng dẫn nghiệm thu và kích hoạt](docs/phase-review.md) cho Foundation, Urantia, quản trị, ghi nhớ và AI trên thiết bị.
Dùng Node 24, npm ci, npm run dev. Bản tĩnh tạo bằng npm run build, xem bằng npm run preview -- --host 0.0.0.0 --port 3000 --strictPort. Chỉ phục vụ dist. Trang mặc định tiếng Việt, tiếng Anh ở /en/.
 
Kiểm tra bằng npm run typecheck, npm run lint, npm test và sau build chạy npm run e2e. Cấu hình CHROMIUM trỏ tới trình duyệt nếu khác /usr/bin/chromium.
 
Nội dung trong src/data.ts và src/App.tsx. MIA Chat có tùy chọn AI trên thiết bị.

## Cloudflare Pages

Dự án `mia999` dùng GitHub Integration. Khi có thay đổi trên `main`, Cloudflare chạy `npm run build` với Node.js 24 và xuất bản thư mục `dist` tại https://mia999.pages.dev. Các nhánh khác tạo bản xem trước.

## Supabase Auth

MIA dùng dự án `yihylnovezzfutboqyah`. Chỉ cấu hình `VITE_SUPABASE_PUBLISHABLE_KEY` bằng khóa công khai của đúng dự án trong .env.local hoặc Cloudflare Pages → mia999 → Settings → Variables and Secrets (Production). Không đưa khóa quản trị hoặc JWT vào biến VITE_. Giữ Preview tách biệt với dữ liệu production.

1. Trong Supabase Auth, kiểm tra Email provider, đăng ký, xác nhận email, giới hạn gửi và SMTP. Cho phép hai URL xác nhận https://mia999.pages.dev/login/ và https://mia999.pages.dev/en/login/. Kiểm tra Site URL trước khi thay đổi nếu dự án đang dùng chung.
2. Dùng Node 24, chạy `npm run check:supabase` với biến môi trường trên. Lệnh chỉ đọc cấu hình Auth, không tạo người dùng. Sau khi cập nhật biến cần build lại.
3. Kiểm tra /login/ và /settings/. Với PKCE, mở email xác nhận trên cùng trình duyệt đã đăng ký. Kiểm tra đăng xuất, tải lại và đăng nhập ở cả hai ngôn ngữ.
4. Bảng public.profiles lưu tên và ngôn ngữ ưu tiên theo auth.users.id. RLS giới hạn đọc và ghi theo auth.uid(). Migration và kiểm thử trong supabase/. Chạy kiểm thử SQL trong môi trường thử nghiệm có transaction và rollback. Khi thiếu khóa, biểu mẫu tài khoản sẽ ẩn.

### Kiểm tra xác thực email

Đường dẫn trực tiếp trên mia.fun.rich gồm `/login/?mode=signup`, `/login/?mode=confirm`, `/login/?mode=forgot` và `/settings/`. Supabase Auth xác định phiên khôi phục qua sự kiện PASSWORD_RECOVERY trong quá trình đổi mã PKCE. URL không thể tự cấp quyền đặt lại mật khẩu. Đổi mật khẩu thông thường yêu cầu đăng nhập lại bằng mật khẩu hiện tại. Khi nhận HTTP 429 từ thao tác gửi email, MIA chờ 60 giây trước lần thử tiếp. Hạn mức máy chủ có thể kéo dài hơn và phụ thuộc cấu hình SMTP. Không dùng mật khẩu đã chia sẻ công khai.

Tại `/login/` và `/en/login/`, kiểm tra đăng ký, xác nhận email, gửi lại thư, đăng nhập và quên mật khẩu. Mở thư mới nhất trong cùng trình duyệt và cùng hồ sơ trình duyệt đã gửi yêu cầu để Supabase kiểm tra PKCE. Khi đổi mật khẩu thành công, phiên vẫn hoạt động. Đăng xuất và đăng nhập lại bằng mật khẩu mới để kiểm tra. Nếu có người dùng ngoài nhóm dự án, cấu hình SMTP riêng trong Supabase Auth và kiểm tra việc nhận thư thực tế.

Các bài Playwright Email authentication dùng API mô phỏng, không gửi email. Cần build với khóa công khai để chạy các bài này. Khi không cấu hình khóa, bộ kiểm thử chỉ kiểm tra trạng thái ẩn biểu mẫu.

## MIA Chat cho khách

Mở /chat/ hoặc /en/chat/. Chế độ tra cứu dùng các chủ đề có sẵn trong src/data.ts. Người dùng có thể chọn chạy Qwen2.5 1.5B Instruct với WebLLM trên máy hỗ trợ WebGPU. Trình duyệt chỉ bắt đầu tải mô hình sau khi người dùng đồng ý. Không cần API key. Nội dung do mô hình tạo có thể sai. Kho Urantia đã tích hợp tra cứu theo mã đoạn và từ khóa từ ảnh chụp dữ liệu được phép sử dụng (chưa có toàn văn Lời nói đầu; xem docs/phase-review.md). Máy chủ AI (Cloud AI) chưa kích hoạt: endpoint công khai khóa 503 activation_pending, chưa có nhà cung cấp, API Key hay ngân sách suy luận.

Mỗi yêu cầu có tối đa 1.200 ký tự, hai lượt ngữ cảnh được rút gọn và tối đa 512 token đầu ra. Lưu trên máy tạo hoặc cập nhật bản chụp hội thoại trong localStorage, không tự lưu tin mới. Bản lưu dùng chung trong cùng hồ sơ trình duyệt và tên miền. Dùng Đã lưu để mở, đổi tên hoặc xóa. Không lưu dữ liệu nhạy cảm.

Kiểm tra bản xem trước trên nhánh feat/mia-intelligence trước khi đưa lên main. Thử tra cứu, dùng thiết bị WebGPU kiểm tra tải mô hình, gửi câu hỏi, dừng và thử lại. Khi cần quay lui, hoàn tác commit tính năng và triển khai lại qua GitHub. Không cần thay đổi cơ sở dữ liệu hay DNS.
