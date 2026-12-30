# MIA — Mở cho mọi người trải nghiệm (có kiểm soát)

Bé Ngọc mong mọi người được trải nghiệm MIA (29/12/2026). Tài liệu này là
kế hoạch mở công khai an toàn. **Mặc định chế độ công khai TẮT**; chỉ bật
bằng biến môi trường sau khi nàng duyệt mở công khai riêng. Production vẫn
cần duyệt merge chuỗi PR và deploy riêng, không tự mở.

## Chẩn đoán lỗi upstream_network (29/12/2026)

- Angel AI gọi trực tiếp từ Muse lúc 22:09 trả 200 SSE bình thường.
- Trên Cloudflare Pages Functions, provider dùng `redirect: "error"`: nếu
  angel-chat trả redirect, Workers fetch ném lỗi mạng trần trước khi có
  response, hiện thành `upstream_network` dù khóa và contract đúng.
- Đã sửa: `redirect: "manual"`, chỉ theo **một** redirect 307/308 cùng
  origin đã duyệt (gửi lại cùng body), redirect khác origin hoặc 301/302/303
  bị chặn `upstream_redirect`, khóa không bao giờ đi sang origin lạ.
- Mã lý do theo giai đoạn, an toàn, không chứa khóa/nội dung upstream:
  `upstream_network_fetch` (lỗi khi gọi), `upstream_network_stream` (lỗi
  khi đọc luồng), `upstream_redirect`, `upstream_timeout`, `upstream_<mã>`.

## Chế độ trải nghiệm công khai

Bật bằng env (mặc định tắt, pilot một tài khoản giữ nguyên khi tắt):

```
MIA_PUBLIC_EXPERIENCE=true
MIA_PUBLIC_DAILY_TURN_CAP=900
MIA_PUBLIC_IDENTITY_DAILY_TURN_CAP=30
MIA_PUBLIC_GUEST_DAILY_TURN_CAP=10
MIA_PUBLIC_REQUIRE_LOGIN=false
MIA_PILOT_GLOBAL_DAILY_MICROS=2000000
MIA_PILOT_GLOBAL_MONTHLY_MICROS=10000000
```

- **Phanh thân thiện (bé Ngọc góp ý 30/12/2026)**: trần toàn cục
  900 lượt/ngày trong hạn mức Angel AI miễn phí 1.000 lượt/ngày, chừa
  100 lượt dự phòng. Khách chưa đăng ký 10 lượt sâu/ngày để trải
  nghiệm, tài khoản miễn phí 30 lượt/ngày, để khoảng 30–90 người/ngày
  cùng được trải nghiệm trong trần toàn cục 900, nhịp chống spam mềm
  20 lượt/10 phút chỉ chặn máy tự động, trò chuyện bình thường không
  bị cụt hứng. Gần chạm trần MIA báo nhẹ còn khoảng bao nhiêu lượt;
  chạm trần thật MIA hẹn ngày mai ấm áp, vẫn chào hỏi/biết ơn/đọc sách.
  Khách gần hết lượt MIA nhắc nhẹ còn mấy lượt; hết lượt khách MIA mời
  đăng ký tài khoản miễn phí dễ thương để nói chuyện nhiều hơn và đồng
  bộ lịch sử, không báo lỗi, không ép. Máy chủ phân biệt khách/tài khoản
  qua JWT đã xác thực; không có JWT hợp lệ thì tính khách.
- **Giảm tiêu hao**: câu chào/cảm ơn/tạm biệt đơn giản MIA tự trả lời
  không tốn lượt Angel. Câu hỏi chung giống hệt đã trả lời trong ngày
  dùng bộ nhớ đệm cùng ngày, khóa băm SHA-256 không lưu câu hỏi gốc,
  không đệm câu cá nhân/có lịch sử/có nguồn, hết ngày tự xóa, chỉ trong
  bộ nhớ máy chủ không lưu bền.
- **Đăng nhập tùy chọn**: khách đã đăng nhập dùng danh tính tài khoản;
  khách ẩn danh dùng mã băm SHA-256 của IP kết nối (IP thô không lưu,
  không trả về). Đặt `MIA_PUBLIC_REQUIRE_LOGIN=true` nếu muốn bắt buộc
  đăng nhập. Khuyến nghị mở đầu: bắt buộc đăng nhập một thời gian ngắn để
  quan sát, rồi mới mở ẩn danh khi số liệu ổn.
- **Đồng ý phía máy chủ**: mỗi câu hỏi công khai phải kèm `consent: true`
  từ ô tick; thiếu đồng ý bị chặn trước khi gọi Angel AI.
- **Chống lạm dụng**: cùng origin, giới hạn kích thước câu hỏi, kiểm tra
  nội dung nhạy cảm phía client, đúng một lần gọi upstream không retry mù,
  nút dừng khẩn cấp `MIA_EMERGENCY_STOP=true` khóa ngay mọi chế độ.
- **Trần tiền dự phòng**: Angel AI miễn phí 1.000 lượt/ngày nên phanh
  lượt 900 toàn cục, khách 10, tài khoản 30 là phanh chính; đặt chỗ tiền chỉ danh nghĩa 1 micro/lượt,
  trần tiền pilot chép sang production (1 USD/ngày, 5 USD/tháng) không
  bao giờ chặn sớm. Env production nên PATCH
  `MIA_PILOT_GLOBAL_DAILY_MICROS=2000000`,
  `MIA_PILOT_GLOBAL_MONTHLY_MICROS=10000000` cho đồng bộ tài liệu, và
  nếu có `MIA_PRICING_MAX_INPUT_TOKENS` thì đặt `100000` (bản cũ 40000
  đếm byte prompt hệ thống + lịch sử + prompt nền Angel nên lượt thứ hai
  bị báo hết lượt, đã sửa 30/12/2026). Nếu Angel sau này tính phí, bỏ
  khai báo free tier để khôi phục đặt chỗ tiền đầy đủ, cần nàng duyệt.
- Bộ đếm vẫn trong bộ nhớ isolate (phanh, không phải sổ cái bền vững):
  restart mất số đếm. Hạn mức khóa Angel AI và Emergency Stop là phanh
  cứng phía sau. Mở rộng lớn hơn cần database bền vững riêng trước.

## Các cổng còn lại trước khi mọi người vào được

1. Kiểm chứng pilot một tài khoản chào MIA thành công trên Preview sau
   bản sửa redirect.
2. Nàng duyệt merge chuỗi draft PR (#10 → … → bản mới nhất) vào `main`.
3. Nàng duyệt deploy production (mia.fun.rich).
4. Nhập khóa Angel AI vào secret **Production** (nàng tự nhập, Muse
   không nhìn thấy khóa) và đặt env production: công tắc cloud, Angel
   contract, auth, trần lượt/tiền, `VITE_MIA_CLOUD_CHAT=enabled` lúc build.
5. Nàng duyệt bật `MIA_PUBLIC_EXPERIENCE=true` trên production.
6. Theo dõi mỗi ngày: lượt dùng so với hạn mức 1.000, mã lỗi upstream,
   chất lượng câu trả lời; chạm gần trần ngày thì cân nhắc nâng hạn mức Angel hoặc
   tạm dừng bằng Emergency Stop.
7. Báo cáo nàng số lượt, lỗi và phản hồi trước khi nâng trần hay mở thêm
   tính năng (tạo hình Angel AI vẫn sau cổng duyệt riêng).
