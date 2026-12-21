import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();

vi.mock("@aws-sdk/client-dynamodb", () => ({
	DynamoDBClient: vi.fn(function () {
		return { send };
	}),
	UpdateItemCommand: vi.fn(function (input) {
		return { kind: "update", input };
	}),
	QueryCommand: vi.fn(function (input) {
		return { kind: "query", input };
	}),
	GetItemCommand: vi.fn(function (input) {
		return { kind: "get", input };
	}),
}));

async function loadApp() {
	vi.resetModules();
	const { default: app } = await import("../src/app.js");
	return app;
}

function postEvent(app: Awaited<ReturnType<typeof loadApp>>, body: unknown) {
	return app.request("/api/event", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"x-forwarded-for": "203.0.113.7",
			"User-Agent": "TestBrowser/1.0",
		},
		body: typeof body === "string" ? body : JSON.stringify(body),
	});
}

describe("anonyme Nutzungszahlen", () => {
	beforeEach(() => {
		send.mockReset();
		send.mockResolvedValue({});
		vi.stubEnv("USAGE_EVENTS_TABLE", "usage-test");
		vi.stubEnv("APP_PASSWORD", "geheim");
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("zählt ein bekanntes Ereignis mit Tag und Namen, sonst nichts", async () => {
		const app = await loadApp();
		const res = await postEvent(app, { name: "view_landing" });

		expect(res.status).toBe(204);
		expect(send).toHaveBeenCalledTimes(1);
		const { input } = send.mock.calls[0][0];
		expect(input.TableName).toBe("usage-test");
		expect(Object.keys(input.Key)).toEqual(["day", "name"]);
		expect(input.Key.name).toEqual({ S: "view_landing" });
		expect(input.Key.day.S).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		// Weder IP-Adresse noch User-Agent gelangen in den Schreibbefehl.
		const written = JSON.stringify(input);
		expect(written).not.toContain("203.0.113.7");
		expect(written).not.toContain("TestBrowser");
	});

	it("verwirft unbekannte Namen und kaputte Anfragen ohne Fehler", async () => {
		const app = await loadApp();

		expect((await postEvent(app, { name: "irgendwas" })).status).toBe(204);
		expect((await postEvent(app, { name: 42 })).status).toBe(204);
		expect((await postEvent(app, "kein json")).status).toBe(204);
		expect(send).not.toHaveBeenCalled();
	});

	it("antwortet auch dann mit 204, wenn DynamoDB ausfällt", async () => {
		send.mockRejectedValue(new Error("boom"));
		const app = await loadApp();

		expect((await postEvent(app, { name: "view_start" })).status).toBe(204);
	});

	it("zählt ohne Tabelle nichts", async () => {
		vi.stubEnv("USAGE_EVENTS_TABLE", "");
		const app = await loadApp();

		expect((await postEvent(app, { name: "view_start" })).status).toBe(204);
		expect(send).not.toHaveBeenCalled();
	});

	it("gibt die Auswertung nur mit Passwort heraus", async () => {
		const app = await loadApp();

		expect((await app.request("/api/stats")).status).toBe(401);
	});

	it("summiert die Zähler über den Zeitraum", async () => {
		send.mockImplementation(({ input }) =>
			Promise.resolve({
				Items:
					input.ExpressionAttributeValues[":day"].S === "2026-12-20"
						? [{ name: { S: "view_landing" }, count: { N: "3" } }]
						: [
								{ name: { S: "view_landing" }, count: { N: "2" } },
								{ name: { S: "pdf_profile" }, count: { N: "1" } },
							],
			}),
		);
		const app = await loadApp();
		const res = await app.request("/api/stats?from=2026-12-20&to=2026-12-21", {
			headers: { "x-app-password": "geheim" },
		});

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			from: "2026-12-20",
			to: "2026-12-21",
			days: {
				"2026-12-20": { view_landing: 3 },
				"2026-12-21": { view_landing: 2, pdf_profile: 1 },
			},
			total: { view_landing: 5, pdf_profile: 1 },
		});
	});

	it("kennt Eval und Personas nicht, wenn die internen Werkzeuge aus sind", async () => {
		vi.stubEnv("INTERNAL_TOOLS", "off");
		const app = await loadApp();
		const auth = { headers: { "x-app-password": "geheim" } };

		expect((await app.request("/api/eval/default-prompt", auth)).status).toBe(
			404,
		);
		expect((await app.request("/api/personas", auth)).status).toBe(404);
		expect((await app.request("/api/personas/nico", auth)).status).toBe(404);
		// Die Nutzungszahlen bleiben erreichbar.
		expect(
			(await app.request("/api/stats?from=2026-12-21&to=2026-12-21", auth))
				.status,
		).toBe(200);
	});

	it("lässt Eval ohne den Schalter wie bisher zu", async () => {
		const app = await loadApp();
		const res = await app.request("/api/eval/default-prompt", {
			headers: { "x-app-password": "geheim" },
		});

		expect(res.status).toBe(200);
	});

	it("lehnt einen ungültigen Zeitraum ab", async () => {
		const app = await loadApp();
		const res = await app.request("/api/stats?from=2026-12-21&to=2026-12-01", {
			headers: { "x-app-password": "geheim" },
		});

		expect(res.status).toBe(400);
	});
});
