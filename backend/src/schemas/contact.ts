import { z } from "zod";

/** Echtes Kalenderdatum zwischen 1900 und heute (kein 9999-99-99). */
function isRealDate(value: string): boolean {
	const date = new Date(`${value}T00:00:00Z`);
	return (
		!Number.isNaN(date.getTime()) &&
		date.toISOString().slice(0, 10) === value &&
		value >= "1900-01-01" &&
		date.getTime() <= Date.now()
	);
}

export const ContactRequestSchema = z.object({
	firstname: z.string().trim().min(1).max(100),
	postalcode: z.string().regex(/^\d{5}$/),
	contactType: z.enum(["call", "whatsapp", "mail"]),
	phonenumber: z.string().trim().min(1).max(40).optional(),
	email: z
		.string()
		.trim()
		.max(254)
		.regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email"),
	birthdate: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.refine(isRealDate, "Invalid date")
		.optional(),
	marketingConsent: z.boolean(),
});

export type ContactRequest = z.infer<typeof ContactRequestSchema>;
