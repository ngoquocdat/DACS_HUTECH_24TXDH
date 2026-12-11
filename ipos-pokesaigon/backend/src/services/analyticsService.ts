import type { Order, OrderStatus } from "../types/order";

export interface ManagerAnalytics {
  totalOrders: number;
  averagePreparationMinutes: number | null;
  preparationSampleCount: number;
  peakOrderHourUtc: string | null;
  paidOrders: number;
  cancelledOrders: number;
  revenueVnd: number;
  averagePaidOrderVnd: number;
  statusCounts: Record<OrderStatus, number>;
  topProteins: Array<{ id: string; quantity: number }>;
  salesByDay: Array<{ date: string; revenueVnd: number; paidOrders: number }>;
}

/** Pure aggregate: paid revenue uses PAID payment state, not quoted/unpaid amounts. */
export function aggregateOrders(orders: readonly Order[]): ManagerAnalytics {
  const statusCounts: Record<OrderStatus, number> = {
    PENDING: 0, PREPARING: 0, READY: 0, PAID: 0, CANCELLED: 0,
  };
  const proteins = new Map<string, number>();
  const days = new Map<string, { date: string; revenueVnd: number; paidOrders: number }>();
  const orderHours = new Map<number, number>();
  let prepSamples = 0;
  let prepTotalMinutes = 0;
  let paidOrders = 0;
  let cancelledOrders = 0;
  let revenueVnd = 0;
  for (const order of orders) {
    const createdMs=Date.parse(order.createdAt);
    if (Number.isFinite(createdMs)) {
      const hour=new Date(createdMs).getUTCHours();
      orderHours.set(hour,(orderHours.get(hour)??0)+1);
    }
    if (order.preparingAt && order.readyAt) {
      const started=Date.parse(order.preparingAt), ready=Date.parse(order.readyAt);
      if (Number.isFinite(started) && Number.isFinite(ready) && ready >= started) {
        prepSamples++;
        prepTotalMinutes+=(ready-started)/60000;
      }
    }
    if (Object.prototype.hasOwnProperty.call(statusCounts, order.status)) statusCounts[order.status]++;
    if (order.status === "CANCELLED") cancelledOrders++;
    if (order.paymentStatus !== "PAID" || order.status !== "PAID") continue;
    // Older corrupted records should not distort the dashboard or return NaN.
    if (!Number.isFinite(order.totalAmount) || order.totalAmount < 0) continue;
    const date = order.updatedAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    paidOrders++;
    revenueVnd += order.totalAmount;
    const day = days.get(date) ?? { date, revenueVnd: 0, paidOrders: 0 };
    day.revenueVnd += order.totalAmount;
    day.paidOrders++;
    days.set(date, day);
    for (const item of order.items) {
      if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) continue;
      proteins.set(item.protein, (proteins.get(item.protein) ?? 0) + item.quantity);
    }
  }
  return {
    totalOrders: orders.length,
    averagePreparationMinutes: prepSamples ? Math.round((prepTotalMinutes / prepSamples)*10)/10 : null,
    preparationSampleCount: prepSamples,
    peakOrderHourUtc: orderHours.size ? [...orderHours.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0][0].toString().padStart(2,"0")+":00 UTC" : null,
    paidOrders,
    cancelledOrders,
    revenueVnd,
    averagePaidOrderVnd: paidOrders ? Math.round(revenueVnd / paidOrders) : 0,
    statusCounts,
    topProteins: [...proteins.entries()].map(([id, quantity]) => ({ id, quantity }))
      .sort((a, b) => b.quantity - a.quantity || a.id.localeCompare(b.id)).slice(0, 5),
    salesByDay: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
