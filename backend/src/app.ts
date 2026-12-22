import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { UserProfileSchema } from "./schemas/userProfile.js";
import { ContactRequestSchema } from "./schemas/contact.js";
import {
	HubSpotSubmitError,
	submitContactToHubSpot,
} from "./hubspot/client.js";
import {
	type Occupation,
	type MatchResult,
	type VacanciesResponse,
	formatOccupationDisplayName,
	AI_MODEL_IDS,
	parseSharedOccupationsParam,
	scoreFromFitPercent,
	resolveOccupationShortDescription,
	isUsageEventName,
} from "@azuki/shared";
import { POPULARITY_INDEX } from "@azuki/shared/server-data";
import { occupationMatchMeta } from "./occupationMeta";
import {
	pickWildcardOccupations,
	toWildcardMatchedOccupation,
} from "./wildcards.js";
import {
	FINAL_MATCH_COUNT,
	preFilter,
	PREFILTER_TOP_K,
} from "./matching/index.js";
import { aiRank, withFitPercentages, buildSystemPromptV5 } from "./ai/index.js";
import occupationsData from "./data/berufe.json";
import { VacanciesRequestSchema } from "./schemas/vacancies.js";
import { ReverseGeocodeRequestSchema } from "./schemas/reverseGeocode.js";
import { searchVacancies, getJobDetails } from "./jobsuche/client.js";
import {
	mergeVacancyOccupationNames,
	resolvePreferredJobVacancyNames,
} from "./matching/resolvePreferredJobs.js";
import { resolveLocationFromCoordinates } from "./nominatim/client.js";
import {
	listDays,
	readUsageStats,
	recordUsageEvent,
	usageDayKey,
} from "./usageEvents.js";
import {
	createRateLimiter,
	createSharedRateLimiter,
	getClientIp,
	rateLimitKey,
} from "./rateLimit.js";
import { runEval } from "../eval/run.js";
import { z } from "zod";
import { getSupabase } from "./supabase.js";
import { slugify } from "./personas/slugify.js";
import {
	CreatePersonaSchema,
	UpdatePersonaSchema,
} from "./personas/schemas.js";
import { rowToPersona, type PersonaInsertRow } from "./personas/mappers.js";
import { renderOccupationPreviewPage } from "./occupationPreviewPage.js";

const occupations: Occupation[] = occupationsData as Occupation[];

const CONTACT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
// Eine Klasse hinter einer Adresse bleibt darunter; als Spam-Weg ins CRM
// taugt das Formular damit nicht mehr.
const CONTACT_RATE_LIMIT_MAX = 30;
const isContactRequestAllowed = createSharedRateLimiter({
	name: "contact",
	windowMs: CONTACT_RATE_LIMIT_WINDOW_MS,
	max: CONTACT_RATE_LIMIT_MAX,
});

const REVERSE_GEOCODE_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const REVERSE_GEOCODE_RATE_LIMIT_MAX = 200;
const isReverseGeocodeRequestAllowed = createSharedRateLimiter({
	name: "reverse-geocode",
	windowMs: REVERSE_GEOCODE_RATE_LIMIT_WINDOW_MS,
	max: REVERSE_GEOCODE_RATE_LIMIT_MAX,
});

// Nutzungszahlen: nur im Arbeitsspeicher begrenzt, damit ein einzelner Client
// die Zähler nicht beliebig aufbläht. Bewusst nicht über die gemeinsame
// DynamoDB-Tabelle, damit für das Zählen keine IP-Adresse gespeichert wird.
const USAGE_EVENT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
// Großzügig: eine Schulklasse hinter einer Adresse erzeugt einige Hundert
// Ereignisse pro Durchlauf.
const USAGE_EVENT_RATE_LIMIT_MAX = 3000;
const usageEventLimiter = createRateLimiter({
	windowMs: USAGE_EVENT_RATE_LIMIT_WINDOW_MS,
	max: USAGE_EVENT_RATE_LIMIT_MAX,
});
const isUsageEventAllowed = (ip: string) => usageEventLimiter(rateLimitKey(ip));

// Stellensuche und Bild-Proxy rufen die Bundesagentur auf, eine Suche bis zu
// rund 30-mal. Ohne Grenze könnte ein einzelner Client dort eine Sperre
// unserer Adressen auslösen.
const VACANCIES_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const isVacanciesRequestAllowed = createSharedRateLimiter({
	name: "vacancies",
	windowMs: VACANCIES_RATE_LIMIT_WINDOW_MS,
	max: 150,
});
const isVacancyDetailRequestAllowed = createSharedRateLimiter({
	name: "vacancy-detail",
	windowMs: VACANCIES_RATE_LIMIT_WINDOW_MS,
	max: 600,
});
const isImageProxyRequestAllowed = createSharedRateLimiter({
	name: "image-proxy",
	windowMs: VACANCIES_RATE_LIMIT_WINDOW_MS,
	max: 3000,
});

// Größte erlaubte Anfrage. Die App schickt wenige Kilobyte; die Grenze hält
// übergroße Eingaben fern, bevor sie geparst werden.
const MAX_REQUEST_BODY_BYTES = 256 * 1024;

// LLM routes, per client. Without these a single client could use up the
// daily token budget (ai/dailyBudget.ts) for everyone. Sized so a group
// behind one address (a classroom) stays below them: one ranking and one
// short description per questionnaire, one explanation per opened occupation.
const LLM_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const MATCH_RATE_LIMIT_MAX = 40;
const SHORT_DESCRIPTION_RATE_LIMIT_MAX = 40;
const MATCH_EXPLANATIONS_RATE_LIMIT_MAX = 400;
const isMatchRequestAllowed = createSharedRateLimiter({
	name: "match",
	windowMs: LLM_RATE_LIMIT_WINDOW_MS,
	max: MATCH_RATE_LIMIT_MAX,
});
const isShortDescriptionRequestAllowed = createSharedRateLimiter({
	name: "short-description",
	windowMs: LLM_RATE_LIMIT_WINDOW_MS,
	max: SHORT_DESCRIPTION_RATE_LIMIT_MAX,
});
const isMatchExplanationsRequestAllowed = createSharedRateLimiter({
	name: "match-explanations",
	windowMs: LLM_RATE_LIMIT_WINDOW_MS,
	max: MATCH_EXPLANATIONS_RATE_LIMIT_MAX,
});

/** Requests without a determinable client are not limited. */
async function isWithinRateLimit(
	c: Context,
	isAllowed: (key: string) => Promise<boolean>,
): Promise<boolean> {
	const clientIp = getClientIp(c);
	return clientIp === "unknown" || isAllowed(clientIp);
}

// Real defense for the admin surface is APP_PASSWORD, not CORS:
// auth is via the `x-app-password` request header (never auto-sent by
// browsers), so a strict CORS allowlist provides little uplift in this
// model. If/when this migrates to cookie-based auth, revisit and lock
// CORS down by origin.
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const APP_PASSWORD = process.env.APP_PASSWORD;

if (IS_PRODUCTION && !APP_PASSWORD) {
	throw new Error(
		"APP_PASSWORD must be set in production. Refusing to start with an unauthenticated admin surface.",
	);
}
if (!APP_PASSWORD) {
	console.warn(
		"[security] APP_PASSWORD is not set — admin routes are unauthenticated. Set it for any non-local environment.",
	);
}

const app = new Hono();

app.use(
	"/*",
	cors({
		origin: "*",
		allowHeaders: ["Content-Type", "x-app-password"],
		allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
	}),
);

app.use(
	"/api/*",
	bodyLimit({
		maxSize: MAX_REQUEST_BODY_BYTES,
		onError: (c) => c.json({ error: "Request too large" }, 413),
	}),
);

// Eval und Personas sind interne Werkzeuge aus der Entwicklung. Wo sie nicht
// gebraucht werden (AWS-Betrieb, INTERNAL_TOOLS=off), existieren ihre Routen
// nicht; das Passwort schützt dann nur noch die Nutzungszahlen.
if (process.env.INTERNAL_TOOLS?.trim() === "off") {
	for (const path of ["/api/eval/*", "/api/personas", "/api/personas/*"]) {
		app.all(path, (c) => c.json({ error: "Not found" }, 404));
	}
}

const EvalRunRequestSchema = z.object({
	systemPrompt: z.string().min(1),
	model: z.string().min(1),
	personaIds: z.array(z.string().min(1)).min(1),
});

app.get("/api/health", (c) =>
	c.json({ ok: true, occupationCount: occupations.length }),
);

/** Same-origin proxy for Berufepool images (no CORS on the upstream host). */
const IMAGE_PROXY_HOST = "rest.arbeitsagentur.de";
const IMAGE_PROXY_PATH_PREFIX = "/infosysbub/berufepool-rest/";

const IMAGE_PROXY_CONTENT_TYPES = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/avif",
	"image/gif",
]);

app.get("/api/image-proxy", async (c) => {
	if (!(await isWithinRateLimit(c, isImageProxyRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}
	const rawUrl = c.req.query("url");
	if (!rawUrl) {
		return c.json({ error: "Missing url" }, 400);
	}
	let target: URL;
	try {
		target = new URL(rawUrl);
	} catch {
		return c.json({ error: "Invalid url" }, 400);
	}
	if (
		target.protocol !== "https:" ||
		target.hostname !== IMAGE_PROXY_HOST ||
		!target.pathname.startsWith(IMAGE_PROXY_PATH_PREFIX)
	) {
		return c.json({ error: "URL not allowed" }, 400);
	}
	try {
		const upstream = await fetch(target.toString(), {
			redirect: "error",
			headers: {
				Accept: "image/*,*/*;q=0.8",
				"User-Agent": "AzukiImageProxy/1.0",
			},
			signal: AbortSignal.timeout(15000),
		});
		if (!upstream.ok) {
			return c.json({ error: "Upstream fetch failed" }, 502);
		}
		// Nur Bilder durchreichen: Die Antwort läuft unter unserer eigenen
		// Adresse, HTML oder SVG von dort könnte hier Skripte ausführen.
		const contentType = (upstream.headers.get("content-type") || "image/jpeg")
			.split(";")[0]
			.trim()
			.toLowerCase();
		if (!IMAGE_PROXY_CONTENT_TYPES.has(contentType)) {
			return c.json({ error: "Upstream fetch failed" }, 502);
		}
		const body = await upstream.arrayBuffer();
		return new Response(body, {
			status: 200,
			headers: {
				"Content-Type": contentType,
				"Cache-Control": "public, max-age=86400",
				"X-Content-Type-Options": "nosniff",
				"Content-Security-Policy": "sandbox",
			},
		});
	} catch {
		return c.json({ error: "Upstream fetch failed" }, 502);
	}
});

// isAuthorized guards /api/stats and the internal /api/eval* and
// /api/personas* routes. The public matching flow is intentionally
// unauthenticated: its cost is bounded by the daily token budget
// (ai/dailyBudget.ts, or a provider-side spend cap on OpenRouter), per-client
// rate limits (shared across instances via DynamoDB on AWS, in memory
// elsewhere) and the input limits in schemas/.
function isAuthorized(c: Context): boolean {
	if (!APP_PASSWORD) {
		// Reachable only in non-production (prod startup throws above).
		return !IS_PRODUCTION;
	}
	const provided = c.req.header("x-app-password");
	return provided !== undefined && isSamePassword(provided, APP_PASSWORD);
}

/** Vergleich ohne Laufzeitunterschied, der das Passwort verraten könnte. */
function isSamePassword(provided: string, expected: string): boolean {
	const digest = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(digest(provided), digest(expected));
}

// Sperre gegen das Durchprobieren des Passworts: Nach zu vielen falschen
// Eingaben von einer Adresse werden alle passwortgeschützten Routen für
// diese Adresse bis zum Ende des Zeitfensters abgelehnt, auch mit richtigem
// Passwort. Anfragen ganz ohne Passwort zählen nicht als Versuch.
// Gezählt wird über alle Lambda-Instanzen (DynamoDB); die Sperre selbst merkt
// sich jede Instanz, sodass ein Angreifer höchstens einige zusätzliche
// Versuche je Instanz bekommt.
const PASSWORD_FAILURE_WINDOW_MS = 10 * 60 * 1000;
const PASSWORD_FAILURE_MAX = 10;
const MAX_TRACKED_LOCKS = 10_000;
const isPasswordFailureAllowed = createSharedRateLimiter({
	name: "password-failure",
	windowMs: PASSWORD_FAILURE_WINDOW_MS,
	max: PASSWORD_FAILURE_MAX,
});
const passwordLockedUntil = new Map<string, number>();

function tooManyPasswordAttempts(c: Context, lockedUntil: number): Response {
	const retryAfter = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 1000));
	c.header("Retry-After", String(retryAfter));
	return c.json({ error: "Too many failed attempts" }, 429);
}

const passwordLock: MiddlewareHandler = async (c, next) => {
	const provided = c.req.header("x-app-password");
	const clientIp = getClientIp(c);
	if (!APP_PASSWORD || provided === undefined || clientIp === "unknown") {
		return next();
	}
	const lockedUntil = passwordLockedUntil.get(clientIp);
	if (lockedUntil !== undefined) {
		if (lockedUntil > Date.now()) {
			return tooManyPasswordAttempts(c, lockedUntil);
		}
		passwordLockedUntil.delete(clientIp);
	}
	if (isSamePassword(provided, APP_PASSWORD)) {
		return next();
	}
	if (await isPasswordFailureAllowed(clientIp)) {
		return next();
	}
	console.warn("Password lock engaged after repeated failed attempts");
	if (passwordLockedUntil.size >= MAX_TRACKED_LOCKS) {
		passwordLockedUntil.clear();
	}
	const until = Date.now() + PASSWORD_FAILURE_WINDOW_MS;
	passwordLockedUntil.set(clientIp, until);
	return tooManyPasswordAttempts(c, until);
};

for (const path of [
	"/api/unlock",
	"/api/stats",
	"/api/eval/*",
	"/api/personas",
	"/api/personas/*",
]) {
	app.use(path, passwordLock);
}

async function generateUniqueSlug(name: string): Promise<string> {
	const base = slugify(name) || "persona";
	const reserved = new Set(["nico", "elina", "karim"]);
	const supabase = getSupabase();
	const { data: existing } = await supabase
		.from("personas")
		.select("id")
		.eq("id", base)
		.maybeSingle();
	if (!existing && !reserved.has(base)) {
		return base;
	}
	const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
	return `${base}-${stamp.slice(0, 12)}`;
}

// Anonyme Nutzungszahlen (backend/src/usageEvents.ts). Antwortet immer mit
// 204, damit die App nie auf den Zähler wartet oder an ihm scheitert.
app.post("/api/event", async (c) => {
	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.body(null, 204);
	}
	const name = (body as { name?: unknown } | null)?.name;
	if (!isUsageEventName(name) || !isUsageEventAllowed(getClientIp(c))) {
		return c.body(null, 204);
	}
	await recordUsageEvent(name);
	return c.body(null, 204);
});

app.get("/api/stats", async (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	const today = usageDayKey();
	const to = c.req.query("to") ?? today;
	const from = c.req.query("from") ?? to;
	const days = listDays(from, to);
	if (!days) {
		return c.json({ error: "Invalid date range" }, 400);
	}
	try {
		return c.json({ from, to, ...(await readUsageStats(days)) });
	} catch (err) {
		const reason = err instanceof Error ? err.message : String(err);
		console.error(`Usage stats error: ${reason}`);
		return c.json({ error: "Stats unavailable" }, 502);
	}
});

app.post("/api/unlock", (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	return c.json({ ok: true });
});

app.post("/api/match", async (c) => {
	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsedProfile = UserProfileSchema.safeParse(body);
	if (!parsedProfile.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}
	const profile = parsedProfile.data;

	let topCandidates: ReturnType<typeof preFilter> = [];
	try {
		topCandidates = preFilter(occupations, profile, PREFILTER_TOP_K);
		// Over the limit: still answer, but with the pre-filter results
		// instead of an LLM ranking.
		const skipLlm = !(await isWithinRateLimit(c, isMatchRequestAllowed));
		if (skipLlm) {
			console.warn("Match rate limit reached — returning pre-filter results");
		}
		const result = await aiRank(topCandidates, profile, { skipLlm });
		const wildcardOccupations = pickWildcardOccupations(
			occupations,
			new Set(result.occupations.map((o) => o.id)),
		).map(toWildcardMatchedOccupation);
		return c.json({ ...result, wildcardOccupations });
	} catch (err) {
		console.error("Match error, falling back to pre-filter:", err);
		if (topCandidates.length === 0) {
			try {
				topCandidates = preFilter(occupations, profile, PREFILTER_TOP_K);
			} catch (preErr) {
				console.error("Pre-filter failed during fallback:", preErr);
				topCandidates = occupations
					.slice(0, PREFILTER_TOP_K)
					.map((occupation) => ({
						occupation,
						score: 0,
					}));
			}
		}
		const matchedOccupations = topCandidates
			.slice(0, FINAL_MATCH_COUNT)
			.map((scored) => ({
				id: scored.occupation.id,
				name: formatOccupationDisplayName(scored.occupation.name),
				rawName: scored.occupation.name,
				score: scored.score,
				images: scored.occupation.images.slice(0, 3),
				shortDescription: resolveOccupationShortDescription(scored.occupation),
				reasoning: "Dieser Beruf passt zu deinem Profil.",
				salaryKnown: scored.occupation.salaryKnown,
				salaryMonthlyMedian: scored.occupation.salaryMonthlyMedian,
				salaryEntryKnown: scored.occupation.salaryEntryKnown,
				salaryMonthlyEntry: scored.occupation.salaryMonthlyEntry,
				...occupationMatchMeta(scored.occupation),
			}));
		const fallback: MatchResult = {
			occupations: withFitPercentages(matchedOccupations),
			wildcardOccupations: pickWildcardOccupations(
				occupations,
				new Set(matchedOccupations.map((o) => o.id)),
			).map(toWildcardMatchedOccupation),
		};
		return c.json(fallback);
	}
});

app.post("/api/vacancies", async (c) => {
	if (!(await isWithinRateLimit(c, isVacanciesRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}
	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsed = VacanciesRequestSchema.safeParse(body);
	if (!parsed.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const {
		postcode,
		occupations: occupationNames,
		wildcardOccupations: wildcardOccupationNames,
		preferredJobs,
		distance,
	} = parsed.data;

	const preferredOccupationNames = resolvePreferredJobVacancyNames(
		preferredJobs,
		occupations,
	);
	const mergedOccupationNames = mergeVacancyOccupationNames(
		preferredOccupationNames,
		occupationNames,
		wildcardOccupationNames,
	);

	const results = await Promise.all(
		mergedOccupationNames.map((occupationName) =>
			searchVacancies(occupationName, postcode, distance),
		),
	);

	const response: VacanciesResponse = { results };
	return c.json(response);
});

app.get("/api/shared-match", (c) => {
	const occupationsParam = c.req.query("o") ?? "";
	const entries = parseSharedOccupationsParam(occupationsParam);
	if (entries.length === 0) {
		return c.json({ error: "Invalid or empty occupations parameter" }, 400);
	}

	const occupationById = new Map(occupations.map((entry) => [entry.id, entry]));
	const matched = entries.flatMap(({ id, fit }) => {
		const occupation = occupationById.get(id);
		if (!occupation) {
			return [];
		}
		return [
			{
				id: occupation.id,
				name: formatOccupationDisplayName(occupation.name),
				rawName: occupation.name,
				score: scoreFromFitPercent(fit),
				fitPercent: fit,
				images: occupation.images.slice(0, 3),
				shortDescription: resolveOccupationShortDescription(occupation),
				reasoning: "",
				salaryKnown: occupation.salaryKnown,
				salaryMonthlyMedian: occupation.salaryMonthlyMedian,
				salaryEntryKnown: occupation.salaryEntryKnown,
				salaryMonthlyEntry: occupation.salaryMonthlyEntry,
				...occupationMatchMeta(occupation),
			},
		];
	});

	if (matched.length === 0) {
		return c.json({ error: "No matching occupations found" }, 404);
	}

	const result: MatchResult = {
		occupations: matched,
		wildcardOccupations: pickWildcardOccupations(
			occupations,
			new Set(matched.map((o) => o.id)),
		).map(toWildcardMatchedOccupation),
	};
	return c.json(result);
});

app.get("/api/shared-vacancies", async (c) => {
	if (!(await isWithinRateLimit(c, isVacanciesRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}
	const occupationsParam = c.req.query("o") ?? "";
	const entries = parseSharedOccupationsParam(occupationsParam);
	if (entries.length === 0) {
		return c.json({ error: "Invalid or empty occupations parameter" }, 400);
	}

	const postcodeMatch = /^\d{5}$/.exec(c.req.query("plz") ?? "10115");
	if (!postcodeMatch) {
		return c.json({ error: "Invalid postcode" }, 400);
	}
	const postcode = postcodeMatch[0];

	const distanceRaw = c.req.query("d");
	const distance = distanceRaw ? Number.parseInt(distanceRaw, 10) : 25;
	if (!Number.isFinite(distance) || distance < 2 || distance > 200) {
		return c.json({ error: "Invalid distance" }, 400);
	}

	const occupationById = new Map(occupations.map((entry) => [entry.id, entry]));
	const occupationNames = entries.flatMap(({ id }) => {
		const occupation = occupationById.get(id);
		return occupation ? [occupation.name] : [];
	});

	if (occupationNames.length === 0) {
		return c.json({ error: "No matching occupations found" }, 404);
	}

	const results = await Promise.all(
		occupationNames.map((occupationName) =>
			searchVacancies(occupationName, postcode, distance),
		),
	);

	const response: VacanciesResponse = { results };
	return c.json(response);
});

// Jobsuche reference numbers contain letters, digits, hyphens and
// underscores (e.g. "14795-69477_126107-S"). The value is base64-encoded
// before it reaches the upstream API, so the pattern only keeps junk out.
const REFERENZNUMMER_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

app.get("/api/vacancies/:refnr", async (c) => {
	if (!(await isWithinRateLimit(c, isVacancyDetailRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}
	const refnr = c.req.param("refnr");
	if (!REFERENZNUMMER_PATTERN.test(refnr)) {
		return c.json({ error: "Invalid referenznummer" }, 400);
	}

	const detail = await getJobDetails(refnr);
	if (!detail) {
		return c.json({ error: "Vacancy not found" }, 404);
	}
	return c.json(detail);
});

app.post("/api/reverse-geocode", async (c) => {
	if (!(await isWithinRateLimit(c, isReverseGeocodeRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}

	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsed = ReverseGeocodeRequestSchema.safeParse(body);
	if (!parsed.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const location = await resolveLocationFromCoordinates(
		parsed.data.latitude,
		parsed.data.longitude,
	);
	if (!location) {
		return c.json({ error: "No location found" }, 404);
	}

	return c.json(location);
});

app.post("/api/contact", async (c) => {
	if (!(await isWithinRateLimit(c, isContactRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}

	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsed = ContactRequestSchema.safeParse(body);
	if (!parsed.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}

	try {
		await submitContactToHubSpot(parsed.data);
	} catch (err) {
		// Der Fehlertext von HubSpot kann Eingaben wiedergeben: weder an den
		// Client noch ins Log.
		const status = err instanceof HubSpotSubmitError ? err.status : "none";
		console.error(`HubSpot contact submission failed (status ${status})`);
		return c.json({ error: "Contact request failed" }, 502);
	}

	return c.json({ ok: true });
});

app.get("/api/occupations/:id", (c) => {
	const id = parseInt(c.req.param("id"), 10);
	const occupation = occupations.find((o) => o.id === id);
	if (!occupation) {
		return c.json({ error: "Occupation not found" }, 404);
	}
	return c.json(occupation);
});

app.get("/results/:id", (c) => renderOccupationPreviewPage(c, occupations));
app.get("/api/results/:id", (c) => renderOccupationPreviewPage(c, occupations));

const MatchExplanationsRequestSchema = z.object({
	profile: z.unknown(),
});

app.post("/api/occupations/:id/match-explanations", async (c) => {
	if (!(await isWithinRateLimit(c, isMatchExplanationsRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}

	const id = parseInt(c.req.param("id"), 10);
	const occupation = occupations.find((o) => o.id === id);
	if (!occupation) {
		return c.json({ error: "Occupation not found" }, 404);
	}

	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsed = MatchExplanationsRequestSchema.safeParse(body);
	if (!parsed.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsedProfile = UserProfileSchema.safeParse(parsed.data.profile);
	if (!parsedProfile.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}

	try {
		const { generateMatchExplanations } = await import(
			"./ai/matchExplanations.js"
		);
		const result = await generateMatchExplanations(
			occupation,
			parsedProfile.data,
		);
		return c.json(result);
	} catch (err) {
		console.error("Match explanations error:", err);
		return c.json({ error: "Match explanations unavailable" }, 503);
	}
});

app.post("/api/profile/short-description", async (c) => {
	if (!(await isWithinRateLimit(c, isShortDescriptionRequestAllowed))) {
		return c.json({ error: "Too many requests" }, 429);
	}

	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsedProfile = UserProfileSchema.safeParse(body);
	if (!parsedProfile.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}

	try {
		const { generateProfileShortDescription } = await import(
			"./ai/profileShortDescription.js"
		);
		const shortDescription = await generateProfileShortDescription(
			parsedProfile.data,
		);
		return c.json({ shortDescription });
	} catch (err) {
		console.error("Profile short description error:", err);
		return c.json({ error: "Profile short description unavailable" }, 503);
	}
});

app.get("/api/eval/default-prompt", (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	return c.json({ prompt: buildSystemPromptV5() });
});

app.get("/api/eval/popularity-index", (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	return c.json(POPULARITY_INDEX);
});

app.post("/api/eval/run", async (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}

	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}

	const parsed = EvalRunRequestSchema.safeParse(body);
	if (!parsed.success) {
		return c.json({ error: "Invalid request body" }, 400);
	}
	const { systemPrompt, model, personaIds } = parsed.data;

	if (!AI_MODEL_IDS.has(model)) {
		return c.json({ error: "Invalid model" }, 400);
	}

	let personas;
	try {
		const supabase = getSupabase();
		const { data, error } = await supabase
			.from("personas")
			.select("*")
			.in("id", personaIds);
		if (error) {
			return c.json({ error: error.message }, 502);
		}
		personas = (data ?? []).map(rowToPersona);
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return c.json({ error: msg }, 502);
	}

	const foundIds = new Set(personas.map((p) => p.id));
	const missing = personaIds.filter((id) => !foundIds.has(id));
	if (missing.length > 0) {
		return c.json({ error: "Persona(s) not found", missing }, 400);
	}

	const snapshot = await runEval({
		systemPrompt,
		model,
		occupations,
		personas,
	});
	return c.json(snapshot);
});

app.get("/api/personas", async (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	try {
		const supabase = getSupabase();
		const { data, error } = await supabase
			.from("personas")
			.select("*")
			.order("created_at", { ascending: true });
		if (error) {
			return c.json({ error: error.message }, 502);
		}
		return c.json((data ?? []).map(rowToPersona));
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return c.json({ error: msg }, 502);
	}
});

app.get("/api/personas/:id", async (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	const id = c.req.param("id");
	try {
		const supabase = getSupabase();
		const { data, error } = await supabase
			.from("personas")
			.select("*")
			.eq("id", id)
			.maybeSingle();
		if (error) {
			return c.json({ error: error.message }, 502);
		}
		if (!data) {
			return c.json({ error: "Persona not found" }, 404);
		}
		return c.json(rowToPersona(data));
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return c.json({ error: msg }, 502);
	}
});

app.post("/api/personas", async (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}
	const parsed = CreatePersonaSchema.safeParse(body);
	if (!parsed.success) {
		return c.json(
			{ error: "Invalid request body", issues: parsed.error.issues },
			400,
		);
	}
	const input = parsed.data;
	const id = await generateUniqueSlug(input.name);
	const row: PersonaInsertRow = {
		id,
		name: input.name,
		description: input.description ?? null,
		profile: input.profile,
		tier_s: input.tierS,
		tier_a: input.tierA,
		tier_c: input.tierC,
	};
	try {
		const supabase = getSupabase();
		const { data, error } = await supabase
			.from("personas")
			.insert(row)
			.select("*")
			.single();
		if (error) {
			return c.json({ error: error.message }, 502);
		}
		return c.json(rowToPersona(data));
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return c.json({ error: msg }, 502);
	}
});

app.put("/api/personas/:id", async (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	const id = c.req.param("id");
	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return c.json({ error: "Invalid request body" }, 400);
	}
	const parsed = UpdatePersonaSchema.safeParse(body);
	if (!parsed.success) {
		return c.json(
			{ error: "Invalid request body", issues: parsed.error.issues },
			400,
		);
	}
	const input = parsed.data;
	try {
		const supabase = getSupabase();
		const { data, error } = await supabase
			.from("personas")
			.update({
				name: input.name,
				description: input.description ?? null,
				profile: input.profile,
				tier_s: input.tierS,
				tier_a: input.tierA,
				tier_c: input.tierC,
			})
			.eq("id", id)
			.select("*")
			.maybeSingle();
		if (error) {
			return c.json({ error: error.message }, 502);
		}
		if (!data) {
			return c.json({ error: "Persona not found" }, 404);
		}
		return c.json(rowToPersona(data));
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return c.json({ error: msg }, 502);
	}
});

app.delete("/api/personas/:id", async (c) => {
	if (!isAuthorized(c)) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	const id = c.req.param("id");
	try {
		const supabase = getSupabase();
		const { error, count } = await supabase
			.from("personas")
			.delete({ count: "exact" })
			.eq("id", id);
		if (error) {
			return c.json({ error: error.message }, 502);
		}
		if (count === 0) {
			return c.json({ error: "Persona not found" }, 404);
		}
		return c.json({ ok: true });
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return c.json({ error: msg }, 502);
	}
});

export default app;
