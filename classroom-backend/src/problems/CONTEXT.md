# ProblemsModule - Hướng dẫn chi tiết nghiệp vụ và kiến trúc

Module này quản lý toàn bộ nghiệp vụ liên quan đến **Bài toán (Problems)** và **Bộ testcase chấm điểm (Test Cases)** thuộc khuôn khổ các cuộc thi (Contests) trên nền tảng Arena.

## 1. Vai trò & Nghiệp vụ chính
- **Ngân hàng bài tập trong cuộc thi (Problem Banking)**:
  - Cho phép Giáo viên/Quản trị viên thêm mới, cập nhật, truy vấn và xóa bài tập của một cuộc thi.
  - Mỗi bài toán bao gồm thông tin: Tiêu đề (`title`), Mô tả (`description`), Giới hạn thời gian chạy (`timeLimitMs`), Giới hạn bộ nhớ (`memoryLimitMb`), và Chỉ số sắp xếp (`orderIndex`).
  - Hệ thống kiểm soát ràng buộc nghiêm ngặt: không cho phép chỉnh sửa hoặc thêm bài toán vào các cuộc thi đã kết thúc (`COMPLETED`).
- **Sắp xếp lại thứ tự bài toán (Problem Reordering)**:
  - Cho phép giáo viên thay đổi thứ tự các bài toán trong cuộc thi một cách linh hoạt.
  - API nhận vào một danh sách các ID bài toán theo thứ tự mong muốn (`order`).
  - Hệ thống thực hiện kiểm tra tính toàn vẹn (tất cả ID bài toán phải tồn tại và thuộc duy nhất cuộc thi đó) và thực hiện cập nhật hàng loạt chỉ số `orderIndex` thông qua cơ chế Transaction của Prisma để đảm bảo tính nhất quán dữ liệu tuyệt đối.
- **Quản lý bộ dữ liệu kiểm thử (Test Cases Management)**:
  - Cho phép thực hiện đầy đủ các thao tác CRUD đối với các testcase thuộc bài toán.
  - Phân loại rõ ràng giữa các testcase mẫu (`isSample`) để hiển thị trực tiếp cho thí sinh, và các testcase ẩn (`isHidden`) phục vụ cho quá trình chấm điểm chính thức tại Judge Worker.
  - Cơ chế Cascade Delete: Khi một bài toán bị xóa, toàn bộ các testcase liên quan trong database sẽ tự động bị xóa theo ở tầng DB để tránh dư thừa rác dữ liệu.

## 2. Bảo mật & Phân quyền
Toàn bộ endpoints trong `ProblemsController` được bảo vệ chặt chẽ:
- Sử dụng `@UseGuards(JwtAuthGuard, RolesGuard)`.
- Chỉ cho phép Giáo viên và Quản trị viên truy cập bằng `@Roles('TEACHER', 'ADMIN')`.

## 3. Cấu hình Endpoints (`/api/teacher/problems`)

### Quản lý Bài toán (Problems)
- `POST /` - Thêm bài toán mới vào cuộc thi.
- `GET /?contestId=<uuid>` - Liệt kê tất cả các bài toán trong cuộc thi cụ thể (sắp xếp tăng dần theo `orderIndex`).
- `GET /:id` - Xem chi tiết bài toán bao gồm cả danh sách các testcase đi kèm.
- `PATCH /:id` - Cập nhật thông tin chi tiết bài toán (tiêu đề, mô tả, giới hạn, v.v.).
- `DELETE /:id` - Xóa bài toán (bao gồm xóa cascade các testcase liên quan).
- `PATCH /contests/:contestId/reorder` - Thay đổi thứ tự (`orderIndex`) hàng loạt bài toán trong một cuộc thi bằng Transaction.

### Quản lý Bộ Testcase (Test Cases)
- `POST /:problemId/test-cases` - Thêm testcase mới cho bài toán.
- `GET /:problemId/test-cases` - Lấy danh sách tất cả testcase của một bài toán.
- `PATCH /test-cases/:id` - Cập nhật thông tin chi tiết của một testcase (dữ liệu vào, kết quả mong đợi, trạng thái ẩn/mẫu).
- `DELETE /test-cases/:id` - Xóa một testcase cụ thể.

## 4. Ràng buộc toàn vẹn & Luồng xử lý đặc biệt
- **Prisma Transactions**: Việc cập nhật thứ tự bài thi (`orderIndex`) sử dụng Prisma `$transaction` lặp qua mảng ID để cập nhật tuần tự. Nếu bất kỳ cập nhật nào thất bại hoặc có ID không khớp, toàn bộ tiến trình sẽ Rollback để tránh tình trạng trùng lặp hoặc sai lệch thứ tự.
- **Ràng buộc cuộc thi**: Không thể thêm hoặc di chuyển bài toán sang một cuộc thi đã kết thúc (`COMPLETED`).
