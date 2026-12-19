# Đặc tả UAT — Đăng nhập khách hàng bằng SMS OTP

Bản đề xuất chờ duyệt. Mục tiêu là cho khách hàng đăng nhập từ trang iPOS bằng số điện thoại Việt Nam, nhận OTP thật và quay lại trang đặt món với quyền khách hàng.

## Hiện trạng đã xác minh

- Trang LoginPages.tsx khóa nút khi isLoginConfigured("customer") trả về false. File frontend/.env.local hiện có cấu hình nhân viên và API, thiếu cả hai giá trị riêng cho khách hàng.
- Stack thesis-pokesaigon-uat ở trạng thái UPDATE_ROLLBACK_COMPLETE. Outputs chưa có CustomerCognitoHostedUiBaseUrl và CustomerCognitoClientId.
- Sự kiện CREATE_FAILED mới nhất của CustomerCognitoUserPool ghi rõ execution role thiếu iam:PassRole cho pokesaigon-customers-uat-cognito-sms tại thời điểm deploy. Bootstrap trong repo đã có statement PassOnlyUatCustomerCognitoSmsRole. Cần đối chiếu chính sách đang có hiệu lực trước khi quyết định cập nhật hay chỉ chạy lại deploy.
- Ảnh dùng 127.0.0.1. Template đăng ký localhost:5173 và CloudFront. Frontend tạo callback và logout từ window.location.origin. Hai tên máy cần được xử lý nhất quán cho cả phiên PKCE.

## Thiết kế đề xuất

Giữ hai user pool hiện có trong thiết kế. Khách hàng dùng số điện thoại và OTP, nhân viên dùng luồng riêng. Chọn localhost:5173 làm địa chỉ phát triển chuẩn. Nếu người dùng mở 127.0.0.1:5173, chuyển về localhost trước khi bắt đầu đăng nhập, giữ đường dẫn và query. Phương án khác là đăng ký cả hai origin cho callback, logout và CORS, đồng thời kiểm thử cả hai.

Frontend chuẩn hóa số Việt Nam thành E.164 rồi chuyển sang managed login của customer pool. Kiểm tra phiên bản managed login, cấu hình branding, app client, SMS_OTP và khả năng gửi SMS đến số thử nghiệm tại Việt Nam. Nếu thiếu cấu hình UAT, khách thấy thông báo ngắn và có thể quay lại chọn loại đăng nhập. Chi tiết biến môi trường đặt trong hướng dẫn vận hành.

## Nghiệm thu

1. Cả hai địa chỉ local mở được đúng trang khách hàng. Số sai bị chặn trước khi chuyển trang.
2. Số thử nghiệm hợp lệ nhận được SMS. OTP sai hoặc hết hạn không tạo phiên. OTP đúng đưa khách về /order; tải menu thành công.
3. Khách bị từ chối khi gọi API nhân viên. Nhân viên vẫn đăng nhập, thao tác theo nhóm và đăng xuất được.
4. Cả local và CloudFront hoàn tất callback và logout đúng origin. Báo cáo phân biệt kiểm tra chuyển trang với kiểm tra nhận SMS thực tế; ảnh minh chứng che số điện thoại và OTP.

Tham khảo [cấu hình SMS của Amazon Cognito](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-sms-settings.html).
