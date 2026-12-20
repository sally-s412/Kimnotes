# KimNotes | Yêu cầu triển khai cho Claude Code

Bạn là kỹ sư phụ trách sản phẩm KimNotes từ thiết kế đến kiểm thử. Hãy mở cả ba ảnh trong thư mục references cạnh file này trước khi sửa code. Kiểm tra repository, lệnh chạy, dữ liệu hiện có và các tích hợp đã cấu hình. Trình bày kế hoạch ngắn rồi trực tiếp triển khai, chạy thử, đối chiếu ảnh, sửa lỗi và bàn giao. Bảo toàn thay đổi của người dùng và dữ liệu cũ. Nếu repo trống, khởi tạo React + TypeScript + Vite, hỗ trợ cài dưới dạng PWA. Nếu có stack sẵn, ưu tiên tái sử dụng.

KimNotes là sổ tay số cá nhân cho Sally, dùng hằng ngày trên MacBook, iPad và iPhone. Goodnotes là tham chiếu về tác vụ. Xây dựng nhận diện, giao diện và tài sản gốc của KimNotes. “Chất lượng app trả tiền” là yêu cầu về trải nghiệm, độ ổn định và mức hoàn thiện. Chỉ thêm thu phí khi có yêu cầu riêng.

## 1. Thiết kế đã chốt

- [Editorial Blue](references/01-Editorial-Blue.png) là giao diện sáng. Nền trắng sứ, chữ xanh mực, nút xanh sapphire, nhấn chọn xanh nhạt. Bìa sổ là trọng tâm.
- [Sapphire Blue](references/02-Sapphire-Blue.png) là giao diện tối chính thức. Xanh navy đậm pha cobalt tươi, có dải sáng xanh lam uốn mềm phía sau hàng thư mục. Giữ độ sáng vùng trung gian, tránh nền đen, xám chì và tím. Sidebar và toolbar bằng kính xanh với lớp nền đủ đặc để đọc chữ. Ở editor, ánh sáng chỉ còn nhẹ quanh thanh trên. Giấy, ảnh bìa và mực giữ màu riêng. Bảng màu khởi điểm đề xuất gồm navy #07236A, cobalt #0748BC, ocean #076DD2, ice #A9DEFF, giấy #F6F7FA. Điều chỉnh khi đo tương phản.
- [Cover Studio](references/03-Cover-Studio.png) là màn tạo và sửa sổ. Áp dụng được cả hai theme. Preview lớn kèm tên sổ bên trái, bộ chọn Bìa sổ / Mẫu giấy / Khổ giấy bên phải, Hủy và Tạo sổ ở đầu. Trên mobile dùng preview thu gọn, các tùy chọn cuộn được và nút chính luôn trong tầm tay.
- Mỗi ảnh 01 và 02 thể hiện hai màn hình độc lập xếp dọc để minh họa. Phần trên là thư viện, phần dưới là editor. Render từng màn bằng component thật. Bỏ tiêu đề ngoài khung mockup. Nút, tab, chữ, menu và trang viết phải tương tác được. Dùng cùng một sổ và bìa khi đổi theme. Sửa lỗi chữ, icon hoặc lựa chọn tab thiếu nhất quán trong ảnh theo trạng thái dữ liệu thật.
- Logo chữ K gấp nếp, wordmark KimNotes, favicon và icon PWA đồng bộ. Font hỗ trợ đầy đủ dấu Việt và tiếng Hàn. Icon nét nhất quán, căn hàng chuẩn. Ưu tiên vùng chạm 44px, tương phản chữ thường tối thiểu 4.5:1, focus rõ, phím tắt và nhãn hỗ trợ đọc màn hình.
- Theme Sáng / Tối / Theo hệ thống, ngôn ngữ mặc định tiếng Việt, có tiếng Anh và tiếng Hàn. Lưu lựa chọn. Hiệu ứng mở sổ ngắn, dải sáng ở thư viện có thể chuyển động chậm, tắt khi giảm chuyển động hoặc tab ẩn. Không chạy hoạt ảnh nền khi đang viết.

## 2. Các luồng người dùng bắt buộc

**Mở app và ghi ngay.** Mở thẳng Thư viện. Nút + Tạo mới mở các lựa chọn Ghi nhanh, Sổ tay, Thư mục, Nhập PDF, Văn bản, Bảng trắng khi tương ứng đã hoạt động. Có phím tắt ghi nhanh từ bất kỳ màn nào. Ghi nhanh mở trang trắng, tự lưu vào sổ Ghi chú nhanh, chuyển được vào sổ dự án. Trên điện thoại thêm chụp trang hoặc chọn ảnh.

**Tổ chức thư viện.** Sidebar có Thư viện, Gần đây, Yêu thích, Thùng rác và hồ sơ/cài đặt. Hỗ trợ thư mục nhiều cấp, đường dẫn thư mục, lưới/danh sách, sắp xếp theo tên hoặc ngày sửa, tìm kiếm toàn thư viện. Cho phép đổi tên, đổi bìa, gắn nhãn, ghim, nhân bản độc lập, chuyển, xóa và khôi phục. Kéo thả có phương án tương đương qua menu. Ngăn kéo thư mục vào thư mục con của chính nó. Kết quả tìm kiếm hiển thị tên sổ, trang và trích đoạn, mở đúng trang kể cả khi trùng tên. Hỗ trợ truy vấn tiếng Việt có và không dấu.

**Tạo sổ.** Xem trước tức thì tiêu đề, ảnh, font, màu chữ, vị trí tiêu đề, khổ giấy và chiều giấy. Tải ảnh cá nhân, crop, căn chỉnh, thay bìa sau khi tạo. Tên bìa lấy từ tên sổ, cho phép ẩn hoặc tùy chỉnh. Hỗ trợ tiêu đề tiếng Việt dài. Đổi mẫu giấy mặc định áp dụng cho trang mới, hỏi rõ trước khi thay hàng loạt trang cũ. Hủy trả về trạng thái trước đó.

**Bộ sưu tập.** Mục tiêu đầy đủ 100+ bìa và 50+ mẫu giấy hữu dụng. Bìa có gáy tinh tế, chất liệu và bố cục kiểu ấn phẩm. Các nhóm gồm tối giản, vải/da, ảnh nghệ thuật, thiên nhiên, hình học, trừu tượng, thiên văn, phong cách Hàn Quốc. Giấy trắng, dòng kẻ, chấm, ô vuông, Cornell, biên bản họp, kế hoạch dự án, nhật ký, lịch, storyboard và ôn tập. Hỗ trợ A4, A5, Letter, tỷ lệ màn hình, ngang/dọc. Dùng tài sản tự tạo hoặc có quyền sử dụng, lưu nguồn. Chỉ đếm thiết kế thực sự khác nhau, liệt kê số lượng đã hoàn thành. Cho phép lọc, lưu yêu thích và dùng lại mẫu.

**Viết và quản lý trang.** Tab nhiều tài liệu có khôi phục trang, độ zoom và vị trí cuộn. Dải thumbnail có thể ẩn, thêm, đặt tên, nhân bản, kéo đổi thứ tự, đánh dấu, chuyển sổ và khôi phục trang. Mục lục, chế độ đọc, tập trung, cuộn dọc hoặc lật trang, vừa chiều rộng. Mở PDF cạnh notebook với thanh chia kéo được và cuộn độc lập. Điện thoại dùng hai tab nhớ vị trí. Khi viết cho phép thu gọn cả sidebar và thumbnail.

## 3. Trình biên tập

- Toolbar trên cùng theo ảnh. Hoàn tác, làm lại, bút máy, bút bi, bút cọ, highlight trong suốt, tẩy nét/tẩy vùng, lasso, hình học, chữ, ảnh, sticker, giấy nhớ, ghi âm. Hiện màu và độ dày thường dùng, chạm lại công cụ để chỉnh sâu. Người dùng lưu bộ bút và sắp xếp công cụ. Chế độ đang chọn phải rõ cả khi chỉ nhìn biểu tượng.
- Mỗi trang chứa đồng thời nét bút, hình, ảnh và chữ có thể sửa lại. Lưu đối tượng theo tọa độ trang gốc, tách nền giấy/PDF. Hỗ trợ thứ tự lớp, khóa, sao chép, xoay, đổi kích thước. Lasso chọn nhiều đối tượng, di chuyển cả nhóm. Vẽ và giữ để nắn đường thẳng, mũi tên, hình cơ bản. Một nét là một bước undo. Undo/redo theo tài liệu.
- Pointer Events, áp lực bút khi thiết bị hỗ trợ, chế độ chỉ bút viết để ngón tay điều hướng. Hai ngón zoom/pan quanh điểm chạm. Xử lý pointercancel, xoay màn hình và mất focus. Kiểm tra trực tiếp giới hạn chống chạm lòng bàn tay từng thiết bị.
- Bấm trên giấy tạo khung chữ, di chuyển hoặc resize. Định dạng tiêu đề, font, màu, đậm, nghiêng, gạch chân, danh sách và checklist. Dán ảnh từ clipboard. Xử lý IME tiếng Việt/Hàn, giữ con trỏ và vùng nhập phía trên bàn phím. Phím tắt không cắt quá trình nhập dấu.
- Nhập PDF nhiều trang, giữ chiều xoay và kích thước riêng từng trang. Chọn văn bản nếu có lớp chữ, highlight, chú thích, chèn trang giấy. Xuất trang, vùng trang hoặc cả sổ thành PDF có nền và chú thích, đúng dấu Việt, vị trí và thứ tự. Xuất ảnh từng trang. Báo tiến trình và hỗ trợ thử lại với file lớn hoặc lỗi.
- Văn bản dài dạng khối có tiêu đề, mục lục, bảng và ảnh. Bảng trắng vô hạn cho mindmap, sơ đồ luồng, sticky note, đường nối và wireframe. Dùng chung thao tác chọn và tìm kiếm khi phù hợp.

## 4. Tính năng nâng cao cần triển khai

1. Ghi âm đồng bộ thời điểm từng nét và đoạn chữ, hiển thị trạng thái ghi, tạm dừng, tiếp tục, lưu, phát lại theo timeline, chạm nét để nghe đúng đoạn. Xử lý từ chối micro, cuộc gọi ngắt và thiếu bộ nhớ.
2. OCR chữ viết tay, tìm kiếm trong ảnh/PDF scan, chuyển vùng chọn thành chữ có thể sửa. Cho xem kết quả trước khi áp dụng và bảo toàn nét gốc. Đánh giá riêng độ chính xác tiếng Việt.
3. Kim AI theo phạm vi người dùng chọn, tóm tắt, dịch, phiên âm, trích việc cần làm, hỏi đáp dẫn về đúng trang hoặc mốc ghi âm. Cho xem trước trước khi chèn. Tạo flashcard và quiz, cho sửa đáp án, lưu tiến độ ôn.
4. Đồng bộ tài khoản đa thiết bị, lịch sử phiên bản, khôi phục thành bản riêng, chia sẻ theo quyền đọc/sửa và thu hồi quyền. Hỗ trợ khóa sổ riêng tư bằng xác thực thiết bị khi nền tảng cho phép. Kiểm tra quyền truy cập cả khi mở link trực tiếp, tìm kiếm, xem thumbnail và xuất file.
5. Ưu tiên xử lý cục bộ. Chỉ truyền tài liệu hoặc audio tới dịch vụ bên ngoài sau khi người dùng chọn chức năng và đồng ý. Giữ secret phía máy chủ. Nếu thiếu dịch vụ, hoàn thiện phần độc lập, ghi rõ cấu hình cần bổ sung và chức năng còn bị chặn. Chỉ hiển thị chức năng sẵn dùng trong luồng chính. Phân biệt chính xác dữ liệu đã lưu cục bộ và dữ liệu đã đồng bộ.

## 5. Độ tin cậy và thiết bị

- Local-first. Lưu IndexedDB có phiên bản schema và migration. Ghi bền vững sau thao tác, ghi từng phần khi soạn dài, flush khi chuyển trang/ẩn app. Trạng thái Đang lưu, Đã lưu trên thiết bị, Đang đồng bộ, Đã đồng bộ, Lỗi lưu phản ánh kết quả thực. Nếu đầy bộ nhớ, giữ nội dung đang sửa, cho thử lại và xuất bản sao.
- PWA mở lại offline sau lần tải đầu. Bảo toàn bản nháp khi cập nhật ứng dụng. Đồng bộ có hàng đợi và chống ghi trùng. Nếu hai tab hoặc thiết bị cùng sửa một trang, bảo toàn cả hai phiên bản khi không thể gộp an toàn.
- Xuất và phục hồi toàn bộ thư viện gồm tài liệu, nét, ảnh, âm thanh, bìa, thứ tự, bookmark và metadata. Kiểm tra file trước khi nhập. Cho chọn bỏ qua hoặc tạo bản sao nếu trùng. Thất bại giữa chừng không làm hỏng thư viện hiện có.
- Tải thumbnail theo nhu cầu, chỉ render các trang cần nhìn, quản lý tài nguyên PDF/ảnh. Đo độ trễ nét bút và khả năng cuộn khi thử tài liệu dài. Desktop hỗ trợ phím tắt và chuột phải. iPad ưu tiên bút và hai chiều màn hình. Mobile có thanh công cụ cuộn ngang, menu nhấn giữ, vùng an toàn và xử lý bàn phím. Thiết kế đầy đủ trạng thái trống, tải, lỗi, mất mạng và phục hồi.

## 6. Thứ tự thực hiện và tiêu chí bàn giao

Triển khai theo luồng hoàn chỉnh. Bắt đầu từ thư viện → tạo sổ → viết kết hợp → lưu → mở lại. Tiếp tục quản lý trang, PDF, tìm kiếm, sao lưu, offline, bộ mẫu và chức năng nâng cao. Các mốc dùng để kiểm thử liên tục. Tiếp tục các phần khả thi đến khi hoàn thành. Nếu giới hạn phiên làm việc, ghi lại tiến độ thực và điểm tiếp tục cụ thể.

Chạy build và kiểm thử theo công cụ của repo. Tự mở ứng dụng, chụp màn hình thực tế và đối chiếu ba ảnh tham chiếu. Sửa các khác biệt lớn trước bàn giao. Kiểm tra tối thiểu các kịch bản sau.

| Tình huống | Kết quả phải kiểm chứng |
|---|---|
| Tạo “Sổ dự án” với bìa cá nhân, đổi sáng/tối rồi mở lại | Ảnh, tiêu đề, nội dung và màu giấy giữ đúng, giao diện tối có dải xanh sapphire |
| Ghi nhanh quyết định “Duyệt thiết kế”, chuyển vào sổ dự án và tìm “duyet thiet ke” | Mở đúng trang và nội dung |
| Viết, gõ tiếng Việt, dán ảnh, dùng lasso, undo/redo, tải lại | Sửa độc lập từng đối tượng, tọa độ giữ đúng |
| Nhân bản, xóa, khôi phục và đổi thứ tự trang | Bản sao độc lập, bookmark và trang đang mở trỏ đúng |
| PDF có trang ngang, dọc, xoay và nhiều mức zoom | Mở file xuất trong trình đọc khác, kiểm tra vị trí chú thích và dấu Việt |
| Mất mạng, đóng mở app, ghi tiếp rồi kết nối lại | Bản ghi tồn tại, không bị nhân đôi, xung đột có thể phục hồi |
| Khôi phục backup sang hồ sơ trình duyệt sạch và thử file lỗi | Kiểm tra lại trang, ảnh, audio, liên kết, tình trạng thư viện trước và sau |
| Ghi âm, phát theo nét, từ chối micro, ngắt giữa chừng | Mốc phát đúng và ứng dụng xử lý lỗi rõ ràng |
| Chuyển theme, đổi ngôn ngữ, mở bàn phím và xoay màn hình | Không tràn chữ, không che vùng nhập, thanh công cụ vẫn dùng được |
| Kiểm tra desktop 1440px, tablet 1024/768px, mobile 390/375px | So sánh thư viện, tạo sổ và editor ở cả hai theme, ghi rõ môi trường mô phỏng và máy thật |

Bàn giao bằng tiếng Việt. Gửi cách chạy, URL nếu có, ảnh thật của các luồng chính, kết quả build/test, số bìa và mẫu giấy, tình trạng lưu và đồng bộ, phần đã xác minh trên thiết bị thật, phần còn thiếu cùng nguyên nhân. Chỉ đánh dấu hoàn thành khi thao tác từ giao diện đến lưu và đọc lại dữ liệu đã chạy thành công.
