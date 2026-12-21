import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

let client: DynamoDBClient | null = null;

/**
 * Shared DynamoDB client for the daily LLM budget and rate limiting.
 *
 * Tight limits: both sit in front of user requests and must fail open quickly
 * instead of holding the request until the Lambda times out.
 * throwOnRequestTimeout is required: without it the SDK only logs a warning
 * when requestTimeout is exceeded and keeps waiting.
 *
 * A retry after a timeout can apply an ADD twice. Both callers count upwards,
 * so this errs on the strict side.
 */
export function getDynamoClient(): DynamoDBClient {
	client ??= new DynamoDBClient({
		maxAttempts: 2,
		requestHandler: {
			connectionTimeout: 1000,
			requestTimeout: 2000,
			throwOnRequestTimeout: true,
		},
	});
	return client;
}
