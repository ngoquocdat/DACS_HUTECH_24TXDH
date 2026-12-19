# iPOS – Demo khách hàng

Windows: mở Start-Customer-Demo.cmd trong thư mục frontend. Cần Node.js 22 hoặc 24 và mạng để tải gói npm lần đầu.
Ubuntu: trong frontend, chạy npm ci rồi npx vite --config vite.customer-demo.mjs.

Mở http://localhost:5174/login/customer. Dùng số mẫu 0901234567 và nhập mã hiển thị. Mã có hiệu lực 60 giây, tối đa ba lần nhập sai. Cấp mã mới sẽ thay thế mã trước. Chọn bàn, tạo đơn, ghi nhận mã DEMO và đăng xuất. Đăng xuất xóa đơn mẫu.

Đây là mô phỏng cục bộ phục vụ báo cáo, không xác minh quyền sở hữu số điện thoại. Không gửi SMS, không gọi Cognito, DynamoDB hoặc API UAT. Không dùng số thật. Chỉ dùng trên localhost. Không dùng để chứng minh đã gửi OTP qua AWS.
