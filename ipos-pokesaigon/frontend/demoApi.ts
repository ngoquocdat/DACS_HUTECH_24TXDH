import type { Plugin } from "vite";
import { publicMenu, generateCandidates } from "../backend/src/services/recommendationService";
import { aggregateOrders } from "../backend/src/services/analyticsService";
import { retrieveKnowledge } from "../backend/src/ai/knowledgeAssistant";
import type { Order, OrderItem, OrderStatus } from "../backend/src/types/order";

const menu = publicMenu();
function total(items: OrderItem[]) {
  function price(options: Record<string, {price:number}>, id: string) {
    return options[id]?.price ?? 0;
  }
  return items.reduce((sum, i) => sum + i.quantity * (menu.baseBowlPriceVnd +
    price(menu.bases,i.base) + price(menu.proteins,i.protein) + price(menu.drinks,i.drink) +
    price(menu.sauces,i.sauce) + i.toppings.reduce((s,t) => s + price(menu.toppings,t),0)),0);
}

export function demoApi(): Plugin {
  const states: OrderStatus[] = ["PENDING","PREPARING","READY","PAID"];
  const orders: Order[] = states.map((status,i) => {
    const items = [{base:"white_rice", protein:i%2 ? "tuna":"salmon", toppings:["avocado"], sauce:"soy_sauce", drink:"tea", quantity:1}];
    const date = new Date(Date.now() - (i+1)*900000).toISOString();
    return {orderId:"PK-"+(1048-i), status, paymentStatus:status==="PAID"?"PAID":"UNPAID", tableNumber:i===3?"A02":"A01",
      customerPhone:"0900000000",items,totalAmount:total(items),createdAt:date,updatedAt:date};
  });
  return {name:"local-report-demo", apply:"serve", configureServer(server) {
    server.middlewares.use("/__demo", async (req,res) => {
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;
      function send(value:unknown, status=200) {
        res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});
        res.end(JSON.stringify(value));
      }
      try {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const body = raw ? JSON.parse(raw) : {};
        if(path==="/menu") return send(menu);
        if(path==="/orders" && req.method==="POST") {
          const now = new Date().toISOString();
          const order:Order = {...body, orderId:"PK-"+Date.now().toString().slice(-8), status:"PENDING", paymentStatus:"UNPAID", createdAt:now, updatedAt:now,totalAmount:total(body.items)};
          orders.unshift(order);
          return send(order,201);
        }
        if(path==="/orders") return send({items:orders.filter(o=>["tableNumber","customerPhone","status"].every(k=>!url.searchParams.get(k) || o[k as keyof Order]===url.searchParams.get(k)))});
        if(path.startsWith("/orders/")) {
          const [, ,id,action] = path.split("/");
          const o = orders.find(item=>item.orderId===id);
          if(!o) return send({error:{message:"Không tìm thấy đơn"}},404);
          if(req.method==="PATCH") {
            if(action==="payment" && o.status==="READY") {o.status="PAID"; o.paymentStatus="PAID";}
            else if(action==="status" && ((o.status==="PENDING" && ["PREPARING","CANCELLED"].includes(body.status)) || (o.status==="PREPARING" && ["READY","CANCELLED"].includes(body.status)))) o.status=body.status;
            else return send({error:{message:"Trạng thái đơn không hợp lệ"}},409);
            o.updatedAt=new Date().toISOString();
            if(o.status==="PREPARING") o.preparingAt=o.updatedAt;
            if(o.status==="READY") o.readyAt=o.updatedAt;
          }
          return send(o);
        }
        const metrics=aggregateOrders(orders);
        if(path==="/manager/analytics") return send(metrics);
        if(path==="/manager/copilot") return send({engine:"deterministic-fallback",tool:"getRevenueSummary",answer:"Doanh thu từ "+metrics.paidOrders+" đơn đã thanh toán là "+metrics.revenueVnd.toLocaleString("vi-VN")+"đ.",data:metrics,usage:null});
        if(path==="/knowledge/ask") {
          const evidence=retrieveKnowledge(body.question);
          return send({engine:evidence.length?"retrieval-only":"abstain",answer:evidence[0]?.excerpt ?? "Chưa có thông tin phù hợp.",evidence,usage:null});
        }
        if(path.startsWith("/recommendations/")) {
          const items=generateCandidates(body);
          return send(path.endsWith("/ai") ? {engine:"deterministic-fallback",choice:items[0]??null,explanation:items[0]?.reason ?? "Chưa có món phù hợp.",usage:null} : {items,engine:"deterministic-v1"});
        }
        send({error:{message:"Không tìm thấy"}},404);
      } catch {send({error:{message:"Dữ liệu demo không hợp lệ"}},400);}
    });
  }};
}
