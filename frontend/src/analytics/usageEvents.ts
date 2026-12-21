import type { UsageEventName } from "@azuki/shared";
import { ROUTE_PATHS } from "../routing/routes";

const VIEW_EVENT_BY_PATH: Record<string, UsageEventName> = {
	[ROUTE_PATHS.root]: "view_landing",
	[ROUTE_PATHS.start]: "view_start",
	[ROUTE_PATHS.educationInSchool]: "view_education_inschool",
	[ROUTE_PATHS.educationDegree]: "view_education_degree",
	[ROUTE_PATHS.educationSubjects]: "view_education_subjects",
	[ROUTE_PATHS.interests]: "view_interests",
	[ROUTE_PATHS.preferredJob]: "view_preferred_job",
	[ROUTE_PATHS.strengths]: "view_strengths",
	[ROUTE_PATHS.expectations]: "view_expectations",
	[ROUTE_PATHS.experience]: "view_experience",
	[ROUTE_PATHS.preferences]: "view_preferences",
	[ROUTE_PATHS.nogos]: "view_nogos",
	[ROUTE_PATHS.loading]: "view_loading",
	[ROUTE_PATHS.resultsList]: "view_results",
	[ROUTE_PATHS.resultsVacancies]: "view_vacancies",
	[ROUTE_PATHS.profile]: "view_profile",
	[ROUTE_PATHS.about]: "view_about",
	[ROUTE_PATHS.contact]: "view_contact",
	[ROUTE_PATHS.imprint]: "view_imprint",
	[ROUTE_PATHS.privacy]: "view_privacy",
};

/**
 * Ereignisname für einen Seitenaufruf. Pfade mit Kennung (Beruf, Stelle)
 * werden auf einen gemeinsamen Namen abgebildet, damit nie eine Kennung
 * gezählt wird. Interne Seiten (Eval, Personas) und unbekannte Pfade
 * ergeben null.
 */
export function viewEventForPath(
	pathname: string,
	search = "",
): UsageEventName | null {
	const known = VIEW_EVENT_BY_PATH[pathname];
	if (known) {
		return known;
	}
	if (/^\/results\/\d+$/.test(pathname)) {
		return new URLSearchParams(search).get("wildcard") === "1"
			? "view_occupation_detail_wildcard"
			: "view_occupation_detail";
	}
	if (/^\/results\/vacancies\/[^/]+$/.test(pathname)) {
		return "view_vacancy_detail";
	}
	return null;
}
