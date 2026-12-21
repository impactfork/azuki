import { QueryCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import type { UsageEventName } from "@azuki/shared";
import { getDynamoClient } from "./dynamoClient.js";

/**
 * Anonyme Nutzungszahlen: ein Zähler je Tag und Ereignis in DynamoDB.
 *
 * Gespeichert werden nur Tag, Ereignisname und Anzahl. IP-Adresse,
 * User-Agent oder eine Kennung des Besuchs gelangen nicht in die Tabelle,
 * einzelne Aufrufe lassen sich daraus nicht rekonstruieren.
 *
 * Aktiv nur mit gesetztem USAGE_EVENTS_TABLE (AWS-Betrieb). Ohne Tabelle
 * und bei DynamoDB-Fehlern wird nichts gezählt; die App läuft weiter.
 */

const MAX_RANGE_DAYS = 366;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const berlinDay = new Intl.DateTimeFormat("sv-SE", {
	timeZone: "Europe/Berlin",
});

function tableName(): string | null {
	return process.env.USAGE_EVENTS_TABLE?.trim() || null;
}

/** Kalendertag in Berlin, z. B. "2026-12-21". */
export function usageDayKey(now: Date = new Date()): string {
	return berlinDay.format(now);
}

export async function recordUsageEvent(
	name: UsageEventName,
	now: Date = new Date(),
): Promise<void> {
	const table = tableName();
	if (!table) {
		return;
	}
	try {
		await getDynamoClient().send(
			new UpdateItemCommand({
				TableName: table,
				Key: { day: { S: usageDayKey(now) }, name: { S: name } },
				UpdateExpression: "ADD #count :one",
				ExpressionAttributeNames: { "#count": "count" },
				ExpressionAttributeValues: { ":one": { N: "1" } },
			}),
		);
	} catch (err) {
		const reason = err instanceof Error ? err.message : String(err);
		console.error(`Usage event not counted: ${reason}`);
	}
}

/** Alle Tage von `from` bis `to` (einschließlich); null bei ungültigem Zeitraum. */
export function listDays(from: string, to: string): string[] | null {
	if (!DAY_PATTERN.test(from) || !DAY_PATTERN.test(to)) {
		return null;
	}
	const start = Date.parse(`${from}T00:00:00Z`);
	const end = Date.parse(`${to}T00:00:00Z`);
	if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
		return null;
	}
	const days: string[] = [];
	for (let t = start; t <= end; t += 86_400_000) {
		days.push(new Date(t).toISOString().slice(0, 10));
		if (days.length > MAX_RANGE_DAYS) {
			return null;
		}
	}
	return days;
}

export interface UsageStats {
	days: Record<string, Record<string, number>>;
	total: Record<string, number>;
}

export async function readUsageStats(days: string[]): Promise<UsageStats> {
	const stats: UsageStats = { days: {}, total: {} };
	const table = tableName();
	if (!table) {
		return stats;
	}
	for (const day of days) {
		const result = await getDynamoClient().send(
			new QueryCommand({
				TableName: table,
				KeyConditionExpression: "#day = :day",
				ExpressionAttributeNames: { "#day": "day" },
				ExpressionAttributeValues: { ":day": { S: day } },
			}),
		);
		for (const item of result.Items ?? []) {
			const name = item.name?.S;
			const count = Number(item.count?.N ?? 0);
			if (!name || !count) {
				continue;
			}
			(stats.days[day] ??= {})[name] = count;
			stats.total[name] = (stats.total[name] ?? 0) + count;
		}
	}
	return stats;
}
