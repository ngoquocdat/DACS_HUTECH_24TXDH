import type {	CreateOrderRequest,
	CreateOrderResponse,
	Order,
	ListOrdersResponse,
	OrderStatus,
} from "../types/order";
import {
  accessToken,
  isCustomerSession,
  isLocalCustomerBypassEnabled,
  isLocalStaffBypassEnabled,
} from "../auth/cognito";

// Vite exposes env vars via import.meta.env.VITE_*
// Set VITE_API_BASE_URL in frontend/.env (copy from .env.example)
const BASE_URL =
  isLocalCustomerBypassEnabled() || isLocalStaffBypassEnabled()
    ? "http://localhost:5681"
    : (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
      "http://localhost:3000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const token = accessToken();
  if (!token) throw new Error("Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.");
  const apiPath = isCustomerSession() ? `/customer${path}` : path;
  const response = await fetch(`${BASE_URL}${apiPath}`, {
    ...init,
    headers: { ...init?.headers, "Content-Type": "application/json", ...(token ? {Authorization: `Bearer ${token}`} : {}) },
  });

	const data = await response.json();

	if (!response.ok) {
		const message: string =
			(data as { error?: { message?: string } })?.error?.message ??
			`HTTP ${response.status}`;
		throw new Error(message);
	}

	return data as T;
}

export function createOrder(
	body: CreateOrderRequest,
): Promise<CreateOrderResponse> {
	return request<CreateOrderResponse>("/orders", {
		method: "POST",
		body: JSON.stringify(body),
	});
}

export function getOrder(orderId: string): Promise<Order> {
	return request<Order>(`/orders/${orderId}`);
}

export function listOrders(params?: {
	status?: string;
	tableNumber?: string;
	customerPhone?: string;
}): Promise<ListOrdersResponse> {
	const qs = new URLSearchParams();
	if (params?.status) qs.set("status", params.status);
	if (params?.tableNumber) qs.set("tableNumber", params.tableNumber);
	if (params?.customerPhone) qs.set("customerPhone", params.customerPhone);
	const query = qs.toString() ? `?${qs.toString()}` : "";
	return request<ListOrdersResponse>(`/orders${query}`);
}

export function updateOrderStatus(
	orderId: string,
	status: OrderStatus,
): Promise<{ orderId: string; status: OrderStatus; message: string }> {
	return request(`/orders/${orderId}/status`, {
		method: "PATCH",
		body: JSON.stringify({ status }),
	});
}

export function markOrderPaid(
	orderId: string,
): Promise<{
	orderId: string;
	paymentStatus: string;
	status: OrderStatus;
	message: string;
}> {
	return request(`/orders/${orderId}/payment`, {
		method: "PATCH",
		body: JSON.stringify({ paymentStatus: "PAID" }),
	});
}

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
export function getManagerAnalytics(): Promise<ManagerAnalytics> {
  return request<ManagerAnalytics>("/manager/analytics");
}

export interface MenuCandidate {
  selection: {base:string;protein:string;toppings:string[];sauce:string;drink:string;quantity:1};
  totalAmountVnd:number;reason:string;
}
export function getCandidates(requestBody: {maxBudgetVnd:number;protein?:string;avoidSpicy?:boolean}): Promise<{items:MenuCandidate[];engine:string}> {
  return request("/recommendations/candidates", {method:"POST",body:JSON.stringify(requestBody)});
}
export interface BackendMenu {
  baseBowlPriceVnd: number;
  bases: Record<string,{name:string;price:number}>;
  proteins: Record<string,{name:string;price:number}>;
  toppings: Record<string,{name:string;price:number}>;
  sauces: Record<string,{name:string;price:number}>;
  drinks: Record<string,{name:string;price:number}>;
}
export function getMenu(): Promise<BackendMenu> { return request<BackendMenu>("/menu"); }

export interface AiUsage { inputTokens:number; outputTokens:number;latencyMs:number }
export interface AiRecommendation {
  engine:"bedrock-nova-lite"|"github-copilot-cli"|"deterministic-fallback";
  choice:MenuCandidate|null;
  explanation:string;
  usage:AiUsage|null;
}
export interface AiRecommendationHistoryItem {
  id:string;
  createdAt:string;
  prompt:string;
  maxBudgetVnd:number;
  customerPhone:string|null;
  protein:string|null;
  avoidSpicy:boolean;
  engine:"bedrock-nova-lite";
  choice:MenuCandidate|null;
  explanation:string;
  usage:AiUsage|null;
}
export function getAiRecommendation(body:{prompt:string;maxBudgetVnd:number;protein?:string;avoidSpicy?:boolean}):Promise<AiRecommendation> {
  return request("/recommendations/ai",{method:"POST",body:JSON.stringify(body)});
}
export function getAiRecommendationHistory():Promise<{items:AiRecommendationHistoryItem[]}> {
  return request("/recommendations/history");
}
export interface CopilotResponse {
  engine:"bedrock-nova-lite"|"deterministic-fallback";
  tool:"getRevenueSummary"|"getOrderStatusSummary"|"getTopProteins"|"getKitchenPerformance";
  answer:string;
  data:unknown;
  usage:AiUsage|null;
}
export function askCopilot(question:string):Promise<CopilotResponse>{
  return request("/manager/copilot",{method:"POST",body:JSON.stringify({question})});
}
export interface KnowledgeResponse {
  engine:"bedrock-grounded"|"github-copilot-cli-grounded"|"retrieval-only"|"abstain";
  answer:string;
  evidence:Array<{sourceId:string;title:string;excerpt:string}>;
  usage:AiUsage|null;
}
export function askKnowledge(question:string):Promise<KnowledgeResponse>{
  return request("/knowledge/ask",{method:"POST",body:JSON.stringify({question})});
}
