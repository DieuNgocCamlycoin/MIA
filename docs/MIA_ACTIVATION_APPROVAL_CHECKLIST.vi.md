# MIA — Checklist phê duyệt kích hoạt pilot (hỏi một lần tổng hợp)

Tài liệu này gom **toàn bộ** quyết định cần Co-Creator phê duyệt trước khi
MIA Cloud AI được kích hoạt thử nghiệm có kiểm soát. Hiện tại mọi thứ vẫn
khóa: endpoint công khai trả 503, ngân sách quà tặng 0 USD, chưa có API Key,
chưa gọi model thật, production không đổi.

Khung chi phí đề xuất (chưa kích hoạt): trần cứng trong code là **tối đa
5 USD/tháng** cho toàn pilot; đề xuất vận hành thận trọng là **1 USD/ngày**
và **5 USD/tháng** toàn hệ, tài khoản pilot duy nhất cũng trong cùng trần
đó. Vượt trần phải xin phê duyệt mới và sửa code, không tự nâng bằng biến
cấu hình.

## Quyết định cần phê duyệt

1. **Project pilot cô lập:** tạo một project Supabase riêng cho pilot (Auth +
   database ngân sách), tách hẳn production. Chi phí: theo gói Supabase
   hiện có; nếu phát sinh phí project mới sẽ báo trước khi tạo.
2. **Tài khoản pilot duy nhất:** chỉ một tài khoản được phép dùng Cloud AI
   trong pilot (đề xuất: tài khoản của bé Ngọc). Mở thêm người phải phê
   duyệt riêng.
3. **Role database server-only:** tạo role riêng quyền tối thiểu cho máy chủ
   ghi ngân sách; trình duyệt không có quyền gì trên bảng ngân sách.
4. **Nhà cung cấp và P2:** chọn một đường duy nhất — ANGEL AI (bé Ngọc đã xác nhận có API,
   không cần P2; cần xác minh contract chính thức, khóa nhập qua secret manager) hoặc nhà
   cung cấp độc lập (cần chọn nhà cung cấp và model). Không tự chuyển đường
   khi bị từ chối.
5. **Secret manager:** API Key do bé Ngọc tự nhập thẳng vào secret manager
   của môi trường pilot qua trang bảo mật; không gửi qua chat/GitHub.
6. **Quota và giá:** phê duyệt trần 1 USD/ngày, 5 USD/tháng (hoặc mức thấp
   hơn), và nguồn giá chính thức để tính mức giữ tiền tối đa mỗi câu hỏi.
7. **Thu hồi quyền của Owner:** xác nhận nguồn kiểm tra thu hồi quyền chính
   thức (Owner Control Center) để MIA dừng ngay khi quyền bị thu hồi.
8. **Emergency Stop:** phê duyệt quy trình dừng khẩn cấp một công tắc và
   diễn tập một lần trước khi mở pilot thật.
9. **Pilot có kiểm soát:** chỉ mở trên môi trường Preview/pilot, một tài
   khoản, có đối soát chi phí từng yêu cầu; production vẫn khóa. Kết quả
   pilot báo cáo lại trước khi bàn bất kỳ bước mở rộng nào.

## Điều kiện dừng an toàn (không cần hỏi lại)

- Bất kỳ cổng kiểm tra nào chưa đạt: hệ thống tự khóa, không gọi model.
- Chi phí vượt trần, đối soát lệch, hoặc quyền bị thu hồi: dừng nhận yêu cầu
  mới, giữ nguyên khoản đã giữ để đối soát, báo cáo Owner.
- Không tự chọn nhà cung cấp trả phí khác, không tự nâng ngân sách, không
  đưa secret/session pilot sang production.
