import { useState, type UIEvent } from "react";
import { Footer } from "../footer/Footer";
import { content } from "../../content";
import { BottomNav } from "../bottom-nav/BottomNav";
import { ROUTE_PATHS } from "../../routing/routes";
import { useGoBack } from "../../routing/useGoBack";
import { useOccupationDetailScroll } from "../results-page/occupation-detail/useOccupationDetailScroll";
import {
	CollapsingHeaderTopRow,
	expandedButtonBackgroundStyle,
} from "../collapsing-header/CollapsingHeaderTopRow";
import { SecondaryIconButton } from "../primitives/buttons/SecondaryIconButton";
import { useCollapsedTitleReveal } from "../collapsing-header/useCollapsedTitleReveal";

const SCROLL_OUT_THRESHOLD_PX = 8;
const LINK_STYLES =
	"[&_a]:underline [&_a]:underline-offset-2 [&_a]:decoration-sky-200";
const DATA_SOURCE_PARAGRAPH_KEYS = [
	"about.dataSources.p1",
	"about.dataSources.p2",
	"about.dataSources.p3",
	"about.dataSources.p4",
] as const;

export const AboutPage = () => {
	const goBack = useGoBack(ROUTE_PATHS.root);
	const { collapseProgress, onScroll } = useOccupationDetailScroll();
	const [isScrolledAway, setIsScrolledAway] = useState(false);
	const { titleRef, titleRevealProgress, updateTitleReveal } =
		useCollapsedTitleReveal();

	const handleScroll = (event: UIEvent<HTMLDivElement>) => {
		onScroll(event);
		updateTitleReveal(event.currentTarget);
		const scrollY = event.currentTarget.scrollTop;
		setIsScrolledAway(scrollY > SCROLL_OUT_THRESHOLD_PX);
	};

	return (
		<div className="flex flex-col h-full relative overflow-x-hidden pb-16">
			<div
				className="relative flex-1 overflow-y-auto overflow-x-hidden"
				onScroll={handleScroll}
			>
				<CollapsingHeaderTopRow
					title={content["about.title"]}
					progress={collapseProgress}
					titleRevealProgress={titleRevealProgress}
					collapsedFill
					leading={
						<SecondaryIconButton
							iconSrc="/icons/arrow-back-black.svg"
							ariaLabel={content["about.backButton.ariaLabel"]}
							onClick={goBack}
							className="transition-[background-color] duration-150"
							style={expandedButtonBackgroundStyle(collapseProgress)}
						/>
					}
				/>
				<div className="relative flex flex-col px-4 pt-14 pb-2">
					<h1
						ref={titleRef}
						className="text-3xl font-semibold py-2 text-sky-900"
						style={{ opacity: 1 - collapseProgress }}
						aria-hidden={collapseProgress >= 0.5}
					>
						{content["about.title"]}
					</h1>
					<div
						className={`absolute top-0 right-0 pt-2 [animation-duration:0.6s] z-40 ${
							isScrolledAway ? "animate-slideOutRight" : "animate-slideInRight"
						}`}
					>
						<img src="/illustrations/azuki-star-peeking.svg" alt="" />
					</div>
				</div>
				<p className="text-lg px-[18px] py-2">
					{content["about.description.p1"]}
				</p>
				<p
					className={`text-lg px-[18px] py-2 ${LINK_STYLES}`}
					dangerouslySetInnerHTML={{
						__html: content["about.description.p2"],
					}}
				/>
				<p
					className={`text-lg px-[18px] py-2 ${LINK_STYLES}`}
					dangerouslySetInnerHTML={{
						__html: content["about.description.operator"],
					}}
				/>
				<section className="flex flex-col gap-2 px-[18px] py-2">
					<h2 className="text-2xl font-semibold">
						{content["about.dataSources.title"]}
					</h2>
					<div
						className={`flex flex-col gap-6 text-lg [&_u]:underline-offset-2 ${LINK_STYLES}`}
					>
						{DATA_SOURCE_PARAGRAPH_KEYS.map((key) => (
							<p
								key={key}
								className="break-words"
								dangerouslySetInnerHTML={{ __html: content[key] }}
							/>
						))}
					</div>
				</section>
				<div className="flex flex-col gap-8 px-[18px] pt-8 pb-16">
					<div className="flex flex-col gap-4 items-start">
						<span className="text-sm font-medium text-sky-shade-170">
							{content["about.logobanner.operatedBy"]}
						</span>
						<img src="/logos/joblinge-logo.svg" alt="" />
					</div>
					<div className="flex flex-col gap-4 items-start">
						<span className="text-sm font-medium text-sky-shade-170">
							{content["about.logobanner.projectOf"]}
						</span>
						<img
							src="/logos/technologie-stiftung-logo.svg"
							alt=""
							className="h-12"
						/>
					</div>
					<div className="flex flex-col gap-4 items-start">
						<span className="text-sm font-medium text-sky-shade-170">
							{content["about.logobanner.developedBy"]}
						</span>
						<img
							src={content["about.logobanner.cityLabBerlin.logoLink"]}
							alt=""
							className="h-12"
						/>
					</div>
					<div className="flex flex-col gap-4 items-start">
						<span className="text-sm font-medium text-sky-shade-170">
							{content["about.logobanner.sponsoredBy"]}
						</span>
						<img src="/logos/bmas-logo.svg" alt="" className="h-[38px]" />
					</div>
				</div>
				<Footer />
			</div>
			<BottomNav />
		</div>
	);
};
