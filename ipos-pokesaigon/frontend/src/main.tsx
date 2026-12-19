import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import OrderPage from "./pages/OrderPage";
import KitchenPage from "./pages/KitchenPage";
import CashierPage from "./pages/CashierPage";
import ManagerPage from "./pages/ManagerPage";
import RecommendationPage from "./pages/RecommendationPage";
import KnowledgePage from "./pages/KnowledgePage";
import { accessToken, finishLogin, hasRole, login, type UiRole } from "./auth/cognito";
import "./index.css";

function Protected({ roles, children }: { roles: UiRole[]; children: React.ReactNode }) {
  const location = useLocation();
  if (!accessToken()) return <Navigate to={"/login?next=" + encodeURIComponent(location.pathname + location.search + location.hash)} replace />;
  if (!hasRole(roles)) return <div className="container"><h2>403 — Không đủ quyền truy cập</h2><a href="/order">Quay về đặt món</a></div>;
  return <>{children}</>;
}
function Login() {
  const location = useLocation();
  const [error, setError] = useState("");
  const next = new URLSearchParams(location.search).get("next") || "/order";
  if (accessToken()) return <Navigate to={next.startsWith("/") && !next.startsWith("//") ? next : "/order"} replace />;
  return <main className="login-page">
    <div className="login-shell">
      <header className="login-brandbar"><strong>iPOS</strong><span>Pokesaigon</span></header>
      <div className="login-photo">
        <img src="/images/vegetable-bowl.jpg" alt="Bowl rau củ tươi nhiều màu sắc" />
        <div className="login-wordmark"><span>Poke bowl</span></div>
      </div>
      <section className="login-panel" aria-labelledby="login-title">
        <h1 id="login-title">Đăng nhập</h1>
        <p>Đăng nhập bằng tài khoản iPOS để đặt món hoặc vào khu vực làm việc của bạn.</p>
        <button className="btn btn-primary login-action" type="button" onClick={() => login(next).catch(() => setError("Chưa thể kết nối đăng nhập AWS Cognito. Vui lòng liên hệ quản lý để kiểm tra cấu hình."))}>
          Đăng nhập / Đăng ký <span aria-hidden="true">→</span>
        </button>
        {error && <p role="alert" className="alert alert-error">{error}</p>}
      </section>
    </div>
  </main>;
}
function Callback() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    finishLogin().then(next => navigate(next, { replace: true }))
      .catch(e => setError(e instanceof Error ? e.message : "Authentication failed"));
  }, [navigate]);
  return <main className="container"><h2>Đang xác thực…</h2>{error && <><p role="alert">{error}</p><a href="/login">Đăng nhập lại</a></>}</main>;
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        {/* The public entry URL must show Cognito sign-in before any role-protected page. */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/auth/callback" element={<Callback />} />
        <Route path="/order" element={<Protected roles={["CUSTOMER","MANAGER","KITCHEN","CASHIER"]}><OrderPage /></Protected>} />
        <Route path="/kitchen" element={<Protected roles={["KITCHEN","MANAGER"]}><KitchenPage /></Protected>} />
        <Route path="/knowledge" element={<Protected roles={["CUSTOMER","MANAGER","KITCHEN","CASHIER"]}><KnowledgePage /></Protected>} />
        <Route path="/recommend" element={<Protected roles={["CUSTOMER","MANAGER","KITCHEN","CASHIER"]}><RecommendationPage /></Protected>} />
        <Route path="/manager" element={<Protected roles={["MANAGER"]}><ManagerPage /></Protected>} />
        <Route path="/cashier" element={<Protected roles={["CASHIER","MANAGER"]}><CashierPage /></Protected>} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
