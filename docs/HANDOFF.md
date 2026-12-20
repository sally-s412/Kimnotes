# KimNotes — Báo cáo bàn giao

Ngày: 20/12/2026 · Phiên bản 1.1 (nhánh `claude/kimnotes-v1.1`)

## 1. Cách chạy

Yêu cầu: Node.js 20 trở lên (đã kiểm tra với Node 22).

```bash
npm install
npm run dev          # phát triển: http://localhost:5173
npm run build        # tsc + vite build + service worker (PWA)
npm run preview      # chạy bản build: http://localhost:4173
npm test             # 30 unit test (vitest + fake-indexeddb)
npm run e2e          # 35 kiểm thử Playwright (tự khởi động preview; cần build trước)
```

Cài như ứng dụng: mở bản build qua HTTPS (hoặc localhost) → Safari: Chia sẻ › Thêm vào Màn hình chính; Chrome/Edge: biểu tượng Cài đặt trên thanh địa chỉ.

Cấu trúc chính:

| Thư mục | Nội dung |
|---|---|
| `src/lib` | Mô hình dữ liệu, IndexedDB (schema v2 + migration), store, i18n vi/en/ko, bìa, mẫu giấy, PDF, sao lưu |
| `src/editor` | Trình soạn thảo: canvas, công cụ, văn bản, ghi âm, thumbnail, xuất file, phiên lưu (undo/redo, lưu, xung đột) |
| `src/components` | Thư viện, thanh bên, Cover Studio, tìm kiếm, cài đặt, menu/hộp thoại, hộp thoại mã PIN |
| `api/`, `server/` | Hàm Vercel `/api/kim` (Kim AI) và phần xử lý của nó; khóa API chỉ nằm ở máy chủ |
| `e2e/` | Kiểm thử Playwright |
| `docs/screenshots` | 40 ảnh chụp thật (5 độ rộng × 2 giao diện × 4 màn hình) |
| `docs/references` | 3 ảnh thiết kế đã duyệt |

## 2. Kết quả build và kiểm thử (chạy ngày 20/12/2026)

| Hạng mục | Kết quả |
|---|---|
| `tsc` (strict, noUnused…) | Đạt, 0 lỗi |
| `vite build` | Đạt. Service worker precache 87 tệp (~4,1 MB) |
| `vercel build` (chạy tại máy, bản sao sạch) | Đạt. Hàm `api/kim` được đóng gói và đã gọi thử bản build: GET/POST trả đúng mã |
| Unit test (vitest) | **30/30 đạt** |
| E2E Playwright | **35/35 đạt** (32 trên desktop 1440×900, 3 trên iPhone 13 giả lập) |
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

- **Chỉ lưu cục bộ, chưa đồng bộ.** Dữ liệu nằm trong IndexedDB (schema v2, có migration từ v1).
- **Thời điểm lưu.** Lưu sau 450 ms ngừng thao tác. Ngoài ra luôn ghi ngay khi chuyển trang hoặc tab, khi ẩn ứng dụng, khi đóng trang.
- **Nhãn trạng thái phản ánh đúng thực tế:**
  - "Đang lưu…": đang ghi vào IndexedDB.
  - "Đã lưu trên thiết bị": ghi xong.
  - "Lỗi lưu": ghi thất bại. Bấm vào để Thử lại, xuất PDF hoặc xuất bản sao lưu. Chỉnh sửa vẫn được giữ trong bộ nhớ.
  - Nhãn "Đang đồng bộ/Đã đồng bộ" **không bao giờ hiện**, vì chưa có máy chủ đồng bộ.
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
| Kim AI | Có, **cần cấu hình máy chủ** (mục 7b) | Tóm tắt, dịch (Việt/Anh/Hàn), việc cần làm, hỏi đáp (kèm số trang, bấm để mở), thẻ ghi nhớ; phạm vi "Trang này" hoặc "Cả sổ"; sao chép hoặc chèn kết quả vào trang. Kim AI đọc chữ gõ, chữ trong PDF và văn bản; nét viết tay cần nhận dạng trước. |
| Nhận dạng chữ viết tay (OCR) | Có, cùng điều kiện với Kim AI | Lasso chọn nét › nút "Aa" (Nhận dạng chữ) › xem và sửa › chèn bên dưới hoặc thay nét viết bằng chữ (một bước undo). Chỉ gửi ảnh của vùng đã chọn. |

### 7b. Bật Kim AI trên Vercel

1. Vercel › Project › Settings › Environment Variables: thêm `ANTHROPIC_API_KEY` (khóa API Anthropic của bạn). Khóa chỉ nằm ở hàm máy chủ, không bao giờ gửi xuống trình duyệt.
2. Nên thêm `KIM_ACCESS_CODE` (một mã bất kỳ). Nếu không đặt, ai biết địa chỉ trang đều dùng được khóa của bạn. Khi có mã, người dùng nhập mã một lần trong Cài đặt › Dịch vụ (mã chỉ lưu trên thiết bị đó).
3. Triển khai lại (Redeploy). Cài đặt › Dịch vụ sẽ hiện Kim AI "Sẵn sàng", và mục "Kim AI" xuất hiện trong menu "…" của trình soạn thảo.

Khi chưa cấu hình, Kim AI và nút nhận dạng chữ **bị ẩn** khỏi luồng chính; Cài đặt ghi "Chưa cấu hình" và hướng dẫn biến cần đặt. Khi chạy `npm run dev`/`preview` tại máy, không có hàm `/api`, nên Kim AI cũng ẩn.

Quyền riêng tư: mọi thứ xử lý tại máy. Chỉ khi người dùng bấm một hành động Kim AI và đồng ý ở hộp thoại "Gửi tới Kim AI?" thì nội dung đã nêu (chữ của trang này / cả sổ, hoặc ảnh vùng chọn) mới được gửi qua máy chủ của ứng dụng tới Anthropic. Hàm máy chủ kiểm tra và giới hạn kích thước đầu vào, coi nội dung ghi chú là dữ liệu chứ không phải lệnh, và không trả lỗi gốc của dịch vụ về trình duyệt. Mô hình dùng: `claude-opus-5-5`, có cơ chế chuyển mô hình dự phòng phía máy chủ nếu yêu cầu bị từ chối.

**Chưa kiểm tra với khóa thật**: phiên làm việc này không có khóa API, nên e2e dùng máy chủ giả lập (`page.route`), còn hàm máy chủ được kiểm tra bằng unit test và bằng bản `vercel build` chạy tại máy (không gọi tới Anthropic). Sau khi đặt khóa trên Vercel, nên thử một lần: Tóm tắt một trang có chữ, và Nhận dạng chữ một dòng viết tay.

### 7c. Vẫn chưa làm, và lý do

| Tính năng | Tình trạng | Lý do |
|---|---|---|
| Đồng bộ đa thiết bị, chia sẻ, lịch sử phiên bản | Chưa có | Cần máy chủ lưu dữ liệu và tài khoản người dùng (đăng nhập, phân quyền, giải quyết xung đột giữa thiết bị), chưa được cung cấp. Đã ẩn khỏi luồng chính; Cài đặt › Dịch vụ ghi "Chưa cấu hình". Hiện chuyển dữ liệu giữa thiết bị bằng Sao lưu/Khôi phục. |
| Ghi nhanh từ màn hình bất kỳ | Alt+N / ⌥N | Ctrl+Shift+N và ⌘⇧N bị trình duyệt giữ cho cửa sổ ẩn danh nên không bắt được. Ngoài ra có trong menu "+ Tạo mới". Điện thoại có thêm "Chụp ảnh". |
| Ảo hóa trang | Một phần | Trang ngoài vùng nhìn không vẽ nội dung (giấy, PDF, nét). Thumbnail được tạo khi cuộn tới. Khung trang vẫn có trong DOM. |
| Face ID / Touch ID trên máy thật | Chưa thử | Chỉ kiểm tra được luồng PIN trong trình duyệt giả lập; WebAuthn cần thử trên iPhone/iPad/Mac thật. |

## 8. Ghi chú kỹ thuật

- **Nền tảng.** React 19, TypeScript, Vite 8, zustand, idb, perfect-freehand, pdf.js 6, fflate, vite-plugin-pwa.
- **Font.** Tự host qua @fontsource: Be Vietnam Pro, Noto Sans KR, Noto Serif, Playfair Display, Patrick Hand, Dancing Script; các font có bộ ký tự tiếng Việt. Font tiếng Hàn được cache khi dùng lần đầu, không precache toàn bộ.
- **Toạ độ.** Đối tượng lưu theo toạ độ trang (px ở 96 dpi), tách biệt khỏi nền giấy hoặc PDF. Thu phóng chỉ tác động lúc hiển thị.
- **Undo.** Mỗi nét là một bước undo. Undo tách riêng theo từng sổ.
- **Mã nguồn.** GitHub `sally-s412/Kimnotes`. Bản 1.0 ở `claude/kimnotes-v1`; bản 1.1 đã gộp vào `main` (nhánh làm việc: `claude/kimnotes-v1.1`).
- **Triển khai.** `vercel.json` cấu hình build Vite và header; hàm `api/kim.ts` chạy tối đa 60 giây.
