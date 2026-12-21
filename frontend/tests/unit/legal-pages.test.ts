import { describe, expect, test } from "vitest";
import { content } from "../../src/content";
import { imprintSections, privacySections } from "../../src/content/legal";
import { ROUTE_PATHS } from "../../src/routing/routes";

const allText = (sections: typeof imprintSections) =>
	sections
		.flatMap((section) => [section.title, ...section.paragraphs])
		.join(" ");

describe("Rechtsseiten", () => {
	test("Footer und Kontaktformular verweisen auf die eigenen Seiten", () => {
		expect(content["footer.imprint.link"]).toBe(ROUTE_PATHS.imprint);
		expect(content["footer.privacyPolicy.link"]).toBe(ROUTE_PATHS.privacy);
		expect(content["results.contactCard.bottomSheet.privacy.notice"]).toContain(
			`href='${ROUTE_PATHS.privacy}'`,
		);
	});

	test("kein Text verweist mehr auf plan-a.jetzt oder lädt fremde Logos", () => {
		const everything = Object.values(content)
			.filter((value): value is string => typeof value === "string")
			.join(" ");
		expect(everything).not.toContain("plan-a.jetzt");
		expect(everything).not.toContain("logos.citylab-berlin.org");
	});

	test("Impressum nennt Anbieter, Vertretung und Register", () => {
		const text = allText(imprintSections);
		expect(text).toContain("Joblinge gemeinnützige AG Berlin");
		expect(text).toContain("Hauptstraße 65");
		expect(text).toContain("HRB 127258 B");
		expect(text).toContain("Dr. Johanna Pütz");
	});

	test("Datenschutzerklärung nennt Verantwortlichen und jede Datenübermittlung der App", () => {
		const text = allText(privacySections);
		for (const expected of [
			"Joblinge gemeinnützige AG Berlin",
			"Philipp Nägele",
			"Amazon Bedrock",
			"Nominatim",
			"Bundesagentur für Arbeit",
			"HubSpot",
			"IP-Adresse",
		]) {
			expect(text).toContain(expected);
		}
	});

	test("jeder Abschnitt hat eine eindeutige Überschrift und Text", () => {
		for (const sections of [imprintSections, privacySections]) {
			const titles = sections.map((section) => section.title);
			expect(new Set(titles).size).toBe(titles.length);
			for (const section of sections) {
				expect(section.paragraphs.length).toBeGreaterThan(0);
			}
		}
	});
});
