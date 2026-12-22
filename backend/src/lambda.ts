import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { handle } from "@hono/aws-lambda";
import app from "./app.js";
import { SPA_INDEX_HTML } from "./generated/spaIndexTemplate.js";
import { VERIFIED_VIEWER_IP } from "./rateLimit.js";

/**
 * AWS Lambda entry point (Function URL behind CloudFront, see sst.config.ts).
 * The Vercel deployment keeps using api/_handler.ts.
 *
 * Origin check: CloudFront adds x-azuki-origin with ORIGIN_SECRET to every
 * request. The Function URL itself is public, so requests without the secret
 * are rejected; otherwise callers could bypass CloudFront and spoof
 * x-azuki-viewer-ip, which rate limiting keys on.
 *
 * /results/*: CloudFront routes by path prefix only, so every /results/*
 * request lands here. Vercel sends only /results/<id> to the backend
 * (server-rendered share preview); all other /results/* paths are
 * client-side routes of the SPA (e.g. /results/apprenticeships), so they get
 * the SPA shell.
 */
const OCCUPATION_PREVIEW_PATH = /^\/results\/\d+$/;

export function isOccupationPreviewPath(path: string): boolean {
	return OCCUPATION_PREVIEW_PATH.test(path);
}

function isSameSecret(provided: string | undefined, expected: string): boolean {
	if (provided === undefined) {
		return false;
	}
	const digest = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(digest(provided), digest(expected));
}

export function createLambdaApp(originSecret: string | undefined): Hono {
	const lambdaApp = new Hono();
	if (originSecret) {
		lambdaApp.use("*", async (c, next) => {
			if (!isSameSecret(c.req.header("x-azuki-origin"), originSecret)) {
				return c.text("Forbidden", 403);
			}
			return next();
		});
	}
	// Past the origin check, x-azuki-viewer-ip is known to come from
	// CloudFront. It goes to the app as a binding, which no client can set.
	const forward = (c: Context): Response | Promise<Response> => {
		const viewerIp = originSecret
			? c.req.header("x-azuki-viewer-ip")?.trim()
			: undefined;
		return app.fetch(
			c.req.raw,
			viewerIp ? { ...c.env, [VERIFIED_VIEWER_IP]: viewerIp } : c.env,
		);
	};
	lambdaApp.get("/results/*", (c) =>
		isOccupationPreviewPath(c.req.path) ? forward(c) : c.html(SPA_INDEX_HTML),
	);
	lambdaApp.all("*", forward);
	return lambdaApp;
}

// Ohne Secret entfiele die Prüfung still, und Rate-Limits und Passwort-Sperre
// ließen sich an der Function URL mit gefälschten Headern umgehen.
if (process.env.NODE_ENV === "production" && !process.env.ORIGIN_SECRET) {
	throw new Error(
		"ORIGIN_SECRET must be set in production. Refusing to start without the CloudFront origin check.",
	);
}

export const handler = handle(createLambdaApp(process.env.ORIGIN_SECRET));
