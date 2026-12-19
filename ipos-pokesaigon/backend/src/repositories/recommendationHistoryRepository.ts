import { randomUUID } from "crypto";
import {
	DynamoDBDocumentClient,
	PutCommand,
	QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import type { AiRecommendation } from "../ai/aiRecommendation";
import type { RecommendationRequest } from "../services/recommendationService";

const HISTORY_LIMIT = 10;

const docClient = DynamoDBDocumentClient.from(
	new DynamoDBClient({ region: process.env.AWS_REGION || "ap-southeast-1" }),
	{ marshallOptions: { removeUndefinedValues: true } },
);

export interface RecommendationHistoryItem {
	id: string;
	createdAt: string;
	prompt: string;
	maxBudgetVnd: number;
	customerPhone: string | null;
	protein: string | null;
	avoidSpicy: boolean;
	engine: "bedrock-nova-lite";
	explanation: string;
	choice: AiRecommendation["choice"];
	usage: AiRecommendation["usage"];
}

interface StoredRecommendationHistoryItem extends RecommendationHistoryItem {
	userId: string;
	createdAtId: string;
}

export class RecommendationHistoryUnavailableError extends Error {
	constructor() {
		super("Không thể truy cập lịch sử gợi ý trên AWS DynamoDB. Vui lòng thử lại.");
		this.name = "RecommendationHistoryUnavailableError";
	}
}

export class RecommendationHistoryRepository {
	constructor(
		private readonly client: DynamoDBDocumentClient = docClient,
		private readonly tableName = process.env.DYNAMODB_RECOMMENDATION_HISTORY_TABLE_NAME,
	) {}

	async save(
		userId: string,
		customerPhone: string | null,
		request: RecommendationRequest & { prompt: string },
		recommendation: Pick<AiRecommendation, "choice" | "explanation" | "usage">,
	): Promise<RecommendationHistoryItem> {
		const id = randomUUID();
		const createdAt = new Date().toISOString();
		const item: RecommendationHistoryItem = {
			id,
			createdAt,
			prompt: request.prompt.trim(),
			maxBudgetVnd: request.maxBudgetVnd,
			customerPhone,
			protein: request.protein ?? null,
			avoidSpicy: request.avoidSpicy ?? false,
			engine: "bedrock-nova-lite",
			explanation: recommendation.explanation,
			choice: recommendation.choice,
			usage: recommendation.usage,
		};

		try {
			await this.client.send(new PutCommand({
				TableName: this.requireTableName(),
				Item: {
					...item,
					userId,
					createdAtId: `${createdAt}#${id}`,
				} satisfies StoredRecommendationHistoryItem,
			}));
		} catch (error) {
			throw this.storageError(error);
		}

		return item;
	}

	async list(userId: string): Promise<RecommendationHistoryItem[]> {
		let result;
		try {
			result = await this.client.send(new QueryCommand({
				TableName: this.requireTableName(),
				KeyConditionExpression: "#userId = :userId",
				ExpressionAttributeNames: { "#userId": "userId" },
				ExpressionAttributeValues: { ":userId": userId },
				Limit: HISTORY_LIMIT,
				ScanIndexForward: false,
				ConsistentRead: true,
			}));
		} catch (error) {
			throw this.storageError(error);
		}

		return (result.Items ?? []).map((value) => {
			const { userId: _userId, createdAtId: _createdAtId, ...item } =
				value as StoredRecommendationHistoryItem;
			return item;
		});
	}

	private requireTableName(): string {
		if (!this.tableName) throw new RecommendationHistoryUnavailableError();
		return this.tableName;
	}

	private storageError(error: unknown): RecommendationHistoryUnavailableError {
		console.error("Recommendation history DynamoDB request failed", {
			errorName: error instanceof Error ? error.name : "UnknownError",
		});
		return new RecommendationHistoryUnavailableError();
	}
}

export const recommendationHistoryRepository = new RecommendationHistoryRepository();
