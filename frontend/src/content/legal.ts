export interface LegalSection {
	title: string;
	/** Absätze als HTML, damit Links und Zeilenumbrüche möglich sind. */
	paragraphs: string[];
}

const OPERATOR_ADDRESS =
	"Joblinge gemeinnützige AG Berlin<br />Hauptstraße 65<br />12159 Berlin";
const OPERATOR_EMAIL =
	"<a href='mailto:berlin@joblinge.de'>berlin@joblinge.de</a>";
const OPERATOR_PHONE = "<a href='tel:+4930208477851'>030 2084 778 51</a>";

export const imprintSections: LegalSection[] = [
	{
		title: "Anbieter",
		paragraphs: [OPERATOR_ADDRESS],
	},
	{
		title: "Vertreten durch",
		paragraphs: [
			"Vorstand: Dr. Johanna Pütz<br />Vorsitzender des Aufsichtsrats: Richard Gaul",
		],
	},
	{
		title: "Kontakt",
		paragraphs: [`Telefon: ${OPERATOR_PHONE}<br />E-Mail: ${OPERATOR_EMAIL}`],
	},
	{
		title: "Registereintrag",
		paragraphs: [
			"Amtsgericht Charlottenburg, HRB 127258 B<br />Umsatzsteuer-Identifikationsnummer: DE368638934",
		],
	},
	{
		title: "Verantwortlich für den Inhalt",
		paragraphs: ["Dr. Johanna Pütz, Anschrift wie oben"],
	},
	{
		title: "Technischer Betrieb",
		paragraphs: [
			"Im Auftrag der JOBLINGE gAG Berlin betreiben fairtrainer und die impactfork GmbH die Anwendung.",
		],
	},
	{
		title: "Entwicklung und Förderung",
		paragraphs: [
			"AzuKi wurde vom <a href='https://citylab-berlin.org/projekte/azuki' target='_blank' rel='noopener noreferrer'>CityLAB Berlin</a>, einem Projekt der Technologiestiftung Berlin, gemeinsam mit JOBLINGE entwickelt und von der Civic Innovation Platform des Bundesministeriums für Arbeit und Soziales gefördert. Der Quellcode ist offen und steht unter der MIT-Lizenz.",
		],
	},
	{
		title: "Hinweis zu den Inhalten",
		paragraphs: [
			"AzuKi ist kein Angebot der Bundesagentur für Arbeit. Die Vorschläge erstellt ein KI-Modell. Sie können Fehler enthalten und ersetzen keine Berufsberatung.",
		],
	},
];

export const privacySections: LegalSection[] = [
	{
		title: "Kurz gesagt",
		paragraphs: [
			"Du brauchst für AzuKi kein Konto. AzuKi setzt keine Cookies und erstellt kein Profil von dir. Wir zählen nur anonym, wie oft einzelne Funktionen genutzt werden. Deine Antworten speichern wir nicht auf unseren Servern. Nur wenn du das Kontaktformular abschickst, bekommt JOBLINGE deine Kontaktdaten.",
		],
	},
	{
		title: "Wer ist verantwortlich?",
		paragraphs: [
			`${OPERATOR_ADDRESS}<br />Telefon: ${OPERATOR_PHONE}<br />E-Mail: ${OPERATOR_EMAIL}`,
			"Unseren Datenschutzbeauftragten erreichst du so:<br />Philipp Nägele, DIP Datenschutz GmbH<br />Grönerstraße 25, 71636 Ludwigsburg<br />E-Mail: <a href='mailto:info@dip-datenschutz.com'>info@dip-datenschutz.com</a>",
		],
	},
	{
		title: "Wenn du AzuKi aufrufst",
		paragraphs: [
			"Dein Browser überträgt beim Aufruf technische Daten, zum Beispiel deine IP-Adresse, die aufgerufene Adresse und Angaben zu Browser und Gerät. Ohne diese Daten kann die Seite nicht ausgeliefert werden.",
			"AzuKi läuft auf Servern von Amazon Web Services (AWS) in Frankfurt am Main. Die Auslieferung übernimmt Amazon CloudFront, auch über Standorte außerhalb Frankfurts. Vertragspartner ist die Amazon Web Services EMEA SARL in Luxemburg.",
			"Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren und stabilen Betrieb (Art. 6 Abs. 1 Buchstabe f DSGVO).",
		],
	},
	{
		title: "Deine Antworten und die KI",
		paragraphs: [
			"Damit AzuKi dir passende Berufe vorschlagen kann, sendet die App deine Antworten aus dem Fragebogen an unseren Server. Dazu gehören Schulbildung, Interessen, Stärken, Erfahrungen, Erwartungen und auch das, was du in freie Textfelder schreibst.",
			"Der Server gibt diese Angaben an ein KI-Sprachmodell weiter (Claude von Anthropic über den Dienst Amazon Bedrock). Das Modell läuft in Rechenzentren in der Europäischen Union. Es schreibt die Vorschläge und kurze Texte zu deinem Profil. Die Antworten werden dafür verarbeitet und danach nicht bei uns gespeichert. Nach Angaben von Amazon werden Eingaben nicht zum Training der Modelle verwendet.",
			"Schreib bitte keine Namen, Adressen oder Angaben zu deiner Gesundheit in die Textfelder. Für die Vorschläge sind sie nicht nötig.",
			"Rechtsgrundlage ist unser berechtigtes Interesse, dir die Funktion bereitzustellen, die du aufrufst (Art. 6 Abs. 1 Buchstabe f DSGVO).",
		],
	},
	{
		title: "Standort und Stellensuche",
		paragraphs: [
			"Für die Suche nach freien Stellen kannst du eine Postleitzahl eingeben oder deinen Standort freigeben. Den Standort fragt dein Browser nur ab, wenn du auf den Knopf dafür tippst und zustimmst (Art. 6 Abs. 1 Buchstabe a DSGVO).",
			"Aus den Koordinaten ermittelt unser Server über den Dienst Nominatim der OpenStreetMap Foundation eine Postleitzahl. Nominatim erhält dabei die Koordinaten, aber nicht deine IP-Adresse.",
			"Freie Stellen ruft unser Server bei der Jobsuche der Bundesagentur für Arbeit ab. Übermittelt werden nur der gesuchte Beruf, die Postleitzahl und der Umkreis.",
		],
	},
	{
		title: "Bilder der Bundesagentur für Arbeit",
		paragraphs: [
			"Die Fotos zu den Berufen lädt dein Browser direkt von Servern der Bundesagentur für Arbeit (rest.arbeitsagentur.de). Die Bundesagentur erfährt dabei deine IP-Adresse und welches Bild abgerufen wird. Rechtsgrundlage ist unser berechtigtes Interesse an einer anschaulichen Darstellung der Berufe (Art. 6 Abs. 1 Buchstabe f DSGVO).",
		],
	},
	{
		title: "Kontaktformular",
		paragraphs: [
			"Wenn du das Kontaktformular abschickst, übermitteln wir deine Angaben an JOBLINGE: Vorname, Postleitzahl, E-Mail-Adresse, den gewünschten Kontaktweg und, wenn du sie angibst, Telefonnummer und Geburtsdatum. Deine Antworten aus dem Fragebogen gehen nicht mit.",
			"JOBLINGE speichert diese Angaben im Programm PLAN A in seinem Kontaktverwaltungssystem HubSpot, um sich bei dir zu melden. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 Buchstabe a DSGVO). Du kannst sie jederzeit per E-Mail an uns widerrufen. Dann löschen wir deine Kontaktdaten.",
			"Nachrichten über Angebote von PLAN A bekommst du nur, wenn du das im Formular eigens ankreuzt. Auch das kannst du jederzeit abbestellen.",
		],
	},
	{
		title: "Was in deinem Browser gespeichert wird",
		paragraphs: [
			"AzuKi setzt keine Cookies. Damit du beim Neuladen nicht von vorn anfangen musst, legt die App deine Antworten und Ergebnisse im Speicher deines Browsers ab. Sie verschwinden, wenn du den Tab schließt. Dauerhaft bleiben nur der Name und das Bild, die du für dein Profil ausgesucht hast.",
			"Diese Daten bleiben auf deinem Gerät. Du kannst sie löschen, indem du im Profil die Fragen zurücksetzt oder die Website-Daten in deinem Browser löschst. Die Speicherung ist für die Funktion der App nötig (§ 25 Abs. 2 Nr. 2 TDDDG).",
		],
	},
	{
		title: "Schutz vor Missbrauch",
		paragraphs: [
			"Damit niemand AzuKi überlastet, zählen wir, wie viele Anfragen in kurzer Zeit von einer IP-Adresse kommen. Die Adresse wird dafür nur wenige Minuten vorgehalten und dann gelöscht. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 Buchstabe f DSGVO).",
		],
	},
	{
		title: "Anonyme Nutzungszahlen",
		paragraphs: [
			"Wir möchten wissen, ob AzuKi genutzt wird und an welcher Stelle Menschen aussteigen. Dafür meldet die App unserem Server, dass eine Seite aufgerufen oder eine Funktion benutzt wurde, zum Beispiel „Fragebogen gestartet“ oder „PDF erstellt“. Der Server erhöht dann einen Zähler für diesen Tag.",
			"Gespeichert werden nur der Tag, der Name des Ereignisses und die Anzahl. Wir speichern dazu keine IP-Adresse und keine Kennung, setzen kein Cookie und legen nichts in deinem Browser ab. Welche Ereignisse von derselben Person stammen, können wir nicht erkennen. Deine Antworten und Ergebnisse sind nicht Teil der Zählung.",
			"Die Zahlen bleiben auf unseren Servern in Frankfurt und gehen an keinen Dritten. Wenn dein Browser „Do Not Track“ oder „Global Privacy Control“ sendet, wird nichts gezählt. Rechtsgrundlage ist unser berechtigtes Interesse, das Angebot zu verbessern und seine Wirkung nachzuweisen (Art. 6 Abs. 1 Buchstabe f DSGVO).",
		],
	},
	{
		title: "Geteilte Links und PDF-Dateien",
		paragraphs: [
			"Wenn du dein Profil oder deine Ergebnisse teilst, stecken die Inhalte in der Adresse des Links. Wer den Link bekommt, kann sie sehen. Gib den Link nur an Menschen weiter, denen du vertraust. PDF-Dateien erstellt die App auf deinem Gerät.",
		],
	},
	{
		title: "Wer deine Daten außerdem verarbeitet",
		paragraphs: [
			"Für den Betrieb setzen wir Dienstleister ein, die in unserem Auftrag und nach unseren Weisungen arbeiten: fairtrainer und die impactfork GmbH für den technischen Betrieb sowie Amazon Web Services für Server und KI-Modell. Mit ihnen bestehen Verträge zur Auftragsverarbeitung.",
		],
	},
	{
		title: "Deine Rechte",
		paragraphs: [
			"Du kannst von uns Auskunft über deine Daten verlangen, sie berichtigen oder löschen lassen, die Verarbeitung einschränken lassen, ihr widersprechen und deine Daten in einem gängigen Format erhalten. Eine Einwilligung kannst du jederzeit für die Zukunft widerrufen. Schreib uns dafür an die Adresse oben.",
			"Du kannst dich außerdem bei einer Datenschutzbehörde beschweren. Für uns zuständig ist die Berliner Beauftragte für Datenschutz und Informationsfreiheit, Alt-Moabit 59–61, 10555 Berlin.",
		],
	},
	{
		title: "Stand",
		paragraphs: ["Dezember 2026"],
	},
];
