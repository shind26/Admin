# 🏢 Hệ Thống Quản Lý Căn Hộ & Phòng Trọ Kiều Giang (Web Admin PMS)

> **Hệ thống Quản lý Bất động sản Cho thuê (Property Management System - PMS)** chuyên sâu dành cho Ban Quản Lý chuỗi căn hộ, phòng trọ dịch vụ Kiều Giang.  
> Xây dựng trên nền tảng **Next.js 16 (App Router)**, **React 19**, **TypeScript**, và **PostgreSQL (Supabase)**.

## Thông tin hợp đồng và giá điện nước — ngày 01/12/2026

Thông tin Bên A trên web và bản in/PDF đã được đối chiếu theo app mobile:
đại diện Trịnh Mỹ Duyên, CCCD/nơi cấp, hotline, tên và địa chỉ cơ sở. Giữ nguyên
chữ ký đã lưu và dữ liệu riêng của Bên B.

Phần chốt giá điện nước **đã được chủ dự án duyệt và áp dụng SQL lên Supabase
ngày 01/12/2026; đã bật trên web cục bộ**:

- Migration đã áp dụng: `database/migrations/20261201_001_contract_utility_rates.sql`.
  Thêm `hop_dong.don_gia_dien`, `hop_dong.don_gia_nuoc` và ràng buộc giá hợp lệ.
  Chốt bốn hợp đồng `HD001`, `HD_GH01`, `HD83D2F279`, `HDEFED743F` ở điện
  3.500 đ/kWh, nước 20.000 đ/m³ theo xác nhận của chủ dự án. Không ghi đè giá
  khác đã có; không sửa hóa đơn, kỳ chỉ số hoặc bảng dịch vụ.
- `CONTRACT_RATES_ENABLED=true` trong `.env.local`. File cấu hình mẫu vẫn mặc
  định `false` để tránh bật ở môi trường chưa áp dụng SQL. Các bản triển khai
  khác cần cập nhật cấu hình và khởi động lại riêng; việc này chưa được thực hiện.
- Đã đối chiếu trước/sau trong giao dịch: hóa đơn, chi tiết hóa đơn, phiếu thu,
  kỳ chỉ số, chi tiết dịch vụ, bảng dịch vụ, thông tin hợp đồng ngoài hai cột
  mới và quyền/RLS các bảng giữ nguyên. Không tạo hợp đồng/hóa đơn thử.
- Khi bật: hai luồng tạo hợp đồng trên web chốt giá danh mục ngay trong cùng
  giao dịch. Sửa giá danh mục chỉ ảnh hưởng hợp đồng tạo sau đó; không có trường
  sửa giá điện/nước trong trình sửa hợp đồng. Hóa đơn điện nước, cập nhật kỳ,
  thanh lý và thông tin giá trên hợp đồng cùng dùng hai giá đã chốt.
- Hợp đồng thiếu giá bị chặn tính tiền, không tự lấy giá danh mục hoặc giá dự
  phòng. Không tự điều chỉnh giá hợp đồng khi gia hạn/chuyển phòng. Mọi thay đổi
  giá đã thỏa thuận cần một quy trình được hai bên chấp thuận riêng.
- Sau đó chủ dự án đã yêu cầu cập nhật app mobile: model hợp đồng, điện nước,
  thông tin chuyển phòng, hợp đồng/PDF và phụ lục đã đọc hai giá của hợp đồng.
  Không dùng giá danh mục hoặc giá cố định để thay giá thiếu; thiếu giá hiển thị
  thông báo tiếng Việt, chặn tính tiền/xuất PDF cần giá và cho phép tải lại.
  Hóa đơn lịch sử tiếp tục đọc số tiền/chi tiết đã lưu. Không sửa Supabase thêm.
- Đã qua 23 kiểm thử model/tính tiền/giao diện với HTTP giả lập; phân tích Flutter
  không có lỗi (còn các cảnh báo/lưu ý cũ). Đã build/cài/mở bản debug trên Android
  Pixel 4 API 30. Không đăng nhập hoặc tạo dữ liệu thử trên Supabase. File thử và
  ảnh kiểm tra tạm đã dọn; bản APK nằm trong thư mục build của dự án mobile.

## Xử lý cọc giữ chỗ

Theo yêu cầu ngày 02/12/2026, đã hủy phần chuẩn bị lịch tự động mất cọc; SQL
chưa từng được áp dụng lên Supabase. Cọc đã nhận chỉ được xử lý bằng thao tác
Tịch thu/Hoàn cọc của quản trị, kể cả khi đã quá ngày giữ chỗ. Đã bỏ cả nhánh tự
mất cọc khi mở web trước đây; phòng có phiếu đã nhận cọc không tự mở do quá hạn.
Phiếu QR chưa thanh toán vẫn hết hạn theo thời gian thanh toán như trước.
Giữ các kiểm tra thủ công để không mở nhầm phòng đang thuê/còn phiếu khác.

## Xóa khách chỉ có phiếu cọc đã hủy

- Mã web cho phép xóa hồ sơ không có hợp đồng, sự cố, phương tiện hoặc đăng ký
  khách qua đêm, nếu tất cả phiếu giữ chỗ của khách đều đã hủy.
- Giữ phiếu cọc, số tiền và ghi chú; bổ sung tên, số điện thoại, mã khách vào ghi chú
  lịch sử trước khi tách liên kết và xóa hồ sơ, trong cùng một giao dịch.
- Quản lý chỉ xóa khách có phiếu thuộc tòa được giao; hồ sơ có phiếu ở nhiều tòa
  cần Admin xử lý. Không xóa tài khoản app hoặc lịch sử nhắn tin.
- Migration `20261202_001_delete_tenant_cancelled_deposit.sql` đã được chủ dự án
  phê duyệt và áp dụng lên Supabase ngày 02/12/2026: cho phép `giu_cho.ma_khach`
  rỗng chỉ khi phiếu đã hủy. Đã xác minh constraint có hiệu lực, khóa ngoại giữ nguyên,
  số dòng và dấu kiểm tra toàn bộ dữ liệu khách/phiếu cọc không đổi trước/sau.
  Nếu một môi trường khác chưa kích hoạt, thao tác dừng an toàn và báo tiếng Việt;
  không tự chạy migration.
- Đạt 20 ca PostgreSQL cục bộ, gồm giữ lịch sử, chặn liên kết còn hiệu lực,
  giới hạn tòa và hoàn tác khi lỗi. Dữ liệu thật chưa bị sửa/xóa trong đợt này.

## Sửa lịch sử phiếu thu trên mobile

- Đã bỏ việc tự xóa hoặc loại phiếu thu theo số lượng/số tiền khi mở lịch sử hóa đơn.
  Giữ tất cả phiếu, kể cả đang chờ hoặc đã hủy; không dùng số phiếu để suy ra số đợt.
- Chỉ cộng tiền từ trạng thái đã xác nhận, đã khớp lệnh hoặc đã thanh toán.
  Số thu vượt được hiển thị để đối chiếu; không cắt tổng hoặc xóa chứng từ.
- Xem biên lai từ lịch sử sử dụng chế độ chỉ đọc, không tự tạo lại phiếu thu.
  Bộ lọc và nhãn hoàn tất dùng cùng cách tính; phiếu chờ/hủy hiện đúng trạng thái.
- Đạt 10 ca kiểm thử Flutter với Supabase giả: giữ đủ ba phiếu, hai phiếu cùng số tiền,
  thu vượt, phiếu xác nhận trên hóa đơn chưa cập nhật, phiếu chờ/hủy, ba trạng thái
  thu hợp lệ và xem lại biên lai không phát sinh lệnh ghi. Không sửa Supabase thật
  hoặc thay đổi lựa chọn thanh toán tối đa hai đợt trong bản sửa này.

## Sửa xử lý CCCD trùng trên mobile

- Bỏ thao tác xóa CCCD trên hồ sơ khác tại bàn giao và chỉnh sửa hồ sơ. Kiểm tra
  CCCD trước khi tải ảnh/lưu ở cả ba màn hình: bàn giao, chỉnh sửa hồ sơ, cập nhật
  thông tin cá nhân. Khi trùng, dừng và yêu cầu kiểm tra hoặc liên hệ quản lý;
  không chuyển CCCD, không tự hợp nhất hoặc xóa thông tin khách khác.
- Dùng chung hàm kiểm tra/lưu hồ sơ. Vẫn cho giữ CCCD của chính hồ sơ hiện tại;
  lệnh cập nhật giới hạn đúng mã khách, dừng nếu hồ sơ không tồn tại. Lỗi UNIQUE
  khi lưu đồng thời được báo tiếng Việt; không thử xóa hồ sơ xung đột rồi lưu lại.
- Đã xác minh chỉ đọc Supabase có sẵn `khach_thue_cccd_key UNIQUE (cccd)`;
  không cần migration. Đạt 13 kiểm thử với máy chủ giả, có đủ ba màn hình,
  tự giữ CCCD, xung đột đồng thời, thiếu hồ sơ và lỗi mạng. Không sửa dữ liệu
  hoặc cấu trúc Supabase trong đợt này.

## Sửa tìm hợp đồng trên mobile

- Bỏ việc tự lấy `HD001` khi không tìm thấy hợp đồng, cùng các mã hợp đồng thay thế
  trong màn hình chi tiết/chữ ký/PDF. `HD001` vẫn mở bình thường nếu thuộc khách.
- Tìm theo hồ sơ của tài khoản đang đăng nhập và liên kết đại diện/người ở cùng.
  Mã truyền vào cũng phải thuộc khách; không dùng mã đó để tải thẳng dữ liệu ngoài phạm vi.
  Khi không truyền mã, ưu tiên hợp đồng còn hiệu lực rồi đến hợp đồng gần nhất của khách.
- Thiếu hồ sơ/hợp đồng dừng trước khi tải chi tiết, phụ lục hoặc chữ ký. Lỗi mạng
  hiện thông báo tiếng Việt; không quay sang hợp đồng mẫu. Đổi tài khoản/trạng thái
  làm mất màn hình dữ liệu cũ và không hiển thị phản hồi muộn của tài khoản trước.
- Đạt 18 kiểm thử tra cứu/giao diện bằng Supabase giả, có cả hợp đồng `HD001` hợp lệ,
  mã của người khác, người ở cùng, nhiều hồ sơ liên kết, lỗi mạng và đổi tài khoản.
  Không sửa dữ liệu hay cấu trúc Supabase. Đây là kiểm soát luồng đọc trong app;
  không thay thế việc sửa RLS/phân quyền dữ liệu máy chủ đã được ghi nhận riêng.

## Sửa thanh toán ghi nhầm chỉ số điện nước trên mobile

- Bỏ việc lấy bản ghi chỉ số mới nhất toàn hệ thống rồi cập nhật cố định vào phòng
  `P203` sau thanh toán. Luồng thanh toán không đọc/ghi bảng chỉ số hoặc bảng phòng;
  vẫn ghi nhận hóa đơn và phiếu thu như trước.
- Đạt 5 kiểm thử giao diện với máy chủ giả: thanh toán toàn bộ cho `P303`, `P101`,
  `P203`, đợt đầu và phần còn lại. Xác minh đúng hóa đơn, số tiền, trạng thái và
  chỉ số mọi phòng giữ nguyên. Không sửa dữ liệu hay cấu trúc Supabase.

## Chỉ cập nhật chỉ số phòng sau khi quản trị duyệt

- Mobile không ghi bảng phòng khi tải màn hình điện nước hoặc gửi chỉ số. Khách
  chỉ tạo bản ghi `Chờ duyệt`; web giữ bước cập nhật phòng khi quản trị duyệt.
- Chỉ đọc lịch sử đúng hợp đồng, không tải toàn bộ kỳ của các khách khác. Mốc số
  lấy từ phòng; nếu thiếu, chỉ dự phòng bằng kỳ trước đã duyệt, bỏ qua chờ/từ chối.
- Gửi chỉ tạo mới, không upsert ghi đè bản ghi đã có; ảnh có đường dẫn riêng cho
  từng lần gửi. Gửi trùng báo người dùng tải lại trạng thái bằng tiếng Việt.
- Đạt 12 kiểm thử Flutter với HTTP giả: các trạng thái hiện tại/kỳ trước, thiếu
  số phòng, hợp đồng khác, lỗi tải, gửi chờ duyệt và xung đột trùng kỳ. Không thay
  đổi cấu trúc hoặc dữ liệu Supabase thật; không sửa dữ liệu bị ảnh hưởng trước đây.

## Thông báo lỗi dễ hiểu cho người dùng — rà soát ngày 03/12/2026

- Mobile: thay lỗi ngoại lệ trực tiếp trong đổi/quên mật khẩu, gửi/xóa sự cố,
  xác nhận bàn giao, ký hợp đồng, xuất PDF hợp đồng/phụ lục, gửi/hủy yêu cầu
  chuyển/trả phòng, đăng ký/hủy lưu trú, đặt/hủy lịch hẹn/đặt cọc, xác nhận cọc,
  thêm/xóa phương tiện và mở Zalo/cuộc gọi. Giữ nội dung người dùng nhập khi lỗi.
- Bỏ hướng dẫn khách tắt RLS/chỉnh quyền bảng Supabase. Lỗi quyền truy cập hiện
  hướng dẫn liên hệ ban quản lý; lỗi mạng, phiên đăng nhập, trùng thông tin và
  quyền máy ảnh có thông báo tiếng Việt riêng. Chỉ các lỗi nghiệp vụ do app tự
  tạo mới được giữ nguyên nội dung; không dùng chuỗi ngoại lệ thô làm thông báo.
- VNPay không hiện mô tả lỗi kỹ thuật của WebView. Lỗi gửi SMS không đưa thông báo
  nhà cung cấp/mã HTTP lên giao diện. Không thay đổi cơ chế OTP/thanh toán.
- Nhắn tin mobile/web và tải ảnh phòng trên web chỉ nhận thông báo lỗi API nằm
  trong danh sách tiếng Việt đã xác định; phản hồi lạ dùng hướng dẫn thử lại.
  API thông báo web thay “Lỗi máy chủ” bằng hướng dẫn tải lại đơn giản.
- Flutter có giao diện thay thế tiếng Việt khi dựng widget lỗi; chi tiết chẩn
  đoán vẫn ở log, không đưa lên màn hình. Không thay đổi phân quyền Supabase.
- Đạt 28 kiểm thử Flutter bằng dữ liệu/HTTP giả, gồm giao diện mật khẩu, sự cố
  và widget lỗi. Bộ lọc web chặn 7 mẫu không an toàn, giữ 54 thông báo hợp lệ;
  TypeScript và ESLint các file web thay đổi đạt. Phân tích toàn bộ Flutter
  không có lỗi; vẫn còn cảnh báo/lưu ý về mã hiện có. Không ghi dữ liệu Supabase.
- Thay đổi web nằm trong mã cục bộ, cần deploy bản web mới để áp dụng trên Vercel.

## Tải PDF hợp đồng chưa ký trên mobile — 06/12/2026

- Lối mở hợp đồng từ hồ sơ/trang chủ không kết luận “chưa có” chỉ vì dữ liệu màn
  hình chưa tải, không truyền mã mẫu HD001. Tra cứu lại hợp đồng đúng tài khoản.
- Mỗi lần xuất PDF tải lại hợp đồng đã lưu và kiểm tra quyền tài khoản. Lỗi mạng
  được phân biệt với trường hợp thực sự chưa có hợp đồng; không xuất tài liệu mẫu.
- Cho tải hợp đồng chưa đủ chữ ký: mỗi trang có nhãn “CHƯA KÝ”, ghi rõ bên chưa ký,
  ô chữ ký còn thiếu hiện “Chưa ký”, tên file có hậu tố `_CHUA_KY`. Bản đã đủ chữ ký
  không có nhãn này. Dùng giá thuê, tiền cọc và đơn giá điện nước đã lưu của hợp đồng.
- Đọc/xuất hợp đồng không tự chèn chữ ký Bên A, không tự cập nhật hợp đồng/phòng
  theo phụ lục. Chỉ sử dụng chữ ký đã lưu; chữ ký hỏng/lỗi tải báo thử lại an toàn.
- Đạt 13 kiểm thử Flutter với HTTP giả: chưa ký, thiếu A/B, đủ hai bên, tải lại
  giá mới, lỗi mạng, chưa có hợp đồng, hợp đồng khác, HD001 hợp lệ, người ở cùng,
  thiếu đơn giá, chữ ký hỏng và đổi tài khoản. Đã đọc lại 5 file PDF thật để kiểm tra
  nhãn trên từng trang, thông tin hợp đồng và các mức giá; file/dữ liệu đều giả lập.
  Không thay đổi cấu trúc hoặc dữ liệu Supabase; file kiểm thử được dọn sau kiểm tra.

## Hiển thị chỉ số bàn giao cho khách mới — 06/12/2026

- Màn hình điện nước tra lại hợp đồng của tài khoản đang đăng nhập và lấy phòng
  từ hợp đồng, bỏ mã phòng/hợp đồng mẫu trong các lối mở màn hình này.
- Khách chưa có kỳ điện nước vẫn xem được mốc điện/nước bàn giao đã lưu của phòng.
  Thiếu đơn giá không che mốc chỉ số; chỉ chờ xác nhận đơn giá trước khi chốt kỳ.
  Giá trị 0 đã ghi nhận hiển thị bình thường; giá trị rỗng hiện “Chưa ghi nhận”,
  không dùng số mẫu 210/36 hoặc tự suy đoán bằng 0 để chốt chỉ số.
- Giải thích ngay tại mốc bàn giao: khi nhận phòng thanh toán cọc và tháng tiền nhà
  đầu tiên, điện nước tính theo sử dụng và thu ở kỳ sau. Không tự tạo/đổi hóa đơn
  lúc xem mốc. Gửi chỉ số vẫn chỉ tạo Chờ duyệt, không cập nhật phòng hoặc hóa đơn.
- Đạt 13 kiểm thử Flutter/HTTP giả: khách mới, thiếu giá, số 0, thiếu một/hai mốc,
  bản ghi chờ/từ chối, mốc kỳ hiện tại, phòng truyền vào bị cũ, tự tìm hợp đồng,
  hợp đồng người khác, lỗi mạng và gửi chỉ số. Không thay đổi cấu trúc/dữ liệu
  Supabase; không tự tạo hai hóa đơn đầu kỳ hoặc ghi bù mốc bàn giao vào dữ liệu thật.

## Làm mới phòng sau khi web duyệt chuyển phòng — 06/12/2026

- Mobile tải lại hợp đồng thuộc tài khoản đang đăng nhập, không tái dùng hợp đồng
  trong bộ nhớ khi làm mới. Phòng/tòa nhà/giá thuê/tài sản lấy theo dữ liệu đã lưu.
- Bỏ việc home và màn hình tiến độ tự sinh phụ lục, đổi phòng/giá thuê/trạng thái
  từ yêu cầu hoặc phụ lục cũ. Phụ lục cũ không được ghi đè kết quả web đã duyệt.
- Làm mới khi quay lại app; Realtime cập nhật hợp đồng hiện tại; kiểm tra dự phòng
  mỗi 15 giây lúc ở foreground. Nếu hợp đồng không đổi, không tải lại toàn bộ phòng.
  Phản hồi cũ về muộn không được ghi đè trạng thái của lần tải mới hơn.
- Đạt 12 kiểm thử Flutter/HTTP giả: dữ liệu cache, phòng/giá/tòa/tài sản, phụ lục
  cũ, nhiều lần chuyển, polling, quay lại app, dừng polling nền, hợp đồng bị gỡ,
  lỗi mạng/thử lại và phản hồi về muộn. Không thực hiện chuyển phòng thật khi test.
- Đối chiếu Supabase chỉ đọc thấy HD001 đang ở P105, trong khi yêu cầu
  YCCP_46787735 và phụ lục PL9D37A014 đã duyệt sang P303, ngày hẹn 01/01/2027.
  Giá đã duyệt 4.200.000 đ/tháng; tiền cọc hiện đã là 4.200.000 đ, không cộng lại.
  Chủ dự án đã duyệt áp dụng ngay ngày 06/12/2026. Đã chạy
  `database/repairs/20261206_restore_hd001_approved_transfer.sql` trong giao dịch:
  HD001 -> P303, giá thuê 4.200.000 đ; P105 Trống, P303 Đang thuê. Giữ nguyên cọc
  4.200.000 đ. Đã đối chiếu dấu kiểm tra toàn bộ hóa đơn/chi tiết/phiếu thu/phụ lục/
  yêu cầu/giữ chỗ/hồ sơ khách, hợp đồng và phòng khác: không thay đổi. Không đổi
  lịch hẹn đã lưu; quy tắc đã thống nhất là duyệt chuyển phòng thì áp dụng ngay.

## Nhắn tin văn bản — web quản trị và app khách

Trang `/tin-nhan` và API `/api/messages` dành cho quản trị; app khách dùng API
`/api/mobile/messages`. Chỉ hỗ trợ văn bản tối đa 2.000 ký tự, chưa có ảnh, file
hoặc thông báo đẩy.

### Kết nối app khách (02/12/2026)

- App: Trang chủ → Lối tắt → **Tin nhắn với quản lý**. Mỗi khách chỉ thấy hội thoại
  của chính mình, tách theo tòa. Chọn tòa để bắt đầu, kể cả khi chưa có tin nhắn.
- Không có form mật khẩu riêng trong màn hình chat. Sau khi đăng nhập app bằng
  mật khẩu, app tạo phiên chat trong nền bằng chính lần nhập đó (tối đa 8 giây,
  không chặn đăng nhập app). Mở chat chờ tác vụ này nếu còn đang chạy. Backend
  vẫn kiểm tra mật khẩu, vai trò khách, trạng thái hoạt động và đổi mật khẩu ban đầu.
  Đổi mật khẩu trong app cũng làm mới phiên chat bằng mật khẩu vừa nhập;
  không lưu mật khẩu/hash. Phiên nhớ đăng nhập dùng refresh token bảo mật.
  Phiên cũ chưa có token, token hết hạn hoặc bị thu hồi sẽ chuyển tới đăng nhập
  app, không yêu cầu mật khẩu trong chat. Luồng OTP hiện tại chưa có chứng thực
  OTP phía API chat; OTP chỉ dùng lại được token chat đã xác thực trước đó,
  nếu không cần đăng nhập app bằng mật khẩu. Không cấp token từ mã tài khoản đơn thuần.
  Đạt 14 ca kiểm thử Flutter cục bộ về đăng nhập một lần, khôi phục phiên, đổi
  tài khoản/đăng xuất khi đang xác thực, mở chat trực tiếp và xử lý lỗi máy chủ.
- Chat nhận ba vai trò khách đang tồn tại: `KhachThue`, `Đại diện hợp đồng`,
  `Thành viên ở cùng`. Hai nhãn sau được app ghi khi bàn giao. Mobile, danh sách
  khách của quản trị và API dùng cùng phạm vi vai trò; bên gửi là khách được ghi
  chuẩn `KhachThue` trong bảng tin nhắn. Vẫn kiểm tra chủ hội thoại, trạng thái
  hoạt động và mật khẩu ở máy chủ; không đổi vai trò hoặc dữ liệu tài khoản.
  Bản sửa đã đạt 20 ca API/PostgreSQL và 10 ca model/giao diện Flutter cục bộ.
- Kiểm tra vận hành sau phản ánh lỗi: tiến trình `next dev` cũ giữ mã khác nhau
  giữa route cấp phiên và route tải hội thoại. Đã tái hiện session trả 403 cho hai
  vai trò sau bàn giao trong khi inbox trả 200. Khởi động lại máy chủ cục bộ đã
  đồng bộ mã; 7 kiểm tra trực tiếp đạt (session/inbox cho cả ba vai trò và chặn
  truy cập chưa đăng nhập). Không ghi dữ liệu Supabase. Sau thay đổi xác thực,
  cần kiểm tra các route trên máy chủ đang chạy, không chỉ build và kiểm thử giả lập.
- Access token hạn 1 giờ, refresh token hạn 7 ngày, có chữ ký riêng theo mục đích;
  mỗi yêu cầu kiểm tra lại tài khoản và dấu mật khẩu. Khóa tài khoản, đổi mật khẩu
  hoặc đổi vai trò sẽ chặn phiên cũ. Không đưa mật khẩu/hash vào phản hồi hoặc
  bộ nhớ phiên. Nếu bật ghi nhớ đăng nhập, token lưu bằng `flutter_secure_storage`;
  nếu không, chỉ giữ trong RAM. Đăng xuất xóa phiên chat và bản nháp.
- Danh sách tự cập nhật khoảng 10 giây, hội thoại khoảng 5 giây khi app hiển thị.
  Có phân trang, số chưa đọc, gửi lại cùng UUID để tránh trùng tin, và giữ bản nháp/
  tin chờ gửi trong RAM. Chưa có hàng đợi gửi nền hoặc lưu nháp qua lần tắt app.
- Cần bật cả `MESSAGING_ENABLED=true` và `MOBILE_MESSAGING_ENABLED=true` ở máy chủ.
  Đã bật trong `.env.local` của máy phát triển; cấu hình mẫu vẫn tắt mặc định.
  Android emulator debug dùng `http://10.0.2.2:3000`; máy chủ web cần đang chạy.
  Khi triển khai thật, build app với
  `--dart-define=MESSAGING_API_URL=https://<ten-mien-web-quan-tri>`.
  Bản release yêu cầu HTTPS; địa chỉ localhost không dùng được trên điện thoại ngoài máy phát triển.
- Dùng nguyên schema `messaging` hiện có. Đợt tích hợp mobile không chạy migration,
  sửa quyền hoặc tạo dữ liệu thử trên Supabase. Kiểm thử dùng PostgreSQL trong RAM
  và HTTP giả: 18 ca backend và 13 ca Flutter đạt; bản debug đã cài và chạy trên Pixel 4 (Android 11).

- **Đã được chủ dự án phê duyệt và áp dụng SQL lên Supabase ngày 30/11/2026.**
  Khi tạo xong, cả bốn bảng đều trống; đã xác minh RLS và quyền chặn client trực tiếp. Metadata
  bảng/quyền của `public`, `auth`, `storage` được đối chiếu trước/sau và giữ nguyên.
  Lần tạo cấu trúc không tạo tài khoản hoặc dữ liệu chat. Lần kiểm thử gửi tin thật
  sau đó được chủ dự án duyệt riêng và đã xóa sạch toàn bộ dữ liệu thử.
  Mọi thay đổi Supabase tiếp theo vẫn phải được chủ dự án phê duyệt trước.
- File đã áp dụng: `database/migrations/20261130_001_private_messaging.sql`.
  File chỉ tạo schema riêng `messaging` và bốn bảng `threads`, `messages`, `reads`,
  `send_limits`, cùng index/quyền trong schema đó. Không sửa dữ liệu hay quyền của
  các bảng nghiệp vụ hiện có trong `public`, `auth` hoặc `storage`.
- `MESSAGING_ENABLED=false` là mặc định trong file cấu hình mẫu. Theo yêu cầu bật
  web ngày 30/11/2026, `.env.local` trên máy phát triển đã đặt `MESSAGING_ENABLED=true`;
  các biến khác giữ nguyên. Web đã bật và kiểm tra tại `http://127.0.0.1:3000/tin-nhan`.
  Việc này không tự bật chức năng trên một bản triển khai/hosting khác.
- Client không đọc/ghi trực tiếp bảng chat. Backend dùng kết nối PostgreSQL riêng,
  kiểm tra phiên quản trị đang hoạt động, yêu cầu đã đổi mật khẩu và giới hạn tòa ở
  từng API. Quản lý chưa gán tòa bị chặn; Admin được xem tất cả. Schema mới bật RLS,
  không cấp policy hoặc quyền cho `anon`/`authenticated`; không thêm schema này vào
  danh sách Exposed schemas của Supabase Data API.
- Mỗi khách có một cuộc trò chuyện trong mỗi tòa. Chuyển sang tòa khác tạo luồng
  riêng, không chuyển lịch sử tòa cũ cho khách mới hoặc quản lý tòa khác.
- Danh sách bên trái hiện sẵn khách thuê trong phạm vi quản lý, kể cả chưa có hội
  thoại, khách cũ hoặc chưa có tài khoản ứng dụng. Khách có hợp đồng ở nhiều tòa
  hiện riêng tại từng tòa, ưu tiên phòng đang ở rồi đến hợp đồng gần nhất trong
  tòa đó; Admin xem cả khách chưa gán phòng. Khách chưa
  có tài khoản hoặc chưa xác định được tòa vẫn hiện cùng lý do chưa thể nhắn.
  Tải danh sách chỉ đọc dữ liệu, không tạo hội thoại hàng loạt. Chọn khách có tài
  khoản sẽ mở lại hội thoại có sẵn hoặc tạo một hội thoại để bắt đầu nhập tin.
  Tin gần nhất lên trước; khách chưa có tin sắp theo tên, có tìm kiếm và phân trang.
- Mỗi nhân viên có mốc đã đọc riêng. Tải lịch sử 50 tin/lần; tự tải tin mới khoảng
  5 giây, danh sách khoảng 10 giây khi trang hiển thị và có mạng. Không mở Realtime
  publication/channel hoặc thêm cấu hình Supabase trong giai đoạn này.
- Gửi lại dùng cùng UUID, lưu nguyên tử với con trỏ tin cuối; giới hạn 30 tin/phút
  cho một tài khoản trên mọi cuộc trò chuyện. POST kiểm tra Origin và kích thước JSON.
  Nội dung hiển thị dạng văn bản thuần, không chạy HTML. Tin gửi lỗi và bản nháp chỉ
  giữ trong bộ nhớ trang, mất khi đóng/tải lại trang; chưa lưu nội dung vào localStorage.
- Bản web chỉ gửi với vai trò Admin/QuanLy. Mobile dùng API xác thực Bearer riêng;
  không mở API quản trị cho tài khoản khách hoặc khóa công khai.
- Máy chủ kiểm tra lại tài khoản khách trước khi lưu tin mới. Nếu tài khoản bị
  xóa hoặc đổi vai trò, tin mới bị từ chối; tin cũ vẫn giữ để tra cứu.
- Các yêu cầu tải tin/danh sách hết thời gian chờ sau 15 giây, gửi tin sau 30 giây,
  kể cả khi có tín hiệu hủy lúc chuyển cuộc trò chuyện. Tải tin tự thử lại ở kỳ
  cập nhật tiếp theo và hiển thị thông báo tiếng Việt khi kết nối chậm.

**Phạm vi hiện tại:** chủ dự án yêu cầu chỉ làm nhắn tin, chưa xử lý các lỗi khác.
Phần này không thay đổi cơ chế đăng nhập hoặc quyền các bảng `public` đã có; những
giới hạn bảo mật đã ghi nhận vẫn tồn tại. Lần phê duyệt SQL này chỉ tạo cấu trúc chat,
chưa bật chức năng. Sau đó chủ dự án đã yêu cầu bật và kiểm tra web; cờ ở web cục bộ
đã bật. Chủ dự án đã duyệt riêng việc tạo 1 hội thoại và 2 tin thử rồi xóa sạch.
Những thay đổi Supabase hoặc đợt tạo dữ liệu thử khác vẫn cần được duyệt trước.

Trình tự công việc: (1) xác thực/quyền và SQL cục bộ → (2) giao diện web →
(3) gửi/nhận và chưa đọc → (4) kiểm thử cục bộ/dọn file thử → phê duyệt và tạo cấu
trúc Supabase (đã xong) → bật web và kiểm tra chỉ đọc (đã xong) → kiểm thử gửi/lưu
tin thật và xóa dữ liệu tạm (đã xong) → tích hợp mobile (đã hoàn thành kiểm thử cục bộ ngày 02/12/2026).

Kiểm thử cục bộ ngày 30/11/2026: 40 ca PostgreSQL/API/phân quyền, 10 ca phiên web
và chữ ký HMAC, 19 ca trình duyệt trên bản production với PostgreSQL/tài khoản giả.
Đã kiểm tra gửi lại khi mất phản hồi không tạo trùng, không bỏ sót tin khách khi đang
gửi, lịch sử phân trang, mất mạng, nội dung giống HTML được hiện như chữ, dark mode,
laptop/tablet/mobile và thông báo hết phiên. Đã kiểm tra cấu trúc/quyền trên Supabase
thật sau khi tạo bảng. Ở thời điểm 30/11 chưa tích hợp mobile;
đợt kiểm thử mobile ngày 02/12 được ghi riêng ở trên.
Không giữ lại tài khoản/dữ liệu/file thử của bộ kiểm thử cục bộ.

Kiểm tra web đã bật với tài khoản admin thật: 11 kiểm tra chỉ đọc đạt, gồm API hộp
thư/danh sách khách, lọc chưa đọc, tìm kiếm, chặn chưa đăng nhập, phản hồi lỗi hợp lệ,
hộp thoại chọn khách, dark mode và màn hình nhỏ. Có 2 khách đủ điều kiện theo truy
vấn hiện tại. Đã đối chiếu cả bốn bảng chat trước/sau: không thêm dòng dữ liệu.
Sau khi được duyệt, đã tạo 1 hội thoại, gửi 2 tin từ web, xác nhận lưu trong Supabase
và tải lại lịch sử thành công. Đã xóa hội thoại, tin nhắn, mốc đã đọc và bộ đếm thử.
Ba kiểm tra cuối xác nhận web/API trở về trạng thái sạch, cả bốn bảng chat có 0 dòng
và trang không có lỗi JavaScript. Không thay đổi dữ liệu nghiệp vụ cũ.
Đang chạy bản production cục bộ; lớp công cụ phát triển Next.js từng che thao tác
trong lượt chạy dev, nên các kiểm tra giao diện thật được hoàn tất trên production.

Cập nhật danh sách khách: 18 kiểm tra PostgreSQL giả về khách chưa có hội thoại,
khách cũ/chưa có app, phân tòa, chuyển phòng, phân trang và tái sử dụng hội thoại;
9 kiểm tra trình duyệt trên web thật (5 khách hiện tại), các thao tác ghi được mô
phỏng. Đã đối chiếu bốn bảng chat trước/sau và giữ nguyên dữ liệu. Không áp dụng
SQL mới, không tạo dữ liệu thử trên Supabase trong lần cập nhật này.

Lượt build cũng báo cảnh báo bảo mật cho Next.js 16.4.2. Chưa nâng cấp thư viện trong
phạm vi này; cần xác minh bản vá tương thích trước khi phát hành ra môi trường thật.

---

## 📋 Mục lục

1. [Yêu cầu môi trường (Prerequisites)](#-yêu-cầu-môi-trường-prerequisites)
2. [Cài đặt & Cấu hình biến môi trường](#-cài-đặt--cấu-hình-biến-môi-trường)
3. [Cách chạy dự án (Getting Started)](#-cách-chạy-dự-án-getting-started)
4. [Cấu trúc Thư mục & Chức năng từng File (Directory Structure)](#-cấu-trúc-thư-mục--chức-năng-từng-file)
   - [1. Thư mục `src/app` (Các trang & Routes)](#1-thư-mục-srcapp-các-trang--routes)
   - [2. Thư mục `src/lib` (Hạt nhân logic & Tiện ích)](#2-thư-mục-srclib-hạt-nhân-logic--tiện-ích)
   - [3. Thư mục `src/components` (Giao diện dùng chung)](#3-thư-mục-srccomponents-giao-diện-dùng-chung)
   - [4. Thư mục `scripts` (Công cụ DB & Migration)](#4-thư-mục-scripts-công-cụ-db--migration)
5. [Các luồng nghiệp vụ cốt lõi (Core Business Flows)](#-các-luồng-nghiệp-vụ-cốt-lõi)
6. [Cơ chế Phân quyền Quản trị (Multi-Property Scope)](#-cơ-chế-phân-quyền-quản-trị)
7. [Lưu ý kỹ thuật quan trọng](#-lưu-ý-kỹ-thuật-quan-trọng)

---

## ⚙️ Yêu cầu môi trường (Prerequisites)

- **Node.js**: Phiên bản `>= 18.18.0` (Khuyến nghị **Node.js 20 LTS** hoặc **22 LTS**).
  Node.js (Bản LTS 20 hoặc 22): Tải file cài đặt tại nodejs.org
  (chọn nút bên trái: LTS Recommended for Most Users). Khi cài đặt cứ bấm Next cho đến khi hoàn tất (Node.js đã tự kèm theo công cụ npm).
- **Trình quản lý gói**: `npm` (mặc định đi kèm Node.js) hoặc `pnpm`/`yarn`.
- **Cơ sở dữ liệu**: PostgreSQL phiên bản `>= 14` (Dự án được tối ưu trực tiếp cho **Supabase Database**).
- **Hệ điều hành**: Windows, macOS hoặc Linux.

---

## 🔑 Cài đặt & Cấu hình biến môi trường

### 1. Cài đặt các gói phụ thuộc (Dependencies)

Mở terminal tại thư mục gốc của dự án (`d:/2`):

```bash
npm install
```

### 2. Cấu hình file `.env.local`

Tạo file `.env.local` ở thư mục gốc (dựa trên mẫu `.env.example`):

```bash
cp .env.example .env.local
```

Cập nhật các biến sau trong `.env.local`:

```env
# 1. Chuỗi kết nối PostgreSQL (Lấy từ Supabase: Project Settings → Database → Connection string)
# Ưu tiên cổng 5432 hoặc 6543 (Session/Transaction pooler)
DATABASE_URL=postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres

# 2. Chuỗi bí mật ký Token phiên đăng nhập (Tối thiểu 32 ký tự ngẫu nhiên)
SESSION_SECRET=kieu-giang-pms-super-secret-key-32-chars-long-random

# 3. Supabase Storage API (Dùng để upload & xóa ảnh thực tế của phòng)
# Lấy tại: Supabase Dashboard → Project Settings → API
SUPABASE_URL=https://[PROJECT-REF].supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...[KHÓA_SERVICE_ROLE]

# 4. Tên Bucket chứa ảnh phòng trên Supabase Storage (chế độ Public)
SUPABASE_STORAGE_BUCKET=room-photos
```

### 3. Kiểm tra kết nối cơ sở dữ liệu

Chạy lệnh kiểm tra kết nối tới Supabase:

```bash
npm run db:check
```

Nếu terminal thông báo kết nối thành công và in ra danh sách bảng, hệ thống đã sẵn sàng hoạt động.

---

## 🚀 Cách chạy dự án (Getting Started)

### 1. Môi trường phát triển (Development)

Khởi chạy máy chủ phát triển cục bộ với Turbopack:

```bash
npm run dev
```

> **Mẹo cho Windows PowerShell**: Nếu gặp lỗi Execution Policy chặn script `.ps1`, hãy chạy bằng lệnh:
>
> ```powershell
> npm.cmd run dev
> ```

- Mở trình duyệt và truy cập: **[http://localhost:3000](http://localhost:3000)**
- Trang sẽ tự động điều hướng tới `/login` nếu bạn chưa đăng nhập.

### 2. Biên dịch & Đóng gói sản phẩm (Production Build)

Biên dịch tối ưu hóa toàn bộ hệ thống với tính năng **Partial Prefetching (PPR)** và kiểm tra TypeScript:

```bash
npm run build
# hoặc trên Windows PowerShell:
npm.cmd run build
```

Khởi chạy máy chủ Production sau khi build:

```bash
npm run start
# hoặc:
npm.cmd run start
```

---

## 📂 Cấu trúc Thư mục & Chức năng từng File

```
d:/2/
├── .env.example                # File mẫu cấu hình biến môi trường
├── package.json                # Khai báo thư viện & scripts
├── next.config.ts              # Cấu hình Next.js (Cache, PPR, Images)
├── tsconfig.json               # Cấu hình TypeScript
├── src/
│   ├── proxy.ts                # Middleware/Proxy Edge bảo vệ phiên & xử lý Date an toàn
│   ├── app/                    # Next.js App Router (Giao diện & Server Actions)
│   ├── components/             # Các UI Components dùng chung toàn hệ thống
│   └── lib/                    # Core Business Logic, Queries, Session, Utilities
└── scripts/                    # Các scripts Node.js hỗ trợ kiểm tra DB & migration
```

---

### 1. Thư mục `src/app` (Các trang & Routes)

#### 🛡️ Xác thực & Đổi mật khẩu

- **`src/proxy.ts`**: Proxy chạy tại Network Edge, kiểm tra cookie phiên đăng nhập (`kg_session`), chuyển hướng nếu chưa đăng nhập và tiêm `x-session-time` an toàn cho các trang Static Prerender.
- **`src/app/login/`**: Trang đăng nhập hệ thống (`page.tsx`, `actions.ts`, `login-form.tsx`). Hỗ trợ chống brute-force qua rate limiter, kiểm tra quyền `Admin`/`QuanLy`.
- **`src/app/doi-mat-khau-lan-dau/`**: Giao diện bắt buộc đổi mật khẩu khi tài khoản đăng nhập lần đầu tiên (`da_doi_mat_khau = false`).
- **`src/app/doi-mat-khau/`**: Giao diện cho phép quản trị viên chủ động đổi mật khẩu định kỳ.

#### 🏢 Phân hệ Quản trị viên `src/app/(admin)/`

Toàn bộ các trang nghiệp vụ đều được bọc bên trong layout quản trị `AdminShell`:

| Đường dẫn / Thư mục                         | Chức năng chính                                                                                                                                                                                                                                                                                   | Các file quan trọng                                                                                     |
| :------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------ |
| **`src/app/(admin)/page.tsx`**              | **Dashboard Tổng quan**: Thống kê số phòng (Trống, Đang thuê, Đã cọc, Bảo trì), doanh thu tháng, công nợ chưa thu, số cư dân, sự cố cần xử lý.                                                                                                                                                    | `page.tsx`, `dashboard.module.css`                                                                      |
| **`src/app/(admin)/phong/`**                | **Quản lý danh sách Phòng**: Hiển thị phòng theo sơ đồ tầng/tòa nhà, lọc trạng thái, tìm kiếm, thêm phòng mới, upload ảnh phòng lên Supabase Storage.                                                                                                                                             | `page.tsx`, `room-card.tsx`, `room-forms.tsx`, `actions.ts`                                             |
| **`src/app/(admin)/phong/[maPhong]/`**      | **Chi tiết một Căn phòng**: Xem thông tin chi tiết, chỉnh sửa phòng, kiểm kê danh mục tài sản nội thất bàn giao, tóm tắt chỉ số điện nước, lịch sử khách thuê, tiếp nhận và xử lý cọc giữ chỗ.                                                                                                    | `page.tsx`, `room-reservation.tsx`, `room-assets.tsx`, `room-utility-summary.tsx`, `rental-history.tsx` |
| **`src/app/(admin)/hop-dong/`**             | **Quản lý Hợp đồng**: Danh sách hợp đồng đang hiệu lực/hết hạn, bộ lọc, hàng đợi **`PendingReservationsQueue`** (tiếp nhận khách đặt cọc từ Mobile App để tạo hợp đồng 1-click), form lập hợp đồng mới tự động sinh User App.                                                                     | `page.tsx`, `contract-forms.tsx`, `pending-reservations.tsx`, `actions.ts`                              |
| **`src/app/(admin)/hop-dong/[maHopDong]/`** | **Chi tiết Hợp đồng & Thanh lý**: Xem điều khoản hợp đồng, in hợp đồng cho khách, quy trình **Thanh lý hợp đồng & Trả phòng** (`liquidation-dialog.tsx`) tự động chốt điện nước, khấu trừ tài sản hỏng và hoàn cọc vào `bien_ban_thanh_ly`.                                                       | `page.tsx`, `liquidation-dialog.tsx`, `print-bar.tsx`                                                   |
| **`src/app/(admin)/khach-thue/`**           | **Quản lý Cư dân**: Danh sách khách thuê đại diện và người ở cùng, quản lý đăng ký phương tiện / thẻ xe (`phuong_tien`), phê duyệt ảnh CCCD eKYC, nút cấp lại mật khẩu App kèm tin nhắn mẫu SMS/Zalo, xuất Excel/CSV cư dân.                                                                      | `page.tsx`, `resident-drawer.tsx`, `resident-table-view.tsx`, `tenant-forms.tsx`, `actions.ts`          |
| **`src/app/(admin)/khach-thue/tam-tru/`**   | **Quản lý Tạm trú & Khách qua đêm**: Theo dõi danh sách đăng ký lưu trú tạm thời, xuất file danh sách báo cáo Công an khu vực theo quy định.                                                                                                                                                      | `page.tsx`, `stay-forms.tsx`, `actions.ts`                                                              |
| **`src/app/(admin)/dien-nuoc/`**            | **Quản lý Điện & Nước**: Ghi nhận chỉ số đồng hồ điện/nước hàng tháng theo kỳ, tự động tính sản lượng tiêu thụ, cảnh báo chỉ số bất thường, nút 1-click sinh hóa đơn tự động hàng loạt cho toàn bộ tòa nhà.                                                                                       | `page.tsx`, `meter-forms.tsx`, `generate-invoice-button.tsx`, `actions.ts`                              |
| **`src/app/(admin)/hoa-don/`**              | **Quản lý Hóa đơn**: Danh sách hóa đơn sinh tự động, theo dõi công nợ phòng, modal xem chi tiết hóa đơn chiết tính đầy đủ các mục tiền phòng/điện/nước/xe/dịch vụ, in hóa đơn. Khóa tạo/sửa thủ công tùy tiện để chống sai lệch số liệu.                                                          | `page.tsx`, `invoice-detail-modal.tsx`, `invoice-detail-view.tsx`, `actions.ts`                         |
| **`src/app/(admin)/phieu-thu/`**            | **Quản lý Phiếu thu tiền**: Tiếp nhận thanh toán (Tiền mặt, Chuyển khoản, VietQR tự động), nút duyệt nhanh 1-click, tự động gạch nợ hóa đơn, **In phiếu thu chuẩn Mẫu 01 - TT** (TT 133/2016/TT-BTC) kèm đọc số tiền bằng chữ tiếng Việt. Khóa chỉnh sửa đối với phiếu đã duyệt (**Lựa chọn A**). | `page.tsx`, `receipt-detail-modal.tsx`, `receipt-forms.tsx`, `actions.ts`                               |
| **`src/app/(admin)/dich-vu/`**              | **Bảng giá Dịch vụ**: Cấu hình giá phòng, đơn giá điện nước (lũy tiến hoặc cố định), phí gửi xe máy/ô tô, internet, thang máy, vệ sinh.                                                                                                                                                           | `page.tsx`, `service-forms.tsx`, `actions.ts`                                                           |
| **`src/app/(admin)/su-co/`**                | **Bảo trì & Sự cố**: Tiếp nhận báo hỏng từ cư dân hoặc quản lý phát hiện, phân loại hạng mục (Điều hòa, Điện nước, Cửa...), gán chi phí sửa chữa, tự động hiển thị huy hiệu cảnh báo đỏ lên thẻ phòng tại sơ đồ phòng.                                                                            | `page.tsx`, `issue-forms.tsx`, `actions.ts`                                                             |
| **`src/app/(admin)/tai-khoan/`**            | **Quản lý Tài khoản & Phân quyền**: Quản lý tài khoản quản trị, cấp tài khoản cho Quản lý tòa nhà, phân quyền cơ sở vận hành (`co_so_van_hanh`), reset mật khẩu nhân viên.                                                                                                                        | `page.tsx`, `account-forms.tsx`, `actions.ts`                                                           |

#### 🌐 API Routes `src/app/api/`

- **`src/app/api/upload/room-photo/route.ts`**: Tiếp nhận multipart form data, kiểm tra dung lượng/định dạng ảnh, upload trực tiếp lên bucket Supabase Storage và trả về Public URL.
- **`src/app/api/upload/room-photo/delete/route.ts`**: Xóa tệp ảnh khỏi Supabase Storage khi người dùng xóa ảnh phòng.

---

### 2. Thư mục `src/lib` (Hạt nhân logic & Tiện ích)

- **`db.ts`**: Khởi tạo singleton PostgreSQL Connection Pool (`pg.Pool`) kết nối tới Supabase, cấu hình SSL an toàn.
- **`queries.ts`**: File chứa toàn bộ các câu lệnh SQL truy vấn dữ liệu nghiệp vụ (Rooms, Invoices, Receipts, Meters, Contracts, Tenants, Issues, Stats...), hỗ trợ lọc an toàn qua parameterized queries `$1, $2...`.
- **`session.ts`**: Quản lý phiên đăng nhập lưu trong HTTP-only Cookie (`kg_session`), hàm `requireScope()` và `getCurrentAccount()` dùng để bảo vệ Server Components và Server Actions.
- **`session-token.ts`**: Thuật toán mã hóa & xác thực chữ ký token phiên bằng HMAC-SHA256 chuẩn Web Crypto API (hoạt động tốt trên cả Edge lẫn Node.js).
- **`scope.ts`**: Lớp tiện ích `ScopeQuery` đảm bảo bảo mật dữ liệu đa cơ sở: nếu tài khoản có vai trò `QuanLy`, hệ thống tự động chèn điều kiện lọc `WHERE p.toa_nha = ...` để ngăn xem chéo dữ liệu của tòa nhà khác.
- **`password.ts`**: Tiện ích băm (`hashPassword`) và so khớp (`verifyPassword`) mật khẩu tài khoản sử dụng thuật toán an toàn `bcryptjs`.
- **`number-to-words.ts`**: Chuyển đổi số tiền thành chuỗi chữ tiếng Việt chuẩn kế toán (ví dụ: `4180000` $\to$ _"Bốn triệu một trăm tám mươi nghìn đồng chẵn."_), phục vụ xuất phiếu thu Mẫu 01-TT.
- **`notifications.ts`**: Hàm gửi thông báo hệ thống vào bảng `public.thong_bao` để đồng bộ thông tin sang ứng dụng Mobile của cư dân khi có hóa đơn mới, duyệt phiếu thu, duyệt xe hoặc bàn giao phòng.
- **`meter-utils.ts`**: Tính toán sản lượng tiêu thụ điện/nước, kiểm tra cảnh báo chỉ số mới thấp hơn chỉ số cũ hoặc tăng đột biến.
- **`storage.ts`**: Module giao tiếp với Supabase Storage client để upload và xóa hình ảnh.
- **`handover.ts`**: Lưu và cập nhật danh mục tài sản bàn giao của phòng vào bảng `public.tai_san`.
- **`rate-limit.ts`**: Kiểm soát tần suất đăng nhập sai để ngăn chặn tấn công dò mật khẩu.
- **`guards.ts`**: Các hàm guard kiểm tra quyền hạn tài khoản trước khi thực hiện thao tác nhạy cảm.
- **`export.ts`**: Tiện ích chuyển đổi dữ liệu mảng thành file CSV/Excel UTF-8 có BOM hỗ trợ tiếng Việt không lỗi font.

---

### 3. Thư mục `src/components` (Giao diện dùng chung)

- **`admin-shell.tsx` & `admin-shell-layout.tsx`**: Khung sườn giao diện Admin gồm thanh điều hướng trên cùng, logo hệ thống, menu các phân hệ, bộ chọn cơ sở vận hành (`BuildingScopeSwitcher`), hiển thị tên người dùng và nút Đăng xuất.
- **`admin-skeleton.tsx`**: Giao diện khung chờ (Skeleton Loading) hiển thị mượt mà trong khi Server Components nạp dữ liệu.
- **`business.module.css`**: Hệ thống CSS Modules chuẩn hóa toàn bộ giao diện: thẻ tóm tắt (mini-stats), bảng dữ liệu (`table`), form nhập liệu (`formGrid`), huy hiệu trạng thái (`badgeOk`, `badgeWarn`, `badgeDanger`), bộ lọc (`filterCard`).
- **`handover-items-editor.tsx`**: Bảng kiểm kê thiết bị bàn giao tương tác trực tiếp (thêm/sửa/xóa tên tài sản, tình trạng hoạt động) dùng khi cọc và lập hợp đồng.
- **`confirm-modal.tsx` & `modal.tsx`**: Hộp thoại xác nhận thao tác nguy hiểm (Xóa phòng, hủy cọc, thanh lý hợp đồng).
- **`toast.tsx`**: Thông báo trạng thái nhanh góc màn hình.

---

### 4. Thư mục `scripts` (Công cụ DB & Migration)

- **`check-db.mjs`**: Kiểm tra kết nối tới Database qua biến môi trường.
- **`migrate-thong-bao.mjs`**: Migration tạo bảng `public.thong_bao` cho trung tâm thông báo cư dân.
- **`migrate-taisan.mjs`**: Migration chuẩn hóa bảng `public.tai_san` phục vụ bàn giao thiết bị phòng.
- **`migrate-loai-phong.mjs`**: Migration bổ sung thông tin tiện ích và loại phòng.
- **`migrate-room-meters.mjs`**: Migration bổ sung cột `chi_so_dien`, `chi_so_nuoc`, `ngay_cap_nhat_chi_so` vào bảng `public.phong` và đồng bộ số đo ban đầu từ kỳ ghi gần nhất.

---

## 🔄 Các luồng nghiệp vụ cốt lõi

```mermaid
flowchart TD
    A[Khách xem phòng & Đặt cọc qua Mobile App] -->|Lưu vào public.giu_cho| B(Yêu cầu cọc xuất hiện tại /hop-dong)
    B -->|BQL bấm 'Tạo hợp đồng ngay'| C[Hệ thống tự động kích hoạt Hợp đồng]
    C -->|Tự động đối trừ tiền cọc| D[Cấp User Mobile App cho cư dân]
    D -->|Hàng tháng| E[Ghi chỉ số Điện & Nước tại /dien-nuoc]
    E -->|1-Click Chốt kỳ| F[Tự động sinh Hóa đơn hàng loạt tại /hoa-don]
    F -->|Khách nộp tiền mặt hoặc VietQR| G[Lập & Duyệt Phiếu thu tại /phieu-thu]
    G -->|Tự động gạch nợ hóa đơn| H[Gửi thông báo xác nhận sang App Cư dân]
    H -->|Hết hạn thuê| I[BQL bấm 'Thanh lý hợp đồng' tại /hop-dong/ID]
    I -->|Chốt số đo cuối & Khấu trừ cọc| J[Lưu Biên bản thanh lý & Mở lại phòng Trống]
```

---

## 🔐 Cơ chế Phân quyền Quản trị

| Vai trò (`vai_tro`) | Quyền hạn dữ liệu                                                                | Phạm vi cơ sở (`co_so_van_hanh`)                                                                           |
| :------------------ | :------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| **`Admin`**         | Toàn quyền cấu hình hệ thống, quản lý tài khoản nhân viên, xem báo cáo tổng hợp. | **Toàn hệ thống** (Có thể chọn xem tất cả hoặc lọc theo từng tòa nhà bất kỳ).                              |
| **`QuanLy`**        | Quản lý vận hành hàng ngày (Phòng, Khách, Hợp đồng, Điện nước, Hóa đơn, Sự cố).  | **Chỉ xem và thao tác trên Tòa nhà được phân công** (Tự động khóa dữ liệu ngoài phạm vi qua `ScopeQuery`). |
| **`KhachThue`**     | Chỉ dùng để đăng nhập ứng dụng Mobile dành riêng cho cư dân.                     | Bị chặn hoàn toàn không thể đăng nhập vào cổng Web Admin này (`/login`).                                   |

---

## 📌 Lưu ý kỹ thuật quan trọng

1. **Next.js 16 Partial Prerendering (PPR) & Date.now()**:
   - Tuyệt đối không gọi trực tiếp `Date.now()`, `new Date()`, hoặc hàm tạo ngẫu nhiên trong Server Component Render Tree nếu không bọc trong `<Suspense>`.
   - Việc lấy mốc thời gian phiên đăng nhập đã được chuyển ra Network Edge tại [`src/proxy.ts`](file:///d:/2/src/proxy.ts) và truyền qua HTTP Header `x-session-time` để đảm bảo 100% trang prerender tĩnh không bị lỗi `Blocking RouteServer`.
2. **Quy chuẩn Phiếu thu (Lựa chọn A)**:
   - Phiếu thu khi đã ở trạng thái **`Đã xác nhận`** hoặc **`Đã khớp lệnh`** (VietQR) sẽ **bị khóa nút Sửa** trên toàn hệ thống để bảo đảm tính toàn vẹn chứng từ kế toán. Nếu có sai sót, quy trình cho phép xóa và lập phiếu mới để tính toán lại công nợ chính xác.
3. **Đồng bộ Đặt cọc hai chiều (Mobile ↔ Web)**:
   - Trạng thái phiếu cọc trong bảng `public.giu_cho` hỗ trợ đầy đủ cả dạng tiếng Việt có dấu (`'Đã thanh toán'`, `'Đang giữ'`, `'Chờ thanh toán'`) lẫn mã hệ thống (`'DaThanhToan'`, `'DangGiu'`, `'ChoThanhToan'`).
   - Trạng thái phòng trong `public.phong` nhận diện đồng bộ cả `'Đã cọc'` và `'Đã đặt cọc'`.
4. **Quy ước Chạy lệnh trên Windows**:
   - Khi thực thi các lệnh npm trên Windows PowerShell, ưu tiên sử dụng `npm.cmd [lệnh]` (ví dụ: `npm.cmd run dev`, `npm.cmd run build`) để tránh lỗi policy cấm chạy file script `npm.ps1`.
5. **Cơ chế Chỉ số Điện Nước Gắn Với Phòng (Room-level Meters)**:
   - Đồng hồ công tơ điện nước được định danh trực tiếp theo thực thể Phòng vật lý (`public.phong.chi_so_dien`, `public.phong.chi_so_nuoc`).
   - Khi chủ trọ tạo phòng mới hoặc sửa thông tin phòng, có thể gán/cập nhật chỉ số công tơ ban đầu.
   - Khi Ban Quản Lý phê duyệt kỳ ghi chỉ số (`trang_thai_duyet = 'Đã duyệt'`) hoặc tự ghi chỉ số mới tại `/dien-nuoc`, hệ thống tự động:
     1. Lưu lịch sử kỳ vào bảng `public.chi_so_dien_nuoc`.
     2. Cập nhật chỉ số mới nhất ngược lại vào bảng `public.phong`.
     3. Tự động kết chuyển chi tiết dịch vụ và sinh Hóa đơn tiền phòng & dịch vụ trọn gói (`public.hoa_don`).
   - Nhờ vậy, khi khách cũ rời đi hoặc đổi khách mới, số đo hiện tại của phòng luôn được kế thừa mượt mà mà không bị thất thoát hay phải nhập tay lại từ đầu.

#### 🌐 API Routes `src/app/api/`

- **`src/app/api/upload/room-photo/route.ts`**: Tiếp nhận multipart form data, kiểm tra dung lượng/định dạng ảnh, upload trực tiếp lên bucket Supabase Storage và trả về Public URL.
- **`src/app/api/upload/room-photo/delete/route.ts`**: Xóa tệp ảnh khỏi Supabase Storage khi người dùng xóa ảnh phòng.

---

### 2. Thư mục `src/lib` (Hạt nhân logic & Tiện ích)

- **`db.ts`**: Khởi tạo singleton PostgreSQL Connection Pool (`pg.Pool`) kết nối tới Supabase, cấu hình SSL an toàn.
- **`queries.ts`**: File chứa toàn bộ các câu lệnh SQL truy vấn dữ liệu nghiệp vụ (Rooms, Invoices, Receipts, Meters, Contracts, Tenants, Issues, Stats...), hỗ trợ lọc an toàn qua parameterized queries `$1, $2...`.
- **`session.ts`**: Quản lý phiên đăng nhập lưu trong HTTP-only Cookie (`kg_session`), hàm `requireScope()` và `getCurrentAccount()` dùng để bảo vệ Server Components và Server Actions.
- **`session-token.ts`**: Thuật toán mã hóa & xác thực chữ ký token phiên bằng HMAC-SHA256 chuẩn Web Crypto API (hoạt động tốt trên cả Edge lẫn Node.js).
- **`scope.ts`**: Lớp tiện ích `ScopeQuery` đảm bảo bảo mật dữ liệu đa cơ sở: nếu tài khoản có vai trò `QuanLy`, hệ thống tự động chèn điều kiện lọc `WHERE p.toa_nha = ...` để ngăn xem chéo dữ liệu của tòa nhà khác.
- **`password.ts`**: Tiện ích băm (`hashPassword`) và so khớp (`verifyPassword`) mật khẩu tài khoản sử dụng thuật toán an toàn `bcryptjs`.
- **`number-to-words.ts`**: Chuyển đổi số tiền thành chuỗi chữ tiếng Việt chuẩn kế toán (ví dụ: `4180000` $\to$ _"Bốn triệu một trăm tám mươi nghìn đồng chẵn."_), phục vụ xuất phiếu thu Mẫu 01-TT.
- **`notifications.ts`**: Hàm gửi thông báo hệ thống vào bảng `public.thong_bao` để đồng bộ thông tin sang ứng dụng Mobile của cư dân khi có hóa đơn mới, duyệt phiếu thu, duyệt xe hoặc bàn giao phòng.
- **`meter-utils.ts`**: Tính toán sản lượng tiêu thụ điện/nước, kiểm tra cảnh báo chỉ số mới thấp hơn chỉ số cũ hoặc tăng đột biến.
- **`storage.ts`**: Module giao tiếp với Supabase Storage client để upload và xóa hình ảnh.
- **`handover.ts`**: Lưu và cập nhật danh mục tài sản bàn giao của phòng vào bảng `public.tai_san`.
- **`rate-limit.ts`**: Kiểm soát tần suất đăng nhập sai để ngăn chặn tấn công dò mật khẩu.
- **`guards.ts`**: Các hàm guard kiểm tra quyền hạn tài khoản trước khi thực hiện thao tác nhạy cảm.
- **`export.ts`**: Tiện ích chuyển đổi dữ liệu mảng thành file CSV/Excel UTF-8 có BOM hỗ trợ tiếng Việt không lỗi font.

---

### 3. Thư mục `src/components` (Giao diện dùng chung)

- **`admin-shell.tsx` & `admin-shell-layout.tsx`**: Khung sườn giao diện Admin gồm thanh điều hướng trên cùng, logo hệ thống, menu các phân hệ, bộ chọn cơ sở vận hành (`BuildingScopeSwitcher`), hiển thị tên người dùng và nút Đăng xuất.
- **`admin-skeleton.tsx`**: Giao diện khung chờ (Skeleton Loading) hiển thị mượt mà trong khi Server Components nạp dữ liệu.
- **`business.module.css`**: Hệ thống CSS Modules chuẩn hóa toàn bộ giao diện: thẻ tóm tắt (mini-stats), bảng dữ liệu (`table`), form nhập liệu (`formGrid`), huy hiệu trạng thái (`badgeOk`, `badgeWarn`, `badgeDanger`), bộ lọc (`filterCard`).
- **`handover-items-editor.tsx`**: Bảng kiểm kê thiết bị bàn giao tương tác trực tiếp (thêm/sửa/xóa tên tài sản, tình trạng hoạt động) dùng khi cọc và lập hợp đồng.
- **`confirm-modal.tsx` & `modal.tsx`**: Hộp thoại xác nhận thao tác nguy hiểm (Xóa phòng, hủy cọc, thanh lý hợp đồng).
- **`toast.tsx`**: Thông báo trạng thái nhanh góc màn hình.

---

### 4. Thư mục `scripts` (Công cụ DB & Migration)

- **`check-db.mjs`**: Kiểm tra kết nối tới Database qua biến môi trường.
- **`migrate-thong-bao.mjs`**: Migration tạo bảng `public.thong_bao` cho trung tâm thông báo cư dân.
- **`migrate-taisan.mjs`**: Migration chuẩn hóa bảng `public.tai_san` phục vụ bàn giao thiết bị phòng.
- **`migrate-loai-phong.mjs`**: Migration bổ sung thông tin tiện ích và loại phòng.
- **`migrate-room-meters.mjs`**: Migration bổ sung cột `chi_so_dien`, `chi_so_nuoc`, `ngay_cap_nhat_chi_so` vào bảng `public.phong` và đồng bộ số đo ban đầu từ kỳ ghi gần nhất.

---

## 🔄 Các luồng nghiệp vụ cốt lõi

```mermaid
flowchart TD
    A[Khách xem phòng & Đặt cọc qua Mobile App] -->|Lưu vào public.giu_cho| B(Yêu cầu cọc xuất hiện tại /hop-dong)
    B -->|BQL bấm 'Tạo hợp đồng ngay'| C[Hệ thống tự động kích hoạt Hợp đồng]
    C -->|Tự động đối trừ tiền cọc| D[Cấp User Mobile App cho cư dân]
    D -->|Hàng tháng| E[Ghi chỉ số Điện & Nước tại /dien-nuoc]
    E -->|1-Click Chốt kỳ| F[Tự động sinh Hóa đơn hàng loạt tại /hoa-don]
    F -->|Khách nộp tiền mặt hoặc VietQR| G[Lập & Duyệt Phiếu thu tại /phieu-thu]
    G -->|Tự động gạch nợ hóa đơn| H[Gửi thông báo xác nhận sang App Cư dân]
    H -->|Hết hạn thuê| I[BQL bấm 'Thanh lý hợp đồng' tại /hop-dong/ID]
    I -->|Chốt số đo cuối & Khấu trừ cọc| J[Lưu Biên bản thanh lý & Mở lại phòng Trống]
```

---

## 🔐 Cơ chế Phân quyền Quản trị

| Vai trò (`vai_tro`) | Quyền hạn dữ liệu                                                                | Phạm vi cơ sở (`co_so_van_hanh`)                                                                           |
| :------------------ | :------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| **`Admin`**         | Toàn quyền cấu hình hệ thống, quản lý tài khoản nhân viên, xem báo cáo tổng hợp. | **Toàn hệ thống** (Có thể chọn xem tất cả hoặc lọc theo từng tòa nhà bất kỳ).                              |
| **`QuanLy`**        | Quản lý vận hành hàng ngày (Phòng, Khách, Hợp đồng, Điện nước, Hóa đơn, Sự cố).  | **Chỉ xem và thao tác trên Tòa nhà được phân công** (Tự động khóa dữ liệu ngoài phạm vi qua `ScopeQuery`). |
| **`KhachThue`**     | Chỉ dùng để đăng nhập ứng dụng Mobile dành riêng cho cư dân.                     | Bị chặn hoàn toàn không thể đăng nhập vào cổng Web Admin này (`/login`).                                   |

---

## 📌 Lưu ý kỹ thuật quan trọng

1. **Next.js 16 Partial Prerendering (PPR) & Date.now()**:
   - Tuyệt đối không gọi trực tiếp `Date.now()`, `new Date()`, hoặc hàm tạo ngẫu nhiên trong Server Component Render Tree nếu không bọc trong `<Suspense>`.
   - Việc lấy mốc thời gian phiên đăng nhập đã được chuyển ra Network Edge tại [`src/proxy.ts`](file:///d:/2/src/proxy.ts) và truyền qua HTTP Header `x-session-time` để đảm bảo 100% trang prerender tĩnh không bị lỗi `Blocking RouteServer`.
2. **Quy chuẩn Phiếu thu (Lựa chọn A)**:
   - Phiếu thu khi đã ở trạng thái **`Đã xác nhận`** hoặc **`Đã khớp lệnh`** (VietQR) sẽ **bị khóa nút Sửa** trên toàn hệ thống để bảo đảm tính toàn vẹn chứng từ kế toán. Nếu có sai sót, quy trình cho phép xóa và lập phiếu mới để tính toán lại công nợ chính xác.
3. **Đồng bộ Đặt cọc hai chiều (Mobile ↔ Web)**:
   - Trạng thái phiếu cọc trong bảng `public.giu_cho` hỗ trợ đầy đủ cả dạng tiếng Việt có dấu (`'Đã thanh toán'`, `'Đang giữ'`, `'Chờ thanh toán'`) lẫn mã hệ thống (`'DaThanhToan'`, `'DangGiu'`, `'ChoThanhToan'`).
   - Trạng thái phòng trong `public.phong` nhận diện đồng bộ cả `'Đã cọc'` và `'Đã đặt cọc'`.
4. **Quy ước Chạy lệnh trên Windows**:
   - Khi thực thi các lệnh npm trên Windows PowerShell, ưu tiên sử dụng `npm.cmd [lệnh]` (ví dụ: `npm.cmd run dev`, `npm.cmd run build`) để tránh lỗi policy cấm chạy file script `npm.ps1`.
5. **Cơ chế Chỉ số Điện Nước Gắn Với Phòng (Room-level Meters)**:
   - Đồng hồ công tơ điện nước được định danh trực tiếp theo thực thể Phòng vật lý (`public.phong.chi_so_dien`, `public.phong.chi_so_nuoc`).
   - Khi chủ trọ tạo phòng mới hoặc sửa thông tin phòng, có thể gán/cập nhật chỉ số công tơ ban đầu.
   - Khi Ban Quản Lý phê duyệt kỳ ghi chỉ số (`trang_thai_duyet = 'Đã duyệt'`) hoặc tự ghi chỉ số mới tại `/dien-nuoc`, hệ thống tự động:
     1. Lưu lịch sử kỳ vào bảng `public.chi_so_dien_nuoc`.
     2. Cập nhật chỉ số mới nhất ngược lại vào bảng `public.phong`.
     3. Tự động kết chuyển chi tiết dịch vụ và sinh Hóa đơn tiền phòng & dịch vụ trọn gói (`public.hoa_don`).
   - Nhờ vậy, khi khách cũ rời đi hoặc đổi khách mới, số đo hiện tại của phòng luôn được kế thừa mượt mà mà không bị thất thoát hay phải nhập tay lại từ đầu.


## Phí dịch vụ trên hóa đơn mới

Khi quản trị chốt/duyệt chỉ số, hóa đơn mới gồm tiền thuê phòng, điện/nước và các dịch vụ
đang áp dụng theo tháng. Wifi tính một lần/phòng, rác theo số người đang ở,
phí xe theo số xe đã duyệt của khách đang ở đúng phòng. Dịch vụ theo lần không tự cộng hàng tháng.
Mỗi khoản xuất hiện riêng trong chi tiết hóa đơn, tổng phí vào `tien_dich_vu_khac`.

Phí kỳ đã chốt được lưu bằng `chi_tiet_dich_vu`; kỳ sau cùng hợp đồng giữ đơn giá đã lưu,
đồng thời cập nhật số người/xe tại lúc lập hóa đơn. Không đổi đơn giá điện/nước đã lưu trên hợp đồng.
Chạy lại cùng kỳ không cộng phí trùng. Hóa đơn đã tồn tại không được bổ sung phí còn thiếu;
hóa đơn có bất kỳ phiếu thu hoặc đã thanh toán được chặn tính lại từ chỉ số.
Không cần migration hay thay đổi cấu trúc Supabase. Chưa cập nhật dữ liệu hóa đơn cũ.
