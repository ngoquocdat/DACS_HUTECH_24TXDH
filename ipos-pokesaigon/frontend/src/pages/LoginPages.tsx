import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Phone } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import {
  accessToken,
  authenticatedLandingPath,
  isLocalCustomerBypassEnabled,
  isLocalStaffBypassEnabled,
  isLoginConfigured,
  login,
  safeNextPath,
} from "../auth/cognito";

function LoginFrame({ children }: { children: ReactNode }) {
  return (
    <main className="login-page">
      <div className="login-shell">
        <header className="login-brandbar"><strong>iPOS</strong><span>Pokesaigon</span></header>
        <div className="login-photo">
          <img src="/images/vegetable-bowl.jpg" alt="Bowl rau củ tươi nhiều màu sắc" />
          <div className="login-wordmark"><span>Poke bowl</span></div>
        </div>
        <section className="login-panel">
          {children}
        </section>
      </div>
    </main>
  );
}

function nextFromLocation(search: string): string {
  return safeNextPath(new URLSearchParams(search).get("next"));
}

export function LoginChoicePage() {
  const location = useLocation();
  const next = nextFromLocation(location.search);
  if (accessToken()) {
    return <Navigate to={next === "/order" ? authenticatedLandingPath() : next} replace />;
  }

  const staffLogin = next === "/order" ? "/login/staff" : `/login/staff?next=${encodeURIComponent(next)}`;
  return (
    <LoginFrame>
      <h1 id="login-title">Đăng nhập</h1>
      <p>Chọn cách phù hợp để tiếp tục với iPOS Pokesaigon.</p>
      <div className="login-choice-list">
        <Link className="login-choice" to="/login/customer">
          <span className="login-choice-icon"><Phone size={20} aria-hidden="true" /></span>
          <span className="login-choice-copy">
            <strong>Khách hàng</strong>
            <span>Dùng số điện thoại và mã OTP SMS để đặt món.</span>
          </span>
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
        <Link className="login-choice" to={staffLogin}>
          <span className="login-choice-icon"><BriefcaseBusiness size={20} aria-hidden="true" /></span>
          <span className="login-choice-copy">
            <strong>Nhân viên</strong>
            <span>Đăng nhập bằng email đã đăng ký trên AWS Cognito.</span>
          </span>
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
      </div>
    </LoginFrame>
  );
}

function vietnamPhoneToE164(value: string): string | null {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.length === 10 && digits.startsWith("0")) return `+84${digits.slice(1)}`;
  if (digits.length === 11 && digits.startsWith("84")) return `+${digits}`;
  return null;
}

export function CustomerLoginPage() {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const customerLoginConfigured = isLoginConfigured("customer");
  const localCustomerBypass = isLocalCustomerBypassEnabled();
  if (accessToken()) return <Navigate to={authenticatedLandingPath()} replace />;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedPhone = vietnamPhoneToE164(phone);
    if (!normalizedPhone) {
      setError("Nhập số điện thoại hợp lệ, ví dụ 0901234567 hoặc +84901234567.");
      return;
    }
    setError("");
    setSubmitting(true);
    void login("/order", "customer", normalizedPhone).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Không thể bắt đầu đăng nhập khách hàng.");
      setSubmitting(false);
    });
  };

  return (
    <LoginFrame>
      <Link className="login-back" to="/login"><ArrowLeft size={17} aria-hidden="true" /> Chọn loại đăng nhập</Link>
      <h1 id="login-title">Khách hàng</h1>
      <p>Nhập số điện thoại để nhận mã OTP qua SMS. Số này cũng được dùng để liên hệ khi món đã sẵn sàng.</p>
      <form className="login-form" onSubmit={submit}>
        <div className="form-group">
          <label htmlFor="customer-phone">Số điện thoại</label>
          <input
            id="customer-phone"
            autoComplete="tel"
            inputMode="tel"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0901234567"
            required
          />
        </div>
        {localCustomerBypass ? (
          <p role="status" className="alert alert-info">
            Đang dùng đăng nhập giả lập local. Không gửi SMS và không kết nối Cognito.
          </p>
        ) : !customerLoginConfigured && (
          <p role="status" className="alert alert-info">
            Đăng nhập khách hàng chưa được cấu hình. Hãy triển khai Cognito customer pool, đặt
            VITE_COGNITO_CUSTOMER_DOMAIN và VITE_COGNITO_CUSTOMER_CLIENT_ID trong frontend/.env.local,
            rồi khởi động lại Vite.
          </p>
        )}
        {error && <p role="alert" className="alert alert-error">{error}</p>}
        <button className="btn btn-primary login-action" type="submit" disabled={submitting || !customerLoginConfigured}>
          {!customerLoginConfigured
            ? "Đăng nhập khách hàng chưa khả dụng"
            : submitting
              ? "Đang chuyển đến xác thực…"
              : localCustomerBypass
                ? "Tiếp tục (local)"
                : "Tiếp tục bằng SMS OTP"}
          <ArrowRight size={19} aria-hidden="true" />
        </button>
      </form>
      <p className="login-footnote">Lần đầu sử dụng? Bạn có thể đăng ký bằng số điện thoại ngay trên trang xác thực.</p>
    </LoginFrame>
  );
}

export function StaffLoginPage() {
  const location = useLocation();
  const next = nextFromLocation(location.search);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const localStaffBypass = isLocalStaffBypassEnabled();
  if (accessToken()) return <Navigate to={authenticatedLandingPath()} replace />;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    void login(next, "staff", email.trim()).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Không thể bắt đầu đăng nhập nhân viên.");
      setSubmitting(false);
    });
  };

  return (
    <LoginFrame>
      <Link className="login-back" to="/login"><ArrowLeft size={17} aria-hidden="true" /> Chọn loại đăng nhập</Link>
      <h1 id="login-title">Nhân viên</h1>
      <p>{localStaffBypass
        ? "Đang dùng đăng nhập giả lập local. Không kết nối Cognito."
        : "Dùng email đã được đăng ký trên AWS Cognito. Mật khẩu sẽ được xác thực trên trang bảo mật của AWS."}</p>
      <form className="login-form" onSubmit={submit}>
        <div className="form-group">
          <label htmlFor="staff-email">Email nhân viên</label>
          <input
            id="staff-email"
            autoComplete="username"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            required
          />
        </div>
        {error && <p role="alert" className="alert alert-error">{error}</p>}
        <button className="btn btn-primary login-action" type="submit" disabled={submitting}>
          {submitting
            ? localStaffBypass ? "Đang đăng nhập local…" : "Đang chuyển đến Cognito…"
            : localStaffBypass ? "Tiếp tục (local)" : "Tiếp tục đăng nhập"}
          <ArrowRight size={19} aria-hidden="true" />
        </button>
      </form>
    </LoginFrame>
  );
}
