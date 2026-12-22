import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactRequestSchema } from "../src/schemas/contact.js";
import {
	PROFILE_LIST_MAX,
	PROFILE_LONG_TEXT_MAX,
	PROFILE_RECORD_MAX,
	PROFILE_TEXT_MAX,
	UserProfileSchema,
} from "../src/schemas/userProfile.js";
import { VacanciesRequestSchema } from "../src/schemas/vacancies.js";
import { storedClientKey } from "../src/rateLimit.js";

const baseProfile = {
	inSchool: true,
	educationLevel: null,
	favoriteSubjects: [],
	interests: [],
	customInterests: [],
	workExpectations: [],
	strengths: {},
	workPreferences: {},
	noGos: {},
};

async function loadApp() {
	vi.resetModules();
	const { default: app } = await import("../src/app.js");
	return app;
}

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

describe("Profil: Eingaben werden gekürzt", () => {
	it("kürzt überlange Texte und Listen, statt sie abzulehnen", () => {
		const parsed = UserProfileSchema.parse({
			...baseProfile,
			customInterests: Array.from({ length: 500 }, () => "x".repeat(10_000)),
			preferredJobs: ["y".repeat(10_000)],
			practicalExperiences: [
				{
					id: "a",
					description: "z".repeat(50_000),
					selectedExperienceId: null,
					selectedExperienceLabel: null,
					rating: 3,
				},
			],
			strengths: Object.fromEntries(
				Array.from({ length: 5000 }, (_, i) => [`s${i}`, 1]),
			),
		});

		expect(parsed.customInterests).toHaveLength(PROFILE_LIST_MAX);
		expect(parsed.customInterests[0]).toHaveLength(PROFILE_TEXT_MAX);
		expect(parsed.preferredJobs[0]).toHaveLength(PROFILE_TEXT_MAX);
		expect(parsed.practicalExperiences[0].description).toHaveLength(
			PROFILE_LONG_TEXT_MAX,
		);
		expect(Object.keys(parsed.strengths)).toHaveLength(PROFILE_RECORD_MAX);
		expect(JSON.stringify(parsed).length).toBeLessThan(40_000);
	});

	it("lässt ein normales Profil unverändert", () => {
		const profile = {
			...baseProfile,
			interests: ["Technik"],
			customInterests: ["Fahrräder reparieren"],
			strengths: { teamwork: 4 },
			noGos: { nightshift: "rejected" },
		};
		const parsed = UserProfileSchema.parse(profile);

		expect(parsed.customInterests).toEqual(["Fahrräder reparieren"]);
		expect(parsed.strengths).toEqual({ teamwork: 4 });
		expect(parsed.noGos).toEqual({ nightshift: "rejected" });
	});
});

describe("Kontaktformular: Feldgrenzen", () => {
	const valid = {
		firstname: "Ada",
		postalcode: "10115",
		contactType: "mail",
		email: "ada@example.org",
		marketingConsent: false,
	};

	it("nimmt eine normale Anfrage an", () => {
		expect(
			ContactRequestSchema.safeParse({ ...valid, birthdate: "2008-02-29" })
				.success,
		).toBe(true);
	});

	it("lehnt überlange Felder und unmögliche Daten ab", () => {
		const bad = [
			{ firstname: "a".repeat(101) },
			{ phonenumber: "1".repeat(41) },
			{ email: `${"a".repeat(250)}@example.org` },
			{ birthdate: "9999-99-99" },
			{ birthdate: "2007-02-30" },
			{ birthdate: "2999-01-01" },
		];
		for (const override of bad) {
			expect(
				ContactRequestSchema.safeParse({ ...valid, ...override }).success,
			).toBe(false);
		}
	});
});

describe("Stellensuche: Grenzen", () => {
	it("lehnt zu viele oder zu lange Wunschberufe ab", () => {
		const base = { postcode: "10115", occupations: ["Koch/Köchin"] };

		expect(VacanciesRequestSchema.safeParse(base).success).toBe(true);
		expect(
			VacanciesRequestSchema.safeParse({
				...base,
				preferredJobs: Array.from({ length: 11 }, () => "x"),
			}).success,
		).toBe(false);
		expect(
			VacanciesRequestSchema.safeParse({
				...base,
				preferredJobs: ["x".repeat(101)],
			}).success,
		).toBe(false);
	});

	it("begrenzt die Detailabrufe je Adresse", async () => {
		const app = await loadApp();
		const statuses: number[] = [];
		for (let i = 0; i < 601; i++) {
			const res = await app.request("/api/vacancies/%20", {
				headers: { "x-forwarded-for": "198.51.100.20" },
			});
			statuses.push(res.status);
		}

		expect(statuses.slice(0, 600)).not.toContain(429);
		expect(statuses[600]).toBe(429);
	});
});

describe("Stellennummer", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	async function statusFor(refnr: string) {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("{}", { status: 404 })),
		);
		const app = await loadApp();
		const res = await app.request(
			`/api/vacancies/${encodeURIComponent(refnr)}`,
		);
		return res.status;
	}

	it("nimmt Nummern mit Unterstrich an", async () => {
		// Kein 400: die Nummer geht an die Jobsuche, die hier 404 meldet.
		expect(await statusFor("14795-69477_126107-S")).toBe(404);
		expect(await statusFor("13635-a0f72d29_JB5232168-S")).toBe(404);
		expect(await statusFor("10000-1200855466-S")).toBe(404);
	});

	it("lehnt andere Zeichen und überlange Nummern ab", async () => {
		expect(await statusFor("10000 123")).toBe(400);
		expect(await statusFor("10000/../x")).toBe(400);
		expect(await statusFor("a".repeat(65))).toBe(400);
	});
});

describe("Anfragegröße", () => {
	it("lehnt übergroße Anfragen mit 413 ab", async () => {
		const app = await loadApp();
		const res = await app.request("/api/match", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"x-forwarded-for": "198.51.100.21",
			},
			body: JSON.stringify({ filler: "x".repeat(300 * 1024) }),
		});

		expect(res.status).toBe(413);
	});
});

describe("Bild-Proxy", () => {
	const url =
		"/api/image-proxy?url=" +
		encodeURIComponent(
			"https://rest.arbeitsagentur.de/infosysbub/berufepool-rest/bild.jpg",
		);

	it("reicht Bilder mit Schutz-Headern durch", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(new Uint8Array([1, 2, 3]), {
						headers: { "content-type": "image/jpeg; charset=binary" },
					}),
			),
		);
		const app = await loadApp();
		const res = await app.request(url);

		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("image/jpeg");
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
	});

	it("liefert kein HTML oder SVG der Gegenstelle aus", async () => {
		for (const type of ["text/html", "image/svg+xml"]) {
			vi.stubGlobal(
				"fetch",
				vi.fn(
					async () =>
						new Response("<script>1</script>", {
							headers: { "content-type": type },
						}),
				),
			);
			const app = await loadApp();

			expect((await app.request(url)).status).toBe(502);
		}
	});
});

describe("Kontaktanfrage: Fehler von HubSpot", () => {
	it("gibt den Antworttext von HubSpot nicht weiter", async () => {
		vi.stubEnv("HUBSPOT_FORMS_SUBMIT_URL", "https://hubspot.invalid/submit");
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response('{"errors":["geheim ada@example.org"]}', {
						status: 400,
					}),
			),
		);
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
		const app = await loadApp();
		const res = await app.request("/api/contact", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"x-forwarded-for": "198.51.100.22",
			},
			body: JSON.stringify({
				firstname: "Ada",
				postalcode: "10115",
				contactType: "mail",
				email: "ada@example.org",
				marketingConsent: false,
			}),
		});

		expect(res.status).toBe(502);
		expect(await res.text()).not.toContain("geheim");
		expect(JSON.stringify(errorLog.mock.calls)).not.toContain("example.org");
		errorLog.mockRestore();
	});
});

describe("Rate-Limit: Schlüssel in der Tabelle", () => {
	it("speichert mit Secret einen Hash statt der Adresse", () => {
		vi.stubEnv("ORIGIN_SECRET", "s3cret");
		const key = storedClientKey("203.0.113.7");

		expect(key).not.toContain("203.0.113.7");
		expect(key).toMatch(/^[0-9a-f]{32}$/);
		expect(storedClientKey("203.0.113.7")).toBe(key);
		expect(storedClientKey("203.0.113.8")).not.toBe(key);
	});

	it("bleibt ohne Secret bei der Adresse", () => {
		vi.stubEnv("ORIGIN_SECRET", "");

		expect(storedClientKey("203.0.113.7")).toBe("203.0.113.7");
	});
});

describe("Vorschau-Seite", () => {
	it("wertet „$“-Muster aus der Anfrage-URL nicht aus", async () => {
		const { buildDefaultPageMeta, injectPageMetaIntoSpaHtml } = await import(
			"../src/occupationPreviewPage.js"
		);
		const shell =
			'<html><head><title>AzuKi</title><meta charset="utf-8"></head><body></body></html>';
		const html = injectPageMetaIntoSpaHtml(
			shell,
			buildDefaultPageMeta("https://example.org/results/1?x=$`EINGESCHLEUST$&"),
		);

		expect(html.match(/<\/head>/g)).toHaveLength(1);
		expect(html.match(/<meta charset/g)).toHaveLength(1);
	});
});
