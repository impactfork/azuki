import { useLocation, useNavigate } from "react-router-dom";

/**
 * Geht einen Schritt im Verlauf zurück. Wurde die Seite direkt aufgerufen,
 * gibt es keinen Verlauf in der App; dann führt der Weg zum Ausweichziel.
 */
export function useGoBack(fallbackPath: string): () => void {
	const navigate = useNavigate();
	const location = useLocation();

	return () => {
		if (location.key === "default") {
			navigate(fallbackPath);
			return;
		}
		navigate(-1);
	};
}
