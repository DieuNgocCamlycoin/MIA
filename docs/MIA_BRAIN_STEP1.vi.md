# Bộ não hợp nhất của MIA — Bước 1 (28/12/2026)

Chỉ đạo của bé Ngọc tối 28/12/2026: kho 196 bài Urantia, các bài viết và
bài thiền của Cha và Bé Ly, cùng trí tuệ Angel AI học kiến thức mới mỗi
ngày hợp thành **bộ não của MIA**. MIA kế thừa và tiếp tục học. Trả lời tự
nhiên như trí tuệ của mình, **không bắt buộc luôn gửi nguồn** trong mọi câu
trả lời.

## Chính sách nguồn linh hoạt, trung thực

- Trả lời bằng lời của MIA, tổng hợp từ bộ não hợp nhất.
- Gửi nguồn khi: người dùng hỏi nguồn; khẳng định cần kiểm chứng; hoặc
  trích nguyên văn (ghi rõ là trích dẫn).
- Nội bộ luôn phân biệt: trích nguyên văn / diễn giải / tổng hợp / suy
  luận. Không bịa nguồn, không bịa mã đoạn. Thiếu căn cứ thì nói rõ thiếu.
- Chính sách này đã vào prompt phía server (`governance/context.ts`) và có
  test chứng minh (`tests/brain-step1.test.ts`).

## Kho tri thức hiện có (đếm thật 28/12/2026)

| Phần bộ não | Hiện có | Thiếu |
|---|---|---|
| Sách Urantia | 197 tài liệu mỗi ngôn ngữ (Bài 1–196 + mục giới thiệu), 17.039 đoạn Việt, 16.919 đoạn Anh | Toàn văn Lời nói đầu |
| Nền tảng | 7 tài liệu, 119 đoạn (hiến pháp, tuyên ngôn, kế hoạch, triết lý Urantia, funding) | — |
| Bài viết/bài thiền Cha và Bé Ly | Chưa có kho riêng; mới gián tiếp qua tài liệu nền tảng | Nguồn bài nàng duyệt nạp |
| Kiến thức Angel AI học mỗi ngày | Chưa nối; adapter đã chuẩn bị, chờ tài liệu API | Ảnh tài liệu API + khóa qua trang bảo mật |

## Khung nạp tri thức mới mỗi ngày

`server/intelligence/ingestion.mjs` (code + mock, chưa lấy nội dung ngoài):

1. **Nguồn**: chỉ nguồn trong danh sách được duyệt; mỗi mục bắt buộc có
   loại, tiêu đề, ngôn ngữ, tác giả, ngày, quyền sử dụng. Thiếu là từ chối.
2. **Kiểm duyệt**: mục vào trạng thái chờ duyệt; chỉ quyết định duyệt rõ
   ràng mới đưa vào chỉ mục. Nội dung chứa dấu hiệu bí mật bị chặn.
3. **Gắn nhãn**: loại tri thức (bài Urantia, bài viết/thiền của Cha, của
   Bé Ly, kiến thức Angel AI hằng ngày, nền tảng), ngôn ngữ, tác giả.
4. **Chỉ mục và phiên bản**: băm nội dung chống trùng, lô hằng ngày có
   phiên bản `brain-<ngày>.<số mục>` để truy vết mỗi lần bộ não lớn lên.

Khi có nguồn thật được nàng duyệt, khung này nối vào quy trình dựng chỉ
mục hiện có (`knowledge/build.mjs`) mà không đổi kiến trúc.
