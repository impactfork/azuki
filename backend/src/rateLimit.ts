import { createHmac } from "node:crypto";
import { UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import type { Context } from "hono";
import { getDynamoClient } from "./dynamoClient.js";

interface RateLimiterOptions {
	windowMs: number;
	max: number;
	now?: () => number;
	store?: Map<string, number[]>;
}

export function createRateLimiter({
	windowMs,
	max,
	now = Date.now,
	store: hits = new Map(),
}: RateLimiterOptions): (key: string) => boolean {
	let lastSweep = now();

	return function isAllowed(key: string): boolean {
		const timestamp = now();
		if (timestamp - lastSweep >= windowMs) {
			for (const [storedKey, storedHits] of hits) {
				if (timestamp - storedHits[storedHits.length - 1] >= windowMs) {
					hits.delete(storedKey);
				}
			}
			lastSweep = timestamp;
		}
		const recent = (hits.get(key) ?? []).filter(
			(hit) => timestamp - hit < windowMs,
		);
		if (recent.length >= max) {
			hits.set(key, recent);
			return false;
		}
		recent.push(timestamp);
		hits.set(key, recent);
		return true;
	};
}

interface SharedRateLimiterOptions {
	/** Separates the counters of different routes in the shared table. */
	name: string;
	windowMs: number;
	max: number;
}

/**
 * Rate limiter that also holds across Lambda instances.
 *
 * The in-memory limiter above counts per process. On Lambda, parallel
 * requests spread over several instances and every cold start begins at
 * zero, so with RATE_LIMIT_TABLE set the hits are additionally counted in
 * DynamoDB (fixed window, one item per route, client and window; removed by
 * TTL). Without the table (Vercel, local) only the in-memory limiter applies.
 * DynamoDB errors fail open (logged).
 */
/**
 * Unter welchem Namen ein Client in DynamoDB steht. Mit ORIGIN_SECRET (AWS)
 * ein HMAC der Adresse: In der Tabelle liegt dann keine IP-Adresse, und ohne
 * das Secret lässt sich aus dem Eintrag keine zurückrechnen.
 */
export function storedClientKey(key: string): string {
	const secret = process.env.ORIGIN_SECRET;
	if (!secret) {
		return key;
	}
	return createHmac("sha256", secret).update(key).digest("hex").slice(0, 32);
}

export function createSharedRateLimiter({
	name,
	windowMs,
	max,
}: SharedRateLimiterOptions): (key: string) => Promise<boolean> {
	const isAllowedLocally = createRateLimiter({ windowMs, max });

	return async function isAllowed(key: string): Promise<boolean> {
		if (!isAllowedLocally(key)) {
			return false;
		}
		const table = process.env.RATE_LIMIT_TABLE?.trim();
		if (!table) {
			return true;
		}
		const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
		const expiresAt = Math.ceil((windowStart + 2 * windowMs) / 1000);
		try {
			const result = await getDynamoClient().send(
				new UpdateItemCommand({
					TableName: table,
					Key: { id: { S: `${name}#${storedClientKey(key)}#${windowStart}` } },
					UpdateExpression:
						"ADD hits :one SET expiresAt = if_not_exists(expiresAt, :expiresAt)",
					ExpressionAttributeValues: {
						":one": { N: "1" },
						":expiresAt": { N: String(expiresAt) },
					},
					ReturnValues: "UPDATED_NEW",
				}),
			);
			return Number(result.Attributes?.hits?.N ?? 0) <= max;
		} catch (err) {
			console.error("Shared rate limit check failed, allowing call:", err);
			return true;
		}
	};
}

const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;
const HEXTET = /^[0-9a-f]{1,4}$/i;

/**
 * Key a client is counted under. IPv4 addresses stay as they are. IPv6
 * addresses are cut to their /64 prefix: a single connection usually owns
 * the whole /64 and could otherwise get a fresh quota with every address.
 * Anything that is not a plain IPv6 address is returned unchanged.
 */
export function rateLimitKey(ip: string): string {
	if (!ip.includes(":")) {
		return ip;
	}
	const mapped = IPV4_MAPPED.exec(ip);
	if (mapped) {
		return mapped[1];
	}
	const halves = ip.split("::");
	if (halves.length > 2) {
		return ip;
	}
	const head = halves[0] ? halves[0].split(":") : [];
	const tail = halves[1] ? halves[1].split(":") : [];
	const hextets =
		halves.length === 2
			? [
					...head,
					...new Array<string>(Math.max(0, 8 - head.length - tail.length)).fill(
						"0",
					),
					...tail,
				]
			: head;
	if (hextets.length !== 8 || !hextets.every((part) => HEXTET.test(part))) {
		return ip;
	}
	const prefix = hextets
		.slice(0, 4)
		.map((part) => Number.parseInt(part, 16).toString(16));
	return `${prefix.join(":")}::/64`;
}

/** Bindings entry lambda.ts sets after it has verified the CloudFront origin. */
export const VERIFIED_VIEWER_IP = "azukiViewerIp";

// Behind CloudFront (AWS deployment), x-forwarded-for keeps whatever the
// client sent and appends the real address, so its first entry is
// spoofable. There, the CloudFront function (sst.config.ts) writes the
// viewer's address into x-azuki-viewer-ip, and lambda.ts passes it on in the
// bindings once it has verified that the request came through CloudFront.
// Bindings can't be set by a client, so no header is trusted here.
// On Vercel, x-forwarded-for is edge-injected and unspoofable.
export function getClientIp(c: Context): string {
	const bindings = c.env as Record<string, unknown> | undefined;
	const viewerIp = bindings?.[VERIFIED_VIEWER_IP];
	if (typeof viewerIp === "string" && viewerIp) {
		return rateLimitKey(viewerIp);
	}
	const forwardedFor = c.req.header("x-forwarded-for")?.split(",")[0].trim();
	if (forwardedFor) {
		return rateLimitKey(forwardedFor);
	}
	const realIp = c.req.header("x-real-ip")?.trim();
	return realIp ? rateLimitKey(realIp) : "unknown";
}
