# ArenaModule (Join + Start) - Hướng dẫn chi tiết nghiệp vụ và kiến trúc

Module này quản lý cổng vào chính dành cho thí sinh tham gia cuộc thi đấu (Arena), bao gồm hai giai đoạn cốt lõi: **Xác thực mã dự thi để vào sảnh chờ (Join Lobby)** và **Bắt đầu làm bài thi chính thức (Start Contest Session)**.

---

## 1. Quy trình Nghiệp vụ chính

### Bước 1: Tham gia Sảnh Chờ (`POST /api/arena/join`)
- **Vai trò**: Cho phép thí sinh nhập mã dự thi gồm **12 ký tự độc bản** (ví dụ: `H1J8K3F9L5B2`) để vào sảnh chờ.
- **Ràng buộc an toàn**:
  - Mã dự thi bắt buộc phải có trạng thái `UNUSED`.
  - Mã dự thi phải nằm trong khoảng thời gian có hiệu lực (`expiresAt > NOW()`).
  - Kỳ thi (Contest) liên quan phải chưa kết thúc (`status !== 'COMPLETED'`).
- **Phòng chống Brute-force (Lockout IP)**:
  - Hệ thống sử dụng Redis để đếm số lần nhập sai của từng IP (`failed_join_attempts:${ipAddress}`).
  - Nếu nhập sai liên tục **quá 5 lần trong vòng 15 phút**, IP đó lập tức bị chặn (Lockout) trong **1 giờ** thông qua Redis key `lockout_join:${ipAddress}`. Tất cả yêu cầu tiếp theo từ IP này sẽ lập tức nhận lỗi `429 Too Many Requests`.
- **Lobby Token**:
  - Khi mã hợp lệ, hệ thống sinh mã sảnh chờ **Lobby Token** (JWT signed với `LOBBY_JWT_SECRET`) có thời hạn sống **1 giờ** và trả về thông tin thí sinh/cuộc thi.

### Bước 2: Khởi động Phiên Làm Bài (`POST /api/arena/start`)
- **Vai trò**: Thí sinh nhấn nút "Bắt đầu làm bài" khi cuộc thi chuyển sang trạng thái `ACTIVE`. Yêu cầu gửi kèm `Lobby Token` ở Header.
- **Xử lý Biên (Edge Cases) & Chống gian lận Đa Tab (Multiple Tabs)**:
  - Hệ thống kiểm tra phiên `ContestSession` đã tồn tại cho cặp `(studentId, contestId)`:
    - **Trường hợp Tải lại trang (Valid Reload)**: Nếu phiên đã tồn tại với trạng thái `STARTED`, đồng thời địa chỉ IP và trình duyệt (`userAgent`) trùng khớp tuyệt đối, hệ thống sẽ **ký cấp lại một session_token mới** sử dụng lại cùng `jti` để thí sinh phục hồi bài làm và tiếp tục thi đấu mà không bị gián đoạn.
    - **Trường hợp Đa Tab/Thiết bị khác (Multiple Tabs Violation)**: Nếu phát hiện sự thay đổi về IP hoặc User Agent trên phiên đang chạy, hệ thống chặn ngay lập tức với lỗi `403 Forbidden` và ghi nhận một nhật ký cảnh báo `MULTIPLE_TAB` gửi về phòng giám thị.
- **Tạo phiên mới**:
  - Nếu tham gia lần đầu, hệ thống thực hiện trong một Transaction nguyên tử:
    - Đánh dấu mã dự thi `ContestJoinCode` sang `USED`.
    - Tạo bản ghi `ContestSession` với trạng thái `STARTED`, lưu thông số IP, User Agent và một mã phiên `jti` duy nhất (UUID).
    - Ghi nhận nhật ký hoạt động `START`.
- **Dynamic TTL (Hạn sống động cho Token)**:
  - Thay vì gán một thời gian cố định dễ gây đứt gãy nếu giáo viên gia hạn thêm thời gian thi, `session_token` được gán TTL động tính toán từ thời điểm hiện tại đến lúc cuộc thi kết thúc cộng thêm **2 giờ buffer** an toàn:
    `const ttlSeconds = Math.max(7200, Math.floor((contest.endTime.getTime() - Date.now()) / 1000) + 7200);`

---

## 2. Bảo mật & Phân quyền
- **LobbyAuthGuard**: Bảo vệ endpoint `POST /api/arena/start` bằng cách giải mã và validate `Lobby Token` qua khóa `LOBBY_JWT_SECRET`.
- **IP Detection**: Controller triển khai cơ chế phát hiện IP đáng tin cậy hỗ trợ qua các proxy (`x-forwarded-for`) hoặc socket trực tiếp để đảm bảo tính chính xác của cơ chế khóa IP.

---

## 3. Bản đồ Dữ liệu & Bảng liên quan
- **`contest_join_codes`**: Đọc mã dự thi và cập nhật trạng thái `USED`.
- **`contest_sessions`**: Tạo và theo dõi thông tin IP, User Agent, JWT ID (`jti`) của thí sinh.
- **`contest_activity_logs`**: Lưu vết hành động `START` và các vi phạm `MULTIPLE_TAB`.
