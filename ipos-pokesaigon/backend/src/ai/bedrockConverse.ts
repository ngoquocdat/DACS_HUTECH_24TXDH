import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";

export interface AiTextResult {
  text: string;
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export class AiUnavailableError extends Error {
  constructor() { super("AI provider unavailable"); this.name = "AiUnavailableError"; }
}
/**
 * The SDK default credential chain uses the Lambda execution role in AWS and
 * the developer's configured AWS identity during local development.
 */
type ConverseClient = Pick<BedrockRuntimeClient, "send">;

let client: BedrockRuntimeClient | undefined;
function getClient(): BedrockRuntimeClient {
  client ??= new BedrockRuntimeClient({
    region: process.env.AWS_REGION || "us-east-1",
    maxAttempts: 1,
  });
  return client;
}

export async function converseText(
  system: string,
  user: string,
  bedrockClient: ConverseClient = getClient(),
): Promise<AiTextResult> {
  const modelId = process.env.BEDROCK_MODEL_ID || "amazon.nova-lite-v1:0";
  if (!/^(amazon\.nova-lite-v1:0|us\.amazon\.nova-lite-v1:0)$/.test(modelId) ||
      system.length > 3000 || user.length > 6000) throw new AiUnavailableError();
  const now = new Date();
  const startedAt = now.getTime();
  const response = await bedrockClient.send(new ConverseCommand({
    modelId,
    system: [{ text: system }],
    messages: [{ role: "user", content: [{ text: user }] }],
    inferenceConfig: { maxTokens: 350, temperature: 0.1 },
  }), { abortSignal: AbortSignal.timeout(10000) });
  const text = response.output?.message?.content
    ?.map(block => "text" in block && typeof block.text === "string" ? block.text : "")
    .join("\n").trim();
  if (!text || text.length > 12000) throw new AiUnavailableError();
  return {
    text, modelId,
    inputTokens: response.usage?.inputTokens ?? 0,
    outputTokens: response.usage?.outputTokens ?? 0,
    latencyMs: Date.now() - startedAt,
  };
}
