# Kế hoạch khôi phục đăng nhập khách hàng bằng SMS OTP

Bản dự thảo theo [đặc tả UAT](../specs/uat-customer-sms-otp.md). Phạm vi gồm CloudFormation UAT, Cognito, API Gateway, Vite và kiểm thử trình duyệt. Giữ nguyên phân tách vai trò khách hàng và nhân viên.

### 1. Đối chiếu quyền triển khai

- [ ] Đọc stack events và policy thực tế của thesis-pokesaigon-uat-cfn-execution. So với statement PassOnlyUatCustomerCognitoSmsRole trong ipos-pokesaigon/infra/bootstrap-uat.yaml. Xác định statement đã có hiệu lực sau lần rollback hay chưa.
- [ ] Nếu còn thiếu, lập change set cho bootstrap và áp dụng quyền trên đúng ARN role SMS của UAT. Nếu quyền đã đúng, chuyển thẳng sang bước 2.

### 2. Triển khai và kiểm tra customer pool

- [x] Rà mã ipos-pokesaigon/infra/template.yaml và .github/workflows/deploy-uat.yml: customer pool cho phép PASSWORD và SMS_OTP, domain dùng Managed Login v2 và branding mặc định; workflow đưa customer domain/client ID vào bước build frontend.
- [ ] Đối chiếu trạng thái SNS SMS sandbox thực tế và số thử nghiệm được phép nhận SMS tại us-east-1. Tài khoản hiện còn ở sandbox theo nhật ký; cần quản trị viên xác minh quyền nhận trước khi thử OTP.
- [ ] Chạy workflow Deploy Thesis UAT. Chỉ chấp nhận khi stack UPDATE_COMPLETE, các tài nguyên đang dùng được giữ lại và Outputs có đủ CustomerCognitoHostedUiBaseUrl, CustomerCognitoClientId. Nếu rollback, ghi resource cùng lỗi đầu tiên trước khi thử lại.

### 3. Nối frontend và chuẩn hóa origin

- [ ] Ghi output sau triển khai vào VITE_COGNITO_CUSTOMER_DOMAIN và VITE_COGNITO_CUSTOMER_CLIENT_ID trong frontend/.env.local, rồi khởi động lại Vite. Chưa thể làm vì customer pool chưa được tạo và stack chưa có outputs.
- [x] Thêm kiểm tra browser cho origin local trong tests/browser/test_ui_smoke.py; browser local xác nhận 127.0.0.1:5173/login/customer?next=%2Forder&source=legacy#otp chuyển sang localhost và giữ nguyên path/query/hash. Automated Playwright suite chưa chạy được do interpreter hiện chọn không có package playwright.
- [ ] Kiểm tra riêng callback/logout trên URL CloudFront sau khi deploy.
- [x] Xác nhận trạng thái thiếu cấu hình trên LoginPages.tsx: customer button disabled và không bắt đầu OAuth khi thiếu config.
- [ ] Khi có client khách hàng thật, xác minh cấu hình đã bật, số sai không tạo yêu cầu OAuth và số hợp lệ dùng đúng customer client.

### 4. Kiểm thử thực tế và bàn giao

- [ ] Với số có quyền nhận SMS thử nghiệm, chạy đăng ký lần đầu và đăng nhập lại; thử OTP sai, hết hạn và đúng. Kiểm tra /order, tải menu, đăng xuất và đăng nhập lại từ local và CloudFront.
- [ ] Chạy lại luồng nhân viên. Xác minh API nhân viên từ chối phiên khách, trong khi tác vụ đặt món của khách thành công.
- [ ] Ghi kết quả riêng cho deploy, OAuth callback, SMS, API và phân quyền. Nếu chưa có số nhận SMS phù hợp, đánh dấu bước OTP chưa xác minh. Nếu thay đổi gây lỗi, quay lại bản triển khai UAT hoạt động gần nhất và lưu stack event để chẩn đoán.

## Nhật ký triển khai

Đã tạo nhánh fix/customer-otp-uat. Local chuyển 127.0.0.1 sang localhost và giữ path/query/hash trước khi đăng nhập. Kiểm tra Chromium đạt. Frontend production build đạt.

Customer domain được cấu hình ManagedLoginVersion 2, có ManagedLoginBranding mặc định. Review độc lập phát hiện thiếu quyền CRUD branding và UpdateUserPoolDomain; đã bổ sung template bootstrap.

AWS hiện có statement PassRole kèm điều kiện cognito-idp.amazonaws.com; repo đã dùng ARN role cụ thể và bỏ điều kiện đó. Khi áp dụng policy từ repo, AWS từ chối PutRolePolicy bằng explicit deny AWSCompromisedKeyQuarantineV3. Dừng thay đổi cloud tại đây. Chưa tạo customer pool, chưa ghi customer outputs, chưa kiểm thử SMS hoặc phiên khách thật.

SNS tại us-east-1 đang ở sandbox. Sau khi quản trị viên xử lý key bị khóa và cung cấp phiên AWS hợp lệ, tiếp tục bootstrap, deploy app, đọc outputs rồi kiểm thử với số được phép nhận SMS. Phần cập nhật AWS trong lượt này chưa thành công.

### Tiếp tục — 2026-12-19

- Đã kiểm tra change set bootstrap đang CREATE_COMPLETE/AVAILABLE; chỉ có Modify cho CloudFormationExecutionRole, Replacement: False. Không thực thi change set: nhật ký AWS ghi explicit deny AWSCompromisedKeyQuarantineV3; cần quản trị viên xử lý key bị quarantine và cấp phiên AWS hợp lệ trước mọi thay đổi cloud.
- Đã kiểm tra lại template và workflow: customer pool dùng PASSWORD + SMS_OTP, Managed Login v2 và branding; workflow đưa hai customer outputs vào bước build frontend. Pool chưa được deploy, không có customer outputs.
- Browser local xác nhận canonical redirect từ 127.0.0.1 sang localhost giữ nguyên path/query/hash. Trang /login/customer hiển thị đúng trạng thái thiếu config và khóa nút.
- npm run build, git diff --check và Pylance Python syntax check đạt. Không chạy được tests/browser/test_ui_smoke.py: Python terminal không khả dụng và interpreter Pylance thiếu playwright; không cài thêm tooling.
- Chưa sửa frontend/.env.local, chưa chạy lại deploy, chưa kiểm thử SMS hoặc API khách hàng. Chờ quản trị viên giải quyết AWS block; sau đó tiếp tục từ bước 1.
