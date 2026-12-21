import { z } from "zod";

const EducationLevelSchema = z.enum([
	"secondary",
	"extended_secondary",
	"intermediate",
	"none",
	"university_entrance",
	"vocational_diploma",
	"foreign_degree",
	"unknown",
]);

const NoGoAnswerSchema = z.enum(["rejected", "accepted"]);

const WorkPreferenceChoiceSchema = z.enum(["a", "b"]);

// Obergrenzen für alles, was aus dem Browser kommt und in den LLM-Prompt
// geht. Zu lange Eingaben werden gekürzt statt abgelehnt, damit ein
// ausführlicher Freitext nie zu einem Fehler führt; ohne Grenzen könnte ein
// einzelner Client mit übergroßen Profilen das Tagesbudget aufbrauchen
// (ai/dailyBudget.ts).
export const PROFILE_TEXT_MAX = 300;
export const PROFILE_LONG_TEXT_MAX = 1000;
export const PROFILE_LIST_MAX = 50;
export const PROFILE_RECORD_MAX = 200;

const text = (max: number = PROFILE_TEXT_MAX) =>
	z.string().transform((value) => value.slice(0, max));

const list = <T extends z.ZodType>(item: T) =>
	z.array(item).transform((items) => items.slice(0, PROFILE_LIST_MAX));

const textList = () => list(text());

const record = <T extends z.ZodType>(value: T) =>
	z.record(z.string(), value).transform(
		(entries) =>
			Object.fromEntries(
				Object.entries(entries)
					.slice(0, PROFILE_RECORD_MAX)
					.map(([key, entry]) => [key.slice(0, PROFILE_TEXT_MAX), entry]),
			) as Record<string, z.output<T>>,
	);

const PracticalExperienceEntrySchema = z
	.object({
		id: text(),
		description: text(PROFILE_LONG_TEXT_MAX),
		selectedExperienceId: text().nullable(),
		selectedExperienceLabel: text().nullable(),
		rating: z.number(),
	})
	.strip();

function normalizeLegacyProfile(input: unknown): unknown {
	if (input === null || typeof input !== "object") {
		return input;
	}
	const raw = input as Record<string, unknown>;
	if ("practicalExperiences" in raw) {
		return input;
	}
	const legacyText =
		typeof raw.practicalExperience === "string"
			? raw.practicalExperience.trim()
			: "";
	const { practicalExperience: _legacy, ...rest } = raw;
	if (!legacyText) {
		return {
			...rest,
			practicalExperiences: [],
			selectedPracticalExperienceIds: [],
		};
	}
	const id = "legacy";
	return {
		...rest,
		practicalExperiences: [
			{
				id,
				description: legacyText,
				selectedExperienceId: null,
				selectedExperienceLabel: null,
				rating: 0,
			},
		],
		selectedPracticalExperienceIds: [id],
	};
}

const UserProfileObjectSchema = z.object({
	inSchool: z.boolean().nullable(),
	educationLevel: EducationLevelSchema.nullable(),
	favoriteSubjects: textList(),
	customSubjects: textList().default([]),
	interests: textList(),
	preferredJobs: textList().default([]),
	customInterests: textList(),
	workExpectations: textList(),
	customWorkExpectations: textList().default([]),
	strengths: record(z.number()),
	customStrengths: textList().default([]),
	selectedCustomStrengths: textList().default([]),
	practicalExperiences: list(PracticalExperienceEntrySchema).default([]),
	selectedPracticalExperienceIds: textList().default([]),
	workPreferences: record(WorkPreferenceChoiceSchema.nullable()),
	noGos: record(NoGoAnswerSchema.nullable()),
	customNoGos: textList().default([]),
});

export const UserProfileSchema = z.preprocess(
	normalizeLegacyProfile,
	UserProfileObjectSchema,
);
