# KimNotes — Báo cáo bàn giao

Ngày: 20/12/2026 · Phiên bản 1.2 (nhánh `claude/kimnotes-sync`; bản 1.1 đã ở `main`) · Đang chạy tại https://kimnotes.vercel.app

## 1. Cách chạy

Yêu cầu: Node.js 20 trở lên (đã kiểm tra với Node 22).

```bash
npm install
npm run dev          # phát triển: http://localhost:5173
npm run build        # tsc + vite build + service worker (PWA)
npm run preview      # chạy bản build: http://localhost:4173
npm test             # 48 unit test (vitest + fake-indexeddb + PGlite)
npm run e2e          # 37 kiểm thử Playwright (tự khởi động preview và máy chủ local; cần build trước)
npm run local        # bản build + /api/sync + /api/kim tại http://localhost:4174, dữ liệu ở .kimdata/
```

Cài như ứng dụng: mở bản build qua HTTPS (hoặc localhost) → Safari: Chia sẻ › Thêm vào Màn hình chính; Chrome/Edge: biểu tượng Cài đặt trên thanh địa chỉ.

Cấu trúc chính:

| Thư mục | Nội dung |
|---|---|
| `src/lib` | Mô hình dữ liệu, IndexedDB (schema v2 + migration), store, i18n vi/en/ko, bìa, mẫu giấy, PDF, sao lưu |
| `src/editor` | Trình soạn thảo: canvas, công cụ, văn bản, ghi âm, thumbnail, xuất file, phiên lưu (undo/redo, lưu, xung đột) |
| `src/components` | Thư viện, thanh bên, Cover Studio, tìm kiếm, cài đặt, menu/hộp thoại, hộp thoại mã PIN |
| `api/`, `server/` | Hàm Vercel `/api/kim` (Kim AI) và `/api/sync` (tài khoản, đồng bộ, chia sẻ, lịch sử); `server/local.ts` chạy toàn bộ tại máy |
| `e2e/` | Kiểm thử Playwright |
| `docs/screenshots` | 40 ảnh chụp thật (5 độ rộng × 2 giao diện × 4 màn hình) |
| `docs/references` | 3 ảnh thiết kế đã duyệt |

## 2. Kết quả build và kiểm thử (chạy ngày 20/12/2026)

| Hạng mục | Kết quả |
|---|---|
| `tsc` (strict, noUnused…) | Đạt, 0 lỗi |
| `vite build` | Đạt. Service worker precache 87 tệp (~4,1 MB) |
| `vercel build` (chạy tại máy, bản sao sạch) | Đạt. Hàm `api/kim` được đóng gói và đã gọi thử bản build: GET/POST trả đúng mã |
| Unit test (vitest) | **48/48 đạt** (gồm 10 test máy chủ đồng bộ chạy trên Postgres nhúng PGlite) |
| E2E Playwright | **37/37 đạt** (34 trên desktop 1440×900, 3 trên iPhone 13 giả lập; 2 test đồng bộ dùng 2–3 trình duyệt riêng biệt) |
| `vercel build` 1.2 | Đạt. Có hai hàm `api/kim` và `api/sync`; đã gọi thử bản build của `api/sync`: không có database thì trả "chưa cấu hình", có `DATABASE_URL` thì nạp driver Neon |
| oxlint | 0 lỗi, 37 cảnh báo (chủ yếu gợi ý của React Compiler về memo) |
| Lỗi JS khi chụp 40 ảnh ma trận | 0 |

Các luồng e2e đã kiểm tra, mỗi luồng đều đi qua **UI → lưu → tải lại trang → dữ liệu còn nguyên**:

- **Thư viện.** Sổ mẫu đúng thứ tự như ảnh tham chiếu. Tạo sổ bằng Cover Studio (đổi bìa, mẫu giấy, khổ A5). Hủy thì không tạo gì.
- **Thư mục.** Tạo thư mục, chuyển sổ vào, đường dẫn breadcrumb, thư mục con. Không cho chuyển thư mục vào chính nó hoặc thư mục con của nó.
- **Quản lý sổ.** Thùng rác và khôi phục. Nhân bản, đổi tên, ghim, yêu thích.
- **Bút.** Vẽ nét rồi tải lại vẫn còn. Undo/redo theo từng nét. Tẩy theo nét. Lasso chọn rồi xóa. Đổi màu và độ dày. Chọn tất cả, nhân bản vùng chọn.
- **Ô chữ tiếng Việt.** Lưu được, và tìm thấy khi gõ **không dấu** ("doi thiet ke" → "đội thiết kế"). Bấm kết quả mở đúng sổ và đúng trang.
- **Trang.** Thêm, đặt tên, nhân bản, xóa, khôi phục từ "Trang đã xóa".
- **Tab.** Khôi phục các tab đã mở sau khi tải lại trang.
- **Ghi nhanh.** Phím tắt Alt+N (⌥N trên Mac) tạo trang trong sổ "Ghi chú nhanh".
- **Nhập PDF.** Mỗi trang giữ kích thước riêng, trang có `/Rotate 90` thành ngang. Chữ trong PDF tìm được. Ghi chú đè lên PDF. Xuất PDF ra tệp hợp lệ.
- **Sao lưu.** Xuất tệp zip, khôi phục sang "thiết bị mới" (profile trình duyệt mới): đủ 8 sổ, nét vẽ còn nguyên. Tệp không hợp lệ bị từ chối mà không động tới dữ liệu.
- **Hai tab cùng mở.** Nét vẽ ở tab này hiện sang tab kia.
- **Giao diện và ngôn ngữ.** Sáng/Tối và Việt/Anh/Hàn áp dụng ngay và giữ sau khi tải lại.
- **Ngoại tuyến.** Sau lần mở đầu, tắt mạng rồi tải lại: ứng dụng vẫn mở và vẫn vào được sổ.
- **Ghi âm.** Dùng micro giả lập: ghi âm trong lúc viết, bản ghi được lưu và hiện trong danh sách.
- **Thu phóng hai ngón.** Chạm giả lập qua CDP: trang phóng to và không để lại nét vẽ thừa.
- **Điện thoại.** Thanh bên trượt, lưới 2 cột, viết rồi tải lại vẫn còn. Nút trên thanh công cụ ≥ 44 px. Nút "Tạo sổ" trong Cover Studio luôn trong tầm tay.
- **Văn bản (mới).** Gõ với phím tắt Markdown, danh sách, bảng, mục lục; Enter tách khối, Backspace gộp, undo; dán Markdown và ảnh; xuất Markdown và in PDF; tìm kiếm thấy nội dung.
- **PDF (mới).** PDF xuất ra có lớp chữ ẩn: chọn và copy được chữ, kể cả tiếng Việt, đúng vị trí. Chọn chữ trong PDF đã nhập rồi bấm "Tô sáng" (một bước undo).
- **Bảng trắng (mới).** Mũi tên gắn vào hai hình và đi theo khi kéo hình; kéo sát mép trái thì bảng mở rộng mà khung nhìn đứng yên; undo vẫn đúng sau khi mở rộng.
- **Sổ riêng tư (mới).** Đặt PIN, sổ bị ẩn khỏi tìm kiếm, mở cần PIN (PIN sai bị từ chối), tab khôi phục sau tải lại bị chặn, "Khóa lại ngay", bỏ riêng tư cần PIN.
- **Kim AI (mới, máy chủ giả lập).** Ẩn khi máy chủ chưa cấu hình; hỏi trước khi gửi (bấm Hủy thì không gửi gì); tóm tắt; hỏi đáp có liên kết về trang; chèn kết quả vào trang; nhận dạng chữ viết tay chỉ gửi ảnh vùng chọn, thay nét bằng chữ trong một bước undo.

Unit test bao phủ: bỏ dấu/tiếng Việt và ánh xạ vị trí khớp; các bìa và mẫu giấy thực sự khác nhau; SVG hợp lệ; nhận dạng hình (đường, chữ nhật, elip); lasso; tẩy theo vùng; lưu IndexedDB và rev; **xung đột giữa hai tab giữ cả hai phiên bản**; sao lưu round-trip (chế độ bỏ qua và chế độ tạo bản sao); đường nối gắn vào hình; băm PIN (có salt, không lưu PIN); Kim AI: kiểm tra đầu vào, giới hạn kích thước, chỉ giữ số trang hợp lệ, xử lý từ chối/cắt cụt, hàm `/api/kim` không lộ khóa và kiểm tra mã truy cập.

## 3. Số lượng bộ sưu tập (đếm trung thực)

| | Thiết kế thực sự khác nhau | Biến thể tổng |
|---|---|---|
| Bìa sổ | **104 thiết kế** (9 nhóm: tối giản, vải & da, nhiếp ảnh, nghệ thuật, thiên nhiên, hình học, trừu tượng, thiên văn, phong cách Hàn) | 312 = 104 × 3 bảng màu |
| Mẫu giấy | **51 bố cục** (cơ bản, viết, kế hoạch, học tập, sáng tạo) | 306 = 51 × 6 màu giấy |

Đã đạt mục tiêu "100+ bìa khác biệt thật": 104 thiết kế gốc (bản 1.0 có 50; bản 1.1 thêm 54). Biến thể màu không được tính là thiết kế mới. Mẫu giấy đã vượt mục tiêu 50+. Tất cả đều là SVG vẽ bằng code, do KimNotes tự làm, không dùng ảnh của bên thứ ba. Unit test xác nhận không có hai bìa hoặc hai bố cục nào trùng nhau.

## 4. Trạng thái lưu và đồng bộ

- **Lưu cục bộ trước, đồng bộ khi đăng nhập.** Dữ liệu nằm trong IndexedDB (schema v3, có migration từ v1/v2). Khi đăng nhập, máy chủ đồng bộ chạy nền (mục 9).
- **Thời điểm lưu.** Lưu sau 450 ms ngừng thao tác. Ngoài ra luôn ghi ngay khi chuyển trang hoặc tab, khi ẩn ứng dụng, khi đóng trang.
- **Nhãn trạng thái phản ánh đúng thực tế:**
  - "Đang lưu…": đang ghi vào IndexedDB.
  - "Đã lưu trên thiết bị": ghi xong.
  - "Lỗi lưu": ghi thất bại. Bấm vào để Thử lại, xuất PDF hoặc xuất bản sao lưu. Chỉnh sửa vẫn được giữ trong bộ nhớ.
  - Nhãn đồng bộ ở cuối thanh bên ("Đã đồng bộ 2 phút trước", "Đang đồng bộ…", "Lỗi đồng bộ", "Ngoại tuyến") **chỉ hiện khi đã đăng nhập**, và chỉ báo "Đã đồng bộ" sau khi máy chủ đã xác nhận.
- **Hết dung lượng (QuotaExceeded).** Báo riêng, có nút thử lại và xuất. Cài đặt hiển thị dung lượng đã dùng và có nút yêu cầu lưu trữ bền vững.
- **Nhiều tab.** Mỗi trang có số `rev`. Nếu tab khác đã lưu trước, bản của tab này được ghi thành một trang "bản xung đột" ngay sau trang gốc, nên không mất phiên bản nào. Tab không có chỉnh sửa dở sẽ tự cập nhật qua BroadcastChannel.
- **Sao lưu/khôi phục.** Kiểm tra định dạng, JSON và tham chiếu tệp đính kèm trước khi ghi. Với sổ trùng, chọn Bỏ qua hoặc Tạo bản sao (đổi id). Ghi trong **một transaction** nên hoặc thành công toàn bộ, hoặc không thay đổi gì.

## 5. Đã kiểm tra trên thiết bị thật hay giả lập

**Tất cả đều chạy trên giả lập. Chưa thử trên MacBook, iPad hay iPhone thật.**

- **Đã kiểm tra (giả lập):**
  - Trình duyệt: Chromium headless.
  - Độ rộng: 1440, 1024, 768, 390, 375 px, ở cả hai giao diện.
  - Điện thoại: iPhone 13 giả lập (Chromium, có touch).
  - Cảm ứng: thu phóng hai ngón qua CDP.
  - Micro: micro giả lập của Chromium.
  - Mạng: chế độ offline của Playwright.
- **Chưa kiểm tra:**
  - Safari/WebKit (máy kiểm thử không có WebKit).
  - Apple Pencil: lực nhấn thật, chống tì tay thật.
  - Bàn phím gõ dấu (Telex/VNI) và IME tiếng Hàn trên iPad. Có xử lý `compositionstart/end`, nhưng mới thử bằng gõ trực tiếp.
  - Cài PWA trên iOS và quyền micro trên iOS.
  - Hiệu năng với sổ rất lớn trên máy thật.

Khuyến nghị trước khi phát hành: chạy lại danh sách luồng ở mục 2 bằng tay trên iPad có Apple Pencil và trên iPhone (Safari), nhất là: gõ có dấu trong ô chữ, lực bút, chống tì tay, cài PWA và ghi âm.

## 6. Đối chiếu với ảnh tham chiếu

Ảnh chụp ở `docs/screenshots/<độ rộng>-<light|dark>-<1-library|2-editor|3-studio|4-studio-paper>.png`.

- **Thư viện (01, 02).** Bố cục, thanh bên, thứ tự sổ (Dự án / Ý tưởng / Nghiên cứu / Cá nhân), chip thư mục, ô tìm kiếm, nút "+ Tạo mới" đều khớp. Sapphire có vệt sáng xanh chuyển động chậm, nền glass. Vệt sáng dừng khi giảm chuyển động (reduced motion) hoặc khi tab bị ẩn.
- **Editor (01, 02).**
  - Khớp ảnh tham chiếu: tab, "✓ Đã lưu trên thiết bị", chia sẻ, menu "…", thanh công cụ (undo/redo | bút, highlighter, tẩy, lasso | hình, chữ, ghi chú dán, ảnh, sticker, mic, kéo | màu | độ dày), dải thumbnail và trang mẫu "Kế hoạch ra mắt".
  - Ở giao diện tối, trang giấy là thẻ trắng bo góc và chỉ có vệt sáng ở gần thanh trên cùng.
- **Cover Studio (03).** Xem trước lớn kèm tên sổ, các tab Bìa sổ / Mẫu giấy / Khổ giấy, chip danh mục, ô tải ảnh lên, lưới bìa nổi bật, Kiểu chữ và Màu chữ.
- **Khác biệt còn lại (có chủ đích):**
  - Bìa là minh họa vector tự vẽ, không phải ảnh chụp như trong ảnh tham chiếu. Tôi không dùng ảnh không rõ bản quyền.
  - Ở ảnh 02, các sổ trong giao diện tối có bìa khác (sóng, hoa rum, lụa, chrome). Trong ứng dụng, bìa là dữ liệu của sổ nên giống nhau ở cả hai giao diện. Các bìa đó vẫn có trong bộ sưu tập.
  - Avatar là chữ cái đầu, không dùng ảnh người thật.

## 7. Phần đã bổ sung trong 1.1

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Bìa sổ 100+ | Có: 104 thiết kế | Xem mục 3. |
| Văn bản dài ("Văn bản") | Có | Menu "+ Tạo mới" › Văn bản. Tiêu đề H1–H3, đoạn, danh sách (chấm, số, checklist, thụt lề), trích dẫn, khối mã, đường kẻ, bảng (thêm/xóa hàng cột, hàng tiêu đề), ảnh (cỡ 33–100%, chú thích), mục lục tự động, dàn ý bên phải. Phím tắt Markdown (`#`, `-`, `1.`, `[ ]`, `>`, ` ``` `, `---`), "/" mở menu khối, Ctrl+B/I/U/K… Xuất PDF (qua hộp in), Markdown (kèm ảnh thì thành .zip), HTML. |
| Chữ chọn được trong PDF xuất ra | Có | Trang vẫn là ảnh 2× để chữ Việt/Hàn hiển thị đúng 100%, cộng thêm lớp chữ ẩn đặt đúng vị trí, nên tìm, chọn, copy được. Đã kiểm tra bằng `pdftotext` và pdf.js. |
| Tô sáng chữ đã chọn trong PDF | Có | Menu "…" › Chọn văn bản, bôi đen, bấm "Tô sáng" hoặc "Sao chép". |
| Bảng trắng vô hạn | Có (giới hạn 24 000 px mỗi chiều) | Bảng mở rộng về **cả bốn phía** khi vẽ hoặc kéo sát mép; khi mở rộng sang trái/lên trên, nội dung và lịch sử undo được dời theo nên khung nhìn không nhảy. |
| Đường nối giữa các hình | Có | Vẽ đường/mũi tên từ trong hình này sang hình kia: hai đầu bám vào mép hình (cả ô chữ, giấy note) và đi theo khi kéo hình. Kéo riêng mũi tên thì nó tách ra. |
| Sổ riêng tư (khóa) | Có | Menu của sổ › "Đặt làm riêng tư". Lần đầu đặt PIN (≥ 4 ký tự, băm PBKDF2-SHA256 210 000 vòng, có salt). Tùy chọn mở bằng Face ID / Touch ID / Windows Hello (WebAuthn, bắt buộc xác minh người dùng). Sai 5 lần phải chờ 30 giây. Sổ riêng tư bị ẩn khỏi tìm kiếm, nội dung, thumbnail, xuất, nhân bản, chọn sổ, tab khôi phục; tự khóa lại khi ứng dụng ở nền quá 1 phút. **Đây là lớp che trên thiết bị, không phải mã hóa** (ghi rõ trong Cài đặt). Quên PIN: chỉ đặt lại được bằng cách xóa các sổ riêng tư. Bản sao lưu mang theo mã băm PIN để sổ vẫn riêng tư khi khôi phục. |
| Kim AI | Có, **cần một khóa AI trên máy chủ**, có lựa chọn miễn phí (mục 7b) | Tóm tắt, dịch (Việt/Anh/Hàn), việc cần làm, hỏi đáp (kèm số trang, bấm để mở), thẻ ghi nhớ; phạm vi "Trang này" hoặc "Cả sổ"; sao chép hoặc chèn kết quả vào trang. Kim AI đọc chữ gõ, chữ trong PDF và văn bản; nét viết tay cần nhận dạng trước. |
| Nhận dạng chữ viết tay (OCR) | Có, cùng điều kiện với Kim AI | Lasso chọn nét › nút "Aa" (Nhận dạng chữ) › xem và sửa › chèn bên dưới hoặc thay nét viết bằng chữ (một bước undo). Chỉ gửi ảnh của vùng đã chọn. |

### 7b. Bật Kim AI trên Vercel

**Miễn phí (khuyên dùng): Google Gemini.**
1. Mở https://aistudio.google.com/apikey, đăng nhập Google, bấm **Create API key**. Gói miễn phí không cần thẻ thanh toán.
2. Vercel › Project › Settings › Environment Variables: thêm `GEMINI_API_KEY` = khóa vừa tạo. Khóa chỉ nằm ở hàm máy chủ, không bao giờ gửi xuống trình duyệt.
3. Nên thêm `KIM_ACCESS_CODE` (một mã bất kỳ), để người lạ biết địa chỉ trang không dùng hết hạn mức của bạn. Khi có mã, mục "Kim AI" trong Cài đặt hiện ô nhập mã (mã chỉ lưu trên thiết bị đó).
4. **Redeploy**. Mục "Kim AI" xuất hiện trong menu "…" của trình soạn thảo, và nút "Aa" (nhận dạng chữ) khi chọn nét bằng lasso.

Mặc định dùng `gemini-flash-latest` (mô hình Flash hiện hành của Google). Ở gói miễn phí Flash hay bị quá tải hoặc hết hạn mức; khi đó (hoặc khi quá 22 giây) Kim AI tự chuyển sang `gemini-flash-lite-latest`, nhanh và có hạn mức riêng. Đã thử với khóa thật: việc cần làm, hỏi đáp kèm số trang, nhận dạng chữ đều đúng. Muốn cố định mô hình khác thì đặt `GEMINI_MODEL`.

Giới hạn của gói miễn phí: số yêu cầu mỗi phút và mỗi ngày có hạn (Google thay đổi theo thời gian, xem trong AI Studio). Khi vượt, Kim AI báo "đang bận, thử lại sau". **Ở gói miễn phí, Google có thể lưu và dùng nội dung được gửi để cải thiện dịch vụ**; hộp thoại "Gửi tới Kim AI?" ghi rõ điều này và nhắc không gửi thông tin nhạy cảm. Muốn tránh, bật thanh toán cho dự án Google (gói trả phí không dùng dữ liệu như vậy) hoặc dùng Anthropic.

**Trả phí: Anthropic.** Đặt `ANTHROPIC_API_KEY` thay vì `GEMINI_API_KEY` (mô hình `claude-opus-5-5`, có chuyển mô hình dự phòng phía máy chủ nếu yêu cầu bị từ chối). Nếu đặt cả hai thì Gemini được dùng.

Khi chưa có khóa, Kim AI và nút nhận dạng chữ **bị ẩn**. Cài đặt không còn hiển thị thông tin cấu hình kỹ thuật (tên biến môi trường, trạng thái dịch vụ); các bước bật nằm trong tài liệu này. Khi chạy `npm run dev`/`preview` tại máy, không có hàm `/api`, nên Kim AI cũng ẩn.

Quyền riêng tư: mọi thứ xử lý tại máy. Chỉ khi người dùng bấm một hành động Kim AI và đồng ý ở hộp thoại "Gửi tới Kim AI?" (ghi tên dịch vụ: Google Gemini hoặc Anthropic Claude) thì nội dung đã nêu (chữ của trang này / cả sổ, hoặc ảnh vùng chọn) mới được gửi qua máy chủ của ứng dụng. Hàm máy chủ kiểm tra và giới hạn kích thước đầu vào, coi nội dung ghi chú là dữ liệu chứ không phải lệnh, và không trả lỗi gốc của dịch vụ về trình duyệt.

**Đã kiểm tra:** unit test cho cả hai đường (Gemini: dựng yêu cầu, chế độ JSON, OCR chỉ gửi ảnh, khóa nằm trong header chứ không trong URL, chuyển mô hình khi 404, lỗi hạn mức/khóa sai/bị chặn/quá dài); gọi thật tới máy chủ Gemini bằng khóa giả thì nhận đúng lỗi "khóa không hợp lệ". Đã thử với khóa Gemini thật (ngoài Vercel).

### 7c. Vẫn chưa làm, và lý do

| Tính năng | Tình trạng | Lý do |
|---|---|---|
| Ghi nhanh từ màn hình bất kỳ | Alt+N / ⌥N | Ctrl+Shift+N và ⌘⇧N bị trình duyệt giữ cho cửa sổ ẩn danh nên không bắt được. Ngoài ra có trong menu "+ Tạo mới". Điện thoại có thêm "Chụp ảnh". |
| Ảo hóa trang | Một phần | Trang ngoài vùng nhìn không vẽ nội dung (giấy, PDF, nét). Thumbnail được tạo khi cuộn tới. Khung trang vẫn có trong DOM. |
| Face ID / Touch ID trên máy thật | Chưa thử | Chỉ kiểm tra được luồng PIN trong trình duyệt giả lập; WebAuthn cần thử trên iPhone/iPad/Mac thật. |

## 8. Ghi chú kỹ thuật

- **Nền tảng.** React 19, TypeScript, Vite 8, zustand, idb, perfect-freehand, pdf.js 6, fflate, vite-plugin-pwa.
- **Font.** Tự host qua @fontsource: Be Vietnam Pro, Noto Sans KR, Noto Serif, Playfair Display, Patrick Hand, Dancing Script; các font có bộ ký tự tiếng Việt. Font tiếng Hàn được cache khi dùng lần đầu, không precache toàn bộ.
- **Toạ độ.** Đối tượng lưu theo toạ độ trang (px ở 96 dpi), tách biệt khỏi nền giấy hoặc PDF. Thu phóng chỉ tác động lúc hiển thị.
- **Undo.** Mỗi nét là một bước undo. Undo tách riêng theo từng sổ.
- **Mã nguồn.** GitHub `sally-s412/Kimnotes`. Bản 1.0 ở `claude/kimnotes-v1`; bản 1.1 đã gộp vào `main` (nhánh làm việc: `claude/kimnotes-v1.1`).
- **Triển khai.** `vercel.json` cấu hình build Vite và header; hàm `api/kim.ts` chạy tối đa 60 giây, `api/sync.ts` tối đa 30 giây (gộp mọi thao tác vào một hàm vì gói Hobby giới hạn 12 hàm). Bản đang chạy: https://kimnotes.vercel.app.

## 9. Đồng bộ đa thiết bị, chia sẻ, lịch sử phiên bản (1.2)

### 9a. Bật trên Vercel (khoảng 5 phút)

1. Vercel › Project `kimnotes` › tab **Storage** › **Create Database** › chọn **Neon** (Postgres, có gói miễn phí) › Connect vào project. Vercel tự thêm biến `DATABASE_URL` (và `POSTGRES_URL`).
2. Tùy chọn: thêm biến `KIM_SIGNUP_CODE` = một mã mời. Khi có biến này, chỉ người biết mã mới tạo được tài khoản. **Nên đặt** nếu không muốn người lạ đăng ký và dùng database của bạn.
3. **Redeploy**. Bảng dữ liệu được tạo tự động ở lần gọi đầu tiên.
4. Kiểm tra: mở https://kimnotes.vercel.app. Màn **đăng nhập** hiện ra trước khi vào thư viện; tạo tài khoản; thanh bên ghi "Đã đồng bộ".

Khi chưa có database, mọi thứ về tài khoản, chia sẻ và lịch sử **bị ẩn**, và **không có màn đăng nhập** (ứng dụng mở thẳng thư viện như 1.1); Cài đặt ghi rõ "Máy chủ đồng bộ chưa được cấu hình (cần DATABASE_URL)".

**Màn đăng nhập (1.3).** Khi máy chủ có database, người dùng phải đăng nhập hoặc tạo tài khoản trước khi thấy thư viện. Thiết bị nhớ tài khoản đã đăng nhập, nên khi mất mạng vẫn mở được sổ trên máy; nếu chưa từng đăng nhập mà mất mạng thì màn đăng nhập báo không kết nối được và có nút Thử lại. Tài khoản mới với thư viện trống nhận các sổ mẫu.
- **Đăng xuất xóa dữ liệu trên thiết bị** (sổ, trang, tệp, tab đang mở), để người dùng tiếp theo trên cùng máy không thấy gì. Trước khi xóa, ứng dụng đồng bộ lần cuối; nếu còn thay đổi chưa lên máy chủ (mất mạng, lỗi) thì hỏi lại lần nữa, vì đăng xuất lúc đó sẽ mất các thay đổi đó.
- Đăng nhập một tài khoản khác trên cùng thiết bị cũng xóa dữ liệu của tài khoản trước khỏi máy, rồi tải dữ liệu của tài khoản mới.
- Xóa tài khoản xóa dữ liệu ở cả máy chủ lẫn thiết bị.

**Favicon / biểu tượng ứng dụng (1.3).** Mặt Kim nháy mắt trên nền xanh sapphire (`public/favicon.svg`, `public/icons/*`). Bản maskable chừa lề an toàn cho Android; `apple-touch-icon.png` dùng bản tràn viền. Trình duyệt và điện thoại có thể giữ biểu tượng cũ trong bộ nhớ đệm một thời gian; với ứng dụng đã cài lên màn hình chính, gỡ ra rồi cài lại để thấy biểu tượng mới.

### 9b. Cách hoạt động

| Phần | Chi tiết |
|---|---|
| Tài khoản | Email + mật khẩu (≥ 8 ký tự, băm scrypt N=2¹⁵, có salt). Phiên đăng nhập là cookie `HttpOnly`, `Secure`, `SameSite=Lax`, hạn 90 ngày; máy chủ chỉ lưu mã băm SHA-256 của phiên. Sai mật khẩu 5 lần thì khóa 15 phút. Mọi yêu cầu ghi phải có header `x-kim-sync` (chặn CSRF). Có đổi mật khẩu (đăng xuất các thiết bị khác), đăng xuất (xóa dữ liệu trên thiết bị), xóa tài khoản (xóa toàn bộ dữ liệu trên máy chủ và trên thiết bị). |
| Đồng bộ | Vẫn lưu vào máy trước. Khi đăng nhập: các sổ đang có trên thiết bị được tải lên. Sau đó tự đồng bộ 3 giây sau mỗi lần sửa, mỗi 20 giây khi ứng dụng đang mở, khi quay lại ứng dụng và khi có mạng lại. Đồng bộ thư mục, sổ, trang, ghi âm, ảnh/PDF (chia khối 1 MB), và mã PIN sổ riêng tư (không đồng bộ Face ID/Touch ID, vì gắn với từng máy). Nhiều tab trên cùng trình duyệt dùng chung một lượt đồng bộ (Web Locks). |
| Xung đột | Không mất dữ liệu. Một trang bị sửa trên hai thiết bị trước khi đồng bộ: bản của thiết bị kia giữ vị trí trang, bản của thiết bị này thành trang "(bản xung đột)" ngay sau đó. Thứ tự trang của sổ được gộp (trang thêm ở hai nơi đều giữ, trang xóa ở một nơi thì bỏ). Thư mục và thông tin sổ: lần ghi sau cùng thắng. Bị xóa ở máy này nhưng vừa sửa ở máy kia thì giữ bản đã sửa. |
| Chia sẻ | Menu của sổ (hoặc "…" trong trình soạn thảo) › **Chia sẻ**. Mời theo email với quyền **Có thể sửa** hoặc **Chỉ xem**; đổi quyền hoặc gỡ quyền bất cứ lúc nào. Người được mời đăng nhập đúng email đó sẽ thấy sổ (biểu tượng hai người trong thư viện). Người sửa được thêm/sửa/xóa trang, đổi tên và thứ tự trang; nơi đặt sổ, ghim, yêu thích, nhãn, thùng rác là của riêng từng người. Người chỉ xem mở sổ ở chế độ đọc. Chỉ chủ sổ mới xóa được sổ. Sổ riêng tư không chia sẻ được. |
| Link chỉ xem | Trong hộp Chia sẻ › **Tạo link**. Ai có link đều xem được (không cần tài khoản), trang được vẽ tại trình duyệt của người xem và **không ghi gì vào thư viện của họ**. Máy chủ chỉ lưu mã băm của link, nên link chỉ hiện một lần; tạo link mới hoặc **Thu hồi link** thì link cũ hết hiệu lực ngay. |
| Lịch sử phiên bản | Menu "…" trong trình soạn thảo › **Lịch sử phiên bản**. Mỗi khi một trang đã đồng bộ bị ghi đè, máy chủ giữ lại trạng thái cũ (tối đa 10 phút một bản, 100 bản mỗi trang), kèm thời gian và người sửa. Bấm để xem trước, **Khôi phục bản này** để đưa trang về bản đó. Khôi phục là một thao tác bình thường: bấm Hoàn tác (Ctrl/⌘+Z) để quay lại. |

### 9c. Quyền riêng tư và giới hạn

- **Người dùng khác không xem được dữ liệu của bạn.** Mỗi tài khoản chỉ nhận dữ liệu của mình và các sổ được chia sẻ với mình; máy chủ kiểm tra quyền ở từng yêu cầu (có test cho việc người lạ đọc/sửa sổ người khác, người chỉ xem cố sửa, người bị gỡ quyền). Người dùng chung một trình duyệt/máy thì thấy dữ liệu trên máy đó: dùng sổ riêng tư.
- **Không mã hóa đầu-cuối.** Dữ liệu trên máy chủ (cả sổ riêng tư) được lưu dạng thường trong database Neon của bạn: người quản trị database đọc được. Điều này được ghi rõ trong Cài đặt.
- Giới hạn của gói miễn phí Neon: 0,5 GB. Ảnh/PDF lớn tốn dung lượng nhất (lưu base64, tăng khoảng 33%).
- Một trang lớn hơn khoảng 3,4 MB (dữ liệu JSON của trang) không đồng bộ được, do Vercel giới hạn 4,5 MB mỗi yêu cầu. Cài đặt ghi số mục không đồng bộ được. Tệp đính kèm tối đa 200 MB.
- Sửa cùng lúc là theo lượt (đồng bộ vài giây một lần), không phải con trỏ của nhiều người trên cùng một trang theo thời gian thực.
- Xóa sổ khỏi thiết bị của người được chia sẻ không rời khỏi chia sẻ: sổ có thể quay lại khi chủ sổ sửa. Muốn rời hẳn thì nhờ chủ sổ gỡ quyền.

### 9d. Đã kiểm tra những gì

- Máy chủ: 10 unit test trên Postgres nhúng (PGlite), cùng câu lệnh SQL như Neon. Bao gồm: đăng ký/đăng nhập/khóa tài khoản, CSRF, mã mời, xung đột rev, phân quyền chủ/sửa/xem/người lạ, xóa sổ lan sang trang, link xem và thu hồi, lịch sử 10 phút, tệp chia khối, xóa tài khoản.
- Client: 7 unit test cho chữ ký thay đổi, gộp thứ tự trang, trường riêng của sổ được chia sẻ, PIN không mang Face ID.
- E2E với máy chủ thật chạy tại máy (`server/local.ts`), mỗi "thiết bị" là một trình duyệt riêng: màn đăng nhập hiện trước thư viện, đăng xuất xóa sạch thiết bị và đăng nhập lại lấy về đủ sổ; hai máy cùng tài khoản sửa qua lại, cùng sửa một trang khi chưa đồng bộ (giữ cả hai bản ở cả hai máy); mời người sửa, người đó sửa và chủ sổ nhận được; link xem mở được rồi bị thu hồi; đổi sang chỉ xem thì trình soạn thảo thành chỉ đọc; lịch sử phiên bản khôi phục rồi hoàn tác.
- **Chưa thử với database Neon thật**, vì phiên làm việc này không có database. Bản `vercel build` đã nạp đúng driver Neon. Sau khi kết nối Neon (mục 9a), nên thử: đăng nhập trên máy tính và điện thoại, sửa một trang ở mỗi bên.

## 10. Gõ chữ nhanh và hiệu năng trên điện thoại (1.4)

### 10a. Ghi nhanh bằng bàn phím

| Cách mở | Máy tính: **Alt+N** (⌥N trên Mac) hoặc nút **Ghi nhanh** cạnh "Tạo mới". Điện thoại: nút tròn hình tia chớp phía trên "Tạo mới". |
|---|---|
| Cách dùng | Khung mở ra là gõ được ngay (điện thoại: toàn màn hình, bàn phím bật lên). **Dòng đầu là tiêu đề**. Dòng bắt đầu bằng `-` thành danh sách, `[]` thành việc cần làm (ô tích), `#` thành tiêu đề. |
| Lưu | Nút **Lưu** hoặc **Ctrl/⌘+Enter**. Ghi chú thành một "Văn bản" trong thư viện (trong thư mục đang mở), có thông báo kèm nút Mở. Ctrl/⌘+Shift+Enter: lưu rồi mở luôn. |
| Không mất chữ | Bản nháp được lưu trên thiết bị trong lúc gõ. Đóng khung (Esc, nút X) hay tắt ứng dụng thì mở lại vẫn còn. |
| Viết tay | Nút **Viết tay** trong khung (hoặc "Ghi nhanh viết tay" trong "Tạo mới") mở trang trống trong sổ "Ghi chú nhanh" như trước. |

### 10b. Gõ chữ trong sổ viết tay

- Máy tính: trong một trang, nhấn **Enter** là có ô chữ ngay dưới nội dung cuối của trang, gõ luôn. Nhấn Enter tiếp lần nữa sau khi xong (Esc) để thêm đoạn mới bên dưới. Trang đầy thì tự sang trang mới.
- Điện thoại/máy tính bảng: chọn công cụ **Chữ (T)** là mở ô chữ như trên, không cần chạm chọn chỗ (chạm vào chỗ khác trên trang vẫn đặt ô chữ ở đó như cũ). Chữ được phóng to đủ đọc khi trang đang thu nhỏ vừa màn hình. Thanh định dạng tự chuyển xuống dưới ô chữ khi ô ở sát mép trên, không che chữ đang gõ.

### 10c. Giảm lag trên điện thoại

Nguyên nhân chính: nền "aurora" của giao diện tối là hình SVG có làm mờ (Gaussian blur) lớn, được vẽ lại liên tục khi chuyển động; các khung kính mờ (`backdrop-filter`) phía trên phải làm mờ lại mỗi khung hình khi cuộn. Safari trên iPhone/iPad xử lý việc này rất nặng.

- Aurora giờ là ảnh được vẽ một lần; chuyển động (trên máy tính) chỉ dịch ảnh đó.
- Trên thiết bị cảm ứng không có chuột: tắt chuyển động nền và toàn bộ hiệu ứng kính mờ, thay bằng nền đặc gần giống màu cũ.

Đã kiểm tra: đo trên Chromium giả lập iPhone 13 với CPU chậm 6 lần (không thấy tác vụ dài khi cuộn thư viện/sổ) và e2e cho khung ghi nhanh trên máy tính và điện thoại, Enter để gõ trong sổ. **Chưa đo trên iPhone thật**; trình giả lập không tái hiện được chi phí làm mờ của Safari, nên hãy thử cuộn thư viện và Cài đặt ở giao diện tối trên điện thoại sau khi cập nhật.

## 11. Lịch Google và bot ghi âm cuộc họp (1.5)

Mục **Lịch** ở thanh bên hiện Google Calendar theo **Ngày / Tuần / Tháng / Lịch trình** (lưới giờ, vạch giờ hiện tại, sự kiện trùng giờ xếp cạnh nhau, màu sự kiện lấy từ Google), có lịch tháng nhỏ để chọn ngày, phím tắt `t` hôm nay, `d`/`w`/`m`/`a` đổi chế độ xem, `←`/`→` sang trang; trên điện thoại vuốt trái/phải. Bấm một sự kiện để xem chi tiết: **Tham gia bằng Google Meet**, **Gửi bot ghi âm**, **Tạo ghi chú họp**, mở trong Google Calendar. Lịch chỉ đọc: sửa sự kiện trong Google Calendar. Cũng có thể dán thẳng một link Meet để gửi bot, không cần lịch. Bot là phần AI của repo Adolf-KimKim-PWA (bot Google Meet, chuyển giọng nói thành chữ bằng Gipformer, tóm tắt bằng Groq), giữ nguyên mã của kỹ sư AI và chạy trên một máy chủ riêng. Khi cuộc họp xong, KimNotes tự lưu **"Biên bản: <tên cuộc họp>"** vào Thư viện dưới dạng "Văn bản" (tóm tắt, ý chính dạng việc cần làm, người tham gia, bản ghi theo người nói) và đồng bộ sang các thiết bị khác.

Mục Lịch chỉ hiện khi máy chủ đã cấu hình ít nhất một trong hai phần dưới đây, và cần đăng nhập tài khoản KimNotes.

### 11a. Bật Google Calendar (khoảng 10 phút)

1. Vào https://console.cloud.google.com, tạo một project (hoặc dùng project có sẵn).
2. APIs & Services › Library: bật **Google Calendar API**.
3. APIs & Services › OAuth consent screen: chọn **External**. Điền tên app và email hỗ trợ. Ở Scopes thêm `.../auth/calendar.events.readonly`. Ở **Test users**, thêm email Google của bạn và của những người sẽ dùng.
   - Để ở chế độ **Testing** là đủ cho nhóm nhỏ (tối đa 100 test user), không cần Google duyệt. Ở chế độ này Google có thể bắt kết nối lại sau 7 ngày; app sẽ hiện nút kết nối lại.
4. APIs & Services › Credentials › Create credentials › **OAuth client ID** › loại **Web application**. Ở **Authorized redirect URIs** thêm đúng: `https://kimnotes.vercel.app/api/calendar?op=callback`
5. Vercel › Project › Settings › Environment Variables: thêm `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` (tick Production), rồi **Redeploy**.

### 11b. Bật bot ghi âm

1. Dựng máy chủ bot theo hướng dẫn trong repo Adolf-KimKim-PWA: `deploy/README-VI.md` (Oracle Cloud Always Free, miễn phí).
2. Vercel: thêm `ADOLF_WORKER_URL` (ví dụ `https://1-2-3-4.sslip.io`) và `ADOLF_WORKER_TOKEN` (đúng giá trị `WORKER_TOKEN` trên máy chủ bot), rồi Redeploy.

### 11c. Cách hoạt động và quyền riêng tư

- Quyền Google chỉ là **xem sự kiện** (chỉ đọc). Refresh token được mã hoá AES-GCM trong Neon (khoá suy ra từ `GOOGLE_CLIENT_SECRET`), không bao giờ xuống trình duyệt. "Ngắt kết nối" xoá token và thu hồi quyền ở Google.
- Bot chỉ vào họp khi bạn bấm **Gửi bot ghi âm** và đồng ý ở hộp thoại xác nhận; không có chế độ tự vào. Bot vào với tên "Adolf KimKim Bot" như khách, chủ phòng phải bấm cho vào. **Hãy báo cho người dự họp biết cuộc họp được ghi âm.**
- Âm thanh được chuyển thành chữ ngay trên máy chủ bot; bản ghi được gửi tới Groq để tóm tắt. Máy chủ bot xoá file âm thanh sau khi xử lý (trừ khi đặt `KEEP_AUDIO=1`) và giữ kết quả để KimNotes lấy về.
- Mỗi tài khoản chạy tối đa 3 bot cùng lúc; máy chủ bot giới hạn thêm bằng `MAX_ACTIVE_BOTS` (mặc định 2).
- KimNotes theo dõi bot khi app đang mở (15 giây một lần). Nếu app đóng lúc họp xong, biên bản được tạo ở lần mở app tiếp theo. Chỉ một thiết bị nhận biên bản, nên không có bản trùng.

### 11d. Đã kiểm tra những gì

- Kiểm thử máy chủ (`src/test/meet-server.test.ts`): luồng OAuth và chặn dùng lại `state` của tài khoản khác hoặc đã hết hạn, token được mã hoá, làm mới access token, lọc sự kiện huỷ, đọc link Meet, gửi bot kèm token, theo dõi trạng thái, chỉ một thiết bị nhận biên bản, giới hạn số bot, tài khoản khác không xem hay dừng được bot của bạn.
- E2E (`e2e/calendar.spec.ts`): ẩn khi chưa cấu hình, kết nối, danh sách theo ngày, hỏi đồng ý trước khi gửi bot, biên bản thành tài liệu trong Thư viện, dán link Meet, tạo ghi chú họp.
- **Chưa kiểm tra được ở đây:** đăng nhập Google thật, bot vào một cuộc họp Meet thật, chuyển giọng nói và tóm tắt thật (môi trường phát triển không tải được mô hình Gipformer và trình duyệt của bot). Hãy thử một cuộc họp ngắn sau khi dựng máy chủ.

## 12. Ghi chú và Markdown (1.6)

### Đã làm
- **Mục "Ghi chú"** (`#/notes`, `#/notes/<id>`) ngang hàng Thư viện. Hiện ghi chú văn bản (sổ `kind: 'doc'`, `autoTitle: true`) và ghi chú Markdown (`kind: 'md'`). ID dùng chung với Thư viện, tìm kiếm, sync, sao lưu và lịch sử.
- **Ghi nhanh**: ⌥N / nút bút. Trên máy tính là bảng nổi 520px, trên điện thoại là toàn màn hình với nút "Xong" và thanh định dạng nằm trên bàn phím. Khung này không chặn thao tác: đóng xong thì vẫn ở đúng trang PDF và đúng vị trí cuộn.
  - Dòng đầu là tiêu đề. Nội dung giữ nguyên cả dòng; chỉ tên hiển thị bị rút gọn ở 120 ký tự. Đã sửa lỗi `splitNote` cắt dòng đầu.
  - Ghi chú trống thì bỏ khi đóng. Bấm "Xong" hai lần vẫn chỉ tạo một bản ghi.
  - IME (tiếng Việt, tiếng Hàn): Enter lúc đang ghép chữ không lưu và không tách dòng.
- **Nháp**: lưu theo tài khoản (mã băm của email, không lưu email) và theo ID, độ trễ 300ms.
  - Ghi ngay khi rời ô soạn, khi ẩn app hoặc đóng trang, và khi bấm "Xong".
  - Nháp chỉ bị xóa sau khi đã ghi chắc vào IndexedDB.
  - Khóa cũ `kimnotes.quickDraft` chỉ được nhận lại trên bản triển khai không có tài khoản. Khóa này bị xóa khi xóa dữ liệu trên máy.
- **Danh sách**: nhóm "Đã ghim" trước, sau đó Hôm nay / Hôm qua / Trước đó.
  - Tìm không dấu. Lọc theo Tất cả / Đã ghim / Markdown / Thư mục.
  - Ghim, chuyển thư mục, đổi tên (Markdown), đặt riêng tư, chuyển vào thùng rác có Hoàn tác.
  - Phím ↑/↓ để chọn, ⌘⌫ để chuyển vào thùng rác.
  - Giữ bộ lọc và vị trí cuộn. Ghi chú riêng tư bị ẩn nội dung và không tìm được.
- **Trạng thái lưu** lấy từ dữ liệu thật: Đã lưu trên máy / Đang đồng bộ / Đã đồng bộ / Chưa đồng bộ · Thử lại / Chưa lưu · Thử lại · Sao chép.
- **Xung đột**: `savePageSafe` giờ so cả `doc` và `md`. Trước đây hai tab sửa cùng một văn bản sẽ ghi đè nhau; nay sinh ra một trang bản sao. Màn Ghi chú hiện thanh "Tách thành ghi chú riêng".
- **Markdown từ thiết bị**: chọn file `.md` / `.markdown` (không phân biệt hoa thường, kể cả khi MIME trống), hoặc kéo thả trên máy tính.
  - File mở thẳng ở chế độ xem trước, chỉ nằm trong bộ nhớ: không có bản ghi, không đồng bộ, không gửi cho AI.
  - Đóng file đã sửa thì hỏi: Lưu bản sao / Xuất .md / Bỏ thay đổi / Tiếp tục sửa. Không bao giờ ghi đè file trên thiết bị.
  - Lưu vào KimNotes: tên mặc định là tên file, trùng tên thì gợi ý thêm "(2)".
- **Chuỗi gốc là nguồn sự thật** (`page.md.text`, cờ `bom`). Giữ front matter, khoảng trắng cuối dòng, CRLF và BOM.
  - Textarea luôn trả về LF, nên khi sửa file CRLF ứng dụng tự đổi lại thành CRLF.
  - Xuất file chưa sửa cho ra đúng từng byte (có e2e kiểm tra).
- **Chế độ hiển thị**: Nguồn / Chia đôi / Xem trước (Ctrl/⌘+Alt+1/2/3).
  - Chia đôi bắt đầu 50/50, kéo được, mỗi bên tối thiểu 360px, nhấn đúp để về 50/50.
  - Có tùy chọn cuộn cùng nhau, giữ vị trí đọc khi đổi chế độ, mục lục khi màn hình rộng.
  - Trên điện thoại chỉ có Nguồn / Xem trước.
- **Render**: react-markdown + remark-gfm, tải lười (chunk `MarkdownEditor`, khoảng 57KB gzip).
  - HTML nhúng hiện ra dạng chữ, không chạy.
  - Chỉ cho phép liên kết http(s), mailto, tel và #.
  - Ảnh https chỉ tải khi bấm. Ảnh đường dẫn tương đối hiện ô giữ chỗ.
  - Mermaid và công thức toán hiện dạng nguồn. Khối code có nút sao chép. Bảng và code rộng thì cuộn trong khối.
- **Lỗi đọc file** đều có lý do cụ thể: file nhị phân, không phải UTF-8, quá 1,5MB, sai đuôi file. File trống hiện "Tệp trống" kèm nút Sửa.

### Dữ liệu và tương thích
- Không có migration hàng loạt. Thêm các trường tùy chọn: `Notebook.kind = 'md'`, `Notebook.autoTitle`, `Page.md`.
  - Ghi chú nhanh cũ vẫn là sổ "doc" bình thường.
  - Sao lưu/khôi phục và đồng bộ đều chuyển JSON nguyên vẹn, nên trường mới đi kèm.
- **Client cũ**: chưa cập nhật thì thấy sổ `md` như một trang trống. Client cũ chỉ ghi lại trang khi có nét vẽ mới; vì dữ liệu trang được trải ra bằng spread nên `md` vẫn được giữ.
  - PWA tự cập nhật nên khoảng thời gian rủi ro ngắn.
- **Rollback**: quay về bản 1.5 không mất dữ liệu. Ghi chú văn bản vẫn mở được; ghi chú Markdown hiện trống cho tới khi cập nhật lại.

### Kiểm thử
- `npm run lint`: 0 lỗi (chỉ còn các cảnh báo có từ trước).
- `npm run check`: 79/79 unit test, trong đó `src/test/notes.test.ts` là file mới.
- `npm run build`: OK.
- `npm run e2e`: 58/58. Các file mới: `e2e/notes.spec.ts` (Q1–Q4), `e2e/markdown.spec.ts` (M1–M3, R1), cùng phần bổ sung trong `mobile.spec.ts` và `quick.spec.ts`.
- Ảnh chụp: `docs/screenshots/notes/` gồm 3 kích thước (1440×900, 834×1194, 390×844) × sáng/tối.

### Giới hạn còn lại
- Ghi chú Markdown tối đa 1,5MB (giới hạn một item sync khoảng 3,4MB).
- Chưa có bộ soạn Markdown có tô màu cú pháp; phần nguồn là textarea.
- Bấm vào checkbox trong bản xem trước Markdown chưa sửa được nguồn (bản xem trước chỉ để đọc, đúng theo brief).
- Xung đột trên Markdown sinh ra bản sao nguyên văn, chưa gộp từng dòng.

## 13. Bot ghi âm: nối API worker mới (1.6.1)
- Biến môi trường trên Vercel: `ADOLF_WORKER_URL` là địa chỉ gốc, có thể kèm tiền tố như `…/kimnotes`. `ADOLF_WORKER_TOKEN` được gửi dạng `Authorization: Bearer …` từ máy chủ Vercel, trình duyệt không bao giờ thấy token.
- Các đường dẫn đã nối:
  - `GET /health` (không gửi token): hiện chấm "Máy chủ bot sẵn sàng / không phản hồi" trong bảng bot.
  - `POST /api/meet-bot/join` với body `{meet_url, title?, recording_consent: true}`. `title` trống thì không gửi.
  - `GET /api/meet-bot/status/{job_id}`: lưu `status`, `message`, `elapsed_sec`, `participants`; khi `done` thì lưu `result`.
  - `POST /api/meet-bot/stop/{job_id}`.
- **Đồng ý ghi âm**: app chỉ gửi `recording_consent: true` sau khi người dùng bấm "Mọi người đã đồng ý · Gửi bot". Hộp thoại nêu đủ ba điều: được ghi âm; dữ liệu lưu trên máy chủ bot không thời hạn; bản chép lời kèm tên người nói được gửi sang Groq. Máy chủ từ chối yêu cầu thiếu `consent: true` (`consent_required`).
- **Quyền truy cập từng job**: token của worker dùng chung cho mọi cuộc họp. Vì vậy mỗi `job_id` được lưu vào bảng `kim_meetings` cùng chủ tài khoản. Xem, dừng, nhận biên bản và xóa đều kiểm tra `user_id`; tài khoản khác nhận 404/409. Chỉ một thiết bị nhận được biên bản.
- `job_id` lạ (có ký tự ngoài `A-Z a-z 0-9 _ -`) bị từ chối, không ghép vào đường dẫn.
- Mã lỗi worker → thông báo trong app:
  - 409 → đang bận
  - 503 → hết dung lượng
  - 401 → sai token
  - 400/422 → yêu cầu không hợp lệ
  - 404 khi xem trạng thái → "Máy chủ bot không còn giữ cuộc họp này"
  - Nội dung `detail` chỉ ghi vào log máy chủ.
- Khi có cuộc họp đang chạy và app đang mở, app hỏi trạng thái mỗi 5 giây; khi app ở nền thì 60 giây. Thời gian đã ghi (dạng m:ss) và danh sách người trong phòng hiện trực tiếp.
- **Biên bản**: tóm tắt, ý chính (dạng việc cần làm), người tham gia, bản chép lời. Mỗi dòng có dạng `m:ss · Người nói: lời nói`, tính từ `start` (giây).
- Bảng `kim_meetings` có thêm hai cột `elapsed_sec` và `participants`, được thêm tự động bằng `alter table … add column if not exists`.
- **Làm mới kết quả** (1.6.2): cuộc họp ở trạng thái lỗi (`error`) hoặc bị worker quên (`gone`) có nút "Làm mới kết quả".
  - App gọi `POST /api/calendar?op=bot-refresh` với `{jobId}`. Máy chủ kiểm tra job thuộc tài khoản đang đăng nhập, rồi gọi lại `GET {ADOLF_WORKER_URL}/api/meet-bot/status/{job_id}` với Bearer token. Job id giữ nguyên và không bao giờ gọi `join` lại.
  - Nếu worker trả `done`: kết quả (`transcript`, `summary`, `key_points`) thay cho lỗi đã lưu, và biên bản đầy đủ được tạo đúng một lần. Kể cả khi trước đó đã lưu một biên bản thiếu, biên bản đầy đủ vẫn được tạo thêm.
  - Nếu vẫn `error`: hiện thông báo mới và nút vẫn bấm lại được. Worker không phản hồi thì báo lỗi, giữ nguyên trạng thái cũ.
- **Lấy lại theo mã job** (1.6.3): nút ✕ ở danh sách bot giờ chỉ *ẩn* cuộc họp (cột `hidden`), không xóa bản ghi.
  - Bảng bot có mục "Lấy lại kết quả theo mã cuộc họp" → `POST bot-recover {jobId}`. Mã đã thuộc tài khoản mình: hiện lại và đọc lại trạng thái. Mã của tài khoản khác: trả 404, không tiết lộ gì.
  - Mã chưa từng lưu (ví dụ cuộc họp bị xóa ở bản cũ): chỉ nhận mã 32 ký tự hex (không đoán được), và worker phải biết job đó. Khi đó job được gán cho người nhập. Không bao giờ gọi `join` lại.

## 14. Ghi chú văn bản ⇄ Markdown (1.7.0)
- Ghi chú dạng văn bản có công tắc **Văn bản | Markdown** ở thanh trên.
  - Markdown mở trình sửa Markdown sẵn có (Nguồn / Chia đôi / Xem trước), nên chuyển giữa raw và bản render không mất vị trí.
  - Mỗi ghi chú nhớ chế độ đã chọn trên máy (`localStorage` `kimnotes.noteMdView`).
- Văn bản → Markdown: `docBodyMarkdown` (`src/lib/doc.ts`). Chữ trong khối không bị escape, nên `**đậm**` có sẵn trong văn bản (ví dụ tóm tắt cuộc họp) hiện thành định dạng.
- Markdown → văn bản: `markdownToBlocks`, ghi lại sau khoảng 0,4 giây khi gõ và ngay khi rời chế độ.
  - Hỗ trợ: tiêu đề, đoạn, danh sách (lồng), việc cần làm, đánh số, trích dẫn, callout (`> 💡`), code, đường kẻ, bảng, ảnh (`kimnotes-asset:<id>`), `[TOC]`.
  - Giữ id khối ở cùng vị trí và cùng loại.
- Biên bản họp mới: phần tóm tắt và ý chính từ bot được đọc như Markdown, nên chữ đậm và danh sách hiện đúng ngay ở chế độ Văn bản.
