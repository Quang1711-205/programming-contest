# CONTEXT: FILES MANAGEMENT MODULE

Mô-đun quản lý tệp tin (`src/files/`) chịu trách nhiệm lưu trữ các tệp đa phương tiện của hệ thống (ảnh chân dung thí sinh, ảnh thẻ căn cước công dân CCCD) lên hệ thống lưu trữ đối tượng tương thích S3 (như MinIO hoặc AWS S3), đồng thời lưu trữ siêu dữ liệu (metadata) tương ứng trong cơ sở dữ liệu MySQL thông qua Prisma ORM.

---

## 1. Kiến trúc lưu trữ (Storage Architecture)

Hệ thống sử dụng mô hình **Hybrid Storage**:
- **Tập tin thực tế (Actual Binary Data)**: Được lưu giữ trên S3/MinIO bucket.
- **Siêu dữ liệu (Metadata)**: Được lưu trong bảng `files` của MySQL.

### Tự động khởi tạo hạ tầng (Self-Healing Storage Bucket)
Trong phương thức `onModuleInit` của `FilesService`, hệ thống tự động kiểm tra xem bucket cấu hình (`S3_BUCKET_NAME`) đã tồn tại trên MinIO/S3 hay chưa:
- Nếu chưa tồn tại (ví dụ: khi hệ thống vừa dựng mới tinh bằng Docker Compose), `FilesService` sẽ tự động tạo bucket này thông qua `CreateBucketCommand`.
- Điều này đảm bảo tính "Plug-and-Play", tránh các lỗi sập hệ thống (runtime crashes) khi chạy lần đầu.

---

## 2. Cấu hình biến môi trường (Environment Variables)

Các tham số kết nối đến MinIO / S3 được quản lý thông qua `ConfigService`:
- `S3_ENDPOINT`: Địa chỉ IP/host của S3 service (ví dụ: `localhost` hoặc `minio`).
- `S3_PORT`: Cổng kết nối (mặc định: `9000`).
- `S3_ACCESS_KEY`: Access Key ID của tài khoản S3 (mặc định: `minio_access_root_user`).
- `S3_SECRET_KEY`: Secret Access Key của tài khoản S3 (mặc định: `minio_access_root_password`).
- `S3_BUCKET_NAME`: Tên bucket chứa các tệp tin (mặc định: `arena-uploads`).
- `S3_USE_SSL`: Cấu hình dùng SSL (`true`/`false`).

*Lưu ý khi chạy trên Windows (Local Development)*: Khi chạy ngoài Docker, `S3_ENDPOINT` nên cấu hình là `localhost`. Khi ứng dụng NestJS được đóng gói container Docker, endpoint sẽ chuyển sang tên service `minio` được đồng bộ qua Docker Network.

---

## 3. Quy trình tải lên & Tải xuống (Upload & Download Flow)

### A. Quy trình tải lên (Upload Flow)
1. Client gửi một yêu cầu `multipart/form-data` chứa file qua endpoint `POST /api/files/upload`. Yêu cầu này được bảo vệ bởi `JwtAuthGuard`.
2. Hệ thống kiểm tra điều kiện ràng buộc bảo mật:
   - **Kích thước tối đa**: Giới hạn cứng **5MB**.
   - **Định dạng được chấp nhận**: Chỉ chấp nhận ảnh định dạng `image/jpeg`, `image/jpg`, hoặc `image/png`.
3. Hệ thống tạo khóa lưu trữ duy nhất (`storageKey`):
   - Công thức: `UUIDv4 + "_" + Tên tệp tin gốc đã làm sạch` (chỉ giữ ký tự an toàn alphanumeric và dấu chấm/gạch ngang).
4. Đẩy tệp tin lên S3 bằng `PutObjectCommand`.
5. Tạo bản ghi mới trong bảng `files` lưu trữ thông tin sở hữu:
   - Nếu uploader là Admin/Teacher: Ghi nhận `uploadedByUserId = user.id`.
   - Nếu uploader là Student: Ghi nhận `uploadedByStudentId = student.id`.
6. Trả về metadata cho Client dưới dạng JSON.

### B. Quy trình tải xuống và Stream (Download / View Flow)
Để không lộ cấu hình/tài khoản kết nối S3 trực tiếp ra Frontend và đảm bảo cơ chế phân quyền, tệp tin được phân phối thông qua API Gate của NestJS:
- Endpoint: `GET /api/files/download/:storageKey`.
- Hành động:
  1. Kiểm tra trong DB xem tệp tin có tồn tại và **chưa bị soft delete** (`deletedAt === null`).
  2. Truy vấn tệp từ S3 bằng `GetObjectCommand`.
  3. Lấy luồng dữ liệu đọc (`Readable Stream`) từ S3 response, đặt đúng các HTTP Headers (`Content-Type`, `Content-Length`, `Content-Disposition`) để trình duyệt hiển thị/tải trực tiếp và tiến hành pipe luồng dữ liệu về phía Client.

---

## 4. Quản lý dọn dẹp bộ nhớ (Soft Delete & Hard Cleanup)

- **Soft Delete (`DELETE /api/files/:id`)**:
  - Nhầm hạn chế rủi ro xóa nhầm dữ liệu, khi yêu cầu xóa tệp tin từ Admin/Teacher, hệ thống sẽ thực hiện soft delete bằng cách đặt mốc thời gian `deletedAt = NOW()`. Tệp tin này sẽ lập tức không thể xem hoặc tải xuống được nữa qua cổng công khai.
- **Hard Cleanup (`POST /api/files/cleanup`)**:
  - Dành riêng cho Admin nhằm giải phóng dung lượng đĩa cứng định kỳ.
  - Tìm tất cả bản ghi có `deletedAt !== null`.
  - Thực hiện xóa vĩnh viễn tệp vật lý trên S3 (`DeleteObjectCommand`) và xóa bản ghi tương ứng khỏi cơ sở dữ liệu MySQL.

---

## 5. Cây Thư mục Module

```
src/files/
├── files.controller.ts     # Khai báo các endpoints upload, download, delete, cleanup
├── files.service.ts        # Nghiệp vụ S3 Client, stream, upload, delete
├── files.module.ts         # Quản lý dependency injection
└── CONTEXT.md              # Tài liệu hướng dẫn mô-đun (Tệp này)
```
