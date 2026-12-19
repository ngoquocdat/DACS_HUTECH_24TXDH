import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { orderService, InvalidOrderTransitionError } from "./services/orderService";
import { can, principalFromVerifiedGatewayEvent } from "./auth/principal";
import { aggregateOrders } from "./services/analyticsService";
import { isAiRecommendationInput, recommendWithBedrock } from "./ai/aiRecommendation";
import { CopilotUnavailableError } from "./ai/copilotCli";
import { recommendWithCopilot } from "./ai/copilotRecommendation";
import { askManagerCopilot, validQuestion } from "./ai/managerCopilot";
import { answerKnowledge, answerKnowledgeWithCopilot, validKnowledgeQuestion } from "./ai/knowledgeAssistant";
import { generateCandidates, publicMenu, validateRecommendationRequest } from "./services/recommendationService";
import {
	recommendationHistoryRepository,
	RecommendationHistoryUnavailableError,
} from "./repositories/recommendationHistoryRepository";
import {
	CustomerIdentityUnavailableError,
	CustomerPhoneUnavailableError,
	getVerifiedCustomerPhone,
} from "./services/customerIdentityService";
import {
	validateCreateOrder,
	validateUpdateStatus,
	validateUpdatePayment,
} from "./validators/orderValidator";

// ─── Helpers ────────────────────────────────────────────────────────────────

const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:5173";

const corsHeaders: Record<string, string> = {
	"Content-Type": "application/json",
	"Access-Control-Allow-Origin": CORS_ORIGIN,
	"Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function ok(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
	return { statusCode, headers: corsHeaders, body: JSON.stringify(body) };
}

function err(
	statusCode: number,
	code: string,
	message: string,
): APIGatewayProxyResultV2 {
	return {
		statusCode,
		headers: corsHeaders,
		body: JSON.stringify({ error: { code, message } }),
	};
}

function parseBody(raw: string | null | undefined): unknown {
	if (!raw) return {};
	try {
		return JSON.parse(raw);
	} catch {
		return {};
	}
}

// ─── Main handler ────────────────────────────────────────────────────────────

export const handler = async (
	event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyResultV2> => {
	const method = event.requestContext.http.method;
  const requestPath = event.rawPath ?? "/";
  const customerApiRoute = requestPath === "/customer" || requestPath.startsWith("/customer/");
  const path = customerApiRoute ? requestPath.slice("/customer".length) || "/" : requestPath;

	// Log every incoming request (visible in CloudWatch)
	console.log(
		JSON.stringify({
			method,
			path: requestPath,
			query: event.queryStringParameters,
			pathParams: event.pathParameters,
		}),
	);

	// CORS preflight
	if (method === "OPTIONS") {
		return { statusCode: 204, headers: corsHeaders, body: "" };
	}

	// The API Gateway authorizer is mandatory in SAM. Reject direct invocations without
  // verified authorizer context too; never trust a user-supplied role header.
  const principal = principalFromVerifiedGatewayEvent(event);
  if (!principal) return err(401, "UNAUTHORIZED", "Valid Cognito access token required");
  if (customerApiRoute && principal.authProvider !== "customer") {
    return err(403, "FORBIDDEN", "Customer Cognito session required");
  }
  if (!customerApiRoute && principal.authProvider === "customer") {
    return err(403, "FORBIDDEN", "Customer API route prefix required");
  }

  if (event.body && event.body.length > 5000) return err(413, "PAYLOAD_TOO_LARGE", "Request too large");
  // Parse path segments, e.g. /orders/ORD-123/status → ['orders', 'ORD-123', 'status']
	const segments = path.split("/").filter(Boolean);

	try {
    if (method === "GET" && path === "/recommendations/history") {
      if (!process.env.AWS_LAMBDA_FUNCTION_NAME) {
        return err(503, "AWS_HISTORY_REQUIRED", "Lịch sử gợi ý cần môi trường AWS đã xác thực.");
      }
      return ok(200, { items: await recommendationHistoryRepository.list(principal.sub) });
    }
    if (method === "POST" && path === "/recommendations/ai") {
      const input = parseBody(event.body);
      if (!isAiRecommendationInput(input)) return err(400, "VALIDATION_ERROR", "Invalid prompt or budget");
      const localCopilotEnabled =
        process.env.LOCAL_DEMO_MODE === "true" &&
        !process.env.AWS_LAMBDA_FUNCTION_NAME &&
        process.env.LOCAL_COPILOT_RECOMMENDATIONS === "true";
      if (!process.env.AWS_LAMBDA_FUNCTION_NAME && !localCopilotEnabled) {
        return err(503, "AWS_HISTORY_REQUIRED", "Lịch sử gợi ý cần môi trường AWS đã xác thực.");
      }
      const recommendation = localCopilotEnabled
        ? await recommendWithCopilot(input)
        : await recommendWithBedrock(input);
      if (recommendation.engine === "bedrock-nova-lite") {
        const customerPhone = principal.authProvider === "customer"
          ? await getVerifiedCustomerPhone(bearerToken(event))
          : null;
        await recommendationHistoryRepository.save(principal.sub, customerPhone, input, recommendation);
      }
      return ok(200, recommendation);
    }
    if (method === "POST" && path === "/knowledge/ask") {
      const question = (parseBody(event.body) as { question?: unknown }).question;
      if (!validKnowledgeQuestion(question)) return err(400, "VALIDATION_ERROR", "Invalid knowledge question");
      const localCopilotEnabled =
        process.env.LOCAL_DEMO_MODE === "true" &&
        !process.env.AWS_LAMBDA_FUNCTION_NAME &&
        process.env.LOCAL_COPILOT_RECOMMENDATIONS === "true";
      const answer = localCopilotEnabled
        ? await answerKnowledgeWithCopilot(question)
        : await answerKnowledge(question);
      return ok(200, answer);
    }
    if (method === "POST" && path === "/manager/copilot") {
      if (!can(principal, "analytics:read")) return err(403, "FORBIDDEN", "Manager role required");
      const question = (parseBody(event.body) as { question?: unknown }).question;
      if (!validQuestion(question)) return err(400, "VALIDATION_ERROR", "Invalid manager question");
      const stats = aggregateOrders(await orderService.listOrders());
      return ok(200, await askManagerCopilot(question, stats));
    }
    if (method === "GET" && path === "/menu") return ok(200, publicMenu());
    if (method === "POST" && path === "/recommendations/candidates") {
      const body = parseBody(event.body);
      if (!validateRecommendationRequest(body)) return err(400, "VALIDATION_ERROR", "Invalid maxBudgetVnd or preferences");
      return ok(200, { items: generateCandidates(body), engine: "deterministic-v1" });
    }
    // Aggregated only; do not return customer PII to dashboard.
    if (method === "GET" && path === "/manager/analytics") {
      if (!can(principal, "analytics:read")) return err(403, "FORBIDDEN", "Manager role required");
      const orders = await orderService.listOrders();
      return ok(200, aggregateOrders(orders));
    }
		// ── POST /orders ────────────────────────────────────────────────────────
		if (method === "POST" && path === "/orders") {
      if (!can(principal, "order:create")) return err(403, "FORBIDDEN", "Insufficient role");
			const body = parseBody(event.body);
			const validationError = validateCreateOrder(body);
			if (validationError) return err(400, "VALIDATION_ERROR", validationError);

			const order = await orderService.createOrder(
				body as Parameters<typeof orderService.createOrder>[0],
        principal.sub,
			);

			// Optional: publish SNS notification when a new order is created
			await publishNewOrderNotification(
				order.orderId,
				order.tableNumber,
				order.totalAmount,
			);

			return ok(201, {
				orderId: order.orderId,
				status: order.status,
				message: "Order created successfully",
			});
		}

		// ── GET /orders ─────────────────────────────────────────────────────────
		if (method === "GET" && path === "/orders") {
      if (!can(principal, "order:list")) return err(403, "FORBIDDEN", "Staff role required");
			const qs = event.queryStringParameters ?? {};
			const orders = await orderService.listOrders({
				status: qs.status,
				tableNumber: qs.tableNumber,
				customerPhone: qs.customerPhone,
			});
			return ok(200, { items: orders });
		}

		// ── GET /orders/{orderId} ────────────────────────────────────────────────
		if (method === "GET" && segments.length === 2 && segments[0] === "orders") {
			const orderId = segments[1];
			const order = await orderService.getOrder(orderId);
			if (!order)
				return err(404, "ORDER_NOT_FOUND", `Order ${orderId} not found`);
      if (!can(principal, "order:read-all") && order.ownerSub !== principal.sub) {
        return err(404, "ORDER_NOT_FOUND", "Order not found");
      }
			return ok(200, order);
		}

		// ── PATCH /orders/{orderId}/status ───────────────────────────────────────
		if (
			method === "PATCH" &&
			segments.length === 3 &&
			segments[0] === "orders" &&
			segments[2] === "status"
		) {
      if (!can(principal, "order:status")) return err(403, "FORBIDDEN", "Kitchen or manager role required");
			const orderId = segments[1];
			const body = parseBody(event.body);
			const validationError = validateUpdateStatus(body);
			if (validationError) return err(400, "VALIDATION_ERROR", validationError);

			const updated = await orderService.updateOrderStatus(
				orderId,
				(body as Record<string, string>)
					.status as import("./types/order").OrderStatus,
			);
			if (!updated)
				return err(404, "ORDER_NOT_FOUND", `Order ${orderId} not found`);
			return ok(200, {
				orderId: updated.orderId,
				status: updated.status,
				message: "Status updated",
			});
		}

		// ── PATCH /orders/{orderId}/payment ──────────────────────────────────────
		if (
			method === "PATCH" &&
			segments.length === 3 &&
			segments[0] === "orders" &&
			segments[2] === "payment"
		) {
      if (!can(principal, "order:payment")) return err(403, "FORBIDDEN", "Cashier or manager role required");
			const orderId = segments[1];
			const body = parseBody(event.body);
			const validationError = validateUpdatePayment(body);
			if (validationError) return err(400, "VALIDATION_ERROR", validationError);

			const updated = await orderService.markOrderPaid(orderId);
			if (!updated)
				return err(404, "ORDER_NOT_FOUND", `Order ${orderId} not found`);
			return ok(200, {
				orderId: updated.orderId,
				paymentStatus: updated.paymentStatus,
				status: updated.status,
				message: "Payment confirmed",
			});
		}

		return err(404, "NOT_FOUND", `Route ${method} ${path} not found`);
	} catch (e) {
		const message = e instanceof Error ? e.message : "Unknown error";

    if (e instanceof CopilotUnavailableError) {
      return err(503, "COPILOT_UNAVAILABLE", e.message);
    }
    if (e instanceof RecommendationHistoryUnavailableError) {
      return err(503, "RECOMMENDATION_HISTORY_UNAVAILABLE", e.message);
    }
    if (e instanceof CustomerPhoneUnavailableError) {
      return err(403, "CUSTOMER_PHONE_UNVERIFIED", e.message);
    }
    if (e instanceof CustomerIdentityUnavailableError) {
      return err(503, "CUSTOMER_IDENTITY_UNAVAILABLE", e.message);
    }

		// Known business logic error
		if (e instanceof InvalidOrderTransitionError) {
      return err(409, "INVALID_STATUS", message);
    }

		if (message.startsWith("ORDER_CONFLICT:")) {
      return err(409, "ORDER_CONFLICT", "Order changed; refresh and retry");
    }

		if (message.startsWith("INVALID_STATUS:")) {
			return err(
				409,
				"INVALID_STATUS",
				message.replace("INVALID_STATUS: ", ""),
			);
		}

		console.error("Unhandled error:", e);
		return err(500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred");
	}
};

function bearerToken(event: APIGatewayProxyEventV2): string | null {
  const authorization = Object.entries(event.headers ?? {})
    .find(([name]) => name.toLowerCase() === "authorization")?.[1];
  if (typeof authorization !== "string") return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  return match?.[1] ?? null;
}

// ─── Optional SNS notification ────────────────────────────────────────────────

async function publishNewOrderNotification(
	orderId: string,
	tableNumber: string,
	totalAmount: number,
): Promise<void> {
  if (
    process.env.LOCAL_DEMO_MODE === "true" &&
    !process.env.AWS_LAMBDA_FUNCTION_NAME
  ) return;
	const topicArn = process.env.SNS_NEW_ORDER_TOPIC_ARN;
	if (!topicArn) return; // SNS disabled — skip silently

	try {
		const { SNSClient, PublishCommand } = await import("@aws-sdk/client-sns");
		const snsClient = new SNSClient({
			region: process.env.AWS_REGION || "ap-southeast-1",
		});

		await snsClient.send(
			new PublishCommand({
				TopicArn: topicArn,
				Subject: `New Order — Table ${tableNumber}`,
				Message: [
					`New poke bowl order received!`,
					`Order ID  : ${orderId}`,
					`Table     : ${tableNumber}`,
					`Total     : ${totalAmount.toLocaleString("vi-VN")} VND`,
					`Status    : PENDING`,
					``,
					`Check kitchen board for details.`,
				].join("\n"),
			}),
		);

		console.log(JSON.stringify({ event: "SNS_PUBLISHED", orderId }));
	} catch (snsErr) {
		// Non-critical — log but do not fail the order creation
		console.error("SNS publish failed:", snsErr);
	}
}
