import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchUsageStats, UnauthorizedError } from "../../api/client";
import { ROUTE_PATHS } from "../../routing/routes";
import { EvalAuthGate } from "../eval/EvalAuthGate";
import { DailyChart } from "./DailyChart";
import {
	ACTION_GROUPS,
	EVENT_LABELS,
	buildCsv,
	buildFunnel,
	formatDayShort,
	formatShare,
	listDays,
	shiftDay,
	todayKey,
	type UsageStats,
} from "./statsModel";

const PRESETS = [
	{ label: "7 Tage", days: 7 },
	{ label: "30 Tage", days: 30 },
	{ label: "90 Tage", days: 90 },
];

// Zwei feste Farben für die beiden Linien; auf Unterscheidbarkeit geprüft
// (auch bei Farbsehschwäche).
const COLOR_STARTS = "#2a78d6";
const COLOR_RESULTS = "#eb6834";

const numberFormat = new Intl.NumberFormat("de-DE");

function downloadCsv(stats: UsageStats) {
	// BOM, damit Excel die Umlaute richtig liest
	const blob = new Blob([`\uFEFF${buildCsv(stats)}`], {
		type: "text/csv;charset=utf-8",
	});
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = `azuki-nutzung-${stats.from}-bis-${stats.to}.csv`;
	link.click();
	URL.revokeObjectURL(url);
}

function Tile({ label, value }: { label: string; value: string }) {
	return (
		<div className="rounded-2xl border border-sky-shade-20 px-4 py-3">
			<p className="text-sm text-sky-shade-110">{label}</p>
			<p className="text-3xl font-semibold text-sky-900">{value}</p>
		</div>
	);
}

function StatsContent({ onUnauthorized }: { onUnauthorized: () => void }) {
	const today = todayKey();
	const [from, setFrom] = useState(shiftDay(today, -29));
	const [to, setTo] = useState(today);
	const [stats, setStats] = useState<UsageStats | null>(null);
	const [error, setError] = useState(false);
	const [loading, setLoading] = useState(false);

	const load = useCallback(async () => {
		if (!from || !to || from > to) {
			return;
		}
		setLoading(true);
		setError(false);
		try {
			setStats(await fetchUsageStats(from, to));
		} catch (err) {
			if (err instanceof UnauthorizedError) {
				onUnauthorized();
				return;
			}
			setError(true);
		} finally {
			setLoading(false);
		}
	}, [from, to, onUnauthorized]);

	useEffect(() => {
		void load();
	}, [load]);

	const total = stats?.total ?? {};
	const funnel = buildFunnel(total);
	const funnelMax = Math.max(1, ...funnel.map((row) => row.count));
	const days = stats ? listDays(stats.from, stats.to) : [];
	const starts = total.view_start ?? 0;
	const results = total.match_completed ?? 0;
	const isEmpty = stats !== null && Object.keys(total).length === 0;

	return (
		<div className="mx-auto max-w-[960px] px-[18px] py-8 text-sky-900">
			<header className="flex flex-wrap items-end justify-between gap-4">
				<div>
					<Link
						to={ROUTE_PATHS.root}
						className="text-sm underline underline-offset-2"
					>
						Zur Startseite
					</Link>
					<h1 className="pt-2 text-3xl font-semibold">Nutzungszahlen</h1>
					<p className="text-sm text-sky-shade-110">
						Anonyme Zähler je Tag. Gezählt werden Aufrufe und Aktionen, keine
						Personen.
					</p>
				</div>
				<button
					type="button"
					disabled={!stats || isEmpty}
					onClick={() => stats && downloadCsv(stats)}
					className="rounded-full border-2 border-sky-900 px-4 py-2 text-sm font-semibold disabled:opacity-40"
				>
					CSV herunterladen
				</button>
			</header>

			<div className="flex flex-wrap items-center gap-3 pt-6">
				{PRESETS.map((preset) => {
					const presetFrom = shiftDay(today, -(preset.days - 1));
					const active = to === today && from === presetFrom;
					return (
						<button
							key={preset.days}
							type="button"
							aria-pressed={active}
							onClick={() => {
								setFrom(presetFrom);
								setTo(today);
							}}
							className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${
								active
									? "border-sky-900 bg-sky-900 text-white"
									: "border-sky-shade-30 bg-white"
							}`}
						>
							{preset.label}
						</button>
					);
				})}
				<label className="flex items-center gap-2 text-sm">
					Von
					<input
						type="date"
						value={from}
						max={to}
						onChange={(e) => setFrom(e.target.value)}
						className="rounded-lg border-2 border-sky-shade-30 px-2 py-1"
					/>
				</label>
				<label className="flex items-center gap-2 text-sm">
					Bis
					<input
						type="date"
						value={to}
						min={from}
						max={today}
						onChange={(e) => setTo(e.target.value)}
						className="rounded-lg border-2 border-sky-shade-30 px-2 py-1"
					/>
				</label>
				{loading && <span className="text-sm text-sky-shade-110">Lädt …</span>}
			</div>

			{error && (
				<p role="alert" className="pt-6 text-red-600">
					Die Zahlen konnten nicht geladen werden. Der Zeitraum darf höchstens
					ein Jahr umfassen.
				</p>
			)}

			{isEmpty && (
				<p className="pt-8 text-lg">In diesem Zeitraum wurde nichts gezählt.</p>
			)}

			{stats && !isEmpty && (
				<>
					<section className="grid grid-cols-2 gap-3 pt-6 md:grid-cols-4">
						<Tile
							label="Fragebogen gestartet"
							value={numberFormat.format(starts)}
						/>
						<Tile
							label="Ergebnis erhalten"
							value={numberFormat.format(results)}
						/>
						<Tile
							label="Abschlussquote"
							value={formatShare(starts > 0 ? results / starts : null)}
						/>
						<Tile
							label="Kontaktanfragen"
							value={numberFormat.format(total.contact_submitted ?? 0)}
						/>
					</section>

					<section className="pt-10">
						<h2 className="text-xl font-semibold">Verlauf je Tag</h2>
						<div className="pt-3">
							<DailyChart
								days={days}
								series={[
									{
										label: "Fragebogen gestartet",
										color: COLOR_STARTS,
										values: days.map((d) => stats.days[d]?.view_start ?? 0),
									},
									{
										label: "Ergebnis erhalten",
										color: COLOR_RESULTS,
										values: days.map(
											(d) => stats.days[d]?.match_completed ?? 0,
										),
									},
								]}
							/>
						</div>
					</section>

					<section className="pt-10">
						<h2 className="text-xl font-semibold">Weg durch den Fragebogen</h2>
						<p className="text-sm text-sky-shade-110">
							Aufrufe je Schritt. Der Anteil bezieht sich auf die Aufrufe der
							Startseite. Wer zurückgeht oder neu lädt, wird erneut gezählt;
							nicht jede Frage wird allen gestellt.
						</p>
						<table className="mt-3 w-full border-collapse text-sm">
							<thead>
								<tr className="text-left text-sky-shade-110">
									<th className="py-1 pr-3 font-normal">Schritt</th>
									<th className="w-1/2 py-1 font-normal">
										<span className="sr-only">Balken</span>
									</th>
									<th className="py-1 pl-3 text-right font-normal">Aufrufe</th>
									<th className="py-1 pl-3 text-right font-normal">Anteil</th>
								</tr>
							</thead>
							<tbody>
								{funnel.map((row) => (
									<tr key={row.event} className="border-t border-sky-shade-20">
										<th className="py-1.5 pr-3 text-left font-normal">
											{row.label}
										</th>
										<td className="py-1.5">
											<div
												aria-hidden="true"
												className="h-3 rounded-r"
												style={{
													width: `${(row.count / funnelMax) * 100}%`,
													minWidth: row.count > 0 ? 2 : 0,
													backgroundColor: COLOR_STARTS,
												}}
											/>
										</td>
										<td className="py-1.5 pl-3 text-right font-semibold tabular-nums">
											{numberFormat.format(row.count)}
										</td>
										<td className="py-1.5 pl-3 text-right tabular-nums">
											{row.event === "view_landing"
												? "–"
												: formatShare(row.shareOfStart)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</section>

					<section className="grid gap-8 pt-10 md:grid-cols-3">
						{ACTION_GROUPS.map((group) => (
							<div key={group.title}>
								<h2 className="text-xl font-semibold">{group.title}</h2>
								<table className="mt-2 w-full border-collapse text-sm">
									<tbody>
										{group.events.map((event) => (
											<tr key={event} className="border-t border-sky-shade-20">
												<th className="py-1.5 pr-3 text-left font-normal">
													{EVENT_LABELS[event]}
												</th>
												<td className="py-1.5 text-right font-semibold tabular-nums">
													{numberFormat.format(total[event] ?? 0)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						))}
					</section>

					<section className="pt-10">
						<details>
							<summary className="cursor-pointer text-xl font-semibold">
								Alle Tage
							</summary>
							<div className="overflow-x-auto">
								<table className="mt-2 w-full border-collapse text-sm">
									<thead>
										<tr className="text-left text-sky-shade-110">
											<th className="py-1 pr-3 font-normal">Tag</th>
											<th className="py-1 pl-3 text-right font-normal">
												Landingpage
											</th>
											<th className="py-1 pl-3 text-right font-normal">
												Gestartet
											</th>
											<th className="py-1 pl-3 text-right font-normal">
												Ergebnis
											</th>
											<th className="py-1 pl-3 text-right font-normal">
												Kontaktanfragen
											</th>
										</tr>
									</thead>
									<tbody>
										{[...days].reverse().map((day) => {
											const counts = stats.days[day] ?? {};
											return (
												<tr key={day} className="border-t border-sky-shade-20">
													<th className="py-1.5 pr-3 text-left font-normal">
														{formatDayShort(day)}
													</th>
													{(
														[
															"view_landing",
															"view_start",
															"match_completed",
															"contact_submitted",
														] as const
													).map((event) => (
														<td
															key={event}
															className="py-1.5 pl-3 text-right tabular-nums"
														>
															{numberFormat.format(counts[event] ?? 0)}
														</td>
													))}
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
						</details>
					</section>
				</>
			)}
		</div>
	);
}

export function StatsPage() {
	// Nach einem abgelehnten Passwort die Abfrage neu zeigen
	const [gateKey, setGateKey] = useState(0);
	const handleUnauthorized = useCallback(() => setGateKey((k) => k + 1), []);

	return (
		<EvalAuthGate
			key={gateKey}
			title="Nutzungszahlen"
			description="Passwort eingeben, um die Nutzungszahlen zu sehen."
		>
			<StatsContent onUnauthorized={handleUnauthorized} />
		</EvalAuthGate>
	);
}
