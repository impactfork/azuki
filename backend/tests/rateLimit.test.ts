import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";

const send = vi.fn();
vi.mock("@aws-sdk/client-dynamodb", () => ({
	DynamoDBClient: vi.fn(function () {
		return { send };
	}),
	UpdateItemCommand: vi.fn(function (input) {
		return { input };
	}),
}));

const {
	VERIFIED_VIEWER_IP,
	createRateLimiter,
	createSharedRateLimiter,
	getClientIp,
	rateLimitKey,
} = await import("../src/rateLimit.js");

describe("createRateLimiter", () => {
	it("allows calls up to the max within the window", () => {
		const isAllowed = createRateLimiter({ windowMs: 1000, max: 3 });
		expect(isAllowed("a")).toBe(true);
		expect(isAllowed("a")).toBe(true);
		expect(isAllowed("a")).toBe(true);
	});

	it("blocks the call once max is exceeded within the window", () => {
		const isAllowed = createRateLimiter({ windowMs: 1000, max: 3 });
		isAllowed("a");
		isAllowed("a");
		isAllowed("a");
		expect(isAllowed("a")).toBe(false);
	});

	it("tracks each key independently", () => {
		const isAllowed = createRateLimiter({ windowMs: 1000, max: 1 });
		expect(isAllowed("a")).toBe(true);
		expect(isAllowed("b")).toBe(true);
		expect(isAllowed("a")).toBe(false);
		expect(isAllowed("b")).toBe(false);
	});

	it("allows calls again once the window has elapsed", () => {
		let currentTime = 0;
		const isAllowed = createRateLimiter({
			windowMs: 1000,
			max: 1,
			now: () => currentTime,
		});
		expect(isAllowed("a")).toBe(true);
		expect(isAllowed("a")).toBe(false);
		currentTime = 1001;
		expect(isAllowed("a")).toBe(true);
	});

	it("drops keys whose hits have all expired", () => {
		let currentTime = 0;
		const store = new Map<string, number[]>();
		const isAllowed = createRateLimiter({
			windowMs: 1000,
			max: 1,
			now: () => currentTime,
			store,
		});
		isAllowed("a");
		isAllowed("b");
		currentTime = 1001;
		isAllowed("c");
		expect([...store.keys()]).toEqual(["c"]);
	});
});

describe("rateLimitKey", () => {
	it("keeps IPv4 addresses", () => {
		expect(rateLimitKey("203.0.113.7")).toBe("203.0.113.7");
		expect(rateLimitKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
	});

	it("cuts IPv6 addresses to their /64 prefix", () => {
		expect(rateLimitKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(
			"2001:db8:1:2::/64",
		);
		expect(rateLimitKey("2001:0DB8:0001:0002::1")).toBe("2001:db8:1:2::/64");
		expect(rateLimitKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
		expect(rateLimitKey("::1")).toBe("0:0:0:0::/64");
	});

	it("gives two addresses of one /64 the same key", () => {
		expect(rateLimitKey("2001:db8:1:2::1")).toBe(
			rateLimitKey("2001:db8:1:2:ffff:ffff:ffff:ffff"),
		);
		expect(rateLimitKey("2001:db8:1:2::1")).not.toBe(
			rateLimitKey("2001:db8:1:3::1"),
		);
	});

	it("returns anything else unchanged", () => {
		expect(rateLimitKey("unknown")).toBe("unknown");
		expect(rateLimitKey("1::2::3")).toBe("1::2::3");
		expect(rateLimitKey("2001:db8:zzzz::1")).toBe("2001:db8:zzzz::1");
		expect(rateLimitKey("1.2.3.4:5678")).toBe("1.2.3.4:5678");
	});
});

describe("getClientIp", () => {
	async function ipFor(
		headers: Record<string, string>,
		bindings?: Record<string, unknown>,
	): Promise<string> {
		const app = new Hono();
		app.get("/", (c) => c.text(getClientIp(c)));
		const res = await app.request("/", { headers }, bindings);
		return res.text();
	}

	it("prefers the verified viewer ip over a spoofable x-forwarded-for", async () => {
		expect(
			await ipFor(
				{ "x-forwarded-for": "1.2.3.4, 203.0.113.7" },
				{ [VERIFIED_VIEWER_IP]: "203.0.113.7" },
			),
		).toBe("203.0.113.7");
	});

	it("never trusts a viewer ip header", async () => {
		process.env.ORIGIN_SECRET = "s3cret";
		try {
			expect(
				await ipFor({
					"x-azuki-viewer-ip": "9.9.9.9",
					"x-forwarded-for": "198.51.100.2",
				}),
			).toBe("198.51.100.2");
		} finally {
			Reflect.deleteProperty(process.env, "ORIGIN_SECRET");
		}
	});

	it("falls back to the first x-forwarded-for entry", async () => {
		expect(await ipFor({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" })).toBe(
			"198.51.100.2",
		);
	});

	it("counts an IPv6 client under its /64", async () => {
		expect(
			await ipFor({}, { [VERIFIED_VIEWER_IP]: "2001:db8:1:2:a:b:c:d" }),
		).toBe("2001:db8:1:2::/64");
	});

	it("is unknown without any address", async () => {
		expect(await ipFor({})).toBe("unknown");
	});
});

describe("createSharedRateLimiter", () => {
	beforeEach(() => {
		send.mockReset();
	});

	afterEach(() => {
		Reflect.deleteProperty(process.env, "RATE_LIMIT_TABLE");
	});

	it("only counts in memory without a table", async () => {
		const isAllowed = createSharedRateLimiter({
			name: "t",
			windowMs: 1000,
			max: 1,
		});
		expect(await isAllowed("a")).toBe(true);
		expect(await isAllowed("a")).toBe(false);
		expect(send).not.toHaveBeenCalled();
	});

	it("blocks once the shared count exceeds the max", async () => {
		process.env.RATE_LIMIT_TABLE = "limits";
		const isAllowed = createSharedRateLimiter({
			name: "contact",
			windowMs: 1000,
			max: 5,
		});
		send.mockResolvedValueOnce({ Attributes: { hits: { N: "5" } } });
		expect(await isAllowed("203.0.113.7")).toBe(true);
		// Other instances have used up the quota in the meantime
		send.mockResolvedValueOnce({ Attributes: { hits: { N: "6" } } });
		expect(await isAllowed("203.0.113.7")).toBe(false);

		const { input } = send.mock.calls[0][0];
		expect(input.TableName).toBe("limits");
		expect(input.Key.id.S).toMatch(/^contact#203\.0\.113\.7#\d+$/);
	});

	it("fails open when DynamoDB is unavailable", async () => {
		process.env.RATE_LIMIT_TABLE = "limits";
		const isAllowed = createSharedRateLimiter({
			name: "t",
			windowMs: 1000,
			max: 5,
		});
		send.mockRejectedValueOnce(new Error("timeout"));
		expect(await isAllowed("a")).toBe(true);
	});
});
