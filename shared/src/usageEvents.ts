/**
 * Anonyme Nutzungszahlen: Die App meldet nur den Namen eines Ereignisses,
 * der Server zählt pro Tag mit. Es gibt keine Kennung, keinen Besuch und
 * keine Reihenfolge. Nur diese Namen werden angenommen.
 */
export const USAGE_EVENTS = [
	// Seitenaufrufe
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
	"view_results",
	"view_occupation_detail",
	"view_occupation_detail_wildcard",
	"view_vacancies",
	"view_vacancy_detail",
	"view_profile",
	"view_about",
	"view_contact",
	"view_imprint",
	"view_privacy",
	// Aktionen
	"match_completed",
	"shared_link_opened",
	"pdf_profile",
	"pdf_results",
	"pdf_occupation",
	"share_profile",
	"share_results",
	"share_vacancies",
	"share_occupation",
	"contact_submitted",
] as const;

export type UsageEventName = (typeof USAGE_EVENTS)[number];

export function isUsageEventName(value: unknown): value is UsageEventName {
	return (
		typeof value === "string" &&
		(USAGE_EVENTS as readonly string[]).includes(value)
	);
}
