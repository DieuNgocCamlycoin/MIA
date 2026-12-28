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

1. **Pilot Preview riêng, đường đơn giản (đã chốt 29/12/2026):** không tạo
   project Supabase mới. Auth hiện có chỉ xác thực danh tính; không ghi dữ
   liệu pilot vào production database; production vẫn khóa.
2. **Allowlist một tài khoản:** chỉ tài khoản của bé Ngọc được dùng Cloud
   AI trong pilot. Mở thêm người phải phê duyệt riêng và dựng database
   riêng bền vững trước.
3. **Trần chi phí hai lớp:** giới hạn chi tiêu trên khóa Angel AI (chốt
   cứng) + bộ đếm lượt/token phía server. Bộ đếm nằm trong bộ nhớ isolate,
   khởi động lại là mất số đếm — giới hạn bền vững này được ghi rõ và chỉ
   chấp nhận cho pilot một tài khoản.
4. **Nhà cung cấp:** ANGEL AI là đường chính — bé Ngọc đã xác nhận có API,
   không cần P2, contract `angel-chat-sse-v1` đã xác minh 29/12/2026 và
   adapter đã khớp; Angel AI miễn phí 1.000 lượt/ngày theo lời bé Ngọc
   báo 29/12/2026, phanh pilot 100 lượt/ngày; còn khóa nhập qua secret
   manager. Nhà cung cấp độc lập là dự phòng. Không tự chuyển đường
   khi bị từ chối.
5. **Secret Preview:** khóa Angel AI do bé Ngọc tự nhập thẳng vào secret
   của môi trường Preview riêng qua trang bảo mật; không gửi qua chat/GitHub.
6. **Quota và giá:** phê duyệt trần 1 USD/ngày, 5 USD/tháng (hoặc mức thấp
   hơn), và nguồn giá chính thức để tính mức giữ tiền tối đa mỗi câu hỏi.
7. **Thu hồi quyền của Owner:** gỡ allowlist hoặc bật Emergency Stop là
   MIA dừng ngay; thu hồi/đổi khóa Angel AI khi cần.
8. **Emergency Stop:** phê duyệt quy trình dừng khẩn cấp một công tắc và
   diễn tập một lần trước khi mở pilot thật.
9. **Pilot có kiểm soát:** chỉ mở trên môi trường Preview riêng, một tài
   khoản, có đối soát chi phí từng yêu cầu; production vẫn khóa. Kết quả
   pilot báo cáo lại trước khi bàn mở rộng; mở rộng nhiều người mới dựng
   database riêng.

## Điều kiện dừng an toàn (không cần hỏi lại)

- Bất kỳ cổng kiểm tra nào chưa đạt: hệ thống tự khóa, không gọi model.
- Chi phí vượt trần, đối soát lệch, hoặc quyền bị thu hồi: dừng nhận yêu cầu
  mới, giữ nguyên khoản đã giữ để đối soát, báo cáo Owner.
- Không tự chọn nhà cung cấp trả phí khác, không tự nâng ngân sách, không
  đưa secret/session pilot sang production.
