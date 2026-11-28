# MUSI — khám phá và nghe nhạc

**MUSI** là ứng dụng nghe nhạc full-stack, tập trung vào khám phá theo gu cá nhân, nghe liên tục và công cụ dành cho người tạo nội dung.

## Điểm nổi bật

- **Đề xuất theo thói quen nghe:** xếp hạng bài hát dựa trên lịch sử nghe, bài yêu thích, nghệ sĩ đang theo dõi, độ phổ biến và xu hướng gần đây.
- **Nghe liên tục:** PlayerPage và RightSideBar luôn có bài hát đề xuất; có thể kéo thả bài vào queue. Queue có giới hạn dung lượng và tự được bổ sung để hạn chế gián đoạn.
- **Nhập nhạc từ YouTube:** dán link để lấy thông tin bài hát, xem và chỉnh metadata trước khi thêm vào thư viện.
- **Quản lý nội dung người tạo:** chỉnh sửa tên, nghệ sĩ, ảnh bìa, album và trạng thái công khai; xóa bài đã tải lên. Playlist và Album có menu thao tác nhanh.
- **Thư viện và hồ sơ cá nhân:** theo dõi nghệ sĩ, xem hồ sơ công khai, lịch sử nghe, bài yêu thích và Playlist/Album.
- **Tương tác phản hồi nhanh:** trạng thái yêu thích cập nhật tức thì và tự hoàn tác khi API gặp lỗi.
- **Giao diện đa thiết bị:** các luồng Discovery, UserInfo, Upload và Player được bố trí cho Desktop, Tablet và Mobile.

## Kiến trúc

Trình duyệt React/Vite gọi Express API. Backend dùng PostgreSQL; Redis là tùy chọn cho cache và giới hạn tốc độ. Cloudinary lưu media upload, YouTube Data API cung cấp metadata; Cloudflare Worker có thể proxy API khi deploy.

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Frontend | React 19, Vite, React Router, Lucide |
| Backend | Node.js, Express 5 |
| Dữ liệu | PostgreSQL, Sequelize; Redis tùy chọn |
| Media | Cloudinary, YouTube Data API và Embed |

## Chạy local

Cần Node.js và PostgreSQL có URL kết nối TLS. Cấu hình backend trước khi chạy.

**Backend** — terminal thứ nhất:

    cd backend
    npm ci
    npm run dev

Backend chạy mặc định tại http://localhost:5000.

**Frontend** — terminal thứ hai:

    cd frontend
    npm ci
    npm run dev

Vite hiển thị địa chỉ local trong terminal, thường là http://localhost:5173. Vite proxy request /api đến backend ở cổng 5000.

## Cấu hình

Tạo file backend/.env trên máy của bạn. Không commit file này hoặc đưa khóa bí mật vào biến build của frontend.

| Biến | Bắt buộc | Mục đích |
| --- | --- | --- |
| **POSTGRESQL_URL** | Có | URL PostgreSQL; Sequelize hiện yêu cầu TLS |
| **JWT_ACCESS_SECRET** | Có | Khóa ký token truy cập |
| **LinkFrontEnd** | Có | Origin FE được phép gọi API, ví dụ http://localhost:5173 |
| **CLOUDINARY_CLOUD_NAME** | Khi upload | Cloud name tài khoản Cloudinary |
| **CLOUDINARY_API_KEY** | Khi upload | API key Cloudinary |
| **CLOUDINARY_API_SECRET** | Khi upload | API secret Cloudinary |
| **YOUTUBE_API_KEY** | Khi nhập YouTube | Khóa YouTube Data API |
| **REDIS_URL** | Không | Redis dùng để chia sẻ cache/rate limit giữa các instance |
| **GOOGLE_CLIENT_ID** | Khi dùng Google OAuth | OAuth client ID phía backend |
| **EMAIL_USER**, **EMAIL_PASS** | Khi gửi email | Tài khoản SMTP cho xác minh và khôi phục mật khẩu |
| **PORT** | Không | Cổng backend; mặc định 5000 |

Frontend có thể dùng frontend/.env với **VITE_GOOGLE_CLIENT_ID** để bật Google Sign-In và **VITE_DEFAULT_AVATAR** để đặt ảnh đại diện mặc định. Đây là cấu hình public; không đặt secret ở đây.

## Cấu trúc repo

- frontend/ — ứng dụng React/Vite, Worker proxy và cấu hình build.
- backend/ — Express API, model Sequelize, upload và tích hợp dịch vụ.
- Mỗi thư mục có changelog và ghi chú triển khai riêng.

## Ghi chú

Repo này chứa mã nguồn demo, không chứa database, media người dùng hoặc thông tin xác thực dịch vụ. Upload, OAuth, email, YouTube và Redis cần dịch vụ cùng biến môi trường tương ứng. Nội dung âm nhạc và hình ảnh thuộc quyền của chủ sở hữu tương ứng.
