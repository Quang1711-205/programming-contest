# CodeAdapt 

> **Nền tảng thi đấu và luyện tập lập trình tích hợp bộ chấm code tự động đa ngôn ngữ trong Docker Sandbox và bảng xếp hạng ICPC/IOI thời gian thực.**  

[![Live Demo](https://img.shields.io/badge/Live_Demo-codapt.online-FF6B00?style=for-the-badge&logo=googlechrome&logoColor=white)](https://codapt.online)
[![NestJS](https://img.shields.io/badge/NestJS_11-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker_Sandbox-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![Redis](https://img.shields.io/badge/BullMQ_%2F_Redis_7-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)

- **Sản phẩm triển khai thực tế:** [https://codapt.online](https://codapt.online)
- **Vai trò:** Dự án cá nhân — Tìm tòi, học hỏi thiết kế kiến trúc và phát triển toàn bộ Backend, Judge Engine, Frontend cùng hạ tầng triển khai CI/CD trên VPS.

---

## 1. Số liệu vận hành & Tính năng trọng tâm

| Hạng mục | Số liệu & Điều kiện thực tế |
| :--- | :--- |
| **Kho bài tập & dữ liệu chấm** | **605** bài tập thuật toán & chuyên đề, **1.353** bộ test cases chuẩn hóa |
| **Lượt nộp bài thực tế** | **2.000+** lượt nộp bài (submissions) đã được chấm và lưu trữ trên hệ thống |
| **Thời gian chấm trung bình** | **`~1 – 2 giây / bài`** *(đo trên bài C++ 10–20 test cases, VPS Ubuntu 2 vCPU / 4GB RAM)* |
| **Ngôn ngữ hỗ trợ** | **C, C++, Java, Python, JavaScript** (Docker Sandbox) + **SQL** & **Web Frontend** |

### Tính năng chính
- **Chấm bài bất đồng bộ qua hàng đợi:** Đưa bài nộp vào hàng đợi **BullMQ/Redis**; Worker thực thi từng test case trong container Docker cô lập giúp API nhận bài phản hồi nhanh (`< 30ms`) mà không nghẽn luồng xử lý chính của máy chủ.
- **Tổ chức thi đấu chuẩn ICPC & Olympic (IOI/Subtasks):** Tự động tính điểm theo từng Subtask (IOI) hoặc thời gian giải + phạt 20 phút/lần sai (ICPC), cập nhật bảng xếp hạng tức thì qua **WebSocket (`Socket.IO`)**; hỗ trợ cả thi chính thức và **Phòng thi ảo (Virtual Contest)**.
- **Bảo mật phòng thi 2 bước & Giám sát chống gian lận:** Xác thực phiên thi qua `Join Code -> Lobby Token -> Session Token` (ràng buộc thiết bị, tự động hết hạn theo giờ thi) kết hợp ghi nhận hành vi chuyển tab, thoát toàn màn hình, sao chép mã nguồn theo thời gian thực cho giám thị.
- **Quản lý nhóm học tập & Gợi ý sửa lỗi AI *(Thử nghiệm)*:** Thống kê tiến độ rèn luyện theo lớp học, tích hợp thử nghiệm mô hình ước lượng kỹ năng (BKT/LightGBM) và gọi Gemini API để gợi ý hướng sửa lỗi biên dịch/logic sau khi nộp bài.

---

## 2. Kiến trúc hệ thống

```mermaid
flowchart LR
    Client["React 19 Client\n(Monaco Editor / Live UI)"]
    Nginx["Nginx\nReverse Proxy"]
    API["NestJS 11 API\n& WebSocket Gateway"]
    Redis[("Redis 7\nBullMQ Queue & Cache")]
    Worker["Judge Worker\n(SubmissionsProcessor)"]
    Sandbox["Docker Sandbox\n(C / C++ / Java / Python / JS)"]
    MySQL[("MySQL 8.0\n(Prisma ORM)")]

    Client -->|"REST API"| Nginx --> API
    Client <-->|"WebSocket (Realtime)"| API
    API -->|"1. Enqueue Job"| Redis
    API -->|"2. Save Submission"| MySQL
    Redis -->|"3. Process Job"| Worker
    Worker -->|"4. Isolated Exec"| Sandbox
    Worker -->|"5. Atomic Scoreboard"| MySQL
    Worker -->|"6. Emit Result & Rank"| API
```

---

## 3. Quyết định kỹ thuật & Lý do

1. **Xử lý chấm bài bất đồng bộ với BullMQ/Redis:** Biên dịch `g++ -O3` / `javac` và chạy nhiều test cases là tác vụ tốn CPU. Tách hoàn toàn việc chấm bài sang Background Worker giúp API nộp bài không làm nghẽn Event Loop của Node.js khi nhiều thí sinh nộp bài cùng thời điểm, đồng thời thiết kế sẵn sàng để mở rộng bằng cách thêm worker.
2. **Tái sử dụng Container (`docker exec`) theo từng bài nộp:** Chỉ khởi tạo container một lần cho mỗi bài nộp thay vì mỗi test case (tiết kiệm khoảng `300–500ms` khởi động Docker trên mỗi test case). Worker biên dịch mã nguồn 1 lần và chạy tuần tự các test cases qua `docker exec`, kết hợp dừng sớm (**Early Termination**) ngay khi gặp `TLE` hoặc `MLE`.
3. **Cô lập tài nguyên Sandbox bằng Docker Cgroups:** Mỗi container chấm bài bị giới hạn chặt về CPU (`1.0 vCPU`), RAM (`256MB`, tắt hoàn toàn Swap), số tiến trình (`pids-limit=64` chống fork bomb), tắt mạng (`--network=none`), cắt luồng `stdout` khi vượt `64KB` để chống tràn bộ nhớ đệm và áp dụng timeout `1s/test case`.
4. **Tách riêng Session Token cho phòng thi (Dynamic-TTL JWT):** Tách biệt token đăng nhập tài khoản (`access_token`) với token làm bài trong phòng thi (`session_token`). Token phòng thi có thời hạn động theo thời gian kết thúc kỳ thi, gắn với phiên thiết bị để ngăn đăng nhập đa tab và cho phép giám thị thu hồi quyền nộp bài tức thì qua Redis.
5. **Cập nhật bảng xếp hạng bằng Atomic SQL & Distributed Lock:** Sử dụng truy vấn SQL nguyên tử (`INSERT ... ON DUPLICATE KEY UPDATE`) để tính điểm cao nhất và cộng thời gian phạt trực tiếp tại MySQL Engine khi nhiều bài nộp hoàn tất gần nhau, kết hợp khóa phân tán trên Redis trước khi phát sóng bảng xếp hạng qua WebSocket.

---

## 4. Công nghệ sử dụng

| Phân tầng | Công nghệ |
| :--- | :--- |
| **Backend** | NestJS 11, TypeScript 5.7, Prisma ORM, Socket.IO, JWT, Swagger |
| **Queue & Cache** | Redis 7, BullMQ |
| **Judge Sandbox** | Docker Engine Isolation (`GCC/G++`, `OpenJDK 17`, `Python 3.11`, `Node.js 20`), `sql.js` |
| **Database & Storage** | MySQL 8.0, MinIO (S3-compatible Object Storage) |
| **Frontend** | React 19, Vite 6, TypeScript, Tailwind CSS, Zustand, Monaco Editor |
| **DevOps & CI/CD** | Docker Compose, Nginx, GitHub Actions, GitHub Container Registry (GHCR) |

---

## 5. Tài liệu API & Kiểm thử

### Tài liệu OpenAPI 3.0 (Swagger)
Giao diện Swagger UI được bật mặc định ở môi trường local development (và tự động tắt trên production để bảo mật):
- **Local Swagger UI:** `http://localhost:3008/api/docs`
- **Local OpenAPI JSON:** `http://localhost:3008/api/docs-json`

**Các phân hệ API chính gồm:**
- **`/api/auth/*`**: Đăng nhập, đăng ký xác thực OTP, Google OAuth2 và xoay vòng Refresh Token (Refresh Token Rotation).
- **`/api/arena/*`**: Xác thực mã vào phòng chờ (`join`), khởi tạo phiên thi (`start`), biên dịch thử (`compile`), nộp bài bất đồng bộ vào hàng đợi (`submit`) và lấy bảng xếp hạng realtime (`scoreboard`).
- **`/api/contests/*`**: Quản lý vòng đời kỳ thi ICPC / Olympic (IOI), cấp mã dự thi (Join Codes) và giám sát chống gian lận thời gian thực.
- **`/api/problems/*`**: Quản lý kho đề bài (Algorithm, SQL, Web Frontend), cấu hình giới hạn CPU/RAM và bộ test cases / subtasks.
- **`/api/groups/*` & `/api/subjects/*`**: Quản lý tổ chức/nhóm học tập, học phần chuyên đề, lịch sử bài nộp và thống kê tiến độ rèn luyện.

### Kiểm thử (Unit Tests)
Chạy bộ kiểm thử đơn vị với **Jest** (**8 test suites / 64 unit tests**):

```bash
cd classroom-backend
npm test
```

**Phạm vi kiểm thử hiện tại:**
- **Xác thực & Bảo mật tài khoản (`AuthService`):** Kiểm thử băm và đối chiếu mật khẩu (`bcrypt`), chặn đăng nhập tài khoản nằm trong `Blacklist`, phát hiện **Refresh Token Replay Attack** (thu hồi toàn bộ phiên khi refresh token cũ bị tái sử dụng), và cấp token phòng thi 2 giai đoạn (`Lobby JWT` & `Dynamic-TTL Session JWT`).
- **Phòng thi, Hàng đợi nộp bài & Chống gian lận (`ArenaService`):** Kiểm thử chống brute-force mã phòng thi (khóa IP trên Redis sau 5 lần nhập sai), chặn vào phòng khi kỳ thi đã kết thúc (`COMPLETED`), phát hiện đăng nhập đa thiết bị/đa tab khi lệch `IP / User-Agent` (`MULTIPLE_TAB`), kiểm soát **Cooldown 10 giây** giữa các lần nộp bài và đẩy job chấm bài vào hàng đợi **BullMQ**.
- **Bộ chấm bài & Bảng xếp hạng (`JudgeService` & `Scoreboard`):** Kiểm thử chuẩn hóa kết quả đầu ra (`compareOutputs` xử lý khoảng trắng thừa và `CRLF`/`LF`), tiền xử lý mã nguồn Java (`sanitizeJavaCode`), và thuật toán tính điểm/xếp hạng chuẩn **ICPC** (số bài AC + thời gian phạt 20 phút/lần sai) & **IOI** (tổng điểm cao nhất theo Subtask + thời gian đạt điểm).
- **Phân loại bài tập & Phân tích học tập (`topic-matcher`, `group-activity-alerts`, `strategy-ladder`, `outcome-rules`, `plan-validator`, `pedagogical-pre-filter`):** Kiểm thử tự động gán nhãn chủ đề bài tập, tính chỉ số thành thạo/rủi ro lớp học và bộ lọc an toàn chống lộ code đáp án.

---

## 6. Hạn chế & Hướng phát triển

1. **Tăng cường cô lập mức Kernel cho Sandbox:** Hiện tại hệ thống cô lập bằng Docker containers và Cgroups. Hướng phát triển tiếp theo là tích hợp **gVisor (`runsc`)** hoặc cấu hình **seccomp-bpf** riêng để lọc chặt các lời gọi hệ thống (syscalls).
2. **Tách Worker chấm bài thành dịch vụ độc lập:** Hiện tại Worker chạy chung tiến trình trong container Backend trên 1 VPS. Bước tiếp theo là tách `SubmissionsProcessor` thành container riêng để có thể triển khai thêm worker trên máy chủ khác khi lượng bài nộp tăng.
3. **Hỗ trợ Custom Checker (`testlib.h`):** Bổ sung cơ chế chấm bài bằng chương trình kiểm tra tùy chỉnh (Special Judge) cho các bài toán có nhiều kết quả đúng.

---

## 7. Liên hệ

- **Tác giả:** Nguyễn Văn Quang
- **Email:** nguyenvquang1711@gmail.com
- **Sản phẩm Live:** [https://codapt.online](https://codapt.online)
- **GitHub:** [https://github.com/quang1711-205](https://github.com/quang1711-205)
