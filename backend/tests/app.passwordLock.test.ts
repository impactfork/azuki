import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function loadApp() {
	vi.resetModules();
	const { default: app } = await import("../src/app.js");
	return app;
}

type App = Awaited<ReturnType<typeof loadApp>>;

function unlock(app: App, ip: string, password?: string) {
	return app.request("/api/unlock", {
		method: "POST",
		headers: {
			"x-forwarded-for": ip,
			...(password === undefined ? {} : { "x-app-password": password }),
		},
	});
}

describe("Sperre nach falschen Passwörtern", () => {
	beforeEach(() => {
		vi.stubEnv("APP_PASSWORD", "geheim");
		vi.stubEnv("RATE_LIMIT_TABLE", "");
	});

	afterEach(() => {
		vi.unstubAllEnvs();
		vi.useRealTimers();
	});

	it("sperrt eine Adresse nach zehn falschen Eingaben, auch für das richtige Passwort", async () => {
		const app = await loadApp();

		for (let i = 0; i < 10; i++) {
			expect((await unlock(app, "198.51.100.1", `falsch-${i}`)).status).toBe(
				401,
			);
		}
		const locked = await unlock(app, "198.51.100.1", "falsch-10");
		expect(locked.status).toBe(429);
		expect(Number(locked.headers.get("Retry-After"))).toBeGreaterThan(0);

		expect((await unlock(app, "198.51.100.1", "geheim")).status).toBe(429);
		const stats = await app.request("/api/stats", {
			headers: {
				"x-forwarded-for": "198.51.100.1",
				"x-app-password": "geheim",
			},
		});
		expect(stats.status).toBe(429);
	});

	it("lässt andere Adressen unberührt", async () => {
		const app = await loadApp();
		for (let i = 0; i < 11; i++) {
			await unlock(app, "198.51.100.2", "falsch");
		}

		expect((await unlock(app, "198.51.100.3", "geheim")).status).toBe(200);
	});

	it("hebt die Sperre nach Ablauf des Zeitfensters auf", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		const app = await loadApp();
		for (let i = 0; i < 11; i++) {
			await unlock(app, "198.51.100.4", "falsch");
		}
		expect((await unlock(app, "198.51.100.4", "geheim")).status).toBe(429);

		vi.advanceTimersByTime(10 * 60 * 1000 + 1000);

		expect((await unlock(app, "198.51.100.4", "geheim")).status).toBe(200);
	});

	it("zählt richtige Eingaben und Anfragen ohne Passwort nicht mit", async () => {
		const app = await loadApp();
		for (let i = 0; i < 30; i++) {
			expect((await unlock(app, "198.51.100.5", "geheim")).status).toBe(200);
			expect((await unlock(app, "198.51.100.5")).status).toBe(401);
		}
	});

	it("greift nicht bei öffentlichen Routen", async () => {
		const app = await loadApp();
		for (let i = 0; i < 11; i++) {
			await unlock(app, "198.51.100.6", "falsch");
		}
		const health = await app.request("/api/health", {
			headers: {
				"x-forwarded-for": "198.51.100.6",
				"x-app-password": "falsch",
			},
		});

		expect(health.status).toBe(200);
	});
});
