# MIA • Phase 1
Dùng Node 24, npm ci, npm run dev. Bản tĩnh tạo bằng npm run build, xem bằng npm run preview -- --host 0.0.0.0 --port 3000 --strictPort. Chỉ phục vụ dist. Trang mặc định tiếng Việt, tiếng Anh ở /en/.
 
Kiểm tra bằng npm run typecheck, npm run lint, npm test và sau build chạy npm run e2e. Cấu hình CHROMIUM trỏ tới trình duyệt nếu khác /usr/bin/chromium.
 
Nội dung trong src/data.ts và src/App.tsx. Các tính năng AI hiện ở trạng thái chờ triển khai.

## Cloudflare Pages

Dự án `mia999` dùng GitHub Integration. Khi có thay đổi trên `main`, Cloudflare chạy `npm run build` với Node.js 24 và xuất bản thư mục `dist` tại https://mia-6xe.pages.dev. Các nhánh khác tạo bản xem trước.
