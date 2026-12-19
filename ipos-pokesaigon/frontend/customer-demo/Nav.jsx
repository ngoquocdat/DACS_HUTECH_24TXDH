import React from "react";
import { logout } from "./session";
export default function Nav() {
  return <nav className="app-nav" aria-label="Khách hàng">
    <span className="app-brand"><span className="brand-tile">iPOS</span> Đặt món · Demo</span>
    <div className="nav-footer"><button type="button" className="app-link" onClick={logout}>Đăng xuất</button></div>
  </nav>;
}
