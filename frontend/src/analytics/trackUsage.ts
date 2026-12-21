import type { UsageEventName } from "@azuki/shared";

const API_BASE = import.meta.env.VITE_API_URL || "/api";

/** „Do Not Track“ oder „Global Privacy Control“ im Browser: nichts melden. */
function hasOptedOut(): boolean {
	const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
	return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

/**
 * Meldet dem Server den Namen eines Ereignisses für die anonymen
 * Nutzungszahlen. Es geht nur der Name mit, keine Kennung und keine
 * Inhalte; im Browser wird dafür nichts gespeichert. Fehler bleiben
 * folgenlos, die App wartet nicht auf die Antwort.
 */
export function trackUsage(name: UsageEventName): void {
	if (import.meta.env.MODE === "test" || hasOptedOut()) {
		return;
	}
	try {
		void fetch(`${API_BASE}/event`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ name }),
			keepalive: true,
		}).catch(() => {});
	} catch {
		// Zählen ist nie wichtiger als die App.
	}
}
