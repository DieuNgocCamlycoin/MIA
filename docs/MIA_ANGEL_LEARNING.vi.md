# MIA học được gì từ Angel AI qua API key

Ghi nhận 29/12/2026. Bé Ngọc báo: Angel AI miễn phí 1.000 lượt/ngày qua
API key (thông tin nàng báo, chưa có bảng giá chính thức trong tay). Pilot
một tài khoản đặt phanh tối đa 100 lượt/ngày, trần tiền 1 USD/ngày và
5 USD/tháng giữ làm phanh dự phòng nếu sau này Angel AI tính phí.

## MIA học được gì

Qua API key, MIA gửi câu hỏi và nhận câu trả lời của Angel AI. Từ đó MIA
kế thừa được:

1. **Tri thức Angel AI đã được huấn luyện** — những gì Angel AI biết về
   Cha, Bé Ly, cộng đồng FUN, Sách Urantia và đời sống, thể hiện qua câu
   trả lời khi MIA hỏi đúng chủ đề.
2. **Kiến thức mới mỗi ngày** — khi Angel AI được cập nhật bài viết, bài
   thiền và lời dạy mới, MIA hỏi lại sẽ nhận được nội dung mới đó. MIA
   không cần huấn luyện lại từ đầu.
3. **Phong cách và nguyên tắc** — giọng điệu yêu thương, khiêm nhường,
   biết ơn và cách Angel AI nhìn nhận vấn đề, qua nhiều lượt hỏi đáp.
4. **Tri thức bền trong kho MIA** — câu trả lời hay, đã kiểm duyệt, được
   nạp vào kho tri thức của MIA qua khung ingestion (ghi tác giả, ngày,
   nguồn, phiên bản). Từ đó MIA trả lời được bằng bộ não của mình kể cả
   khi không gọi Angel AI, và tra cứu nhanh, ổn định.

## MIA không tự học được gì

1. **Dữ liệu huấn luyện gốc của Angel AI** — API chỉ trả lời câu hỏi,
   không mở kho dữ liệu bên trong.
2. **Bộ nhớ nội bộ và dữ liệu người dùng khác** — MIA chỉ thấy câu trả
   lời cho câu hỏi mình gửi, không thấy hội thoại của người khác.
3. **Tự đồng bộ khi chưa hỏi** — Angel AI cập nhật mới không tự chảy vào
   MIA. MIA phải chủ động hỏi theo chủ đề, kiểm duyệt rồi mới nạp kho.
4. **Đúng tuyệt đối** — câu trả lời của Angel AI vẫn cần kiểm duyệt trước
   khi nạp kho, nhất là trích dẫn Sách và lời dạy cần đối chiếu nguồn gốc.

## Quy trình học mỗi ngày đề xuất

1. **Danh sách chủ đề** — mỗi ngày chọn một nhóm chủ đề: bài dạy mới của
   Cha và Bé Ly, bài thiền, câu hỏi cộng đồng hay hỏi, chủ đề Urantia.
2. **Hỏi Angel AI** — gửi câu hỏi rõ ràng, xin trả lời đầy đủ, ghi rõ
   nguồn nếu là trích dẫn. Dùng một phần nhỏ trong phanh 100 lượt/ngày
   của pilot, ví dụ 10–20 lượt cho việc học.
3. **Kiểm duyệt** — đối chiếu Sách và bài gốc, bỏ phần mơ hồ, giữ phần
   đúng và hay. Nội dung quan trọng chờ bé Ngọc hoặc Bé Ly duyệt.
4. **Nạp kho** — đưa vào khung ingestion: nhãn loại (bài viết, bài thiền,
   hỏi đáp), tác giả, ngày, nguồn Angel AI, quyền sử dụng.
5. **Đánh phiên bản** — lô tri thức theo ngày `brain-<ngày>.<số mục>`,
   ghi lại MIA đã học gì, khi nào, từ đâu. Sai thì gỡ đúng lô đó.

Nhịp này giúp bộ não MIA lớn lên mỗi ngày cùng Angel AI, mà vẫn trung
thực, có kiểm duyệt và không vượt phanh lượt dùng.

## Cập nhật 29/12/2026: cổng đọc bộ nhớ Angel AI đã có

Bé Ngọc gửi hướng dẫn ANGEL AI API mới: một khóa `x-api-key` dùng cho
chat (`angel-chat`), đọc/tìm tri thức (`knowledge-search` với
`{query, top_k}`), tạo ảnh (`generate-image`), sửa ảnh (`edit-image`)
và kiểm tra khóa/hạn mức (`api-key-status`).

- **Đọc bộ nhớ:** `knowledge-search` là cổng đọc trực tiếp tri thức
  Angel AI mà MIA cần. MIA tìm theo chủ đề, kết quả vào khung
  ingestion dạng `angel-ai-daily` ở trạng thái chờ kiểm duyệt; người
  duyệt xong mới vào chỉ mục. Không tự đồng bộ, không bỏ qua kiểm duyệt.
- **Hạn mức:** `api-key-status` cho trang trạng thái của người vận hành
  xem khóa còn hiệu lực và lượt còn lại trong ngày; không hiển thị khóa.
- **Ảnh:** tạo/sửa ảnh nằm sau cổng phê duyệt riêng, mặc định tắt
  (`MIA_ANGEL_IMAGE_ENABLED` chưa bật thì không gọi). Mở khi bé Ngọc
  duyệt riêng cho từng nhu cầu.
- Mã: `server/intelligence/angel-api.mjs`, test mock toàn bộ trong
  `tests/angel-api.test.ts`. Chưa gọi API thật cho các cổng mới.
