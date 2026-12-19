export function customerPhone() {
  return sessionStorage.getItem("ipos.demo.phone");
}
export function logout() {
  sessionStorage.removeItem("ipos.demo.phone");
  sessionStorage.removeItem("ipos.demo.orders");
  location.replace("/login/customer");
}
