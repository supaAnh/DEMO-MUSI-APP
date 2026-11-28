# MUSI Frontend

Ứng dụng giao diện MUSI được xây dựng bằng React 19 và Vite.

## Phát triển

Từ thư mục repo:

    cd frontend
    npm ci
    npm run dev

Vite proxy request /api đến http://127.0.0.1:5000; hãy chạy backend đồng thời. Tạo bản build bằng npm run build.

## Cấu hình

Tạo frontend/.env nếu cần:

- VITE_GOOGLE_CLIENT_ID — OAuth client ID public cho Google Sign-In.
- VITE_DEFAULT_AVATAR — ảnh đại diện mặc định tùy chọn.

Không đặt secret backend vào biến VITE_ vì các giá trị này được nhúng vào client build.
