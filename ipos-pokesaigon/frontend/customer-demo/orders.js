import { customerPhone } from "./session";
import { BASE_BOWL_PRICE, MENU } from "../../backend/src/constants/menu";
import { validateCreateOrder } from "../../backend/src/validators/orderValidator";

export async function getMenu() {
  return { baseBowlPriceVnd: BASE_BOWL_PRICE, ...MENU };
}
export async function createOrder(request) {
  if (!customerPhone()) throw Error("Vui lòng đăng nhập lại.");
  const error = validateCreateOrder(request);
  if (error) throw Error(error);
  const orders = JSON.parse(sessionStorage.getItem("ipos.demo.orders") || "[]");
  const orderId = "DEMO-" + String(orders.length + 1).padStart(3, "0");
  const totalAmount = request.items.reduce((sum, item) => sum + (item.quantity ?? 1) *
    (BASE_BOWL_PRICE + MENU.bases[item.base].price + MENU.proteins[item.protein].price +
    MENU.sauces[item.sauce].price + (MENU.drinks[item.drink]?.price ?? 0) +
    (item.toppings ?? []).reduce((cost, id) => cost + MENU.toppings[id].price, 0)), 0);
  const order = { ...request, totalAmount, orderId, status: "PENDING", paymentStatus: "UNPAID", createdAt: new Date().toISOString() };
  sessionStorage.setItem("ipos.demo.orders", JSON.stringify([...orders, order]));
  return order;
}
