import { createHash, createHmac } from "node:crypto";

export interface AiTextResult {
  text: string;
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value, "utf8").digest();
}
function signingKey(secret: string, stamp: string, region: string) {
  return hmac(hmac(hmac(hmac("AWS4" + secret, stamp), region), "bedrock"), "aws4_request");
}
export class AiUnavailableError extends Error {
  constructor() { super("AI provider unavailable"); this.name = "AiUnavailableError"; }
}
/**
 * Minimal SigV4 client for Bedrock Converse. No static credential files.
 * Uses only temporary AWS Lambda environment credentials; no secrets reach logs or frontend.
 */
export async function converseText(system: string, user: string): Promise<AiTextResult> {
  const accessKey = process.env.AWS_ACCESS_KEY_ID;
  const secretKey = process.env.AWS_SECRET_ACCESS_KEY;
  const token = process.env.AWS_SESSION_TOKEN;
  const region = process.env.AWS_REGION || "us-east-1";
  const modelId = process.env.BEDROCK_MODEL_ID || "amazon.nova-lite-v1:0";
  if (!accessKey || !secretKey || !/^[-a-z0-9]+$/.test(region) ||
      !/^(amazon\.nova-lite-v1:0|us\.amazon\.nova-lite-v1:0)$/.test(modelId)) throw new AiUnavailableError();
  if (system.length > 3000 || user.length > 6000) throw new AiUnavailableError();
  const payload = JSON.stringify({
    system: [{ text: system }],
    messages: [{ role: "user", content: [{ text: user }] }],
    inferenceConfig: { maxTokens: 350, temperature: 0.1 },
  });
  const host = `bedrock-runtime.${region}.amazonaws.com`;
  const path = `/model/${encodeURIComponent(modelId)}/converse`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${region}/bedrock/aws4_request`;
  const bodyHash = sha256(payload);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    host,
    "x-amz-content-sha256": bodyHash,
    "x-amz-date": amzDate,
  };
  if (token) headers["x-amz-security-token"] = token;
  const headerNames = Object.keys(headers).sort();
  const canonicalHeaders = headerNames.map(name => `${name}:${headers[name].trim()}\n`).join("");
  const signedHeaders = headerNames.join(";");
  const canonical = ["POST", path, "", canonicalHeaders, signedHeaders, bodyHash].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const signature = createHmac("sha256", signingKey(secretKey, dateStamp, region)).update(toSign).digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const start = Date.now();
  let result: Response;
  try {
    result = await fetch(`https://${host}${path}`, {
      method: "POST", headers: { ...headers, authorization }, body: payload,
      signal: AbortSignal.timeout(10000),
    });
  } catch { throw new AiUnavailableError(); }
  if (!result.ok) throw new AiUnavailableError();
  let json: unknown;
  try { json = await result.json(); } catch { throw new AiUnavailableError(); }
  if (!json || typeof json !== "object") throw new AiUnavailableError();
  const envelope = json as {
    output?: {message?: {content?: Array<{text?:string}>}};
    usage?: {inputTokens?:number; outputTokens?:number};
  };
  const text = envelope.output?.message?.content?.map(c => c.text ?? "").join("\n").trim();
  if (!text || text.length > 12000) throw new AiUnavailableError();
  return {
    text, modelId,
    inputTokens: envelope.usage?.inputTokens ?? 0,
    outputTokens: envelope.usage?.outputTokens ?? 0,
    latencyMs: Date.now() - start,
  };
}
