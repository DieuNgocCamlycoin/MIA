# Nghiên cứu nhà cung cấp độc lập cho pilot MIA (Gói D-prep)

> **Đã bỏ khỏi kế hoạch (30/12/2026):** bé Ngọc chốt Angel AI. Tài liệu này chỉ còn là ghi chú lịch sử, không phải hướng đi của MIA. Xem `MIA_PLAN_MOI.vi.md`.

Kiểm tra giá ngày **28/12/2026** trên trang giá chính thức của từng nhà cung
cấp. Đây là chuẩn bị dự phòng. Contract ANGEL AI đã xác minh 29/12/2026
(`angel-chat-sse-v1`); bé Ngọc báo 29/12/2026 Angel AI miễn phí 1.000
lượt/ngày qua API key, nên nghiên cứu này chỉ còn là căn cứ dự phòng; không chọn thay Owner, chưa gọi model thật,
chưa chi tiền. Giá có thể đổi; phải kiểm tra lại đúng ngày kích hoạt và ghi
nguồn + ngày vào biến `MIA_PRICING_SOURCE` / `MIA_PRICING_VERIFIED_AT`.

## Giả định trần một lượt chat (theo code hiện tại)

- Đầu vào tối đa khai báo: **12.000 token** (`MIA_PRICING_MAX_INPUT_TOKENS`).
  Bộ đếm bảo thủ trong `pricing.mjs` dùng độ dài byte UTF-8 của messages làm
  cận trên số token và từ chối trước khi giữ tiền nếu vượt trần.
- Đầu ra tối đa: **512 token** (`max_tokens` cố định trong `provider.mjs`,
  token suy luận tính vào đầu ra).
- Trần đã duyệt: **1 USD/ngày, tối đa 5 USD/tháng**, một tài khoản pilot.
- Giá bound luôn bảo thủ: không tính giảm giá cache/batch/free tier; OpenAI
  lấy giá ghi cache (cao hơn giá đầu vào thường), DeepSeek lấy giá giờ cao điểm.

## Bảng so sánh (USD / 1 triệu token, giá niêm yết chuẩn)

| Nhà cung cấp / model | Đầu vào | Đầu ra | Giá bound dùng để giữ tiền | Worst-case 1 lượt | Lượt tối đa/ngày | Lượt tối đa/tháng | Nguồn chính thức |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| OpenAI `gpt-6-luna` | 0,10 | 0,50 | 0,125 / 0,50 (ghi cache) | 1.756 micro-USD ≈ 0,0018 USD | 569 | 2.847 | developers.openai.com/api/docs/pricing |
| Anthropic `claude-haiku-5-5` | 0,10 | 0,50 | 0,10 / 0,50 | 1.456 micro-USD ≈ 0,0015 USD | 686 | 3.434 | platform.claude.com/docs/en/about-claude/pricing |
| DeepSeek `deepseek-flash` | 0,15 thấp điểm / 0,30 cao điểm | 0,60 / 1,20 | 0,30 / 1,20 (cao điểm) | 4.215 micro-USD ≈ 0,0042 USD | 237 | 1.186 | api-docs.deepseek.com/quick_start/pricing |
| Google `gemini-3.5-flash-lite` | 0,30 | 2,50 | 0,30 / 2,50 | 4.880 micro-USD ≈ 0,0049 USD | 204 | 1.024 | aistudio.google.com/docs/pricing |

Số lượt tháng giả định chi trải đều để trần ngày không chạm trước; năm ngày
chạm trần 1 USD là hết trần tháng 5 USD. Mọi ứng viên đều nằm sâu trong trần:
ngay cả lượt đắt nhất theo bound cũng chỉ khoảng nửa cent.

## Ghi chú từng ứng viên

- **OpenAI gpt-6-luna:** endpoint `v1/chat/completions` đúng contract
  `openai-compatible-v1` hiện có. Giá chuẩn cho ngữ cảnh ngắn; phụ phí ngữ
  cảnh dài chỉ từ trên 272K token đầu vào, xa trên trần pilot 12K. Ghi cache
  0,125 là mức đầu vào cao nhất có thể bị tính nên bound dùng mức này.
  Xử lý theo vùng dữ liệu cộng 10% nếu chọn — pilot không chọn.
- **Anthropic claude-haiku-5-5:** rẻ nhất theo bound, nhưng API Messages
  không tương thích OpenAI, cần sửa adapter và kiểm chứng contract riêng.
  Giá 0,10/0,50 chỉ cho prompt tới 100K token (trên đó gấp 5); trần pilot
  12K nằm an toàn dưới ngưỡng.
- **DeepSeek deepseek-flash:** tương thích định dạng OpenAI
  (`https://api.deepseek.com`), nhưng giá hai mức cao/thấp điểm làm đối soát
  phức tạp hơn, chế độ suy luận mặc định bật (phải tắt hoặc giới hạn trước
  khi dùng thật), và cần Owner cân nhắc nơi dữ liệu được xử lý.
- **Google gemini-3.5-flash-lite:** đầu ra đắt nhất trong nhóm, API gốc
  không tương thích OpenAI. Free tier không dùng cho pilot vì nội dung có
  thể được dùng cải thiện sản phẩm; tầng trả phí thì không.

Chất lượng tiếng Việt song ngữ của từng model chưa đo — pilot một tài khoản
chính là nơi đo bằng câu hỏi thật có trích dẫn, trước bất kỳ mở rộng nào.

## Đề xuất

- **Chính: OpenAI `gpt-6-luna`** — đúng contract hiện có, bound rõ ràng một
  mức giá, worst-case 569 lượt/ngày trong trần 1 USD, không cần sửa adapter.
- **Dự phòng: DeepSeek `deepseek-flash`** — cùng contract tương thích OpenAI
  nên đổi chỉ là cấu hình, bound giờ cao điểm vẫn cho 237 lượt/ngày; chỉ
  dùng khi Owner chấp nhận điều kiện dữ liệu và đã tắt/giới hạn suy luận.
- Không tự chuyển nhà cung cấp khi bị từ chối/thu hồi/hết quota: đổi đường
  là quyết định riêng của Owner, đúng khung đã duyệt.
