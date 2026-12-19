import type { APIGatewayProxyEventV2 } from "aws-lambda";

export type AppRole = "CUSTOMER" | "KITCHEN" | "CASHIER" | "MANAGER";
export type AuthProvider = "staff" | "customer";
export interface Principal {
  sub: string;
  roles: readonly AppRole[];
  authProvider: AuthProvider;
}

// API Gateway's JWT authorizer verifies JWT signature, issuer, expiry and app-client audience.
// Never parse an Authorization header as trustworthy claims inside this Lambda.
export function parseCognitoGroups(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value !== "string" || !value.trim()) return [];
  const input = value.trim();
  if (input.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(input);
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === "string");
    } catch { /* Handle non-JSON bracketed claims when the gateway serializes a list. */ }
    if (!input.endsWith("]")) return [];
    return input.slice(1, -1).split(",").map(part => part.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  }
  return input.split(",").map(part => part.trim()).filter(Boolean);
}

export function principalFromVerifiedGatewayEvent(event: APIGatewayProxyEventV2): Principal | null {
  const context = event.requestContext as typeof event.requestContext & {
    authorizer?: { jwt?: { claims?: Record<string, unknown> } };
  };
  const claims = context.authorizer?.jwt?.claims;
  const staffClientId = process.env.COGNITO_CLIENT_ID;
  const customerClientId = process.env.CUSTOMER_COGNITO_CLIENT_ID;
  if (!claims || !staffClientId) return null;
  if (claims.token_use !== "access") return null;
  const authProvider: AuthProvider | null = claims.client_id === customerClientId && customerClientId
    ? "customer"
    : claims.client_id === staffClientId
      ? "staff"
      : null;
  if (!authProvider) return null;
  if (typeof claims.sub !== "string" || !claims.sub.trim()) return null;
  if (authProvider === "customer") return { sub: claims.sub, roles: ["CUSTOMER"], authProvider };
  const rawGroups: unknown = claims["cognito:groups"];
  const groups = parseCognitoGroups(rawGroups);
  const allowed: AppRole[] = ["KITCHEN", "CASHIER", "MANAGER"];
  const matched = allowed.filter(role => groups.includes(role));
  // New accounts cannot self-assign privileges: only admin-assigned Cognito groups are elevated.
  return { sub: claims.sub, roles: matched.length ? matched : ["CUSTOMER"], authProvider };
}

export function can(principal: Principal, action: "order:create" | "order:list" | "order:read-all" | "order:status" | "order:payment" | "analytics:read"): boolean {
  switch (action) {
    case "order:create": return true;
    case "analytics:read": return principal.roles.includes("MANAGER");
    case "order:list":
    case "order:read-all": return principal.roles.some(r => r === "KITCHEN" || r === "CASHIER" || r === "MANAGER");
    case "order:status": return principal.roles.some(r => r === "KITCHEN" || r === "MANAGER");
    case "order:payment": return principal.roles.some(r => r === "CASHIER" || r === "MANAGER");
  }
}
