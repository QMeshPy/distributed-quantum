import { afterEach, expect, mock, test } from "bun:test";

let user = null;
let assertion = null;
mock.module("server-only", () => ({}));
mock.module("../src/features/auth/server/session", () => ({ getSession: async () => ({ user }) }));
mock.module("../src/features/auth/server/backend-assertion", () => ({ backendAssertion: () => assertion }));
const { financeBackendFetch } = await import("../src/shared/server/finance-backend-fetch");
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; user = null; assertion = null; });

test("unauthenticated requests never contact the backend", async () => {
  globalThis.fetch = mock(() => { throw new Error("must not fetch"); });
  expect((await financeBackendFetch("https://backend.invalid")).status).toBe(401);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

test("callers can name the workflow in the sign-in message", async () => {
  const response = await financeBackendFetch("https://backend.invalid", {}, "Sign in to run pharma analysis.");
  expect(response.status).toBe(401);
  expect((await response.json()).detail).toBe("Sign in to run pharma analysis.");
});

test("missing signing configuration fails closed", async () => {
  user = { id: "owner", email: "owner@example.test" };
  expect((await financeBackendFetch("https://backend.invalid")).status).toBe(503);
});

test("requests use the signed session identity and disable caching", async () => {
  user = { id: "owner", email: "owner@example.test" };
  assertion = "Bearer signed-owner";
  globalThis.fetch = mock(async (_url, init) => {
    expect(init.headers.get("Authorization")).toBe(assertion);
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("error");
    return new Response("{}", { status: 200 });
  });
  expect((await financeBackendFetch("https://backend.invalid", { headers: { Authorization: "Bearer spoofed" } })).status).toBe(200);
});

for (const workflow of ["finance", "options", "risk"]) {
  test(`${workflow} requests a backend attachment and forwards its bytes`, async () => {
    user = { id: "owner", email: "owner@example.test" };
    assertion = "Bearer signed-owner";
    const attachment = '{"bundle":{"summary":{"inputs":{"value":1.0}}}}';
    globalThis.fetch = mock(async (url) => {
      const requestedUrl = new URL(url);
      expect(requestedUrl.pathname).toBe(`/api/v1/${workflow}/job`);
      expect(requestedUrl.searchParams.get("download")).toBe("provenance");
      return new Response(attachment, {
        headers: { "Content-Disposition": 'attachment; filename="price-provenance.json"' },
      });
    });
    const { GET } = await import(`../src/app/api/${workflow}/[jobId]/route`);
    const response = await GET(
      { nextUrl: new URL(`https://app.test/api/${workflow}/job?download=provenance`) },
      { params: Promise.resolve({ jobId: "job" }) },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(attachment);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
}

test("Arbitrum replay requires a signed session and preserves upstream errors", async () => {
  const { POST } = await import("../src/app/api/finance/arbitrum/route");
  const payload = { first_block: 530170049, training_end_block: 530190048, last_block: 530198048 };
  const request = () => new Request("https://app.test/api/finance/arbitrum", {
    method: "POST",
    headers: { Authorization: "Bearer spoofed", "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  globalThis.fetch = mock(async (url, init) => {
    expect(new URL(url).pathname).toBe("/api/v1/amm/arbitrum/analyze");
    expect(init.method).toBe("POST");
    expect(init.headers.get("Authorization")).toBe("Bearer signed-owner");
    expect(init.headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual(payload);
    return Response.json({ detail: "Arbitrum analysis timed out." }, { status: 504 });
  });

  const plainTextRequest = new Request("https://app.test/api/finance/arbitrum", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  expect((await POST(plainTextRequest)).status).toBe(415);
  expect((await POST(request())).status).toBe(401);
  expect(globalThis.fetch).not.toHaveBeenCalled();

  user = { id: "owner", email: "owner@example.test" };
  assertion = "Bearer signed-owner";
  const response = await POST(request());
  expect(response.status).toBe(504);
  expect(await response.json()).toEqual({ detail: "Arbitrum analysis timed out." });
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
});

test("Arbitrum replay validates contiguous windows and the gas budget", async () => {
  const { arbitrumReplaySchema, arbitrumReplayDefaults } =
    await import("../src/features/finance/schemas/arbitrum-replay.schema");
  expect(arbitrumReplaySchema.safeParse(arbitrumReplayDefaults).success).toBe(true);
  for (const overrides of [
    { first_block: arbitrumReplayDefaults.first_block - 1 },
    { last_block: arbitrumReplayDefaults.training_end_block },
    { gas_usdc: arbitrumReplayDefaults.capital_usdc + 1 },
    { first_block: NaN },
  ]) {
    expect(arbitrumReplaySchema.safeParse({ ...arbitrumReplayDefaults, ...overrides }).success).toBe(false);
  }
});

test("Arbitrum replay reports a missing backend route as service unavailable", async () => {
  const { POST } = await import("../src/app/api/finance/arbitrum/route");
  user = { id: "owner", email: "owner@example.test" };
  assertion = "Bearer signed-owner";
  globalThis.fetch = mock(async () => Response.json({ detail: "Not Found" }, { status: 404 }));

  const response = await POST(new Request("https://app.test/api/finance/arbitrum", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ first_block: 1, training_end_block: 2, last_block: 3 }),
  }));

  expect(response.status).toBe(503);
  expect((await response.json()).detail).toContain("is unavailable in this environment");
});
