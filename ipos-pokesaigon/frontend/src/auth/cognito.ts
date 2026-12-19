// Cognito authorization-code + PKCE for a public browser client.
// Session storage deliberately avoids persistent tokens across browser restarts.
// Backend decisions ALWAYS rely on API Gateway verified JWT claims, never this UI.
const PREFIX = "thesis-auth-";
const encoder = new TextEncoder();
export type AuthProvider = "staff" | "customer";

function callbackUrl() { return window.location.origin + "/auth/callback"; }
function configuredValues(provider: AuthProvider) {
  const domain = provider === "customer"
    ? import.meta.env.VITE_COGNITO_CUSTOMER_DOMAIN
    : import.meta.env.VITE_COGNITO_DOMAIN;
  const clientId = provider === "customer"
    ? import.meta.env.VITE_COGNITO_CUSTOMER_CLIENT_ID
    : import.meta.env.VITE_COGNITO_CLIENT_ID;
  return domain && /^https:\/\/[a-z0-9.-]+$/.test(domain) && clientId
    ? { domain, clientId }
    : null;
}
export function isLoginConfigured(provider: AuthProvider): boolean {
  return configuredValues(provider) !== null;
}
function config(provider: AuthProvider) {
  const values = configuredValues(provider);
  if (!values) {
    const configName = provider === "customer" ? "VITE_COGNITO_CUSTOMER" : "VITE_COGNITO";
    throw new Error(`Cognito configuration missing. Set ${configName}_DOMAIN and ${configName}_CLIENT_ID.`);
  }
  return values;
}
function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function randomString() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}
function activeProvider(): AuthProvider | null {
  const provider = sessionStorage.getItem(PREFIX + "provider");
  return provider === "staff" || provider === "customer" ? provider : null;
}
export function safeNextPath(path: string | null): string {
  return path?.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\") ? path : "/order";
}
export async function login(next?: string, provider: AuthProvider = "staff", loginHint?: string) {
  const c = config(provider);
  const verifier = randomString();
  const state = randomString();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier)));
  sessionStorage.removeItem(PREFIX + "access-token");
  sessionStorage.setItem(PREFIX + "provider", provider);
  sessionStorage.setItem(PREFIX + "verifier", verifier);
  sessionStorage.setItem(PREFIX + "state", state);
  sessionStorage.setItem(PREFIX + "next", safeNextPath(next ?? "/order"));
  if (provider === "customer" && loginHint) sessionStorage.setItem(PREFIX + "customer-phone", loginHint);
  else sessionStorage.removeItem(PREFIX + "customer-phone");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: c.clientId,
    redirect_uri: callbackUrl(),
    scope: provider === "customer" ? "openid phone profile" : "openid email profile",
    state,
    code_challenge_method: "S256",
    code_challenge: base64url(digest),
  });
  if (loginHint) params.set("login_hint", loginHint);
  window.location.assign(c.domain + "/oauth2/authorize?" + params);
}
export async function finishLogin(): Promise<string> {
  const provider = activeProvider();
  if (!provider) throw new Error("Login session is missing. Start login again.");
  const c = config(provider);
  const query = new URLSearchParams(window.location.search);
  const code = query.get("code");
  const state = query.get("state");
  const expected = sessionStorage.getItem(PREFIX + "state");
  const verifier = sessionStorage.getItem(PREFIX + "verifier");
  if (!code || !state || !expected || state !== expected || !verifier) {
    throw new Error("Invalid OAuth callback state. Start login again.");
  }
  sessionStorage.removeItem(PREFIX + "state");
  sessionStorage.removeItem(PREFIX + "verifier");
  const response = await fetch(c.domain + "/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: c.clientId,
      code, code_verifier: verifier, redirect_uri: callbackUrl(),
    }),
  });
  if (!response.ok) throw new Error("Cognito code exchange failed; sign in again.");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("access_token" in data) || typeof data.access_token !== "string") {
    throw new Error("Cognito did not return an access token.");
  }
  sessionStorage.setItem(PREFIX + "access-token", data.access_token);
  const next = safeNextPath(sessionStorage.getItem(PREFIX + "next"));
  sessionStorage.removeItem(PREFIX + "next");
  return next;
}
type Claims = { sub?: string; exp?: number; token_use?: string; client_id?: string; "cognito:groups"?: string[] | string };
function claims(): Claims | null {
  const token = sessionStorage.getItem(PREFIX + "access-token");
  const provider = activeProvider();
  if (!token || !provider) return null;
  try {
    const c = config(provider);
    const payload = token.split(".")[1];
    if (!payload) return null;
    const parsed = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as Claims;
    if (parsed.token_use !== "access" || parsed.client_id !== c.clientId || !parsed.exp || Date.now() / 1000 >= parsed.exp - 30) return null;
    return parsed;
  } catch { return null; }
}
export function accessToken(): string | null {
  return claims() ? sessionStorage.getItem(PREFIX + "access-token") : null;
}
export function isCustomerSession(): boolean {
  return activeProvider() === "customer" && !!accessToken();
}
export function customerPhone(): string | null {
  return isCustomerSession() ? sessionStorage.getItem(PREFIX + "customer-phone") : null;
}
export type UiRole = "CUSTOMER" | "KITCHEN" | "CASHIER" | "MANAGER";
export function roles(): UiRole[] {
  if (!claims()) return [];
  if (activeProvider() === "customer") return ["CUSTOMER"];
  const raw = claims()?.["cognito:groups"];
  const groups = Array.isArray(raw) ? raw : typeof raw === "string" ? (() => {
    const input=raw.trim();
    if (!input.startsWith("[")) return input.split(",").map(item => item.trim());
    try {
      const parsed: unknown=JSON.parse(input);
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === "string");
    } catch { /* tolerate gateway serialized bracketed lists */ }
    return input.endsWith("]") ? input.slice(1,-1).split(",").map(item => item.trim().replace(/^["']|["']$/g, "")) : [];
  })() : [];
  const staff = (["KITCHEN", "CASHIER", "MANAGER"] as UiRole[]).filter(r => groups.includes(r));
  return staff.length ? staff : ["CUSTOMER"];
}
export function hasRole(allowed: UiRole[]) {
  return !!accessToken() && roles().some(r => allowed.includes(r));
}
export function authenticatedLandingPath(): string {
  if (hasRole(["MANAGER"])) return "/manager";
  if (hasRole(["KITCHEN"])) return "/kitchen";
  if (hasRole(["CASHIER"])) return "/cashier";
  return "/order";
}
export function logout() {
  const provider = activeProvider() ?? "staff";
  const c = config(provider);
  sessionStorage.removeItem(PREFIX + "access-token");
  sessionStorage.removeItem(PREFIX + "provider");
  sessionStorage.removeItem(PREFIX + "customer-phone");
  sessionStorage.removeItem(PREFIX + "state");
  sessionStorage.removeItem(PREFIX + "verifier");
  sessionStorage.removeItem(PREFIX + "next");
  const query = new URLSearchParams({ client_id: c.clientId, logout_uri: window.location.origin + "/login" });
  window.location.assign(c.domain + "/logout?" + query);
}
