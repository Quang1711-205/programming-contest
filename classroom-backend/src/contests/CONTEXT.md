# ContestsModule - Hướng dẫn chi tiết nghiệp vụ và kiến trúc

Module này quản lý vòng đời và toàn bộ nghiệp vụ liên quan đến **Cuộc thi lập trình (Contests)** của nền tảng Arena.

## 1. Vai trò & Nghiệp vụ chính
- **Tạo và Cập nhật cuộc thi**: Cho phép Giáo viên/Quản trị viên khởi tạo cuộc thi với cấu hình ngày giờ bắt đầu (`startTime`), ngày giờ kết thúc (`endTime`) và Chế độ tính điểm (`scoringMode` là ICPC hoặc IOI). Hệ thống kiểm soát nghiêm ngặt ràng buộc logic: `startTime < endTime`.
- **Kích hoạt / Kết thúc cuộc thi**:
  - `activate`: Kích hoạt trạng thái cuộc thi sang `ACTIVE`.
  - `end`: Giáo viên chủ động kết thúc cuộc thi sớm, chuyển trạng thái sang `COMPLETED` và cập nhật `endTime = now()`.
- **Gia hạn thời gian (Extend)**: Cho phép gia hạn cuộc thi bằng cách cộng thêm `extendMinutes` (tối đa 180 phút/lần). Khi gia hạn, hệ thống cập nhật DB và ghi đè cache Redis `contest:metadata:${id}`.
- **Xóa cuộc thi**: Để tránh mất mát dữ liệu của thí sinh và đảm bảo tính toàn vẹn hệ thống, **chỉ các cuộc thi ở trạng thái PENDING mới được phép xóa**.

## 2. Bảo mật & Phân quyền
Toàn bộ endpoints trong `ContestsController` được bảo vệ nghiêm ngặt:
- Sử dụng `@UseGuards(JwtAuthGuard, RolesGuard)`.
- Phân quyền cho vai trò của Giáo viên và Quản trị viên bằng `@Roles('TEACHER', 'ADMIN')`.
- Sử dụng Custom Decorator `@GetUser()` để trích xuất `JwtPayload` nhằm xác định người tạo (`createdBy`).

## 3. Cấu hình Endpoints (`/api/teacher/contests`)
- `POST /` - Tạo mới cuộc thi.
- `GET /` - Liệt kê cuộc thi hỗ trợ phân trang (`page`, `limit`), tìm kiếm (`search`), lọc theo trạng thái (`status`) và chế độ chấm điểm (`scoringMode`).
- `GET /:id` - Xem thông tin chi tiết cuộc thi kèm danh sách bài tập đã được sắp xếp theo thứ tự `orderIndex`.
- `PATCH /:id` - Cập nhật thông tin cuộc thi.
- `DELETE /:id` - Xóa cuộc thi (chỉ khi `status === 'PENDING'`).
- `POST /:id/activate` - Chuyển trạng thái cuộc thi sang `ACTIVE`.
- `POST /:id/end` - Kết thúc cuộc thi sớm.
- `PATCH /:id/extend` - Gia hạn thời gian thi.

## 4. Tối ưu hóa hiệu năng & Caching
Mỗi hành động thay đổi siêu dữ liệu (metadata) của cuộc thi (Cập nhật, Gia hạn, Kích hoạt, Kết thúc) đều tự động:
- Cập nhật bản ghi trong MySQL.
- Đồng bộ và ghi đè cache Redis tại key: `contest:metadata:${id}` với thời gian sống (TTL) là **24 giờ (86400s)**. Điều này giúp các endpoints của thí sinh (Student Arena) khi truy vấn thông tin cuộc thi/hạn chót làm bài không gây tải cho MySQL Database dưới lượng truy cập cực lớn.
