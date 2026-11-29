# Hướng dẫn Cài đặt & Vận hành Chi tiết (Setup Guide)

Tài liệu này hướng dẫn cài đặt đầy đủ môi trường cho dự án **CodeAdapt Arena** (`anti-contest`) từ bản clone mới.

---

## 1. Yêu cầu hệ thống (Prerequisites)

- **Docker** & **Docker Compose** (đảm bảo Docker Daemon đang chạy để hệ thống có thể khởi tạo các container chấm bài cô lập).
- **Node.js >= 20.x** (nếu chạy ở chế độ Local Development ngoài Docker).

---

## 2. Cấu hình biến môi trường

Sao chép các file mẫu `.env.example` sang `.env`:

```bash
cp .env.example .env
cp classroom-backend/.env.example classroom-backend/.env
```

Các nhóm biến môi trường chính trong `classroom-backend/.env`:
- `DATABASE_URL`: Chuỗi kết nối MySQL 8.0 (`mysql://user:pass@localhost:3306/arena_db`).
- `REDIS_URL`: Kết nối Redis 7 (`redis://localhost:6379`) phục vụ hàng đợi BullMQ và bộ nhớ đệm.
- `JWT_SECRET`, `JWT_REFRESH_SECRET`, `LOBBY_JWT_SECRET`: Khóa ký token xác thực người dùng, sảnh chờ và phiên phòng thi.
- `ENABLE_SWAGGER`: Đặt `true` nếu muốn bật giao diện tài liệu Swagger tại `/api/docs` (mặc định tự động bật khi `NODE_ENV !== 'production'`).
- `GEMINI_API_KEYS`: (Tùy chọn) Danh sách API key Gemini ngăn cách bởi dấu phẩy cho tính năng gợi ý sửa lỗi thử nghiệm.

---

## 3. Chuẩn bị Docker Sandbox Images cho 5 ngôn ngữ

Bộ chấm bài sử dụng 4 image nền để biên dịch và thực thi mã nguồn C, C++, Java, Python và JavaScript:

```bash
# 1. JavaScript (Node.js 20 Alpine)
docker pull node:20-alpine && docker tag node:20-alpine code-judge-js:latest

# 2. Python (Python 3.11 Alpine)
docker pull python:3.11-alpine && docker tag python:3.11-alpine code-judge-python:latest

# 3. Java (OpenJDK 17 Alpine)
docker pull eclipse-temurin:17-alpine && docker tag eclipse-temurin:17-alpine code-judge-java:latest

# 4. C / C++ (Alpine 3.19 + GCC/G++ build-base)
printf "FROM alpine:3.19\nRUN apk add --no-cache build-base\n" | docker build -t code-judge-cpp:latest -
```

---

## 4. Khởi chạy toàn bộ hệ thống bằng Docker Compose

```bash
docker compose up -d --build
docker compose exec backend npx prisma db push
```

Sau khi khởi chạy thành công:
- **Giao diện người dùng (Frontend):** `http://localhost:5173`
- **Backend REST API:** `http://localhost:3008/api`
- **Swagger OpenAPI UI (Local):** `http://localhost:3008/api/docs`

---

## 5. Chạy chế độ Local Development (Hot-reload)

Nếu bạn muốn phát triển và chỉnh sửa code trực tiếp với tốc độ hot-reload nhanh:

```bash
# Bước 1: Chỉ khởi động các dịch vụ hạ tầng (MySQL, Redis, MinIO)
docker compose up -d mysql redis minio

# Bước 2: Chạy Backend NestJS (Port 3008)
cd classroom-backend
npm install --legacy-peer-deps
npx prisma generate
npx prisma db push
npm run start:dev

# Bước 3: Mở terminal mới và chạy Frontend React + Vite (Port 5173)
cd classroom-frontend
npm install
npm run dev
```

