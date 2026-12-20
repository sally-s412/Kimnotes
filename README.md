# KimNotes

Sổ tay số cá nhân cho MacBook, iPad và iPhone: viết tay, ghi chú, PDF, bảng trắng. Ứng dụng web cài được (PWA), lưu cục bộ trước (local-first) bằng IndexedDB.

Hướng dẫn chạy và báo cáo bàn giao: xem [docs/HANDOFF.md](docs/HANDOFF.md).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # kiểm tra kiểu + build + service worker
npm run preview    # chạy bản build tại http://localhost:4173
npm test           # unit test (vitest)
npm run e2e        # kiểm thử end-to-end (Playwright)
```
