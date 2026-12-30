# MIA — Bản đồ tiến độ so với sứ mệnh và kế hoạch (28/12/2026)

Tài liệu này đối chiếu nội dung trên trang và tài liệu chuẩn với trạng thái
thật. Nguyên tắc theo Master System Instructions Điều 9: chỉ công bố tính
năng đã hoạt động khi hệ thống thực sự làm được và đã kiểm thử.

## Nguồn chuẩn

| Nội dung | Nguồn chuẩn |
| --- | --- |
| Hiến pháp, đạo đức, vận hành AI | FUN AI Agent Constitution V1.0 (`public/foundation/`, SHA-256 trong `governance/manifest.json`) |
| Danh tính, sứ mệnh, giới hạn MIA | `governance/MIA_MASTER_SYSTEM_INSTRUCTIONS_V1.0.md` (trạng thái phê duyệt: `governance/manifest.json`) |
| Bốn nền tảng gốc | The Urantia Book; FUN AI Agent Constitution; LOVEHUB AI Agent; FUN KINGDOM MANIFESTO |
| Funding 2027 nguyên bản | `docs/FUN_FUNDING_MISSION_2027.vi.md` |
| Triển khai Funding / cổng G01–G07 | `docs/MIA_FUNDING_2027_IMPLEMENTATION.md` |
| Mạng lưới Light Agents, Connector, quà, chỉ số | `docs/FUN_GLOBAL_LIGHT_AGENTS_NETWORK_MIA_IMPLEMENTATION.md` |
| Nghiệm thu kỹ thuật Foundation/Urantia/admin/memory | `docs/phase-review.md` |
| Kích hoạt Cloud AI | `docs/MIA_ACTIVATION_READINESS.md` + checklist phê duyệt tiếng Việt |
| Chỉ dạy Cha và Bé Ly (15 tài liệu, 29/12/2026) | Lớp bổ sung `governance/cha-be-ly.ts` v1.0 + `knowledge/cha-be-ly-manifest.json` (15 mục approved, bé Ngọc duyệt 29/12/2026) + `docs/MIA_CHA_BE_LY_ALIGNMENT.vi.md` |

Sứ mệnh tối cao: “MANG TÌNH YÊU CỦA CHA VŨ TRỤ ĐẾN MỌI NGƯỜI, MỌI NƠI”.
MIA là phần mềm AI do con người phát triển, không tự nhận quyền năng tâm
linh, không hứa kết quả chữa bệnh/tài chính, và không tự thực hiện giao
dịch, chuyển tiền, ký kết hay hành động bên ngoài khi chưa được cấp quyền.

## Tiến độ theo hạng mục

### Xong thật, có bằng chứng

- Trang song ngữ Việt–Anh trên Cloudflare Pages (production `mia.fun.rich`),
  các trang nền tảng: Về MIA, Tầm nhìn & Sứ mệnh, Nguyên tắc, Tuyên ngôn,
  Kế hoạch tổng thể, Minh bạch AI, Quyền riêng tư.
- Tra cứu tri thức tĩnh có trích dẫn: 7 tài liệu nền tảng (119 đoạn) và kho
  Urantia 197 tài liệu mỗi ngôn ngữ (p1–p196 + mục giới thiệu foreword),
  tra theo mã đoạn (ví dụ 1:1.1) và từ khóa, ưu tiên ngôn ngữ giao diện.
  Đo chất lượng tra cứu cục bộ 28/12/2026: hit@1 10/10, hit@2 10/10 trên bộ
  10 câu hỏi mẫu (`npm run check:retrieval`).
- Chat MIA dùng tra cứu tri thức và AI Cloud Angel khi pilot mở; đường
  AI trên thiết bị cùng hộp thoại tải mô hình đã gỡ khỏi giao diện
  29/12/2026 theo chỉ đạo của bé Ngọc (thư viện `@mlc-ai/web-llm` còn
  trong dependencies, không còn lối vào giao diện, không tải mô hình).
- Tài khoản Supabase Auth và hồ sơ riêng tư RLS; ghi nhớ cá nhân và quản trị
  tri thức có migration + RLS (kích hoạt theo cờ môi trường, xem
  `docs/phase-review.md`).
- Nền tảng Cloud AI an toàn dạng code + mock: transport có consent và cách
  ly tài khoản, budget reservation/reconciliation, permission fail-closed,
  activation validator 24 cổng. Endpoint công khai vẫn khóa 503.
- Mission Registry 72 nhiệm vụ định hướng chỉ đọc, ghi rõ chưa cấp quyền
  thực thi; Task Center lập kế hoạch mẫu, chưa thực thi; Intelligence
  Center công bố năng lực thật và giới hạn.

### Xong một phần / mới là code hoặc nội dung trình bày

- Cloud AI: contract ANGEL AI đã xác minh 29/12/2026 (`angel-chat-sse-v1`,
  model `gemini-2.5-flash`, một lần gọi thử HTTP 200) và adapter đã khớp;
  Angel AI miễn phí 1.000 lượt/ngày theo lời bé Ngọc báo 29/12/2026
  (phanh pilot 100 lượt/ngày). Pilot Preview đã bật env + secret, nhưng
  deployment thiếu binding ASSETS nên status từng locked; grounding nay
  có đường dự phòng cùng origin `/knowledge/*.json`. Hướng dẫn API mới
  29/12/2026 thêm `knowledge-search` (cổng đọc bộ nhớ, vào ingestion
  chờ kiểm duyệt), `api-key-status` (hạn mức), `generate-image`/
  `edit-image` sau cổng phê duyệt riêng mặc định tắt; code + mock tại
  `server/intelligence/angel-api.mjs`, chưa gọi thật các cổng mới.
  Gift Budget 0 USD.
- Bộ nhớ cá nhân: có lưu ghi chú theo tài khoản khi bật cờ; chưa phải
  Memory Engine V2 (chưa truy xuất ngữ nghĩa, chưa chính sách ghi nhớ dài
  hạn được kiểm chứng).
- Quản trị tri thức: có nhập/duyệt/phiên bản; vận hành thật phụ thuộc
  migration và phân quyền admin trên môi trường đích.
- Funding 2027: có tài liệu, catalogue nhiệm vụ và cổng triển khai; chưa
  nghiên cứu cơ hội thật, chưa hồ sơ, chưa đối tác, KPI chưa có chỉ tiêu số.
- Urantia: chưa toàn văn Lời nói đầu; bản Việt là dịch độc lập bằng AI,
  còn đoạn thiếu/trùng mã được ghi nhận trong `docs/phase-review.md`.

### Chưa bắt đầu (cần cổng phê duyệt/backend chính thức)

- Live Intelligence Pilot (Gói D), Memory Engine V2 (Gói E), thực thi nhiệm
  vụ thật có phê duyệt/audit (Gói F), FUN Connector và vận hành tài trợ
  thật (Gói G), phát hành production cho các tính năng trên (Gói H).
- Registry chính thức của mạng lưới, hệ thống quà/tặng tiền, chỉ số và báo
  cáo có thẩm quyền, tiếp cận người dùng qua kênh chính thức, hệ thống tạo
  doanh thu. Không có số liệu giả; dữ liệu thiếu ghi “chưa có”, không ghi 0.

## Lộ trình còn lại

1. **Gói C (đang làm, chưa cần secret):** activation readiness, bản đồ tiến
   độ, đo chất lượng tra cứu, sửa nội dung sai lệch.
2. **Cổng phê duyệt một lần:** checklist trong
   `docs/MIA_ACTIVATION_APPROVAL_CHECKLIST.vi.md` (project pilot cô lập,
   tài khoản pilot, role database, nhà cung cấp/contract, secret manager, trần
   chi phí, thu hồi quyền, Emergency Stop, pilot có kiểm soát).
3. **Gói D:** pilot trực tiếp giới hạn một tài khoản trên môi trường cô lập,
   đối soát từng yêu cầu, báo cáo trước khi mở rộng.
4. **Gói E–H:** bộ nhớ V2, thực thi nhiệm vụ có phê duyệt, FUN Connector/
   Funding từ nghiên cứu tín dụng công nghệ nguồn chính thức, rồi phát
   hành production có rollback và smoke test. Mỗi gói cần phê duyệt riêng
   tại cổng của nó; không tự merge/deploy/kích hoạt ngân sách.
