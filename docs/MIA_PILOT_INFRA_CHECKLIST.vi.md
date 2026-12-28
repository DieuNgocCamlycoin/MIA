# Checklist hạ tầng pilot MIA — từng bước khi tới cổng (Gói D-prep)

Khung bé Ngọc đã duyệt tối 28/12/2026: project pilot cô lập, một tài khoản
pilot, role database server-only, ANGEL AI (bé Ngọc đã có API, không cần P2) hoặc nhà cung cấp độc lập, nàng
tự nhập API Key qua trang bảo mật, trần cứng 1 USD/ngày tối đa 5 USD/tháng,
nguồn thu hồi quyền Owner, Emergency Stop + diễn tập, pilot một tài khoản
trên Preview riêng, production vẫn khóa, báo cáo trước khi mở rộng.

Tài liệu này chỉ là chuẩn bị. **Chưa tạo project thật, chưa nhập key, chưa
chi tiền.** Mỗi bước ghi rõ ai làm: **[Ngọc]** nàng bấm/nhập, **[Muse]**
Muse làm và kiểm chứng, **[Chung]** làm cùng nhau.

## Bước 1 — Tạo project Supabase pilot cô lập [Ngọc bấm, Muse hướng dẫn]

1. Vào Supabase Dashboard bằng tài khoản của nàng, **New project**, đặt tên
   rõ là pilot (ví dụ `mia-pilot`), vùng gần Việt Nam nhất có sẵn.
2. Mật khẩu database: nàng tự đặt và lưu vào trình quản lý mật khẩu của
   nàng; không gửi qua chat.
3. Nếu Supabase báo phát sinh phí cho project mới: **dừng, báo nàng trước**,
   không tự nâng gói.
4. Ghi lại Project URL và publishable key của project pilot (hai giá trị này
   không phải secret). Tuyệt đối không dùng project production
   `yihylnovezzfutboqyah` — code đã chặn cứng project này.

## Bước 2 — Tài khoản pilot duy nhất [Ngọc]

1. Trong project pilot: Authentication → Users → tạo đúng **một** tài khoản
   pilot (đề xuất: email của bé Ngọc), tắt đăng ký công khai (disable sign-ups).
2. Ghi lại User ID (UUID) của tài khoản đó để điền `MIA_PILOT_USER_ID`.

## Bước 3 — Áp SQL pilot [Muse chuẩn bị, Ngọc bấm chạy]

1. SQL Editor của project pilot: chạy `server/intelligence/sql/pilot-budget.sql`.
2. Chạy tiếp `server/intelligence/sql/pilot-infra.sql` (tạo role
   `mia_pilot_server` chưa đăng nhập được, bảng thu hồi quyền mặc định
   `revoked=true`).
3. Bỏ comment và chạy khối mục 3 trong `pilot-infra.sql` với UUID pilot:
   ngân sách global + user đều 1.000.000 micro-USD/ngày, 5.000.000/tháng,
   `enabled=false` — áp xong vẫn chưa tiêu được đồng nào.
4. Kiểm chứng: role pilot không đọc trực tiếp được bảng, chỉ gọi được 3 hàm
   ngân sách + `is_revoked`; vai trò anon/authenticated không có quyền gì.

## Bước 4 — Kiểm thử đồng thời trên database pilot [Muse]

Chạy kiểm thử nhiều phiên đồng thời, phát lại (replay), biên ngày/tháng UTC,
hết trần, thu hồi quyền trên project pilot; lưu bằng chứng. Chưa đạt thì
không đi tiếp.

## Bước 5 — Chọn đường nhà cung cấp [Ngọc quyết]

- ANGEL AI: đường ưu tiên; bé Ngọc đã có API và xác nhận không cần P2, chỉ còn khớp contract từ tài liệu chính thức + nàng tự nhập khóa vào secret manager.
- Độc lập: đề xuất chính OpenAI `gpt-6-luna`, dự phòng DeepSeek
  `deepseek-flash` (xem `docs/MIA_PROVIDER_RESEARCH.vi.md`, kiểm tra lại giá
  đúng ngày này).
- Không tự chuyển đường khi bị từ chối.

## Bước 6 — Secret manager và API Key [Ngọc tự nhập]

1. Tạo khóa API riêng cho MIA ở nhà cung cấp đã chọn, đặt giới hạn chi tiêu
   phía nhà cung cấp ở mức thấp nhất có thể (không dùng khóa dùng chung,
   không khóa không giới hạn).
2. Nàng tự nhập khóa thẳng vào secret manager của môi trường pilot
   (Cloudflare Pages → project Preview riêng → Settings → Variables and
   Secrets, loại **Secret**) qua trang bảo mật. Không qua chat, GitHub,
   frontend hay biến `VITE_`.
3. Đặt mật khẩu cho role `mia_pilot_server` từ secret manager, bật LOGIN
   cho role này; chuỗi kết nối database cũng chỉ nằm trong secret manager.

## Bước 7 — Biến môi trường Preview riêng [Chung]

Điền theo mẫu `docs/pilot-env.example.txt` vào môi trường Preview/pilot
riêng (không phải production): công tắc vẫn `MIA_CLOUD_AI_ENABLED=false`,
`MIA_EMERGENCY_STOP=true` lúc đầu; trần đúng 1.000.000 / 5.000.000
micro-USD; giá bound + nguồn + ngày kiểm tra. Chạy
`npm run check:activation-readiness -- --require-ready` trong môi trường đó;
chỉ đặt attestation khi có bằng chứng thật.

## Bước 8 — Diễn tập Emergency Stop [Chung]

1. Mock đã có sẵn: `npm run check:emergency-stop` (chứng minh khóa trước khi
   giữ tiền và trước khi gọi nhà cung cấp).
2. Trên môi trường pilot thật: bật `MIA_EMERGENCY_STOP=true`, gửi thử một
   câu hỏi, xác nhận bị từ chối, không giữ tiền, không gọi model; đồng thời
   thử khóa tầng database (`enabled=false`, `revoked=true`).
3. Ghi bằng chứng diễn tập rồi mới được gỡ stop.

## Bước 9 — Mở pilot có kiểm soát [Ngọc duyệt lần cuối]

1. Bật ngân sách (`enabled=true`), gỡ thu hồi cho đúng tài khoản pilot,
   `MIA_EMERGENCY_STOP=false`, cuối cùng mới `MIA_CLOUD_AI_ENABLED=true` —
   chỉ trong môi trường pilot/Preview riêng. Production giữ nguyên khóa.
2. Một tài khoản pilot dùng thử; đối soát từng lượt giữ tiền với bằng chứng
   hóa đơn nhà cung cấp; khoản mơ hồ giữ nguyên `uncertain`, không coi là 0.
3. Muse báo cáo kết quả pilot (số lượt, chi phí thật, chất lượng trích dẫn
   Việt/Anh, sự cố) trước khi bàn mở rộng. Bất kỳ vượt trần nào cũng khóa
   lượt mới chờ Owner xem.

## Dừng khẩn cấp bất cứ lúc nào

1. `MIA_EMERGENCY_STOP=true` trong môi trường pilot.
2. Database: `UPDATE mia_ai_private.budget SET enabled=false;` và
   `UPDATE mia_ai_private.revocation SET revoked=true;`
3. Thu hồi/đổi khóa API trong secret manager.
4. Production không bị ảnh hưởng vì chưa từng mở.
