import { content } from "../../content";
import type { LegalSection } from "../../content/legal";
import { ROUTE_PATHS } from "../../routing/routes";
import { useGoBack } from "../../routing/useGoBack";
import { Footer } from "../footer/Footer";
import { SecondaryIconButton } from "../primitives/buttons/SecondaryIconButton";

const LINK_STYLES =
	"[&_a]:underline [&_a]:underline-offset-2 [&_a]:decoration-sky-200";

interface LegalPageProps {
	title: string;
	sections: LegalSection[];
}

export const LegalPage = ({ title, sections }: LegalPageProps) => {
	const goBack = useGoBack(ROUTE_PATHS.root);

	return (
		<div className="flex flex-col h-full overflow-y-auto overflow-x-hidden">
			<main className="flex-1 px-[18px] pt-4 pb-12">
				<SecondaryIconButton
					iconSrc="/icons/arrow-back-black.svg"
					ariaLabel={content["legal.backButton.ariaLabel"]}
					onClick={goBack}
				/>
				<h1 className="text-3xl font-semibold pt-4 pb-2 text-sky-900">
					{title}
				</h1>
				{sections.map((section) => (
					<section key={section.title} className="flex flex-col gap-2 pt-6">
						<h2 className="text-xl font-semibold text-sky-900">
							{section.title}
						</h2>
						{section.paragraphs.map((paragraph) => (
							<p
								key={paragraph}
								className={`text-lg break-words ${LINK_STYLES}`}
								dangerouslySetInnerHTML={{ __html: paragraph }}
							/>
						))}
					</section>
				))}
			</main>
			<Footer />
		</div>
	);
};
