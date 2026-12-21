import { content } from "../../content";
import { privacySections } from "../../content/legal";
import { LegalPage } from "./LegalPage";

export const PrivacyPage = () => (
	<LegalPage
		title={content["legal.privacy.title"]}
		sections={privacySections}
	/>
);
