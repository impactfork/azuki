/// <reference path="./.sst/platform/config.d.ts" />

/**
 * AWS deployment of AzuKi (operated by impactfork for JOBLINGE).
 * Everything runs in eu-central-1; LLM calls go to Amazon Bedrock via the EU
 * cross-region inference profile, so data stays in EU regions.
 *
 * Deploy:  npm run aws:deploy   (builds frontend + SPA template, then sst deploy)
 * Secrets: npx sst secret set AppPassword <value> --stage production
 *          npx sst secret set OriginSecret <random value> --stage production
 *          npx sst secret set HubspotFormsSubmitUrl <url> --stage production
 *          npx sst secret set AlertEmail <address> --stage production
 *
 * The Vercel files of the original project (vercel.json, api/_handler.ts) are
 * left untouched; this fork does not deploy there.
 */
export default $config({
	app(input) {
		return {
			name: "azuki",
			removal: input?.stage === "production" ? "retain" : "remove",
			protect: ["production"].includes(input?.stage),
			home: "aws",
			providers: {
				aws: {
					region: "eu-central-1",
					defaultTags: { tags: { Project: "azuki" } },
				},
			},
		};
	},
	async run() {
		// Guards /api/stats (and the internal routes where they are enabled);
		// production refuses to start without it.
		const appPassword = new sst.Secret("AppPassword");
		// Contact form → JOBLINGE HubSpot. Empty: everything else works, the
		// contact form returns an error.
		const hubspotFormsSubmitUrl = new sst.Secret("HubspotFormsSubmitUrl", "");
		// Shared secret CloudFront adds to every request (router edge injection
		// below). The Lambda rejects requests without it, so its public Function
		// URL can't be called directly and x-azuki-viewer-ip (used for rate
		// limiting) can't be spoofed.
		const originSecret = new sst.Secret("OriginSecret");
		// Recipient of alarm and budget mails. A secret because this repo is
		// public.
		const alertEmail = new sst.Secret("AlertEmail");

		// Daily token budget (backend/src/ai/dailyBudget.ts), one item per UTC day
		const llmBudget = new sst.aws.Dynamo("LlmBudget", {
			fields: { day: "string" },
			primaryIndex: { hashKey: "day" },
			ttl: "expiresAt",
		});

		// Rate limit counters shared by all Lambda instances
		// (backend/src/rateLimit.ts), one item per route, client and window
		const rateLimit = new sst.aws.Dynamo("RateLimit", {
			fields: { id: "string" },
			primaryIndex: { hashKey: "id" },
			ttl: "expiresAt",
		});

		// Model choice from the 2026-11-22 bake-off on the repo's eval personas:
		// Sonnet 5.5 with low effort had the fewest no-go hits at ~9 ct/ranking.
		const bedrockModel = "eu.anthropic.claude-sonnet-5-5";
		// Anonyme Nutzungszahlen (backend/src/usageEvents.ts): ein Zähler je Tag
		// und Ereignis, ohne Ablaufdatum
		const usageEvents = new sst.aws.Dynamo("UsageEvents", {
			fields: { day: "string", name: "string" },
			primaryIndex: { hashKey: "day", rangeKey: "name" },
		});

		const bedrockFoundationModel = "anthropic.claude-sonnet-5-5";
		const { accountId } = await aws.getCallerIdentity({});

		const api = new sst.aws.Function("Api", {
			handler: "backend/src/lambda.handler",
			runtime: "nodejs22.x",
			architecture: "arm64",
			memory: "1024 MB",
			// Ranking takes ~10–20 s; matches Vercel's maxDuration
			timeout: "60 seconds",
			url: true,
			link: [llmBudget, rateLimit, usageEvents],
			environment: {
				NODE_ENV: "production",
				LLM_PROVIDER: "bedrock",
				BEDROCK_MODEL_ID: bedrockModel,
				BEDROCK_EFFORT: "low",
				LLM_BUDGET_TABLE: llmBudget.name,
				RATE_LIMIT_TABLE: rateLimit.name,
				USAGE_EVENTS_TABLE: usageEvents.name,
				// ~270 rankings or ~25–30 USD per day, like the former OpenRouter cap
				LLM_DAILY_TOKEN_LIMIT: "10000000",
				// Eval und Personas abgeschaltet (hängen an CityLABs Supabase)
				INTERNAL_TOOLS: "off",
				APP_PASSWORD: appPassword.value,
				HUBSPOT_FORMS_SUBMIT_URL: hubspotFormsSubmitUrl.value,
				ORIGIN_SECRET: originSecret.value,
			},
			permissions: [
				{
					// EU inference profile plus the EU regions it routes to; no
					// global profile, no other models
					actions: ["bedrock:InvokeModel"],
					resources: [
						`arn:aws:bedrock:eu-central-1:${accountId}:inference-profile/${bedrockModel}`,
						`arn:aws:bedrock:eu-*::foundation-model/${bedrockFoundationModel}`,
					],
				},
			],
		});

		// Role for the quarterly BERUFENET refresh in GitHub Actions
		// (.github/workflows/refresh-berufe.yml), via GitHub OIDC — no stored
		// keys. Only this repo's main branch, only the EU Sonnet profile.
		const githubOidcProvider = `arn:aws:iam::${accountId}:oidc-provider/token.actions.githubusercontent.com`;
		const dataRefreshRole = new aws.iam.Role("DataRefreshRole", {
			description: "AzuKi BERUFENET refresh (GitHub Actions) - Bedrock only",
			maxSessionDuration: 3600,
			assumeRolePolicy: JSON.stringify({
				Version: "2012-10-17",
				Statement: [
					{
						Effect: "Allow",
						Principal: { Federated: githubOidcProvider },
						Action: "sts:AssumeRoleWithWebIdentity",
						Condition: {
							StringEquals: {
								"token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
								// The org issues immutable subjects (owner and repo with
								// their numeric ids), so a renamed or re-created repo of
								// the same name can't assume the role.
								"token.actions.githubusercontent.com:sub":
									"repo:impactfork@130452523/azuki@1467283055:ref:refs/heads/main",
							},
						},
					},
				],
			}),
		});
		new aws.iam.RolePolicy("DataRefreshBedrock", {
			role: dataRefreshRole.id,
			policy: JSON.stringify({
				Version: "2012-10-17",
				Statement: [
					{
						Effect: "Allow",
						Action: "bedrock:InvokeModel",
						Resource: [
							`arn:aws:bedrock:eu-central-1:${accountId}:inference-profile/${bedrockModel}`,
							`arn:aws:bedrock:eu-*::foundation-model/${bedrockFoundationModel}`,
						],
					},
				],
			}),
		});

		// Custom domain. www.azuki-app.de is the canonical name, azuki-app.de
		// redirects to it (same as the former Vercel deployment). The hosted
		// zone lives in this account.
		//
		// `dns: false`: SST only attaches the names and the certificate to
		// CloudFront and leaves the zone's A/CNAME records alone, so deploying
		// this does not move any traffic. The switch is done by pointing the two
		// records at the distributions (see README, "Custom domain").
		const domainName = "www.azuki-app.de";
		const redirectDomain = "azuki-app.de";
		const zone = await aws.route53.getZone({ name: redirectDomain });
		// CloudFront only accepts certificates from us-east-1
		const usEast1 = new aws.Provider("UsEast1", { region: "us-east-1" });
		const domainCert = new aws.acm.Certificate(
			"DomainCert",
			{
				domainName,
				subjectAlternativeNames: [redirectDomain],
				validationMethod: "DNS",
			},
			{ provider: usEast1 },
		);
		const domainCertRecords = [domainName, redirectDomain].map(
			(name, index) => {
				const option = domainCert.domainValidationOptions.apply((options) => {
					const match = options.find((o) => o.domainName === name);
					if (!match) throw new Error(`No certificate validation for ${name}`);
					return match;
				});
				return new aws.route53.Record(`DomainCertValidation${index}`, {
					zoneId: zone.zoneId,
					name: option.resourceRecordName,
					type: option.resourceRecordType,
					records: [option.resourceRecordValue],
					ttl: 300,
					allowOverwrite: true,
				});
			},
		);
		const domainCertValidation = new aws.acm.CertificateValidation(
			"DomainCertValidation",
			{
				certificateArn: domainCert.arn,
				validationRecordFqdns: domainCertRecords.map((record) => record.fqdn),
			},
			{ provider: usEast1 },
		);

		// One CloudFront distribution: /api and /results to the Lambda, the rest
		// to the static frontend (unknown paths fall back to index.html).
		const router = new sst.aws.Router("Router", {
			domain: {
				name: domainName,
				redirects: [redirectDomain],
				dns: false,
				cert: domainCertValidation.certificateArn,
			},
			edge: {
				viewerRequest: {
					// Both overwrite any client-sent value. x-azuki-viewer-ip is
					// what rate limiting keys on (backend/src/rateLimit.ts).
					injection: $interpolate`event.request.headers["x-azuki-origin"] = { value: ${originSecret.value.apply((value) => JSON.stringify(value))} }; event.request.headers["x-azuki-viewer-ip"] = { value: event.viewer.ip };`,
				},
				viewerResponse: {
					// Security headers for every response. A full Content-Security-
					// Policy is not set here; the image proxy sets its own.
					injection: `var h = event.response.headers; h["strict-transport-security"] = { value: "max-age=31536000; includeSubDomains" }; h["x-content-type-options"] = { value: "nosniff" }; h["referrer-policy"] = { value: "strict-origin-when-cross-origin" }; h["x-frame-options"] = { value: "SAMEORIGIN" }; h["permissions-policy"] = { value: "camera=(), microphone=(), payment=()" };`,
				},
			},
		});
		router.route("/api", api.url, { readTimeout: "60 seconds" });
		router.route("/results", api.url, { readTimeout: "60 seconds" });

		new sst.aws.StaticSite("Web", {
			path: "frontend/dist",
			router: { instance: router },
		});

		// --- Alarms ---------------------------------------------------------
		// Availability from outside is checked by an external uptime monitor on
		// /api/health; the alarms here cover what that check can't see.
		const alertTopic = new aws.sns.Topic("Alerts", {
			displayName: "AzuKi Alerts",
		});
		new aws.sns.TopicSubscription("AlertEmail", {
			topic: alertTopic.arn,
			protocol: "email",
			endpoint: alertEmail.value,
		});

		// Crashes and timeouts of the backend
		new aws.cloudwatch.MetricAlarm("ApiErrorAlarm", {
			alarmDescription:
				"AzuKi: Backend-Lambda meldet Fehler oder Zeitüberschreitungen",
			namespace: "AWS/Lambda",
			metricName: "Errors",
			dimensions: { FunctionName: api.name },
			statistic: "Sum",
			period: 300,
			evaluationPeriods: 2,
			threshold: 5,
			comparisonOperator: "GreaterThanThreshold",
			treatMissingData: "notBreaching",
			alarmActions: [alertTopic.arn],
			okActions: [alertTopic.arn],
		});
		new aws.cloudwatch.MetricAlarm("ApiThrottleAlarm", {
			alarmDescription: "AzuKi: Backend-Lambda wird gedrosselt",
			namespace: "AWS/Lambda",
			metricName: "Throttles",
			dimensions: { FunctionName: api.name },
			statistic: "Sum",
			period: 300,
			evaluationPeriods: 1,
			threshold: 0,
			comparisonOperator: "GreaterThanThreshold",
			treatMissingData: "notBreaching",
			alarmActions: [alertTopic.arn],
		});

		// Failures the backend handles itself and only logs: the user gets a
		// fallback or an error message, the Lambda does not fail.
		const apiLogGroup = api.nodes.logGroup.apply((group) => {
			if (!group) throw new Error("Api function has no log group");
			return group.name;
		});
		const logAlarms = [
			{
				// A contact request that did not reach HubSpot is a lost lead
				id: "ContactFailed",
				pattern: '"HubSpot contact submission failed"',
				threshold: 0,
				description: "AzuKi: Kontaktanfrage kam nicht bei HubSpot an",
			},
			{
				// LLM_DAILY_TOKEN_LIMIT reached: rankings fall back to the
				// rule-based order until the next day (UTC)
				id: "LlmBudgetExhausted",
				pattern: '"Daily LLM token budget exhausted"',
				threshold: 0,
				description: "AzuKi: KI-Tagesbudget aufgebraucht",
			},
			{
				// Bedrock unreachable or answering with errors
				id: "MatchFallback",
				pattern: '"Match error, falling back to pre-filter"',
				threshold: 4,
				description: "AzuKi: KI-Ranking schlägt wiederholt fehl",
			},
		];
		for (const alarm of logAlarms) {
			const filter = new aws.cloudwatch.LogMetricFilter(`${alarm.id}Filter`, {
				logGroupName: apiLogGroup,
				pattern: alarm.pattern,
				metricTransformation: {
					name: `Azuki${alarm.id}`,
					namespace: "Azuki",
					value: "1",
				},
			});
			new aws.cloudwatch.MetricAlarm(
				`${alarm.id}Alarm`,
				{
					alarmDescription: alarm.description,
					namespace: "Azuki",
					metricName: `Azuki${alarm.id}`,
					statistic: "Sum",
					period: 900,
					evaluationPeriods: 1,
					threshold: alarm.threshold,
					comparisonOperator: "GreaterThanThreshold",
					treatMissingData: "notBreaching",
					alarmActions: [alertTopic.arn],
				},
				{ dependsOn: [filter] },
			);
		}

		// Cost: Bedrock is the only part that grows with usage. Filtered by
		// service, not by the Project tag: the tag is not activated for cost
		// allocation in the payer account, so a tag filter would see no spend.
		// The model is also used by other apps in this account.
		new aws.budgets.Budget("BedrockMonthlyBudget", {
			budgetType: "COST",
			limitAmount: "100",
			limitUnit: "USD",
			timeUnit: "MONTHLY",
			costFilters: [
				{
					name: "Service",
					values: ["Claude Sonnet 5.5 (Amazon Bedrock Edition)"],
				},
			],
			notifications: [
				{
					comparisonOperator: "GREATER_THAN",
					threshold: 50,
					thresholdType: "PERCENTAGE",
					notificationType: "ACTUAL",
					subscriberEmailAddresses: [alertEmail.value],
				},
				{
					comparisonOperator: "GREATER_THAN",
					threshold: 100,
					thresholdType: "PERCENTAGE",
					notificationType: "FORECASTED",
					subscriberEmailAddresses: [alertEmail.value],
				},
			],
		});

		return {
			url: router.url,
			// Target of the www record once the domain is switched over
			distributionDomain: router.nodes.cdn.nodes.distribution.domainName,
			api: api.url,
			dataRefreshRoleArn: dataRefreshRole.arn,
		};
	},
});
