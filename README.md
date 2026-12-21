# KimNotes

Sổ tay số cá nhân cho MacBook, iPad và iPhone: viết tay, ghi chú, văn bản dài, PDF (chọn chữ, tô sáng), bảng trắng vô hạn, sổ riêng tư có khóa, Kim AI (tóm tắt, dịch, hỏi đáp, nhận dạng chữ viết tay; dùng được khóa Google Gemini miễn phí: đặt `GEMINI_API_KEY` trên Vercel, xem `docs/HANDOFF.md` mục 7b), và đồng bộ đa thiết bị, chia sẻ, lịch sử phiên bản, kèm màn đăng nhập trước khi vào ứng dụng (cần kết nối database Neon trên Vercel, xem `docs/HANDOFF.md` mục 9), và Lịch Google kèm bot ghi âm cuộc họp Google Meet tự tạo biên bản (xem `docs/HANDOFF.md` mục 11). Ứng dụng web cài được (PWA), lưu cục bộ trước (local-first) bằng IndexedDB.

Hướng dẫn chạy và báo cáo bàn giao: xem [docs/HANDOFF.md](docs/HANDOFF.md).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # kiểm tra kiểu + build + service worker
npm run preview    # chạy bản build tại http://localhost:4173
npm test           # unit test (vitest)
npm run e2e        # kiểm thử end-to-end (Playwright)
npm run local      # bản build + máy chủ đồng bộ tại máy: http://localhost:4174
```
