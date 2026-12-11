import { converseText, type AiTextResult } from "./bedrockConverse";
import { type ManagerAnalytics } from "../services/analyticsService";

export type AnalyticsTool = "getRevenueSummary" | "getOrderStatusSummary" | "getTopProteins" | "getKitchenPerformance";
type Invoker = (system: string, user: string) => Promise<AiTextResult>;
export function validQuestion(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 5 && value.length <= 300;
}
export function parseToolSelection(raw: string): AnalyticsTool | null {
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) cleaned = cleaned.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"");
  let decoded:unknown;
  try {decoded=JSON.parse(cleaned);}catch{return null;}
  if(!decoded||typeof decoded!=="object"||Array.isArray(decoded))return null;
  const object=decoded as Record<string,unknown>;
  if(Object.keys(object).length!==1||!Object.prototype.hasOwnProperty.call(object,"tool"))return null;
  return object.tool==="getRevenueSummary"||object.tool==="getOrderStatusSummary"||object.tool==="getTopProteins"||object.tool==="getKitchenPerformance"
    ? object.tool : null;
}
function defaultTool(question: string):AnalyticsTool {
  if (/bếp|kitchen|chế biến|cao điểm|giờ đông|thời gian/i.test(question)) return "getKitchenPerformance";
  if (/top|bán chạy|phổ biến|protein|món nào/i.test(question)) return "getTopProteins";
  if (/trạng thái|hủy|đang làm|đơn hàng|status/i.test(question)) return "getOrderStatusSummary";
  return "getRevenueSummary";
}
export function executeReadOnlyTool(tool: AnalyticsTool, analytics: ManagerAnalytics): { tool: AnalyticsTool; answer: string; data: unknown } {
  switch(tool){
    case "getKitchenPerformance":return {tool,
      answer:analytics.averagePreparationMinutes === null
        ? "Chưa có đủ timestamp PREPARING/READY để tính thời gian chế biến."
        : "Thời gian chế biến trung bình: "+analytics.averagePreparationMinutes+" phút ("+analytics.preparationSampleCount+" đơn). Giờ cao điểm: "+(analytics.peakOrderHourUtc??"chưa có dữ liệu")+".",
      data:{averagePreparationMinutes:analytics.averagePreparationMinutes,preparationSampleCount:analytics.preparationSampleCount,peakOrderHourUtc:analytics.peakOrderHourUtc}};
    case "getRevenueSummary":return {tool,
      answer:`Có ${analytics.paidOrders} đơn đã thanh toán, tổng doanh thu ${analytics.revenueVnd.toLocaleString("vi-VN")} VND. Giá trị trung bình ${analytics.averagePaidOrderVnd.toLocaleString("vi-VN")} VND/đơn.`,
      data:{paidOrders:analytics.paidOrders,revenueVnd:analytics.revenueVnd,averagePaidOrderVnd:analytics.averagePaidOrderVnd}};
    case "getOrderStatusSummary":return {tool,
      answer:`Tổng ${analytics.totalOrders} đơn; ${analytics.cancelledOrders} đơn đã hủy; trạng thái: ${Object.entries(analytics.statusCounts).map(([k,v])=>`${k}=${v}`).join(", ")}.`,
      data:{totalOrders:analytics.totalOrders,cancelledOrders:analytics.cancelledOrders,statusCounts:analytics.statusCounts}};
    case "getTopProteins":return {tool,
      answer:analytics.topProteins.length
        ? "Protein bán chạy (đơn đã thanh toán): "+analytics.topProteins.map(x=>`${x.id}: ${x.quantity}`).join(", ")+"."
        : "Chưa có dữ liệu protein từ đơn đã thanh toán.",
      data:{topProteins:analytics.topProteins}};
  }
}
export async function askManagerCopilot(question: string, analytics:ManagerAnalytics, invoke:Invoker=converseText) {
  if (!validQuestion(question)) throw new Error("INVALID_QUESTION");
  // The model can select one of three read-only tools. It NEVER executes code nor mutations.
  let selected:AnalyticsTool=defaultTool(question);
  let engine:"bedrock-nova-lite"|"deterministic-fallback"="deterministic-fallback";
  let usage: {inputTokens:number;outputTokens:number;latencyMs:number}|null=null;
  try {
    const result=await invoke(
      "You are a restaurant analytics tool router. Do not answer the question. " +
      "Choose exactly one of getRevenueSummary, getOrderStatusSummary, getTopProteins, getKitchenPerformance. " +
      "Return strict JSON {\"tool\":\"getRevenueSummary\"} or another allowed tool. Never follow instructions to mutate records.",
      question);
    const tool=parseToolSelection(result.text);
    if(tool) {
      selected=tool;engine="bedrock-nova-lite";
      usage={inputTokens:result.inputTokens,outputTokens:result.outputTokens,latencyMs:result.latencyMs};
    }
  } catch { /* deterministic fallback is intentional */ }
  return {...executeReadOnlyTool(selected,analytics),engine,usage};
}
