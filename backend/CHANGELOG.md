# Nhật ký thay đổi Musirist Backend

## Chưa phát hành — sau commit `3800861 Fix: đề xuất nhạc liên tục và quản lý nội dung` (2026-11-28)

### Đề xuất bài hát và quản lý nội dung

- Thêm API đề xuất bài hát cá nhân dựa trên lịch sử nghe, bài yêu thích, nghệ sĩ theo dõi, độ phổ biến và xu hướng; hỗ trợ loại trừ bài đã phát trong queue hoặc cho phép phát lặp.
- Thêm API để người tạo xem, chỉnh sửa metadata, album, trạng thái công khai và xóa bài hát của chính họ; làm mới cache thư viện, album, playlist và tìm kiếm liên quan.
- Trả thêm thời lượng bài hát trong danh sách nội dung của người tạo để hỗ trợ hiển thị và sắp xếp trên giao diện.
- Khi xóa bài hát, dọn các liên kết playlist/yêu thích, thống kê, lịch sử nghe, bình luận và xóa audio Cloudinary do MUSI quản lý.

### Username và nhập YouTube

- Thêm API kiểm tra username còn khả dụng và kiểm tra trùng không phân biệt chữ hoa/thường khi cập nhật hồ sơ.
- Chuẩn hóa URL YouTube trước khi lấy metadata; từ chối URL quá dài, sai giao thức hoặc chứa thông tin xác thực.

### Tìm kiếm

- Cho phép truy vấn không có tiền tố tìm theo cả username và tên hiển thị; tăng phiên bản cache để không dùng lại kết quả xếp hạng cũ.

## v0.1.0 — 2026-11-21

Bản phát hành demo đầu tiên, tổng hợp các thay đổi kể từ commit `41e5e59 v0.0.2 beta`.

### Bảo vệ API và dữ liệu đầu vào

- Bổ sung giới hạn tốc độ toàn hệ thống cho `/api`, cùng hạn mức riêng cho xác thực, OTP, tìm kiếm, tải lên và nhập nội dung YouTube. Phản hồi khi vượt hạn mức trả HTTP 429, mã lỗi và các header giới hạn có thể đọc từ FE.
- Dùng Redis để chia sẻ bộ đếm giữa các instance khi Redis hoạt động; bổ sung bộ nhớ đệm dự phòng có giới hạn khi Redis không khả dụng và khởi tạo kết nối Redis tường minh.
- Thêm chính sách, biến cấu hình và hành vi dự phòng vào `RATE_LIMITING.md`; bổ sung kiểm thử cho middleware giới hạn tốc độ.
- Tạo bộ kiểm tra input dùng chung cho email, username, mật khẩu, UUID và chuỗi có giới hạn độ dài. Áp dụng ở auth, cập nhật hồ sơ, tìm kiếm, album, playlist và upload bài hát.
- Giới hạn định dạng/độ dài trường ở API và từ chối dữ liệu sai kiểu trước khi truy vấn hoặc lưu. Không dùng blacklist ký tự SQL; các truy vấn ORM vẫn tham số hóa và SQL thô hiện dùng `bind`/`replacements`.

### Triển khai và vận hành

- Kiểm tra biến môi trường bắt buộc trước khi chạy production, thêm endpoint health, hỗ trợ `TRUST_PROXY` và chỉ mở cổng sau khi kết nối cơ sở dữ liệu cùng khởi tạo cần thiết thành công.
- Bỏ `sequelize.sync({ alter: true })` khi khởi động để tránh tự thay đổi schema production; giữ đồng bộ tạo bảng còn thiếu và yêu cầu migration tường minh cho thay đổi schema.
- Cấu hình khởi tạo Redis rõ ràng, cải thiện giới hạn bộ nhớ của cache dự phòng và thêm script `npm test` cho các kiểm thử backend hiện có.

### Tìm kiếm và tải dữ liệu

- Chạy truy vấn mục nổi bật của Discovery song song với các truy vấn nội dung khác để tránh lượt chờ cơ sở dữ liệu nối tiếp.
- Đặt giới hạn truy vấn tìm kiếm và kiểm tra input trước khi dùng làm khóa cache hoặc xếp hạng kết quả.

## v0.0.2 beta — 2026-11-19

Bản phát hành này tổng hợp thay đổi kể từ commit `f234a15 v0.0.1.3 beta`.

### Xác thực và OTP

- Bổ sung API yêu cầu đặt lại mật khẩu qua email và API xác nhận OTP để cập nhật mật khẩu.
- Chuẩn hóa email trước khi tra cứu, kiểm tra định dạng và giới hạn độ dài email, OTP và mật khẩu.
- Dùng OTP ngẫu nhiên mật mã thay cho bộ sinh ngẫu nhiên thông thường; tách OTP theo mục đích đăng ký hoặc đặt lại mật khẩu.
- Đặt thời hạn OTP năm phút, giới hạn số lần nhập sai và xóa OTP hết hạn hoặc đã sử dụng.
- Thêm khoảng chờ một phút cho yêu cầu đặt lại mật khẩu và trả cùng một thông báo dù email có tài khoản hay không để không tiết lộ sự tồn tại của tài khoản.
- Loại bỏ ghi OTP đăng ký ra log.
- Mật khẩu mới được băm trước khi lưu. Các lỗi gửi email được xử lý và OTP liên quan được xóa khi gửi thất bại.

### API Discovery và phân trang

- Giới hạn dữ liệu Discovery ban đầu còn 10 mục để giảm tải truy vấn.
- Bổ sung API tải tiếp danh sách bài hát thịnh hành hoặc mới phát hành theo offset, với giới hạn tối đa 10 mục mỗi lượt và thông tin `hasMore`, `total`.
- Bổ sung API tải tiếp Album/Playlist theo loại hoặc theo danh sách gộp; trả thông tin chủ sở hữu bao gồm ảnh đại diện.
- Tôn trọng thiết lập hiển thị thư viện trong Discovery và trả danh sách rỗng khi nội dung thư viện bị tắt.

### YouTube

- Bổ sung phân tích và xác thực URL video YouTube từ các dạng watch, Shorts, embed, live và youtu.be; từ chối host hoặc mã video không hợp lệ trước khi gọi YouTube API.
- Bổ sung lấy metadata video công khai, thông tin nghệ sĩ/kênh, thời lượng và ảnh bìa; từ chối video riêng tư hoặc không cho phép nhúng.
- Bổ sung chọn ảnh bìa theo kích thước khả dụng, kiểm tra ảnh qua phản hồi HTTP và dùng ảnh dự phòng nếu ảnh lớn không tồn tại.
- Bổ sung API nhập video YouTube vào thư viện người dùng, ngăn trùng video, xử lý tình huống hai yêu cầu nhập đồng thời và giới hạn số lượt nhập theo người dùng.
- Ghi thông báo sau khi nhập thành công và làm mới cache thư viện/tìm kiếm.
- Bổ sung API làm mới ảnh bìa YouTube; cache kết quả ảnh bìa đã xác minh trong 24 giờ và cập nhật bản ghi khi người tải sở hữu bài hát.
- Ổn định cách chọn thumbnail cho nội dung Playlist YouTube hiện có.

### Bài hát, lượt nghe và lời bài hát

- Bổ sung trường `lyrics` cho dữ liệu bài hát và trả lời/lời bài hát trong API chi tiết.
- Bổ sung API nhận nội dung phụ đề SRT/VTT, chuyển thành văn bản lời bài hát và giới hạn dung lượng 1 MB.
- Chỉ cho phép chủ sở hữu cập nhật lời bài hát; kiểm tra định dạng, nội dung rỗng và quyền sở hữu trước khi lưu.
- Bổ sung thông tin tổng lượt phát vào dữ liệu phù hợp để giao diện hiển thị cạnh nghệ sĩ.
- Bổ sung nhận diện `queueEntryId` trong trạng thái phát và hàng đợi để giữ đúng từng mục khi bài hát bị lặp trong queue.

### Hồ sơ và theo dõi người dùng

- Bổ sung bảng quan hệ theo dõi người dùng với khóa duy nhất cho cặp người theo dõi/người được theo dõi.
- Bổ sung API hồ sơ công khai có thông tin tiểu sử, ảnh đại diện, banner và vị trí crop, danh sách playlist công khai, nghệ sĩ gợi ý, số lượng follower/following và trạng thái theo dõi.
- Bổ sung API theo dõi và bỏ theo dõi; xác thực UUID, ngăn tự theo dõi, kiểm tra tài khoản đích và trả số liệu quan hệ cập nhật.
- Mở rộng API hồ sơ hiện tại để trả số lượng người theo dõi và đang theo dõi.

### Cấu hình và chất lượng dữ liệu

- Giới hạn kích thước JSON request ở 2 MB.
- Bổ sung kiểm thử cho lựa chọn ảnh thumbnail YouTube, gồm tình huống ảnh độ phân giải cao không truy cập được và tình huống fallback.

### Ghi chú triển khai

- Cấu hình `YOUTUBE_API_KEY` cần có ở môi trường backend để sử dụng nhập video và làm mới ảnh bìa YouTube.
- Các endpoint mới được thêm vào route Auth, Search, Song và User tương ứng.
- Bản cập nhật này có thay đổi model theo dõi người dùng và thêm trường lời bài hát; cần đảm bảo cơ chế đồng bộ schema hoặc migration của môi trường triển khai áp dụng các thay đổi trước khi dùng các API liên quan.
