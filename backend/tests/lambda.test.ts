import { describe, expect, test, vi } from "vitest";
import { createLambdaApp, isOccupationPreviewPath } from "../src/lambda.js";

describe("isOccupationPreviewPath", () => {
	test("numeric occupation ids go to the server-rendered preview", () => {
		expect(isOccupationPreviewPath("/results/12345")).toBe(true);
	});

	test("SPA routes under /results get the SPA shell", () => {
		expect(isOccupationPreviewPath("/results/apprenticeships")).toBe(false);
		// The app's /results/:id route doesn't match a trailing slash
		expect(isOccupationPreviewPath("/results/12345/")).toBe(false);
		expect(isOccupationPreviewPath("/results/vacancies")).toBe(false);
		expect(isOccupationPreviewPath("/results/vacancies/10001-123")).toBe(false);
	});
});

describe("origin check", () => {
	test("rejects requests without the CloudFront secret", async () => {
		const lambdaApp = createLambdaApp("s3cret");
		expect((await lambdaApp.request("/api/health")).status).toBe(403);
		expect(
			(
				await lambdaApp.request("/api/health", {
					headers: { "x-azuki-origin": "wrong" },
				})
			).status,
		).toBe(403);
	});

	test("passes requests with the secret through to the app", async () => {
		const lambdaApp = createLambdaApp("s3cret");
		const res = await lambdaApp.request("/api/health", {
			headers: { "x-azuki-origin": "s3cret" },
		});
		expect(res.status).toBe(200);
	});

	test("serves the SPA shell for non-numeric /results paths", async () => {
		const lambdaApp = createLambdaApp(undefined);
		const res = await lambdaApp.request("/results/apprenticeships");
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toContain("text/html");
	});
});

describe("viewer ip for rate limiting", () => {
	async function contactStatuses(
		originSecret: string | undefined,
		headersFor: (attempt: number) => Record<string, string>,
	): Promise<number[]> {
		vi.resetModules();
		const { createLambdaApp: create } = await import("../src/lambda.js");
		const lambdaApp = create(originSecret);
		const statuses: number[] = [];
		for (let attempt = 0; attempt < 201; attempt++) {
			const res = await lambdaApp.request("/api/contact", {
				method: "POST",
				headers: { "Content-Type": "application/json", ...headersFor(attempt) },
				body: JSON.stringify({}),
			});
			statuses.push(res.status);
		}
		return statuses;
	}

	test("counts by the CloudFront viewer ip, whatever x-forwarded-for says", async () => {
		const statuses = await contactStatuses("s3cret", (attempt) => ({
			"x-azuki-origin": "s3cret",
			"x-azuki-viewer-ip": "203.0.113.7",
			"x-forwarded-for": `10.0.${Math.floor(attempt / 250)}.${attempt % 250}`,
		}));
		expect(statuses.slice(0, 200)).not.toContain(429);
		expect(statuses[200]).toBe(429);
	});

	test("ignores the viewer ip header without an origin check", async () => {
		const statuses = await contactStatuses(undefined, (attempt) => ({
			"x-azuki-viewer-ip": `10.1.${Math.floor(attempt / 250)}.${attempt % 250}`,
			"x-forwarded-for": "198.51.100.2",
		}));
		expect(statuses[200]).toBe(429);
	});
});
