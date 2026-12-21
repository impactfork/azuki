import { content } from "../../content";
import { imprintSections } from "../../content/legal";
import { LegalPage } from "./LegalPage";

export const ImprintPage = () => (
	<LegalPage
		title={content["legal.imprint.title"]}
		sections={imprintSections}
	/>
);
