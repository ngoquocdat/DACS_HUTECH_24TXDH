import { BookOpen, ChartNoAxesCombined, ChefHat, ClipboardList, LogOut, ReceiptText, Utensils, WandSparkles } from "lucide-react";
import { NavLink } from "react-router-dom";
import { hasRole, logout, type UiRole } from "../auth/cognito";

const destinations = [
  { path: "/order", label: "Đặt món", icon: ClipboardList },
  { path: "/recommend", label: "Gợi ý món", icon: WandSparkles },
  { path: "/knowledge", label: "Kiến thức", icon: BookOpen },
  { path: "/kitchen", label: "Bếp", icon: ChefHat, roles: ["KITCHEN", "MANAGER"] },
  { path: "/cashier", label: "Thu ngân", icon: ReceiptText, roles: ["CASHIER", "MANAGER"] },
  { path: "/manager", label: "Quản lý", icon: ChartNoAxesCombined, roles: ["MANAGER"] },
] satisfies Array<{path: string; label: string; icon: typeof Utensils; roles?: UiRole[]}>;

export default function Nav() {
  return <nav className="app-nav" aria-label="Điều hướng chính">
    <NavLink className="app-brand" to="/order"><span className="brand-tile">iPOS</span> Pokesaigon</NavLink>
    <div className="app-links">
      {destinations.filter(item => !item.roles || hasRole(item.roles)).map(({ path, label, icon: Icon }) =>
        <NavLink key={path} to={path} className="app-link">
          <Icon size={19} aria-hidden="true" strokeWidth={1.75}/>{label}
        </NavLink>)}
    </div>
    <div className="nav-footer">
      <button className="app-link" type="button" onClick={logout}><LogOut size={18}/>Đăng xuất</button></div>
  </nav>;
}
