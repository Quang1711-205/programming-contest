# CONTEXT: AUTHENTICATION & SESSION MANAGEMENT MODULE

Mô-đun Authentication (`src/auth/`) quản lý toàn bộ vòng đời xác thực, bảo mật tài khoản và kiểm soát phiên làm việc cho cả hai nhóm đối tượng:
1. **Quản trị viên & Giáo viên (Admin / Teacher)**: Cơ chế Stateful-like Stateless sử dụng cặp Access Token & Refresh Token kèm **Refresh Token Rotation (RTR)**.
2. **Thí sinh (Student)**: Cơ chế xác thực hai giai đoạn (Join Code -> Lobby Token -> Session Token) tích hợp giám sát chặt chẽ chống Multiple Tab và cơ chế thu hồi phiên tức thì qua Redis Blacklist.

---

## 1. Kiến trúc luồng xác thực (Authentication Workflows)

### A. Admin & Teacher Flow (Cặp Token JWT & Xoay vòng Refresh Token)
Hệ thống sử dụng cơ chế Access/Refresh Token Pair để giảm thiểu rủi ro lộ lọt Access Token nhưng vẫn giữ được trải nghiệm đăng nhập mượt mà:
- **Đăng nhập (`POST /auth/login`)**:
  - Xác thực Email và Password (mã hóa bcrypt 10 rounds).
  - Cấp cặp Token JWT:
    - **Access Token**: TTL ngắn (15 phút), ký bằng `JWT_SECRET`.
    - **Refresh Token**: TTL dài (7 ngày), ký bằng `JWT_REFRESH_SECRET`.
  - Sinh một UUID duy nhất làm JWT ID (`jti`) cho mỗi token để quản lý.
  - Lưu trữ Refresh Token `jti` đang hoạt động vào Redis cache dưới dạng:
    `active_refresh_token:<userId>:<refreshJti> = 1` với TTL 7 ngày (604800 giây).

- **Làm mới Token (`POST /auth/refresh`)**:
  - Xác nhận chữ ký của Refresh Token cũ.
  - Kiểm tra xem `jti` của Refresh Token này có tồn tại trong Redis cache (`active_refresh_token:<userId>:<jti>`) hay không.
  - **Nếu tồn tại (Hợp lệ)**:
    - Thu hồi (xóa) Refresh Token `jti` cũ khỏi Redis.
    - Sinh và cấp cặp Access/Refresh Token hoàn toàn mới.
    - Lưu `jti` mới của Refresh Token vào Redis.
  - **Nếu không tồn tại (Phát hiện Replay Attack / Đã sử dụng)**:
    - Đây là dấu hiệu của việc token bị đánh cắp hoặc tái sử dụng.
    - **Hành động bảo mật cực đoan**: Thu hồi lập tức toàn bộ phiên làm việc đang hoạt động của người dùng này bằng cách xóa tất cả các khóa khớp với pattern `active_refresh_token:<userId>:*` trong Redis.
    - Yêu cầu người dùng đăng nhập lại từ đầu.

### B. Student Flow (Xác thực 2 bước dành cho Arena)
Thí sinh không đăng nhập bằng mật khẩu truyền thống mà trải qua quy trình xác thực nghiêm ngặt để đảm bảo tính chính danh và chống gian lận:
1. **Giai đoạn 1: Nhập Mã tham gia (`POST /api/arena/join`)**:
   - Sử dụng **Join Code 12 ký tự alphanumeric** (ví dụ: `ABCD1234EF56`).
   - Kiểm tra mã chưa sử dụng (`UNUSED`), chưa hết hạn (`expiresAt`).
   - Sau khi mã được chấp nhận, hệ thống cấp một **Lobby Token** lưu ở `sessionStorage` (chỉ có giá trị trong 1 giờ, ký bằng `LOBBY_JWT_SECRET`).
   - Lobby Token cho phép học sinh truy cập vào phòng chờ (Lobby UI) nhưng chưa thể bắt đầu thi hoặc xem đề bài.
2. **Giai đoạn 2: Bắt đầu làm bài (`POST /api/arena/start`)**:
   - Khi kỳ thi chuyển sang trạng thái `ACTIVE`, học sinh nhấn nút bắt đầu để khởi tạo phiên thi.
   - Client gửi Lobby Token lên server. Server xác thực và tiến hành tạo mới (hoặc khôi phục) `ContestSession` trong cơ sở dữ liệu MySQL.
   - Ghi nhận `jti` (UUID duy nhất) cùng IP và User-Agent của học sinh vào DB nhằm phát hiện và ngăn chặn Multiple Tab.
   - Cấp một **Session Token** lưu ở `localStorage` (Ký bằng `JWT_SECRET`).
   - **Dynamic TTL**: Session Token có thời gian sống động, được tính toán chính xác bằng công thức:
     `TTL = (Thời gian kết thúc Contest - Thời điểm hiện tại) + 2 giờ buffer`
     *Buffer 2 giờ giúp đảm bảo học sinh không bị out đột ngột nếu giáo viên thực hiện gia hạn thời gian làm bài giữa chừng.*

---

## 2. Bảo mật & Chống gian lận (Security Controls)

### A. Redis Revocation JTI Blacklist (Thu hồi phiên thi đấu)
Khi học sinh hoàn thành bài thi (`SessionStatus === 'COMPLETED'`), bị đình chỉ thi bởi giáo viên, hoặc bị hệ thống phát hiện vi phạm nghiêm trọng (Anti-Cheat):
- Server sẽ thực hiện **Revoke Session Token**:
  - Ghi nhận khóa `revoked_jti:<jti> = "1"` vào Redis.
  - Cấu hình **TTL rõ ràng là 6 giờ** (đảm bảo đủ lớn hơn thời gian làm bài còn lại của kỳ thi để token cũ không thể tái sử dụng trước khi hết hạn tự nhiên).
- Trên mỗi request đi qua `JwtAuthGuard`, server sẽ kiểm tra xem `payload.jti` của JWT có nằm trong danh sách blacklist này không. Nếu có, ngay lập tức từ chối và trả về lỗi `401 Unauthorized`.

### B. Multiple Tab & Browser Guard
- Khi khởi tạo phiên hoặc nộp bài, hệ thống so khớp `ipAddress` và `userAgent` trong phiên thi đấu lưu ở cơ sở dữ liệu.
- Bất kỳ hành động mở tab mới nào sử dụng chung một `session_token` sẽ bị phát hiện do có sự thay đổi hoặc trùng lặp yêu cầu kết nối WebSocket / HTTP API, đồng thời ghi log gian lận `MULTIPLE_TAB` gửi về cho Giáo viên trong thời gian thực.

---

## 3. Cấu trúc Mô-đun & Injection

### Dependencies
- **`PrismaModule` (`PrismaService`)**: Truy xuất thông tin người dùng và phiên thi đấu.
- **`RedisModule` (`RedisService`)**: Thao tác lưu trữ active refresh token và danh sách token bị thu hồi (Blacklist).
- **`JwtModule`**: Cung cấp `JwtService` để ký và xác thực token JWT.
- **`ConfigModule`**: Đọc các cấu hình biến môi trường (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `LOBBY_JWT_SECRET`).

### Folder Structure
```
src/auth/
├── decorators/
│   ├── get-user.decorator.ts       # @GetUser() trích xuất thông tin user từ request.user
│   └── roles.decorator.ts          # @Roles(...) chỉ định quyền truy cập (ADMIN, TEACHER, STUDENT)
├── dto/
│   ├── login.dto.ts                # DTO cho POST /auth/login
│   └── refresh.dto.ts              # DTO cho POST /auth/refresh
├── guards/
│   ├── jwt-auth.guard.ts           # Guard xác thực JWT & kiểm tra JTI Blacklist trên Redis
│   └── roles.guard.ts              # Guard phân quyền người dùng
├── interfaces/
│   └── jwt-payload.interface.ts    # Interface cấu trúc Payload JWT
├── auth.controller.ts              # Endpoints: Login, Refresh Token
├── auth.service.ts                 # Nghiệp vụ: Hash, Compare, Token Generation, Rotation, Student Tokens
├── auth.module.ts                  # Aggregation module
└── CONTEXT.md                      # Hướng dẫn và giải thích nghiệp vụ (Tệp này)
```

---

## 4. Các lỗi thường gặp & Cách xử lý (Troubleshooting)

1. **Lỗi `UnauthorizedException` khi làm mới token (Refresh Token)**:
   - *Nguyên nhân*: Refresh Token đã hết hạn, chữ ký không hợp lệ, hoặc JTI không khớp trong Redis (đã bị xoay vòng hoặc bị trigger cơ chế bảo vệ Replay Attack do nộp trùng).
   - *Xử lý*: Điều hướng Client xóa mọi lưu trữ token cục bộ và chuyển hướng người dùng về màn hình đăng nhập.
2. **Học sinh nộp bài bị lỗi 401 mặc dù còn trong thời gian thi**:
   - *Nguyên nhân*: Có thể JTI của học sinh đã bị ghi vào danh sách blacklist (`revoked_jti:<jti>`) do phiên làm bài trước đó đã bị đánh dấu là `COMPLETED`.
   - *Xử lý*: Giáo viên cần mở lại phiên thi cho học sinh hoặc cấp mã mới nếu cần.
