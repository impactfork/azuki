import { useState, type PointerEvent } from "react";
import { formatDayShort } from "./statsModel";

export interface DailySeries {
	label: string;
	color: string;
	values: number[];
}

interface Props {
	days: string[];
	series: DailySeries[];
}

const WIDTH = 720;
const HEIGHT = 240;
const PAD = { top: 16, right: 16, bottom: 28, left: 40 };

function niceMax(value: number): number {
	if (value <= 4) {
		return 4;
	}
	const magnitude = 10 ** Math.floor(Math.log10(value));
	const step = [1, 2, 4, 5, 10].find((s) => s * magnitude >= value) ?? 10;
	return step * magnitude;
}

/** Verlauf je Tag als Linien; mit der Maus oder dem Finger je Tag ablesbar. */
export function DailyChart({ days, series }: Props) {
	const [hover, setHover] = useState<number | null>(null);
	const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
	const plotW = WIDTH - PAD.left - PAD.right;
	const plotH = HEIGHT - PAD.top - PAD.bottom;
	const x = (i: number) =>
		PAD.left + (days.length > 1 ? (i / (days.length - 1)) * plotW : plotW / 2);
	const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
	const ticks = [0, max / 4, max / 2, (max * 3) / 4, max];
	const labelEvery = Math.max(1, Math.ceil(days.length / 8));

	function handleMove(event: PointerEvent<SVGSVGElement>) {
		const rect = event.currentTarget.getBoundingClientRect();
		const px = ((event.clientX - rect.left) / rect.width) * WIDTH;
		const ratio = (px - PAD.left) / plotW;
		const index = Math.round(ratio * (days.length - 1));
		setHover(Math.min(days.length - 1, Math.max(0, index)));
	}

	return (
		<div className="relative">
			<ul className="flex flex-wrap gap-x-5 gap-y-1 pb-2 text-sm text-sky-900">
				{series.map((s) => (
					<li key={s.label} className="flex items-center gap-2">
						<span
							aria-hidden="true"
							className="inline-block h-[3px] w-4 rounded"
							style={{ backgroundColor: s.color }}
						/>
						{s.label}
					</li>
				))}
			</ul>
			<svg
				viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
				className="w-full h-auto touch-none"
				role="img"
				aria-label={`Verlauf je Tag: ${series.map((s) => s.label).join(", ")}. Die Zahlen stehen in der Tabelle „Alle Tage“.`}
				onPointerMove={handleMove}
				onPointerDown={handleMove}
				onPointerLeave={() => setHover(null)}
			>
				{ticks.map((tick) => (
					<g key={tick}>
						<line
							x1={PAD.left}
							x2={WIDTH - PAD.right}
							y1={y(tick)}
							y2={y(tick)}
							stroke="#E4E8EB"
							strokeWidth={1}
						/>
						<text
							x={PAD.left - 8}
							y={y(tick) + 4}
							textAnchor="end"
							fontSize={12}
							fill="#5b6770"
						>
							{Math.round(tick)}
						</text>
					</g>
				))}
				{days.map((day, i) =>
					i % labelEvery === 0 ? (
						<text
							key={day}
							x={x(i)}
							y={HEIGHT - 8}
							textAnchor="middle"
							fontSize={12}
							fill="#5b6770"
						>
							{formatDayShort(day)}
						</text>
					) : null,
				)}
				{hover !== null && (
					<line
						x1={x(hover)}
						x2={x(hover)}
						y1={PAD.top}
						y2={PAD.top + plotH}
						stroke="#9aa5ad"
						strokeWidth={1}
					/>
				)}
				{series.map((s) => (
					<g key={s.label}>
						<polyline
							fill="none"
							stroke={s.color}
							strokeWidth={2}
							strokeLinejoin="round"
							strokeLinecap="round"
							points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
						/>
						{(days.length === 1 || hover !== null) && (
							<circle
								cx={x(hover ?? 0)}
								cy={y(s.values[hover ?? 0] ?? 0)}
								r={4}
								fill={s.color}
								stroke="#ffffff"
								strokeWidth={2}
							/>
						)}
					</g>
				))}
			</svg>
			{hover !== null && (
				<div
					className="pointer-events-none absolute top-8 rounded-lg border border-sky-shade-20 bg-white px-3 py-2 text-sm shadow-md"
					style={
						hover > days.length / 2
							? { right: `${100 - (x(hover) / WIDTH) * 100 + 2}%` }
							: { left: `${(x(hover) / WIDTH) * 100 + 2}%` }
					}
				>
					<p className="font-semibold text-sky-900">
						{formatDayShort(days[hover])}
					</p>
					{series.map((s) => (
						<p key={s.label} className="flex items-center gap-2 text-sky-900">
							<span
								aria-hidden="true"
								className="inline-block h-[3px] w-3 rounded"
								style={{ backgroundColor: s.color }}
							/>
							{s.label}:{" "}
							<span className="font-semibold">{s.values[hover]}</span>
						</p>
					))}
				</div>
			)}
		</div>
	);
}
