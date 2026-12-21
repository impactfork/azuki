import { Link } from "react-router-dom";
import { content } from "../../content";
import { ROUTE_PATHS } from "../../routing/routes";
import { Footer } from "../footer/Footer";

const STEPS = [
	{
		title: content["landing.steps.1.title"],
		description: content["landing.steps.1.description"],
	},
	{
		title: content["landing.steps.2.title"],
		description: content["landing.steps.2.description"],
	},
	{
		title: content["landing.steps.3.title"],
		description: content["landing.steps.3.description"],
	},
] as const;

const LOGOS = [
	{
		label: content["about.logobanner.operatedBy"],
		src: "/logos/joblinge-logo.svg",
		alt: "JOBLINGE",
		className: "h-7",
	},
	{
		label: content["about.logobanner.developedBy"],
		src: content["about.logobanner.cityLabBerlin.logoLink"],
		alt: "CityLAB Berlin",
		className: "h-12",
	},
	{
		label: content["about.logobanner.projectOf"],
		src: "/logos/technologie-stiftung-logo.svg",
		alt: "Technologiestiftung Berlin",
		className: "h-12",
	},
	{
		label: content["about.logobanner.sponsoredBy"],
		src: "/logos/bmas-logo.svg",
		alt: "Bundesministerium für Arbeit und Soziales",
		className: "h-[38px]",
	},
] as const;

const TEXT_LINK_STYLES =
	"font-medium text-sky-700 underline underline-offset-2 hover:text-sky-800";
const FOCUS_STYLES =
	"focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500";

export const LandingPage = () => (
	<div className="min-h-[100dvh] flex flex-col bg-white text-sky-900">
		<div className="w-full max-w-[1080px] mx-auto px-4 md:px-6 flex-1">
			<header className="flex items-center justify-between py-5">
				<img
					src="/illustrations/azuki-wordmark.svg"
					alt="AzuKi"
					className="h-8"
				/>
				<Link
					to={ROUTE_PATHS.about}
					className={`text-base font-medium hover:text-sky-700 ${FOCUS_STYLES}`}
				>
					{content["landing.nav.about"]}
				</Link>
			</header>

			<main>
				<section className="flex flex-col md:flex-row md:items-end gap-2 md:gap-6 overflow-hidden rounded-4xl bg-sky-50 px-5 pt-7 md:px-12 md:pt-12">
					<div className="flex-1 md:pb-12">
						<h1 className="text-3xl md:text-5xl font-semibold">
							{content["landing.hero.title"]}
						</h1>
						<p className="text-lg md:text-xl text-sky-shade-170 pt-4 pb-6">
							{content["landing.hero.description"]}
						</p>
						<Link
							to={ROUTE_PATHS.start}
							className={`inline-flex h-12 items-center rounded-2xl bg-sky-900 px-8 text-base font-medium text-white transition-colors md:hover:bg-sky-shade-160 active:bg-sky-shade-160 ${FOCUS_STYLES}`}
						>
							{content["landing.hero.cta"]}
						</Link>
						<p className="text-sm text-sky-shade-170 pt-3">
							{content["landing.hero.hint"]}
						</p>
					</div>
					<img
						src="/illustrations/welcome-star.svg"
						alt=""
						className="block w-full max-w-[390px] self-center md:self-end"
					/>
				</section>

				<section className="pt-10 md:pt-12">
					<h2 className="text-2xl md:text-3xl font-semibold pb-4 md:pb-5">
						{content["landing.steps.title"]}
					</h2>
					<ol className="grid grid-cols-1 md:grid-cols-3 gap-4">
						{STEPS.map((step, index) => (
							<li key={step.title} className="rounded-3xl bg-card-fill p-6">
								<span
									aria-hidden="true"
									className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 font-semibold mb-3"
								>
									{index + 1}
								</span>
								<h3 className="text-xl font-semibold">{step.title}</h3>
								<p className="text-lg text-sky-shade-170">{step.description}</p>
							</li>
						))}
					</ol>
				</section>

				<div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-10 md:pt-12">
					<section>
						<h2 className="text-2xl font-semibold pb-2">
							{content["landing.data.title"]}
						</h2>
						<p className="text-lg text-sky-shade-170">
							{content["landing.data.description"]}{" "}
							<Link to={ROUTE_PATHS.privacy} className={TEXT_LINK_STYLES}>
								{content["landing.data.link"]}
							</Link>
						</p>
					</section>
					<section>
						<h2 className="text-2xl font-semibold pb-2">
							{content["landing.professionals.title"]}
						</h2>
						<p className="text-lg text-sky-shade-170">
							{content["landing.professionals.description"]}{" "}
							<Link to={ROUTE_PATHS.about} className={TEXT_LINK_STYLES}>
								{content["landing.professionals.link"]}
							</Link>
						</p>
					</section>
				</div>

				<ul className="flex flex-col md:flex-row md:items-end gap-6 md:gap-12 py-10 md:py-12">
					{LOGOS.map((logo) => (
						<li key={logo.src} className="flex flex-col gap-3 items-start">
							<span className="text-sm font-medium text-sky-shade-170">
								{logo.label}
							</span>
							<img src={logo.src} alt={logo.alt} className={logo.className} />
						</li>
					))}
				</ul>
			</main>
		</div>
		<div className="w-full max-w-[1080px] mx-auto">
			<Footer wide />
		</div>
	</div>
);
