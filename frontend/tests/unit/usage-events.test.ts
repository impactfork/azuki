import { USAGE_EVENTS } from "@azuki/shared";
import { describe, expect, test } from "vitest";
import { viewEventForPath } from "../../src/analytics/usageEvents";
import { ROUTE_PATHS } from "../../src/routing/routes";

describe("viewEventForPath", () => {
	test("feste Seiten haben je einen Ereignisnamen", () => {
		expect(viewEventForPath(ROUTE_PATHS.root)).toBe("view_landing");
		expect(viewEventForPath(ROUTE_PATHS.start)).toBe("view_start");
		expect(viewEventForPath(ROUTE_PATHS.resultsList)).toBe("view_results");
		expect(viewEventForPath(ROUTE_PATHS.resultsVacancies)).toBe(
			"view_vacancies",
		);
		expect(viewEventForPath(ROUTE_PATHS.privacy)).toBe("view_privacy");
	});

	test("Berufs- und Stellenseiten werden ohne Kennung gezählt", () => {
		expect(viewEventForPath("/results/7856")).toBe("view_occupation_detail");
		expect(viewEventForPath("/results/7856", "?wildcard=1")).toBe(
			"view_occupation_detail_wildcard",
		);
		expect(viewEventForPath("/results/vacancies/10000-1209051147-S")).toBe(
			"view_vacancy_detail",
		);
	});

	test("interne und unbekannte Seiten werden nicht gezählt", () => {
		expect(viewEventForPath(ROUTE_PATHS.eval)).toBeNull();
		expect(viewEventForPath("/personas/nico")).toBeNull();
		expect(viewEventForPath("/gibt-es-nicht")).toBeNull();
	});

	test("jeder Seitenname steht in der gemeinsamen Ereignisliste", () => {
		const paths = [
			...Object.values(ROUTE_PATHS),
			"/results/1",
			"/results/vacancies/x",
		];
		for (const path of paths) {
			const event = viewEventForPath(path);
			if (event) {
				expect(USAGE_EVENTS).toContain(event);
			}
		}
	});
});
