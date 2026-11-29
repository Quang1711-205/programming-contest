# CONTEXT: STUDENTS MANAGEMENT MODULE

Mô-đun quản lý học sinh (`src/students/`) chịu trách nhiệm lưu trữ hồ sơ thí sinh, mã số báo danh (SBD), tích hợp quản lý tệp đa phương tiện cá nhân (avatar, ảnh thẻ căn cước cccd), và tự động tạo/tái cấp mã tham gia thi đấu (Join Code) 12 ký tự alphanumeric cho từng cuộc thi.

---

## 1. Nghiệp vụ Quản lý & Xác thực Thí sinh (Student Profiles & Auth)

Học sinh không tự đăng ký tài khoản mà được quản trị viên (Admin) hoặc giáo viên (Teacher) khởi tạo sẵn hoặc nhập hàng loạt từ danh sách.
- **Mã số báo danh (SBD)**: Là trường dữ liệu định danh duy nhất (ví dụ: `SBD001`).
- **Liên kết tệp tin**:
  - Khi tạo hoặc cập nhật học sinh, hệ thống có thể liên kết với các tệp tin hình ảnh đã tải lên thông qua `avatarId` và `cccdId`.
  - Hệ thống kiểm tra tính hợp lệ của File ID trong database (đảm bảo tệp tin tồn tại và chưa bị soft-delete) trước khi tiến hành liên kết.

---

## 2. Mã Dự Thi 12 Ký Tự (12-Char Join Code Mechanics)

Để loại bỏ hoàn toàn các vụ việc brute-force dò mã tham gia thi đấu, hệ thống sử dụng **Join Code 12 ký tự alphanumeric** (A-Z, 0-9).
- **Phạm vi không gian mã**: $36^{12} \approx 4.7 \times 10^{18}$ mã khác nhau, chặn đứng brute-force.
- **Sinh mã duy nhất (Unique Generation Loop)**:
  - Khi tạo mã, `StudentsService` sinh ngẫu nhiên chuỗi 12 ký tự.
  - Thực hiện truy vấn kiểm tra trùng lặp trong bảng `contest_join_codes` (nếu trùng sẽ tự động lặp lại và sinh mã mới).
- **Hạn chót & Thời gian hết hạn (`expiresAt`)**:
  - Mã dự thi được gán thời gian hết hạn chính xác bằng thời gian kết thúc cuộc thi (`contest.endTime`).
  - Sau thời gian này hoặc khi mã đã được sử dụng (`USED`), học sinh không thể dùng mã này để truy cập vào sảnh chờ.

### Tái Cấp Mã Dự Thi (Join Code Regeneration)
Trường hợp học sinh bị lộ mã dự thi hoặc làm mất:
- Giáo viên có thể gọi API `POST /api/admin/contests/:contestId/join-codes/regenerate` truyền `studentId`.
- Hệ thống sẽ tìm mã dự thi `UNUSED` cũ của học sinh đó trong cuộc thi và chuyển trạng thái thành `EXPIRED`.
- Sau đó, hệ thống sinh một mã dự thi 12 ký tự hoàn toàn mới, gán `expiresAt = contest.endTime` và trả về thông tin mã mới cho giáo viên.

---

## 3. Nhập danh sách tự phục hồi (Self-Healing Upsert CSV Imports)

Hệ thống cung cấp tính năng nhập hàng loạt thí sinh thông qua tệp CSV tiện lợi với cơ chế tự phục hồi (Self-Healing Upsert):
- **Định dạng tiêu đề CSV bắt buộc**: `sbd, name, email, school, class` (cột `phone` là tùy chọn).
- **Cơ chế Upsert**:
  - Với mỗi dòng dữ liệu, hệ thống kiểm tra sự tồn tại của học sinh theo `sbd` hoặc `email`.
  - **Nếu đã tồn tại**: Hệ thống tiến hành cập nhật thông tin mới nhất (`name`, `email`, `phone`, `school`, `class`) để đồng bộ dữ liệu (tránh lỗi trùng lặp khi import đè danh sách sửa đổi).
  - **Nếu chưa tồn tại**: Tạo học sinh mới tinh trong cơ sở dữ liệu.
- **Tự động cấp Join Code**:
  - Sau khi học sinh được lưu/cập nhật, hệ thống kiểm tra xem học sinh đã có mã dự thi cho cuộc thi này (`contestId`) chưa.
  - Nếu chưa, sinh mã 12 ký tự alphanumeric và tạo bản ghi `ContestJoinCode` trạng thái `UNUSED`, hết hạn theo `contest.endTime`.
- **Báo cáo kết quả**: Trả về số lượng dòng xử lý thành công, bỏ qua, chi tiết danh sách học sinh kèm Join Code tương ứng, và mảng cảnh báo lỗi cụ thể cho từng dòng bị lỗi cú pháp để giáo viên dễ dàng xử lý.

---

## 4. Cây Thư mục Module

```
src/students/
├── dto/
│   ├── create-student.dto.ts    # Validate dữ liệu tạo học sinh
│   ├── update-student.dto.ts    # Validate dữ liệu cập nhật học sinh
│   └── import-students.dto.ts   # Validate dữ liệu import CSV
├── students.controller.ts       # Đăng ký RESTful CRUD, CSV imports, regeneration APIs
├── students.service.ts          # Nghiệp vụ SBD/Email check, unique join code generation, CSV parsing
├── students.module.ts           # Quản lý dependency injection
└── CONTEXT.md                   # Hướng dẫn chi tiết nghiệp vụ mô-đun (Tệp này)
```
