# Musirist Web — bộ test case toàn hệ thống

## Mục tiêu

Bộ test này bao phủ các luồng người dùng chính ở FE và API liên quan ở BE. Mỗi test cần kiểm tra kết quả trên giao diện, request/response trong Network và Console; không chỉ kiểm tra trang có render.

## Môi trường và dữ liệu kiểm thử

Chỉ chạy trên môi trường local hoặc staging, không dùng tài khoản hay dữ liệu production.

Chuẩn bị các dữ liệu sau:

- Tài khoản thường đã xác thực, tài khoản creator, tài khoản admin và tài khoản moderator.
- Một người dùng công khai khác để kiểm tra hồ sơ và follow.
- Ít nhất 12 bài hát công khai, trong đó có bài có và không có ảnh bìa, nhiều bài cùng nghệ sĩ, một bài YouTube và một bài có lời.
- Hai playlist công khai, một playlist riêng tư, một album, một playlist có bài trùng nhau và một playlist đủ dài để phân trang.
- Lịch sử nghe, lượt nghe theo ngày, bài yêu thích, thông báo chưa đọc và dữ liệu quản trị.
- Hộp thư test nhận được OTP đăng ký và OTP đặt lại mật khẩu; giới hạn YouTube API test được cấu hình nếu kiểm tra nhập nội dung thật.

## Ma trận thiết bị

| Mã | Kích thước viewport | Kiểu |
| --- | --- | --- |
| D | 1440 × 900 | Desktop |
| TP | 820 × 1180 | Tablet dọc |
| TL | 1180 × 820 | Tablet ngang |
| M | 390 × 844 | Mobile |

Chạy toàn bộ nhóm test giao diện trên bốn cấu hình. Với breakpoint, chạy thêm 760 × 900 và 761 × 900 để phát hiện đổi layout sai ngưỡng.

## Tiêu chí chung cho mọi trang

- Trang hiển thị đúng trạng thái tải, dữ liệu, rỗng và lỗi; không để skeleton che nội dung sau khi tải xong.
- Không có lỗi JavaScript trong Console; request API thành công có status và payload phù hợp.
- Không có tràn ngang ngoài các vùng được thiết kế cuộn ngang.
- Nút, input và vùng tương tác có tên truy cập được; thao tác bàn phím không làm mất focus.
- BottomBar/Navbar không che nội dung cuối trang; trên Tablet có vùng nội dung trung tâm và kích thước đúng grid.
- Các dải cuộn ngang lộ một phần item tiếp theo. Grid Tablet hiển thị ba item mỗi hàng khi nội dung dùng grid.
- Với lỗi API hoặc HTTP 429, giao diện giữ ổn định và hiển thị thông báo có thể hiểu được; không tự gửi lại thao tác ghi.

## A. Auth và bảo vệ route

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| AUTH-01 | P0 | Mở trang cần đăng nhập khi chưa có phiên. | Được đưa đến `/login`; không lộ nội dung riêng tư trước khi xác thực. |
| AUTH-02 | P0 | Đăng nhập với thông tin hợp lệ. | Phiên được tạo, chuyển về trang chính và thông tin tài khoản được tải. |
| AUTH-03 | P0 | Đăng nhập sai mật khẩu hoặc tài khoản không tồn tại. | Không đăng nhập; hiện thông báo phù hợp, không lộ dữ liệu nhạy cảm. |
| AUTH-04 | P1 | Bật/tắt hiển thị mật khẩu ở đăng nhập, đăng ký và đặt lại mật khẩu. | Kiểu input đổi giữa password/text; nội dung và focus được giữ nguyên. |
| AUTH-05 | P0 | Hoàn tất đăng ký với email, username, mật khẩu và OTP hợp lệ. | Tài khoản được tạo một lần; OTP được dùng xong không thể dùng lại. |
| AUTH-06 | P1 | Đăng ký với OTP sai, hết hạn hoặc nhập sai nhiều lần. | Không tạo tài khoản; hiển thị lỗi; OTP hết lượt không thể tiếp tục xác thực. |
| AUTH-07 | P0 | Mở Quên mật khẩu, yêu cầu mã, nhập OTP hợp lệ và đặt mật khẩu mới. | Hiển thị thông báo chung, đặt lại thành công và mật khẩu mới đăng nhập được. |
| AUTH-08 | P1 | Thử email không hợp lệ, OTP sai, mật khẩu yếu và gửi yêu cầu liên tục. | Input/API từ chối dữ liệu; phản hồi 429 có thời gian chờ; không tiết lộ email có tài khoản hay không. |
| AUTH-09 | P1 | Đăng nhập bằng Google/Facebook với token hợp lệ và token lỗi. | Token hợp lệ tạo phiên; token lỗi bị từ chối an toàn. |
| AUTH-10 | P1 | Thử mở dashboard với user thường, moderator và admin. | User thường bị từ chối; moderator/admin chỉ thấy quyền được cấp. |

## B. Khung ứng dụng và điều hướng

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| NAV-01 | P0 | Đăng nhập và mở trang chính lần đầu. | Discovery, thanh điều hướng và BottomBar xuất hiện đúng; trạng thái phát hiện tại được đồng bộ. |
| NAV-02 | P1 | Chuyển Discover, Library, Search, Notifications và Account bằng Navbar trên Mobile/Tablet. | Nội dung Center đổi đúng trang, mục đang chọn được đánh dấu và không tải lại toàn ứng dụng. |
| NAV-03 | P1 | Mở trang con từ UserAvatar rồi dùng Back. | Quay lại đúng bước trước; không bị đưa về sai trang hoặc mất trạng thái điều hướng. |
| NAV-04 | P1 | Mở popup tài khoản/ngôn ngữ trên Desktop, Tablet và Mobile. | Popup nằm đúng vị trí, không tràn viewport; chọn ngôn ngữ cập nhật giao diện và đóng popup. |
| NAV-05 | P1 | Đổi Dark/Light mode và tải lại trang. | Chủ đề được cập nhật đồng nhất và được giữ sau khi tải lại. |
| NAV-06 | P1 | Đăng xuất từ menu tài khoản. | Cookie phiên bị xóa; trang cần bảo vệ đưa người dùng về Auth. |
| NAV-07 | P1 | Cuộn hết nội dung dài ở từng thiết bị. | BottomBar/Navbar không che nội dung cuối; phần đệm chân trang đủ và không tạo khung nền thừa. |

## C. Discovery, tìm kiếm và thư viện

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| DISC-01 | P0 | Mở Discovery với dữ liệu đầy đủ và khi API chậm. | Tiêu đề, banner, rail bài hát/playlist và skeleton đúng bố cục; skeleton biến mất sau khi tải. |
| DISC-02 | P1 | Kiểm tra rail mới phát hành, nghe gần đây và Playlist/Album. | Item có ảnh, tiêu đề, subtitle, lượt nghe/owner đúng loại; ảnh owner/artists nằm trên cover theo thiết kế. |
| DISC-03 | P0 | Tải danh sách ban đầu rồi bấm Xem thêm hoặc cuộn đến cuối. | Mỗi lượt gọi API lấy tối đa 10 mục; không lặp item, dừng khi `hasMore=false`. |
| DISC-04 | P1 | Cuộn ngang các rail và kéo về hai đầu. | Cuộn mượt; một phần item tiếp theo hiện ra; nút tiến/lùi hoạt động khi có thể cuộn. |
| DISC-05 | P1 | Mở menu dấu ba chấm của item và chọn hành động hợp lệ. | Popup căn giữa theo chiều dọc với item; hành động đúng đối tượng và chỉ có một popup mở. |
| SEARCH-01 | P0 | Tìm bài hát, nghệ sĩ, playlist, album và người dùng bằng từ khóa. | Kết quả đúng nhóm, chọn kết quả điều hướng đúng trang hoặc phát đúng bài. |
| SEARCH-02 | P1 | Tìm từ khóa không có kết quả, xóa truy vấn và nhập liên tục. | Hiện empty state; kết quả cũ không nháy lại; request tìm kiếm không bị gửi dồn. |
| LIB-01 | P0 | Mở thư viện và lọc Tất cả/Playlist/Album. | Toggle đổi đúng dữ liệu; bố cục grid/rail không bị co hoặc đổi kích thước bất thường. |
| LIB-02 | P1 | Tìm trong thư viện, sắp xếp và dùng bộ lọc. | Danh sách phản ánh đúng truy vấn/lựa chọn và giữ trạng thái hiển thị phù hợp. |
| LIB-03 | P1 | Tạo playlist, đổi tên, pin/unpin, thêm và xóa bài. | Dữ liệu được cập nhật sau API; item không trùng ngoài trường hợp được hỗ trợ. |
| LIB-04 | P1 | Lưu/xóa Playlist công khai khỏi thư viện. | Thư viện đổi đúng; owner và trạng thái đã lưu cập nhật nhất quán. |
| LIB-05 | P1 | Thử mở playlist/album rỗng, riêng tư hoặc không tồn tại. | Hiện empty/error state đúng, không crash hoặc lộ nội dung riêng tư. |

## D. Player, BottomBar và hàng đợi

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| PLAY-01 | P0 | Phát bài từ Discovery, Search, Library và trang chi tiết. | Bài đúng trở thành bài hiện tại; metadata, ảnh bìa, thời lượng và trạng thái phát được cập nhật. |
| PLAY-02 | P0 | Tạm dừng, tiếp tục, bài trước/sau, shuffle và repeat. | Điều khiển và trạng thái biểu tượng đồng bộ với audio; không tạo hai luồng phát. |
| PLAY-03 | P0 | Kéo thanh progress nhanh qua lại trên Mobile và Tablet. | Tua mượt theo tay; thời gian và vị trí thumb ổn định, không giật hoặc nhảy width. |
| PLAY-04 | P1 | Kéo BottomBar từ dưới lên, thả trước ngưỡng và vượt ngưỡng. | PlayerPage bám ngón tay; thả dưới ngưỡng đóng preview, vượt ngưỡng mở trang với chuyển động mượt. |
| PLAY-05 | P1 | Đóng PlayerPage bằng thao tác được thiết kế và mở lại. | Trang đóng ngược chiều hiệu ứng mở; BottomBar khôi phục đúng bài/trạng thái. |
| PLAY-06 | P1 | Chọn bài trùng nhau trong queue, đổi thứ tự và xóa một bản. | Chỉ đúng queue entry được chọn/di chuyển/xóa; các bản trùng còn lại giữ nguyên. |
| PLAY-07 | P1 | Yêu thích/bỏ yêu thích một bài từ PlayerPage và BottomBar. | Trạng thái star cập nhật, lưu được và đồng bộ trong các danh sách liên quan. |
| PLAY-08 | P1 | Kéo volume, mở/đóng popup thao tác bài hát. | Âm lượng đổi đúng; popup không bị cắt mép hoặc lệch khỏi item. |
| PLAY-09 | P1 | Chuyển bài liên tiếp khi PlayerPage đang mở. | Cover, tên, nghệ sĩ và duration chuyển cùng một lượt, không nháy ảnh/trộn metadata. |
| PLAY-10 | P1 | Phát bài YouTube công khai, không nhúng được và video lỗi. | Trạng thái phát/thời lượng hoạt động; trường hợp không nhúng được báo lỗi, không làm treo PlayerPage. |

## E. Artist, Album, Playlist và hồ sơ người dùng

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| DETAIL-01 | P0 | Mở trang Artist, Album và Playlist từ Discovery/Search/Library. | Trang chi tiết tải đúng banner, metadata, nút hành động và danh sách bài hát. |
| DETAIL-02 | P1 | Phát toàn bộ hoặc phát một bài từ danh sách chi tiết. | Queue đúng thứ tự; bài được chọn thành current entry kể cả có ID trùng. |
| DETAIL-03 | P1 | Cuộn danh sách dài và tải thêm. | Mỗi lượt tải thêm đúng trang dữ liệu, không trùng/mất bài; BottomBar không che item cuối. |
| USER-01 | P0 | Mở UserInfo của mình và hồ sơ công khai trên bốn viewport. | Banner, avatar, username, số follower, bio, activity và thư viện hiển thị đúng. |
| USER-02 | P1 | Follow/unfollow người dùng khác; thử tự follow. | Số liệu và trạng thái đổi đúng; API từ chối tự follow. |
| USER-03 | P1 | Mở chỉnh sửa hồ sơ, cập nhật tên, username, bio và lưu. | Preview khớp dữ liệu lưu; lỗi validation được nêu rõ. |
| USER-04 | P1 | Đổi avatar/banner, kéo crop, zoom và hủy/lưu. | Crop preview theo đúng vùng; lưu dùng đúng tọa độ/zoom; hủy không ghi thay đổi. |
| USER-05 | P1 | Mở lịch hoạt động, chuyển tháng và xem mức độ nghe. | Ô ngày, tooltip và màu mức nghe đúng; tháng tương lai không thể đi tiếp. |
| USER-06 | P1 | Kiểm tra UserInfo Tablet và trang chỉnh sửa hồ sơ. | Trang chỉnh sửa nằm trong Center, không thành popup; bio rộng theo preview, lịch full-width với ô lưới căn giữa. |
| USER-07 | P1 | Mở skeleton UserInfo rồi mô phỏng lỗi/mất mạng. | Skeleton khớp bố cục mới; lỗi có trạng thái thử lại, dữ liệu cũ không bị vỡ layout. |

## F. Tài khoản, thông báo, creator stats và quản trị

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| ACCOUNT-01 | P1 | Mở menu tài khoản, cài đặt và chọn ngôn ngữ. | Popup đúng tâm/chiều rộng, chọn ngôn ngữ đóng popup và nội dung dịch đồng bộ. |
| NOTI-01 | P1 | Mở Notifications, đổi tab và đánh dấu đã đọc. | Danh sách/tab/badge cập nhật; request đúng và lỗi có thông báo. |
| STATS-01 | P1 | Mở thống kê creator, click từng cột biểu đồ. | Tooltip hiển thị số liệu của đúng cột, kể cả cột cao nhất và các cột sát mép. |
| STATS-02 | P1 | Mở danh sách bài nổi bật và tải thêm nếu có. | Danh sách dùng style dọc chuẩn, nghệ sĩ và lượt nghe đồng bộ kiểu chữ, có dấu phân cách. |
| ADMIN-01 | P0 | Mở dashboard với admin/moderator và user thường. | Quyền truy cập, nội dung dashboard và tab moderation đúng role. |
| ADMIN-02 | P1 | Làm mới số liệu, đổi quyền user, ẩn/hiện nội dung. | API thành công thì UI cập nhật; API lỗi không hiển thị thành công giả. |
| ADMIN-03 | P1 | Mở log/notification/health và cuộn danh sách. | Dữ liệu phân trang, thời gian và trạng thái lỗi hiển thị đúng; không tràn bố cục. |

## G. Tải lên, YouTube và giới hạn yêu cầu

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| UPLOAD-01 | P0 | Tải bài hát hợp lệ kèm cover; kiểm tra trạng thái lỗi upload. | Upload hoàn tất một lần; item xuất hiện trong thư viện/Discovery theo trạng thái public. |
| UPLOAD-02 | P1 | Tải sai định dạng, vượt dung lượng hoặc thiếu file bắt buộc. | API trả lỗi 4xx phù hợp; không để lại bản ghi/tài nguyên mồ côi. |
| YT-01 | P1 | Preview/import video hoặc playlist YouTube hợp lệ. | Metadata, ảnh bìa và danh sách track khớp; import trùng được nhận diện. |
| YT-02 | P1 | Nhập URL sai host, ID sai, video private hoặc không embeddable. | Bị từ chối với thông báo đúng; không tạo item giả trong thư viện. |
| RATE-01 | P1 | Gửi vượt giới hạn API tổng và giới hạn auth/search/upload trong staging. | Trả 429 với `Retry-After`, `RateLimit-*`, body `RATE_LIMITED`; FE báo lỗi và không retry request ghi. |
| RATE-02 | P1 | Gửi request qua proxy cấu hình đúng và thử header forwarded không tin cậy. | Identity dùng IP theo cấu hình `TRUST_PROXY`; không thể giả mạo IP qua header khi proxy trust tắt. |

## H. Responsive và khả năng tiếp cận

| ID | Ưu tiên | Bước kiểm thử | Kết quả mong đợi |
| --- | --- | --- | --- |
| RESP-01 | P0 | Lặp các trang Auth, Discovery, Library, detail, UserInfo, Stats và Admin trên D/TP/TL/M. | Không màn hình trắng; các trang có nội dung và điều khiển thiết yếu. |
| RESP-02 | P1 | Kiểm tra các rail cuộn ngang ở TP và M. | Item đúng kích thước và một phần item kế tiếp còn nhìn thấy. |
| RESP-03 | P1 | Kiểm tra grid mới, UserInfo và trang edit ở Tablet dọc/ngang. | Grid Tablet đúng số cột theo thiết kế; không giữ kích thước Mobile quá nhỏ. |
| RESP-04 | P1 | Tab qua header, search, forms, menus, player controls và modal. | Focus indicator rõ, thứ tự hợp lý, không bị trap ngoài modal. |
| RESP-05 | P1 | Dùng screen reader tree/Accessibility pane trên Auth, Navbar, Player, biểu đồ và lịch. | Nút có accessible name; trạng thái phát/chọn/đọc được công bố; tooltip không che duy nhất thông tin. |
| RESP-06 | P1 | Kiểm tra Light/Dark mode, đặc biệt Liquid Glass của BottomBar và Navbar. | Độ trong/blur nhất quán; không có góc đục/mẻ hoặc đường viền thừa. |

## Cách chạy test tự động hiện có

```powershell
# Frontend unit tests
npm test

# Frontend production build
npm run build

# Backend unit tests; không chạy script kiểm tra database cũ ở root
npm test
```

Các case trên là bộ kiểm tra UI/API thủ công có thể chạy theo từng viewport. Khi thêm Playwright hoặc browser runner, dùng ID test ở trên làm tên test và chạy nhóm P0 trước; không dùng dữ liệu production hoặc tự động lặp thao tác ghi trên môi trường thật.

## Điều kiện đạt một đợt kiểm tra

- Tất cả P0 đạt trên bốn viewport.
- Không có lỗi Console hoặc lỗi API không được xử lý.
- Các lỗi phát hiện được ghi bằng ID test, viewport, bước tái hiện và ảnh chụp/network status.
- P1 không đạt phải có issue và mức ảnh hưởng trước khi chấp nhận bản phát hành.
