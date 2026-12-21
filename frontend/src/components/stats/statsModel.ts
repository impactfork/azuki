import type { UsageEventName } from "@azuki/shared";

export interface UsageStats {
	from: string;
	to: string;
	days: Record<string, Record<string, number>>;
	total: Record<string, number>;
}

/** Bezeichnungen aller Ereignisse für Tabellen und den CSV-Download. */
export const EVENT_LABELS: Record<UsageEventName, string> = {
	view_landing: "Landingpage",
	view_start: "Startseite",
	view_education_inschool: "Frage: Schule",
	view_education_degree: "Frage: Abschluss",
	view_education_subjects: "Frage: Fächer",
	view_interests: "Frage: Interessen",
	view_preferred_job: "Frage: Wunschberuf",
	view_strengths: "Frage: Stärken",
	view_expectations: "Frage: Erwartungen",
	view_experience: "Frage: Erfahrung",
	view_preferences: "Frage: Vorlieben",
	view_nogos: "Frage: No-Gos",
	view_loading: "Fragebogen abgeschickt",
	view_results: "Ergebnisliste angesehen",
	view_occupation_detail: "Berufsdetail angesehen",
	view_occupation_detail_wildcard: "Wildcard-Beruf angesehen",
	view_vacancies: "Freie Stellen angesehen",
	view_vacancy_detail: "Stellendetail angesehen",
	view_profile: "Profil angesehen",
	view_about: "Infoseite angesehen",
	view_contact: "Kontaktformular geöffnet",
	view_imprint: "Impressum angesehen",
	view_privacy: "Datenschutz angesehen",
	match_completed: "Ergebnis erhalten",
	shared_link_opened: "Geteilten Link geöffnet",
	pdf_profile: "PDF: Profil",
	pdf_results: "PDF: Ergebnisse",
	pdf_occupation: "PDF: Beruf",
	share_profile: "Geteilt: Profil",
	share_results: "Geteilt: Ergebnisse",
	share_vacancies: "Geteilt: Stellen",
	share_occupation: "Geteilt: Beruf",
	contact_submitted: "Kontaktanfrage abgeschickt",
};

/** Der Weg von der Landingpage bis zum Ergebnis, in der Reihenfolge der App. */
export const FUNNEL_EVENTS: UsageEventName[] = [
	"view_landing",
	"view_start",
	"view_education_inschool",
	"view_education_degree",
	"view_education_subjects",
	"view_interests",
	"view_preferred_job",
	"view_strengths",
	"view_expectations",
	"view_experience",
	"view_preferences",
	"view_nogos",
	"view_loading",
	"match_completed",
];

export const ACTION_GROUPS: { title: string; events: UsageEventName[] }[] = [
	{
		title: "Ergebnisse",
		events: [
			"view_results",
			"view_occupation_detail",
			"view_occupation_detail_wildcard",
			"view_vacancies",
			"view_vacancy_detail",
			"view_profile",
		],
	},
	{
		title: "PDF und Teilen",
		events: [
			"pdf_profile",
			"pdf_results",
			"pdf_occupation",
			"share_profile",
			"share_results",
			"share_vacancies",
			"share_occupation",
			"shared_link_opened",
		],
	},
	{
		title: "Kontakt und Sonstiges",
		events: [
			"view_contact",
			"contact_submitted",
			"view_about",
			"view_imprint",
			"view_privacy",
		],
	},
];

export interface FunnelRow {
	event: UsageEventName;
	label: string;
	count: number;
	/** Anteil an den Aufrufen der Startseite; null, wenn es keine gab. */
	shareOfStart: number | null;
}

export function buildFunnel(total: Record<string, number>): FunnelRow[] {
	const starts = total.view_start ?? 0;
	return FUNNEL_EVENTS.map((event) => {
		const count = total[event] ?? 0;
		return {
			event,
			label: EVENT_LABELS[event],
			count,
			shareOfStart: starts > 0 ? count / starts : null,
		};
	});
}

export function formatShare(share: number | null): string {
	if (share === null) {
		return "–";
	}
	return `${Math.round(share * 100)} %`;
}

const berlinDay = new Intl.DateTimeFormat("sv-SE", {
	timeZone: "Europe/Berlin",
});

/** Kalendertag in Berlin, wie ihn der Server zählt. */
export function todayKey(now: Date = new Date()): string {
	return berlinDay.format(now);
}

export function shiftDay(day: string, offset: number): string {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + offset);
	return date.toISOString().slice(0, 10);
}

export function listDays(from: string, to: string): string[] {
	const days: string[] = [];
	for (let day = from; day <= to && days.length < 400; day = shiftDay(day, 1)) {
		days.push(day);
	}
	return days;
}

/** "2026-12-21" → "21.12." */
export function formatDayShort(day: string): string {
	return `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
}

/**
 * CSV für Excel: Semikolon als Trenner, eine Zeile je Tag und Ereignis.
 * Tage ohne Zählung fehlen, statt mit Nullen aufgefüllt zu werden.
 */
export function buildCsv(stats: UsageStats): string {
	const lines = ["Tag;Ereignis;Bezeichnung;Anzahl"];
	for (const day of Object.keys(stats.days).sort()) {
		const counts = stats.days[day];
		for (const name of Object.keys(counts).sort()) {
			const label = EVENT_LABELS[name as UsageEventName] ?? name;
			lines.push(`${day};${name};${label};${counts[name]}`);
		}
	}
	return `${lines.join("\r\n")}\r\n`;
}
