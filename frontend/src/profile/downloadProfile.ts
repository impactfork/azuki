import { useAppStore } from "../store/useAppStore";
import { useMatchResultsStore } from "../store/useMatchResultsStore";
import { useProfileStore } from "../store/useProfileStore";
import { trackUsage } from "../analytics/trackUsage";

export async function downloadProfile(): Promise<void> {
	const profile = useAppStore.getState().profile;
	const { profileName, profileAvatarId } = useProfileStore.getState();
	const matchResults = useMatchResultsStore.getState().matchResults;
	const topOccupations = (matchResults?.occupations ?? []).slice(0, 3);

	try {
		const { exportProfilePdf } = await import("./exportProfilePdf");
		await exportProfilePdf({
			profile,
			topOccupations,
			profileName,
			profileAvatarId,
		});
		trackUsage("pdf_profile");
	} catch (err) {
		console.error("Failed to export profile PDF:", err);
	}
}
