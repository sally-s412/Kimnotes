# KimNotes — Báo cáo bàn giao

Ngày: 20/12/2026 · Phiên bản 1.0.0

## 1. Cách chạy

Yêu cầu: Node.js 20 trở lên (đã kiểm tra với Node 22).

```bash
npm install
npm run dev          # phát triển: http://localhost:5173
npm run build        # tsc + vite build + service worker (PWA)
npm run preview      # chạy bản build: http://localhost:4173
npm test             # 16 unit test (vitest + fake-indexeddb)
npm run e2e          # 24 kiểm thử Playwright (tự khởi động preview; cần build trước)
```

Cài như ứng dụng: mở bản build qua HTTPS (hoặc localhost) → Safari: Chia sẻ › Thêm vào Màn hình chính; Chrome/Edge: biểu tượng Cài đặt trên thanh địa chỉ.

Cấu trúc chính:

| Thư mục | Nội dung |
|---|---|
| `src/lib` | Mô hình dữ liệu, IndexedDB (schema v2 + migration), store, i18n vi/en/ko, bìa, mẫu giấy, PDF, sao lưu |
| `src/editor` | Trình soạn thảo: canvas, công cụ, văn bản, ghi âm, thumbnail, xuất file, phiên lưu (undo/redo, lưu, xung đột) |
| `src/components` | Thư viện, thanh bên, Cover Studio, tìm kiếm, cài đặt, menu/hộp thoại |
| `e2e/` | Kiểm thử Playwright |
| `docs/screenshots` | 40 ảnh chụp thật (5 độ rộng × 2 giao diện × 4 màn hình) |
| `docs/references` | 3 ảnh thiết kế đã duyệt |

## 2. Kết quả build và kiểm thử (chạy ngày 20/12/2026)

| Hạng mục | Kết quả |
|---|---|
| `tsc` (strict, noUnused…) | Đạt, 0 lỗi |
| `vite build` | Đạt. Service worker precache 86 tệp (~4,0 MB) |
| Unit test (vitest) | **16/16 đạt** |
| E2E Playwright | **24/24 đạt** (21 trên desktop 1440×900, 3 trên iPhone 13 giả lập) |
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

Unit test bao phủ: bỏ dấu/tiếng Việt và ánh xạ vị trí khớp; các bìa và mẫu giấy thực sự khác nhau; SVG hợp lệ; nhận dạng hình (đường, chữ nhật, elip); lasso; tẩy theo vùng; lưu IndexedDB và rev; **xung đột giữa hai tab giữ cả hai phiên bản**; sao lưu round-trip (chế độ bỏ qua và chế độ tạo bản sao).

## 3. Số lượng bộ sưu tập (đếm trung thực)

| | Thiết kế thực sự khác nhau | Biến thể tổng |
|---|---|---|
| Bìa sổ | **50 thiết kế** (9 nhóm: tối giản, vải & da, nhiếp ảnh, nghệ thuật, thiên nhiên, hình học, trừu tượng, thiên văn, phong cách Hàn) | 150 = 50 × 3 bảng màu |
| Mẫu giấy | **51 bố cục** (cơ bản, viết, kế hoạch, học tập, sáng tạo) | 306 = 51 × 6 màu giấy |

Chưa đạt mục tiêu "100+ bìa khác biệt thật": có 50 thiết kế gốc. Nếu tính mỗi bảng màu là một bìa thì có 150, nhưng tôi không coi đó là 150 thiết kế. Mẫu giấy đã vượt mục tiêu 50+. Tất cả đều là SVG vẽ bằng code, do KimNotes tự làm, không dùng ảnh của bên thứ ba. Unit test xác nhận không có hai bìa hoặc hai bố cục nào trùng nhau.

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

## 7. Chưa làm hoặc còn hạn chế, và lý do

| Tính năng | Tình trạng | Lý do |
|---|---|---|
| Đồng bộ đa thiết bị, chia sẻ, lịch sử phiên bản | Chưa có | Cần máy chủ và tài khoản, chưa được cung cấp. Đã ẩn khỏi luồng chính; Cài đặt › Dịch vụ ghi "Chưa cấu hình". |
| Kim AI, OCR chữ viết tay | Chưa có | Cần dịch vụ AI/OCR và khóa API. Đã ẩn như trên. |
| Khóa thiết bị (Face ID/mã) | Chưa có | Web không có API sinh trắc học phù hợp nếu không có máy chủ WebAuthn. |
| Tài liệu văn bản dài (loại "Văn bản" riêng) | Chưa có | Chưa kịp làm. Vì menu "+ Tạo mới" chỉ hiện mục chạy được, mục "Văn bản" đã được bỏ. Ô chữ định dạng trong sổ vẫn dùng được (tiêu đề, gạch đầu dòng, checklist, B/I/U, font, cỡ, màu). |
| Xuất PDF | Có, dạng ảnh raster 2× | Chữ tiếng Việt và tiếng Hàn đúng 100% nhưng không chọn hoặc copy được chữ trong PDF xuất ra. |
| Tô sáng chữ đã chọn trong PDF | Một phần | Chọn và copy chữ PDF được (menu "…" › Chọn chữ). Tô sáng làm bằng bút highlighter, chưa có nút "tô sáng vùng chọn". |
| Bảng trắng vô hạn | Tự mở rộng | Bảng tự lớn thêm 1200 px khi vẽ gần mép, chưa phải canvas vô hạn thực sự. |
| Ghi nhanh từ màn hình bất kỳ | Alt+N / ⌥N | Ctrl+Shift+N và ⌘⇧N bị trình duyệt giữ cho cửa sổ ẩn danh nên không bắt được. Ngoài ra có trong menu "+ Tạo mới". Điện thoại có thêm "Chụp ảnh". |
| Ảo hóa trang | Một phần | Trang ngoài vùng nhìn không vẽ nội dung (giấy, PDF, nét). Thumbnail được tạo khi cuộn tới. Khung trang vẫn có trong DOM. |

## 8. Ghi chú kỹ thuật

- **Nền tảng.** React 19, TypeScript, Vite 8, zustand, idb, perfect-freehand, pdf.js 6, fflate, vite-plugin-pwa.
- **Font.** Tự host qua @fontsource: Be Vietnam Pro, Noto Sans KR, Noto Serif, Playfair Display, Patrick Hand, Dancing Script; các font có bộ ký tự tiếng Việt. Font tiếng Hàn được cache khi dùng lần đầu, không precache toàn bộ.
- **Toạ độ.** Đối tượng lưu theo toạ độ trang (px ở 96 dpi), tách biệt khỏi nền giấy hoặc PDF. Thu phóng chỉ tác động lúc hiển thị.
- **Undo.** Mỗi nét là một bước undo. Undo tách riêng theo từng sổ.
- **Mã nguồn.** Chưa commit git, vì chưa được yêu cầu.
