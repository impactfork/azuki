import { USAGE_EVENTS } from "@azuki/shared";
import { describe, expect, test } from "vitest";
import {
	ACTION_GROUPS,
	EVENT_LABELS,
	FUNNEL_EVENTS,
	buildCsv,
	buildFunnel,
	formatShare,
	listDays,
	shiftDay,
} from "../../src/components/stats/statsModel";

describe("Statistik-Auswertung", () => {
	test("jedes Ereignis hat eine Bezeichnung und genau einen Platz", () => {
		expect(Object.keys(EVENT_LABELS).sort()).toEqual([...USAGE_EVENTS].sort());
		const placed = [
			...FUNNEL_EVENTS,
			...ACTION_GROUPS.flatMap((g) => g.events),
		];
		expect([...placed].sort()).toEqual([...USAGE_EVENTS].sort());
	});

	test("der Trichter rechnet den Anteil an den Starts", () => {
		const funnel = buildFunnel({
			view_landing: 400,
			view_start: 200,
			match_completed: 50,
		});
		const byEvent = Object.fromEntries(funnel.map((r) => [r.event, r]));

		expect(byEvent.view_start.shareOfStart).toBe(1);
		expect(byEvent.match_completed.shareOfStart).toBe(0.25);
		expect(byEvent.view_interests.count).toBe(0);
		expect(formatShare(byEvent.match_completed.shareOfStart)).toBe("25 %");
	});

	test("ohne Starts gibt es keinen Anteil", () => {
		expect(buildFunnel({})[1].shareOfStart).toBeNull();
		expect(formatShare(null)).toBe("–");
	});

	test("Tage werden über Monats- und Jahresgrenzen gezählt", () => {
		expect(shiftDay("2027-01-01", -1)).toBe("2026-12-31");
		expect(listDays("2026-12-30", "2027-01-02")).toEqual([
			"2026-12-30",
			"2026-12-31",
			"2027-01-01",
			"2027-01-02",
		]);
	});

	test("die CSV-Datei enthält eine Zeile je Tag und Ereignis", () => {
		const csv = buildCsv({
			from: "2026-12-20",
			to: "2026-12-21",
			days: {
				"2026-12-21": { view_start: 2 },
				"2026-12-20": { pdf_profile: 1, view_start: 3 },
			},
			total: { view_start: 5, pdf_profile: 1 },
		});

		expect(csv.split("\r\n")).toEqual([
			"Tag;Ereignis;Bezeichnung;Anzahl",
			"2026-12-20;pdf_profile;PDF: Profil;1",
			"2026-12-20;view_start;Startseite;3",
			"2026-12-21;view_start;Startseite;2",
			"",
		]);
	});
});
