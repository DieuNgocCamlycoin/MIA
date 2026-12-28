# Bộ nối Angel AI cho MIA — trạng thái chuẩn bị (28/12/2026)

Bé Ngọc xác nhận tối 28/12/2026: **không cần quyền P2, nàng có API Angel
AI** (https://angel.fun.rich/). Kế hoạch nâng cấp đã được nàng duyệt cùng
tối. Tài liệu API tại `/cto/api-docs` yêu cầu đăng nhập; nàng sẽ chụp màn
hình tài liệu gửi Muse. **Chưa có khóa trong hệ thống, chưa gọi API thật,
chưa chi tiền.** Không gửi khóa qua chat; khóa chỉ nhập vào secret manager
của môi trường pilot qua trang bảo mật khi tới cổng kích hoạt.

## Adapter hiện tại: cấu hình được, fail-closed

`server/intelligence/provider.mjs` hỗ trợ đường `angel` với cấu hình phía
máy chủ (không chứa secret trong repo):

| Biến | Ý nghĩa | Trạng thái |
|---|---|---|
| `ANGEL_AI_ACCESS_CONFIRMED=true` | Ghi nhận xác nhận của bé Ngọc là nàng có quyền dùng API Angel AI; thay cho cổng P2 cũ | Sẵn sàng đặt khi dựng pilot |
| `ANGEL_AI_CONTRACT=angel-configurable-v1` | Contract cấu hình được trong danh sách cho phép; chỉ đặt sau khi khớp tài liệu chính thức | **Chờ ảnh chụp tài liệu** |
| `ANGEL_AI_ENDPOINT` | Địa chỉ gọi đầy đủ, https, đúng origin đã duyệt | **Chờ tài liệu** |
| `ANGEL_AI_APPROVED_ORIGIN` | Origin được phép; mặc định kỳ vọng `https://angel.fun.rich`, origin khác phải xác minh riêng (`ANGEL_AI_VERIFIED_ORIGIN`) | **Chờ tài liệu** |
| `ANGEL_AI_MODEL` | Tên model chính thức | **Chờ tài liệu** |
| `ANGEL_AI_AUTH_HEADER` | `Authorization` (mặc định) / `x-api-key` / `api-key` | **Chờ tài liệu** |
| `ANGEL_AI_AUTH_SCHEME` | `Bearer` đi với `Authorization`; `none` đi với header khóa trực tiếp | **Chờ tài liệu** |
| `ANGEL_AI_MAX_TOKENS_FIELD` | `max_tokens` (mặc định) / `max_completion_tokens` | **Chờ tài liệu** |
| `ANGEL_AI_ANSWER_FIELD` | `choices` (mặc định) / `output_text` | **Chờ tài liệu** |
| `ANGEL_AI_API_KEY` | Khóa riêng cho MIA, chỉ trong secret manager | Nàng tự nhập khi tới cổng |

Usage đọc được cả hai dạng `prompt_tokens/completion_tokens` và
`input_tokens/output_tokens`; số liệu bất thường (vượt trần 512 token ra,
tổng không khớp) bị coi là mơ hồ để giữ reservation, không coi là 0.

## Bảo đảm an toàn đã kiểm thử bằng mock

- Thiếu xác nhận quyền truy cập, contract lạ, header lạ, origin chưa xác
  minh, thiếu khóa/model: từ chối trước khi gọi mạng (0 lần gọi).
- Đúng một lần gọi upstream; 401/403/429/5xx, timeout, abort không thử lại
  mù; lỗi không rò khóa hay nội dung upstream.
- Validator kích hoạt: cổng `angel_access` thay cổng P2 cũ, thêm cổng
  `provider_auth_shape`; biến cũ `ANGEL_AI_P2_APPROVED` nếu còn đặt sẽ bị
  chặn ở cổng biến lạ để tránh cấu hình sót.
- Trần ngân sách 1 USD/ngày, 5 USD/tháng và Emergency Stop giữ nguyên;
  giá Angel AI phải xác minh từ tài liệu để đặt pricing bound trước pilot.

## Cần bé Ngọc gửi/bấm tiếp theo

1. Ảnh chụp tài liệu API sau đăng nhập tại angel.fun.rich/cto/api-docs:
   địa chỉ gọi, đường dẫn chat, tên model, cách gắn khóa, cách tính
   phí/giới hạn lượt dùng. Không chụp khóa.
2. Tạo project Supabase pilot `mia-pilot` theo checklist hạ tầng pilot
   (phát sinh phí thì dừng báo Muse).
3. Sau khi Muse khớp contract và báo lại: nàng tự nhập khóa Angel AI vào
   secret manager của môi trường Preview/pilot riêng qua trang bảo mật.
