# Checklist pilot MIA đường đơn giản — Preview riêng (29/12/2026)

Quyết định của bé Ngọc: **đi đường đơn giản — pilot trên Preview riêng,
không tạo project Supabase mới.** Khung giữ nguyên: một tài khoản của nàng,
trần cứng 1 USD/ngày tối đa 5 USD/tháng, Emergency Stop + diễn tập,
production vẫn khóa, báo cáo trước khi mở rộng. Contract Angel AI
`angel-chat-sse-v1` đã xác minh 29/12/2026 và adapter đã khớp.

Thiết kế pilot Preview-only:

- **Allowlist một tài khoản:** Auth hiện có chỉ để xác thực danh tính
  (đọc `GET /auth/v1/user`); chỉ đúng `MIA_PILOT_USER_ID` của bé Ngọc qua
  được. **Không ghi dữ liệu pilot vào production database.**
- **Khóa Angel AI** nằm trong secret của môi trường Preview riêng, nàng tự
  nhập qua trang bảo mật; không qua chat/GitHub/frontend/`VITE_`.
- **Trần chi phí hai lớp:** (1) giới hạn chi tiêu đặt trên chính khóa
  Angel AI — chốt chặn cứng; (2) bộ đếm lượt/token phía server
  (`server/intelligence/preview-counter.mjs`) giữ tiền trước mỗi lượt theo
  trần 1/5 USD. **Giới hạn bền vững ghi rõ:** bộ đếm nằm trong bộ nhớ một
  isolate, khởi động lại là mất số đếm và không chia sẻ giữa các isolate —
  nó là phanh, không phải sổ cái bền vững. Vì vậy khóa phải có giới hạn
  chi tiêu riêng và pilot chỉ một tài khoản.
- **Emergency Stop** bằng biến môi trường `MIA_EMERGENCY_STOP=true` trên
  Preview: khóa ngay trước mọi gọi Angel AI.
- **Production vẫn khóa** trong suốt pilot.
- **Khi mở rộng nhiều người** mới dựng database riêng bền vững (role
  server-only, ngân sách nguyên tử, thu hồi quyền) như gói SQL đã chuẩn bị
  sẵn trong `server/intelligence/sql/`; chưa cần cho pilot một tài khoản.

## Các bước khi tới cổng

1. **[Muse]** Dựng môi trường Preview riêng với `MIA_PILOT_MODE=preview-simple`,
   allowlist đúng tài khoản của bé Ngọc, trần 1.000.000/5.000.000 micro-USD,
   `MIA_CLOUD_AI_ENABLED=false`, `MIA_EMERGENCY_STOP=true` lúc đầu.
2. **[Đã xong]** Bé Ngọc báo 29/12/2026: Angel AI miễn phí 1.000
   lượt/ngày qua API key. Phanh pilot đặt 100 lượt/ngày, trần tiền
   1 USD/ngày và 5 USD/tháng giữ làm phanh dự phòng.
3. **[Ngọc]** Tự nhập khóa Angel AI vào secret của môi trường Preview qua trang bảo
   mật Muse mở.
4. **[Chung]** Diễn tập Emergency Stop thật trên Preview: bật stop, gửi
   thử, xác nhận bị từ chối và không gọi Angel AI; ghi bằng chứng.
5. **[Ngọc duyệt lần cuối]** Mở pilot một tài khoản trên Preview:
   `MIA_EMERGENCY_STOP=false`, cuối cùng `MIA_CLOUD_AI_ENABLED=true` chỉ ở
   Preview. Muse đối soát từng lượt và báo cáo trước khi bàn mở rộng.

## Dừng khẩn cấp bất cứ lúc nào

1. `MIA_EMERGENCY_STOP=true` trên môi trường Preview.
2. Thu hồi/đổi khóa Angel AI trong secret Preview và phía nhà cung cấp.
3. Production không bị ảnh hưởng vì chưa từng mở.
