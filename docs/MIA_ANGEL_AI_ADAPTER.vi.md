# Bộ nối Angel AI cho MIA — contract đã xác minh (29/12/2026)

Bé Ngọc xác nhận tối 28/12/2026: **không cần quyền P2, nàng có API Angel
AI** (https://angel.fun.rich/). Ngày 29/12/2026 contract đã được kiểm
chứng bằng một lần gọi thử thật duy nhất: HTTP 200, `prompt_tokens` 8.512,
`completion_tokens` 87. Từ đó adapter khớp đúng contract thật, không còn
cấu hình đoán. **Chưa nhập khóa vào môi trường pilot, chưa mở pilot, chưa
chi thêm.** Không gửi khóa qua chat; khóa chỉ nhập vào secret manager của
môi trường pilot qua trang bảo mật khi tới cổng kích hoạt.

## Contract thật: `angel-chat-sse-v1`

```
POST https://zghvgxwdpsapvuvvdgjl.supabase.co/functions/v1/angel-chat
Header: x-api-key: <khóa riêng cho MIA>
Body: { "messages": [{ "role": "user", "content": "..." }] }
Phản hồi: text/event-stream
  data: {"choices":[{"delta":{"content":"..."}}],"model":"gemini-2.5-flash",
         "usage":{"prompt_tokens":8512,"completion_tokens":87,"total_tokens":8599}}
  data: [DONE]
```

- Endpoint và model mặc định đã ghim trong code
  (`server/intelligence/provider.mjs`); biến môi trường nếu đặt phải khớp
  đúng, sai là khóa cứng (fail-closed).
- Body chỉ có `messages`: không gửi `model`, `max_tokens` hay `stream` vì
  các trường này không có trong contract đã xác minh. Hệ quả: không giới
  hạn được độ dài câu trả lời phía Angel AI; usage vượt bound giữ tiền
  512 token ra sẽ bị đánh dấu `overOutputBound` và reservation giữ ở trạng
  thái uncertain để đối soát, không coi là 0.
- Prompt nền của Angel AI khoảng **8.512 token** (một câu "Hello" đã báo
  `prompt_tokens` 8.512). Reservation phía MIA cộng phần nền này vào bound
  đầu vào (`ANGEL_AI_BASE_PROMPT_TOKENS` trong `pricing.mjs`).

## Cấu hình phía máy chủ (không chứa secret trong repo)

| Biến | Giá trị | Trạng thái |
|---|---|---|
| `ANGEL_AI_ACCESS_CONFIRMED=true` | Ghi nhận xác nhận của bé Ngọc là nàng có quyền dùng API Angel AI; thay cho cổng P2 cũ | Sẵn sàng đặt khi dựng pilot |
| `ANGEL_AI_CONTRACT=angel-chat-sse-v1` | Contract đã xác minh 29/12/2026 | Đã khớp |
| `ANGEL_AI_ENDPOINT` | Mặc định endpoint đã xác minh; đặt khác sẽ bị chặn | Đã khớp |
| `ANGEL_AI_MODEL` | Không gửi đi; nếu đặt phải là `gemini-2.5-flash` (model trong phản hồi) | Đã khớp |
| `ANGEL_AI_AUTH_HEADER=x-api-key` | Mặc định đúng contract; đặt khác sẽ bị chặn | Đã khớp |
| `ANGEL_AI_API_KEY` | Khóa riêng cho MIA, chỉ trong secret manager môi trường pilot | Nàng tự nhập khi tới cổng |

## Giá và trần ngân sách

**Angel AI miễn phí 1.000 lượt/ngày qua API key** theo lời bé Ngọc báo
29/12/2026 (chưa có bảng giá chính thức trong tay, nguồn ghi
owner-reported). Phanh pilot một tài khoản: **tối đa 100 lượt/ngày**.
Trần cứng nàng đã duyệt giữ nguyên làm phanh dự phòng nếu sau này tính
phí: **1 USD/ngày, tối đa 5 USD/tháng**. Prompt nền ~8.512 token mỗi lượt
vẫn được tính vào bound; số lượt tối đa mỗi ngày sẽ thấp hơn
nhiều so với nhà cung cấp độc lập, cần báo nàng trước khi mở pilot.

## Bảo đảm an toàn đã kiểm thử bằng mock SSE

- Parse SSE có giới hạn 128 KB; chunk lỗi, JSON hỏng, sai model, thiếu
  usage, thiếu `[DONE]`, sai content-type: coi là mơ hồ (uncertain), giữ
  reservation, không rò khóa hay nội dung upstream.
- Đúng một lần gọi upstream; 401/403/429/5xx, timeout, abort không thử
  lại mù.
- Thiếu xác nhận quyền truy cập, contract cũ `angel-configurable-v1`,
  endpoint/model/header lệch contract: từ chối trước khi gọi mạng.

## Cổng còn lại cần bé Ngọc

Đường đơn giản đã chốt: pilot trên Preview riêng, **không tạo project
Supabase mới**; allowlist một tài khoản của nàng, Auth hiện có chỉ xác
thực danh tính, không ghi dữ liệu pilot vào production database.

1. Tự nhập khóa Angel AI vào secret
   của môi trường Preview riêng qua trang bảo mật.
2. Cùng diễn tập Emergency Stop thật, rồi duyệt mở pilot một tài khoản;
   production vẫn khóa. Mở rộng nhiều người mới dựng database riêng.
