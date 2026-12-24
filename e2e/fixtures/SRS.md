---
title: Đặc tả yêu cầu — Ứng dụng đặt lịch họp
version: 1.3
owners: [Lan, Minh]
---

# Đặc tả yêu cầu phần mềm (SRS)

Tài liệu mô tả **phạm vi**, _yêu cầu chức năng_ và ~~các giả định cũ~~ cho bản phát hành tháng Sáu. Xem [mục Yêu cầu chức năng](#yêu-cầu-chức-năng) hoặc trang dự án https://example.com/du-an/dat-lich-hop/phien-ban-rat-dai-de-kiem-tra-xuong-dong.

## Mục tiêu

- Đặt lịch họp trong **dưới 30 giây**
- Đồng bộ với lịch cá nhân
  - Google Calendar
  - Outlook
- Hỗ trợ tiếng Việt và 한국어

## Yêu cầu chức năng

| Mã | Yêu cầu | Ưu tiên | Trạng thái | Ghi chú dài để kiểm tra bảng rộng cuộn trong khối thay vì tràn trang |
| --- | --- | :---: | --- | --- |
| FR-01 | Người dùng tạo cuộc họp với tiêu đề, thời gian, người tham dự | P0 | Đã duyệt | Bao gồm kiểm tra trùng lịch của tất cả người tham dự trước khi gửi lời mời |
| FR-02 | Gửi lời mời qua email và thông báo đẩy | P0 | Đang làm | Thông báo đẩy cần quyền trên iOS |
| FR-03 | Đề xuất khung giờ trống | P1 | Mới | — |

## Việc cần làm trước demo thứ Sáu

- [x] Chốt luồng tạo cuộc họp
- [ ] Viết test cho FR-02
- [ ] Gửi bản vẽ cho Lan

## Mẫu API

```ts
export async function createMeeting(input: { title: string; start: Date; attendees: string[] }) {
  const res = await fetch('/api/meetings', { method: 'POST', body: JSON.stringify(input), headers: { 'content-type': 'application/json' } });
  if (!res.ok) throw new Error(`Không tạo được cuộc họp: ${res.status}`);
  return res.json();
}
```

```mermaid
graph TD; A[Người dùng] --> B{Có trùng lịch?}; B -->|Có| C[Đề xuất giờ khác]; B -->|Không| D[Gửi lời mời]
```

> **Lưu ý:** Mọi thời gian lưu theo UTC, hiển thị theo giờ máy.

![Sơ đồ kiến trúc](images/kien-truc.png)

![Ảnh minh họa trên mạng](https://example.com/minh-hoa.png)

<div onclick="alert(1)">HTML nhúng <script>alert('x')</script> không được chạy</div>

Công thức: $E = mc^2$

### Phụ lục

Nội dung phụ lục 🙂 kèm `inline code` và [liên kết nguy hiểm](javascript:alert(1)).
