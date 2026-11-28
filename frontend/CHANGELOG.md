# Nhật ký thay đổi Musirist Frontend

## Chưa phát hành — sau commit `97f493c Fix: đồng bộ rail ngang và bảng bài hát creator` (2026-11-28)

Các thay đổi giao diện và tương tác đang chờ đưa lên demo; chưa phải bản phát hành.

### Hồ sơ, tìm kiếm và tạo playlist trên Mobile/Tablet

- Sửa luồng chọn người dùng từ kết quả tìm kiếm để mở đúng UserInfo; hoàn thiện hiển thị số liệu theo dõi và nút chỉnh sửa hồ sơ trên Mobile/Tablet/Desktop.
- Đưa popup tạo playlist thành trang toàn màn hình trên Mobile/Tablet, ẩn Navbar/BottomBar khi mở, rút gọn nội dung và đồng bộ màu cùng kiểu bo góc với trang Tài khoản.

### Đề xuất nhạc và Player

- Thêm bài hát đề xuất vào PlayerPage và RightSideBar; tự bổ sung đề xuất để duy trì nghe liên tục, giữ giới hạn queue và thêm bài mới ở cuối danh sách.
- Đồng bộ thao tác kéo thả bài đề xuất vào queue; căn lại kiểu thẻ đề xuất theo thẻ “Bài hát tiếp theo”.
- Cập nhật nút yêu thích tức thời bằng optimistic UI, hoàn tác khi API lỗi và cập nhật Playlist yêu thích ngay trên giao diện.
- Cho phép mở PlayerPage khi chọn ảnh bìa hoặc tiêu đề bài hát; sửa các hàng bài hát để thông tin nghệ sĩ và tên bài nằm gần nhau.

### Quản lý nội dung người tạo

- Thêm mục bài hát đã đăng tải trong UserInfo, kèm thao tác chỉnh sửa, xóa và đổi trạng thái công khai; bổ sung menu thao tác nhanh cho Playlist/Album trong thư viện.
- Thêm hàng tiêu đề kiểu Spotify cho danh sách bài hát đã tải lên; sắp xếp theo tiêu đề, album, thời lượng, lọc trạng thái công khai/riêng tư và đặt thời lượng sau cột trạng thái.
- Thêm kiểm tra username khi chỉnh sửa hồ sơ, hiển thị viền và hướng dẫn màu xanh/đỏ theo trạng thái khả dụng.

### Upload và đồng bộ thẻ nội dung

- Thay nút mở YouTube bằng ô nhập URL có nút xác nhận và dán nhanh; tự xác nhận link được dán, cho phép chỉnh thông tin bài hát trong popup.
- Đồng bộ kích thước, khoảng cách và kiểu chữ của các rail thẻ ngang giữa Discovery và UserInfo theo từng breakpoint; giữ bố cục 6,5 thẻ trên desktop, tăng fade ở mép phải và giảm weight tiêu đề thẻ.
- Chuẩn hóa kiểu danh sách bài hát, vị trí thao tác thẻ và kích thước vùng hiển thị ở các trang liên quan.

### Rà soát responsive và ổn định giao diện

- Kiểm tra bố cục ở các kích thước 320, 390, 760, 768, 960, 1032, 1100, 1101 và 1440 px; không phát hiện tràn ngang toàn trang. Các hàng thẻ cuộn ngang vẫn cuộn trong vùng nội dung của chúng.
- Xác nhận iPad Pro 13 (1032 × 1376) dùng bố cục Tablet thay vì Desktop: sidebar Desktop được ẩn, nội dung Center chiếm chiều ngang và Navbar/BottomBar cùng rộng 560 px, căn giữa.
- Căn Navbar Tablet cách cạnh dưới 8 px và đồng bộ mép trái/phải với BottomBar; tránh BottomBar chạm Navbar trên Tablet màn hình thấp và khớp chiều rộng hai thanh ở Mobile nhỏ (320–380 px). Bỏ đường viền và lớp kính lồng bên trong để viền ngoài liền mạch.
- Sửa cleanup YouTube Player: hủy iframe mà không gọi lệnh phát/dừng trong lúc React tháo DOM; kiểm tra lại trên trình duyệt sau reload, không còn cảnh báo player mới hoặc lỗi console.

### Đồng bộ giao diện và thao tác trình phát

- Chuẩn hóa kích thước và kiểu chữ trên toàn trang: tiêu đề thẻ cuộn ngang dùng cùng weight, các hàng danh sách dọc dùng cùng kích thước ảnh bìa, chiều cao và khoảng cách; áp dụng token dùng chung theo kích thước màn hình.
- Đổi màu nhấn xanh cyan sang xanh đậm MUSI (`#006F8B`) trên các vùng tương tác, trạng thái focus và Liquid Glass. Giữ màu xanh cũ (`#40D2FF`) riêng cho lịch hoạt động UserInfo và biểu tượng bài yêu thích trên BottomBar theo yêu cầu.
- Bỏ biểu tượng tai nghe khỏi tiêu đề Discovery và dòng “MUSI PICK” khỏi banner.
- Làm logo Header có thể click để về Discovery và chặn thao tác kéo ảnh logo.
- Cập nhật menu cài đặt UserAvatar Desktop: tăng kích thước theo popup RightSideBar và thêm nút quay lại menu tài khoản.
- Bỏ nhãn chào mừng thừa trên trang đăng nhập; giữ nhãn này ở các trạng thái Auth khác.
- Khi đóng BottomBar trên Mobile/Tablet, dừng phát và ẩn thanh; khi phát bài mới, hiện lại thanh. Tinh chỉnh nhãn âm lượng để phần trăm không bị che.
- Giảm nhẹ độ blur nền PlayerPage Desktop; cải thiện chờ ảnh cover độ phân giải cao trên PlayerPage Mobile/Tablet và giữ đồng bộ kích thước hàng đợi giữa các bố cục.
- Thiết kế lại Upload trên Mobile/Tablet để cả hai bước nằm trong Center, không mở popup; cập nhật bố cục và vùng thả tệp.

### Ổn định đăng nhập và hoàn thiện trình phát

- Chặn kết quả xác minh phiên cũ ghi đè trạng thái sau khi đăng nhập; chỉ dùng lại yêu cầu kiểm tra đang chạy và xóa bộ nhớ đệm của luồng khi yêu cầu hoàn tất.
- Thay nền Liquid Glass chụp từ toàn trang bằng lớp blur CSS lấy trực tiếp nội dung phía sau, tránh hiển thị ảnh chụp sai hoặc cũ trên Navbar và BottomBar.
- Đưa Upload vào menu Tài khoản trên Mobile/Tablet và hiển thị trang tải nhạc trong Center; Desktop cũng mở trang Upload trong Center thay cho popup.
- Căn lại nhãn phần trăm âm lượng để không bị cắt ở mép thanh phát; giảm nhẹ cỡ chữ tiêu đề trong các thẻ cuộn ngang để thẻ nhìn đồng đều hơn.

### Nhận diện thương hiệu và Auth

- Thay logo cũ bằng logo MUSI, cập nhật favicon, tiêu đề trang và tên thương hiệu hiển thị trong ứng dụng.
- Đưa các màn đăng nhập, đăng ký và khôi phục mật khẩu trực tiếp vào bố cục trang; cập nhật luồng OAuth, xác minh tài khoản và xử lý route được bảo vệ.
- Tạo màn hình xác minh theo giao diện đen trắng tối giản, có chuyển cảnh vào/ra, thời gian hiển thị tối thiểu và tránh chạy lặp khi tải/refresh.
- Tạo kiểm tra input dùng chung trong component nhập liệu; đặt giới hạn email, username, mật khẩu, OTP và các trường tìm kiếm/upload. Kiểm tra định dạng phía giao diện để hướng dẫn người dùng, đồng thời cho phép dấu câu hợp lệ trong mật khẩu và nội dung.

### Player và thư viện

- Cải thiện mở PlayerPage lần đầu và chuyển bài: chuẩn bị dữ liệu/ảnh sớm, dùng ảnh cover độ phân giải cao, chuyển thông tin và ảnh mượt hơn, đồng thời tối ưu thao tác kéo progress trên Desktop.
- Cập nhật phát ngẫu nhiên để giữ một thứ tự shuffle ổn định trong lượt phát; thao tác chọn bài không xáo lại danh sách. Danh sách gốc vẫn giữ nguyên và có thể quay lại khi tắt shuffle.
- Sửa đồng bộ khi chuyển bài để dừng nguồn phát cũ, tránh hai bài phát cùng lúc; cập nhật hiển thị đĩa vinyl với lỗ giữa trong suốt và lớp ảnh nền mượt hơn.
- Bỏ thao tác “Lưu vào thư viện” khỏi trang nội dung; khi phát từ Playlist/Album sẽ tự đưa mục đó vào thư viện và ưu tiên hiển thị ở đầu danh sách.
- Tinh chỉnh bố cục banner hồ sơ Desktop, vị trí số liệu theo dõi và chấm thông báo để giữ hình tròn khi nội dung thay đổi.

### Tối ưu tải và triển khai

- Tách tải các màn hình theo route, chỉ tải SDK Facebook ở luồng Auth, trì hoãn `html2canvas` và tái sử dụng kết quả xác minh tài khoản để tránh gọi API lặp.
- Giảm yêu cầu đồng bộ playback khi đang tạm dừng; giữ việc tải module và ảnh nặng đến đúng thời điểm cần dùng.
- Thêm Cloudflare Pages Function proxy cho `/api/*`, cấu hình route để chỉ gọi Function ở API và hướng dẫn triển khai trong `DEPLOYMENT.md`.
- Ghi nhận số liệu bundle và các bước tối ưu trong `PERFORMANCE_ASSESSMENT.md`; bổ sung cấu hình test hiện có cho các thay đổi FE.

## v0.0.2 beta — 2026-11-19

Bản phát hành này tổng hợp thay đổi kể từ commit `5fb2931 v0.0.1.3 beta`.

### Giao diện thích ứng Desktop, Tablet và Mobile

- Tổ chức lại khung trang trung tâm để các trang chính hiển thị trong Center trên Mobile và Tablet; tinh chỉnh điều hướng giữa Discovery, thư viện, tìm kiếm, tài khoản, thông báo, hồ sơ và các trang con.
- Bổ sung nút quay lại dạng Liquid Glass cho các trang con và luồng điều hướng nhiều tầng. PlayerPage không hiển thị nút quay lại riêng theo yêu cầu giao diện.
- Thiết kế lại bố cục Tablet theo cả chiều dọc và chiều ngang: trang dùng vùng nội dung trung tâm, thanh điều hướng và trình phát cố định; lưới nội dung được tăng kích thước để tận dụng không gian Tablet và tuân theo quy tắc số cột phù hợp.
- Điều chỉnh thẻ cuộn ngang để luôn lộ một phần thẻ kế tiếp, giúp nhận biết còn nội dung; đồng bộ kích thước, khoảng cách, tiêu đề và phụ đề giữa các trang.
- Cập nhật skeleton loading cho Discovery, UserInfo và Tablet để gần với bố cục thật, hạn chế trạng thái tải có khung sai kích thước hoặc khoảng nền không cần thiết.

### Discovery, thư viện và danh sách nội dung

- Đồng bộ thẻ Playlist/Album theo mẫu Discovery trên các trang; hiển thị ảnh chủ sở hữu hoặc nghệ sĩ ở góc trên ảnh bìa, giữ màu nền theo từng thẻ và chuẩn hóa phụ đề của thẻ bài hát thành EP.
- Chuẩn hóa danh sách bài hát dọc theo kiểu Discovery: ảnh bìa, tên bài, nghệ sĩ và số lượt nghe nằm cùng hàng thông tin; nghệ sĩ và lượt nghe dùng cùng kiểu chữ và được ngăn bằng dấu chấm.
- Chuẩn hóa hàng có số thứ tự theo Discovery; thay nút ba chấm ngang bằng nút ba chấm dọc trên toàn trang.
- Cập nhật tải nội dung Discovery theo từng lượt 10 mục thông qua API phân trang; các vùng có nút “Xem thêm” hoặc cuộn vô hạn có thể tải tiếp.
- Căn lại kích thước lưới, toggle và khoảng đệm danh sách trên Mobile/Tablet; giữ hai thẻ mỗi màn hình Mobile khi bố cục yêu cầu, và thể hiện một phần thẻ tiếp theo trong các hàng cuộn ngang.

### UserInfo và chỉnh sửa hồ sơ

- Thiết kế lại UserInfo theo dạng banner ảnh bìa tràn đến lề trang trên Mobile và Tablet; bỏ bo góc ảnh nền ở hai kích thước này.
- Thay lớp phủ có khung bằng hiệu ứng blur trực tiếp trên ảnh nền, tăng dần ở vùng dưới và fade mềm để không tạo đường viền hoặc khung blur nhìn thấy được.
- Tách tiểu sử và lịch hoạt động khỏi banner trên Mobile; sắp xếp chúng thành nội dung trang. Trên Tablet, làm tiểu sử rộng hơn theo phần xem trước, cho lịch hoạt động chiếm toàn chiều ngang và căn cụm ô lịch vào giữa.
- Đưa trang chỉnh sửa hồ sơ vào Center trên Tablet thay vì popup; tăng kích thước trường nhập và vùng xem trước, tổ chức các thành phần theo lưới để cân đối màn hình.
- Cập nhật thẻ thư viện, mục đề xuất và nghe gần đây trên hồ sơ để phù hợp độ rộng của Mobile/Tablet.

### Player và thanh phát

- Bổ sung PlayerPage và chuyển đổi giữa BottomBar với PlayerPage trên Mobile; thao tác giữ và kéo BottomBar lên hiển thị trang phát theo tiến độ ngón tay, đồng thời bổ sung xử lý pointer và khung hình để chuyển động ổn định.
- Thêm điều khiển phát, tạm dừng, bài trước/sau, phát ngẫu nhiên, lặp lại, yêu thích, hàng đợi và tua bài; lưu và khôi phục nhận diện từng mục trong hàng đợi để các mục trùng bài hát không bị nhầm.
- Cập nhật chuyển động xuất hiện/đóng PlayerPage và chuyển bài để thông tin trình phát đổi mượt hơn.
- Bổ sung hỗ trợ phát nội dung YouTube trong PlayerPage trên Mobile và xử lý trạng thái phát, thời lượng, lỗi nhúng.
- Tinh chỉnh Liquid Glass, độ blur, độ trong suốt, bóng đổ, viền và bo góc của BottomBar/Navbar; sửa các đường viền thừa, góc bị đục/mẻ, navbar mất bo tròn và khoảng cách ở giao diện Desktop/Tablet/Mobile.
- Bỏ toggle đổi giao diện khỏi Header Desktop. Chuẩn hóa kích thước, vị trí, vùng an toàn và thao tác của thanh điều hướng và BottomBar trên từng kích thước màn hình.

### Trang Auth và tương tác

- Thiết kế lại biểu mẫu Auth cho Mobile/Tablet, bổ sung kiểu placeholder nổi lên cạnh đường viền khi trường nhập được focus hoặc có nội dung.
- Hoàn thiện luồng quên mật khẩu và đặt lại mật khẩu trên giao diện; thêm điều khiển hiện/ẩn cho trường mật khẩu.
- Bổ sung màn hình chuyển tiếp xác minh có nhận diện thương hiệu, hiệu ứng vào/ra và thời gian hiển thị tối thiểu hai giây.
- Sửa điều hướng route được bảo vệ để xử lý đúng trạng thái xác thực và vai trò người dùng; cập nhật trình bày đăng nhập Google/Facebook và thông báo.
- Điều chỉnh popup ngôn ngữ để cố định vị trí trong lúc mở, tăng chiều rộng, bỏ biểu tượng trước lựa chọn và đóng ngay sau khi chọn ngôn ngữ.

### Tìm kiếm, thông báo và thao tác danh sách

- Cập nhật API client cho nội dung Discovery, bài hát, hồ sơ và mục thư viện; điều chỉnh cách tìm kiếm và hiển thị kết quả trên các kích thước màn hình.
- Tinh chỉnh popup thao tác bài hát, hàng đợi, thông báo, menu tài khoản, toast và các lựa chọn thư viện theo mẫu Liquid Glass chung.
- Bổ sung xử lý chọn người dùng, nghệ sĩ, mục thư viện, chia sẻ, xóa khỏi thư viện và cập nhật nội dung sau thao tác.

### Tải lên và nội dung YouTube

- Bổ sung giao diện nhập video YouTube vào thư viện; cập nhật các điều khiển tải lên và hiển thị thông tin bài hát.
- Điều chỉnh xử lý metadata và ảnh bìa YouTube để ảnh sử dụng được được chọn ổn định hơn, đồng thời hỗ trợ làm mới ảnh bìa.

### Ghi chú kiểm tra

- Bản thay đổi này bao gồm kiểm thử đơn vị cho thao tác hàng đợi và các thay đổi giao diện/API đi kèm.
- Kiểm tra build giao diện đã được thực hiện trong quá trình phát triển; cần đối chiếu với build của commit phát hành nếu môi trường triển khai yêu cầu xác nhận lại.
