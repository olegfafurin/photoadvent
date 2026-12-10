import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { computeLeaderboard, partitionAdventDays } = require("../.test-dist/lib/advent.js");
const {
  buildFallbackAvatarSvg,
  computeAvatarEtag,
  extractInstagramAvatarUrlFromHtml,
  isValidInstagramUsername,
  normalizeUsername,
  resolveAvatarWithCache,
} = require("../.test-dist/lib/instagram-avatar.js");
const {
  buildAvatarResponseHeaders,
  isIfNoneMatchHit,
} = require("../.test-dist/lib/avatar-http.js");
const {
  createAvatarClientCache,
  isFallbackAvatarResponse,
} = require("../.test-dist/lib/avatar-client-cache.js");

test("computeLeaderboard groups ties into Gold, Silver, Bronze rows and deduplicates per day", () => {
  const sample = {
    title: "Test Quiz",
    subtitle: "Sub",
    seasonLabel: "Advent",
    totalDays: 24,
    days: [
      {
        day: 1,
        date: "2026-12-01",
        photo: "/photos/day-01.jpg",
        country: "Portugal",
        winners: ["@Anna", "anna", "marco", "elena", "zoe"],
      },
      {
        day: 2,
        date: "2026-12-02",
        photo: "/photos/day-02.svg",
        country: "Japan",
        winners: ["anna", "marco", "elena"],
      },
      {
        day: 3,
        date: "2026-12-03",
        photo: "/photos/day-03.svg",
        country: "Norway",
        winners: ["anna", "marco"],
      },
      {
        day: 4,
        date: "2026-12-04",
        photo: "/photos/day-04.svg",
        country: null,
        winners: ["zoe"], // Open day solvers also count while puzzle is active
      },
    ],
  };

  const board = computeLeaderboard(sample);

  assert.equal(board.totalPlayers, 4);
  assert.equal(board.medals[0].medal, "gold");
  assert.equal(board.medals[0].score, 3);
  assert.deepEqual(
    board.medals[0].players.map((p) => p.handle),
    ["anna", "marco"]
  );

  assert.equal(board.medals[1].medal, "silver");
  assert.equal(board.medals[1].score, 2);
  assert.deepEqual(
    board.medals[1].players.map((p) => p.handle),
    ["elena", "zoe"]
  );

  assert.equal(board.medals[2].medal, "bronze");
  assert.equal(board.medals[2].score, null);
  assert.deepEqual(board.medals[2].players, []);
  assert.equal(board.otherTiers.length, 0);
});

test("partitionAdventDays separates open current day and reverse-chronological history", () => {
  const { currentDay, completedDays } = partitionAdventDays([
    { day: 1, date: "2026-12-01", photo: "/1.svg", country: "Portugal", winners: [] },
    { day: 3, date: "2026-12-03", photo: "/3.svg", country: null, winners: [] },
    { day: 2, date: "2026-12-02", photo: "/2.svg", country: "Japan", winners: [] },
  ]);

  assert.equal(currentDay?.day, 3);
  assert.deepEqual(
    completedDays.map((d) => d.day),
    [2, 1]
  );
});

test("username validation and normalization reject path traversal", () => {
  assert.equal(normalizeUsername("  @Wanderlust.Anna "), "wanderlust.anna");
  assert.equal(isValidInstagramUsername("wanderlust.anna"), true);
  assert.equal(isValidInstagramUsername("user_123"), true);
  assert.equal(isValidInstagramUsername("../secret"), false);
  assert.equal(isValidInstagramUsername("bad..dots"), false);
  assert.equal(isValidInstagramUsername(""), false);
});

test("extractInstagramAvatarUrlFromHtml extracts allowed Instagram CDN og:image and rejects untrusted hosts", () => {
  const validHtml = `
    <html><head>
      <meta property="og:image" content="https://scontent-iad3-1.cdninstagram.com/v/t51.2885-19/123.jpg?oh=abc&amp;oe=def" />
    </head></html>
  `;
  assert.equal(
    extractInstagramAvatarUrlFromHtml(validHtml),
    "https://scontent-iad3-1.cdninstagram.com/v/t51.2885-19/123.jpg?oh=abc&oe=def"
  );

  const untrustedHtml = `
    <meta property="og:image" content="https://evil.example.com/avatar.jpg" />
  `;
  assert.equal(extractInstagramAvatarUrlFromHtml(untrustedHtml), null);
});

test("buildFallbackAvatarSvg renders deterministic valid SVG with initials", () => {
  const svg = buildFallbackAvatarSvg("@wanderlust.anna");
  assert.match(svg, /^<svg /);
  assert.match(svg, />WA</);
});

test("buildAvatarResponseHeaders sets long CDN/browser cache + consistent content ETag for real photos and strict no-store for fallback", () => {
  const bytes = Buffer.from("fake-jpeg-bytes");
  const blobHeaders = buildAvatarResponseHeaders({
    buffer: bytes,
    contentType: "image/jpeg",
    source: "blob",
    etag: computeAvatarEtag(bytes, "image/jpeg"),
  });
  const memHeaders = buildAvatarResponseHeaders({
    buffer: bytes,
    contentType: "image/jpeg",
    source: "memory",
  });

  assert.equal(blobHeaders.ETag, memHeaders.ETag);
  assert.match(blobHeaders["Cache-Control"], /public/);
  assert.match(blobHeaders["Cache-Control"], /max-age=604800/);
  assert.match(blobHeaders["Cache-Control"], /s-maxage=2592000/);
  assert.match(blobHeaders["CDN-Cache-Control"], /max-age=2592000/);
  assert.match(blobHeaders["Vercel-CDN-Cache-Control"], /max-age=2592000/);
  assert.equal(blobHeaders["X-Avatar-Source"], "blob");

  assert.equal(isIfNoneMatchHit(blobHeaders.ETag, blobHeaders.ETag), true);
  assert.equal(isIfNoneMatchHit(`W/${blobHeaders.ETag}`, blobHeaders.ETag), true);
  assert.equal(isIfNoneMatchHit(`"other", ${blobHeaders.ETag}`, blobHeaders.ETag), true);
  assert.equal(isIfNoneMatchHit("*", blobHeaders.ETag), true);
  assert.equal(isIfNoneMatchHit('"different"', blobHeaders.ETag), false);

  const fallbackHeaders = buildAvatarResponseHeaders({
    buffer: Buffer.from("<svg />"),
    contentType: "image/svg+xml",
    source: "fallback",
  });
  assert.equal(fallbackHeaders["Cache-Control"], "no-store, no-cache, must-revalidate, max-age=0");
  assert.equal(fallbackHeaders["CDN-Cache-Control"], "no-store");
  assert.equal(fallbackHeaders["Vercel-CDN-Cache-Control"], "no-store");
  assert.equal(fallbackHeaders["X-Avatar-Source"], "fallback");
  assert.equal(fallbackHeaders.ETag, undefined);
});

test("resolveAvatarWithCache uses Blob cache, never persists fallbacks, and preserves stale photos on fetch failure", async () => {
  const blobObjects = new Map();
  let diskWrites = 0;
  let liveCalls = 0;

  const makeDeps = (overrides = {}) => ({
    readStatic: async () => null,
    readDisk: async () => null,
    writeDisk: async () => {
      diskWrites += 1;
    },
    memCache: new Map(),
    blobStore: {
      isConfigured: () => true,
      read: async (pathname) => blobObjects.get(pathname) ?? null,
      write: async (pathname, buffer, contentType) => {
        blobObjects.set(pathname, {
          buffer,
          contentType,
          uploadedAtMs: Date.now(),
        });
      },
    },
    fetchLive: async () => {
      liveCalls += 1;
      return null;
    },
    ...overrides,
  });

  // 1. Live failure returns fallback and writes nothing to Blob/disk/memory.
  const mem1 = new Map();
  const res1 = await resolveAvatarWithCache("alice", makeDeps({ memCache: mem1 }));
  assert.equal(res1.source, "fallback");
  assert.equal(blobObjects.size, 0);
  assert.equal(diskWrites, 0);
  assert.equal(mem1.size, 0);

  // 2. Live success persists to Blob, disk, and memory.
  const imgBuf = Buffer.from("real-image-data");
  const mem2 = new Map();
  const res2 = await resolveAvatarWithCache(
    "alice",
    makeDeps({
      memCache: mem2,
      fetchLive: async () => ({ buffer: imgBuf, contentType: "image/jpeg" }),
    })
  );
  assert.equal(res2.source, "fetched");
  assert.equal(blobObjects.has("avatars/alice"), true);
  assert.equal(diskWrites, 1);
  assert.equal(mem2.has("alice"), true);

  // 3. Cold instance (empty mem/disk) hits Blob without calling live fetch.
  liveCalls = 0;
  const mem3 = new Map();
  const res3 = await resolveAvatarWithCache("alice", makeDeps({ memCache: mem3 }));
  assert.equal(res3.source, "blob");
  assert.equal(liveCalls, 0);
  assert.deepEqual(res3.buffer, imgBuf);

  // 4. Expired Blob entry still preserves real photo if live fetch fails.
  blobObjects.set("avatars/alice", {
    buffer: imgBuf,
    contentType: "image/jpeg",
    uploadedAtMs: Date.now() - 30 * 24 * 60 * 60 * 1000,
  });
  const mem4 = new Map();
  const res4 = await resolveAvatarWithCache("alice", makeDeps({ memCache: mem4 }));
  assert.equal(res4.source, "blob");
  assert.equal(liveCalls, 1);
  assert.deepEqual(res4.buffer, imgBuf);
});

test("createAvatarClientCache retries fallback SVGs up to limit, deduplicates callers, and caches real photos", async () => {
  const requests = [];
  let attempt = 0;

  const clientCache = createAvatarClientCache({
    retryDelaysMs: [10, 20, 30],
    jitterFn: () => 0,
    sleepFn: async () => {},
    createObjectUrl: (blob) => `blob:mock-${blob.size}`,
    revokeObjectUrl: () => {},
    fetchFn: async (input, init) => {
      requests.push({ url: String(input), cache: init?.cache });
      attempt += 1;
      if (attempt < 3) {
        return new Response("<svg>AL</svg>", {
          status: 200,
          headers: {
            "Content-Type": "image/svg+xml",
            "X-Avatar-Source": "fallback",
          },
        });
      }
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: {
          "Content-Type": "image/jpeg",
          "X-Avatar-Source": "blob",
        },
      });
    },
  });

  assert.equal(
    isFallbackAvatarResponse(
      new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } })
    ),
    true
  );
  assert.equal(
    isFallbackAvatarResponse(
      new Response("img", {
        headers: { "Content-Type": "image/jpeg", "X-Avatar-Source": "blob" },
      })
    ),
    false
  );

  const statesA = [];
  const statesB = [];
  let resolvedResolve;
  const resolvedPromise = new Promise((resolve) => {
    resolvedResolve = resolve;
  });

  const unsubA = clientCache.subscribe("alice", (s) => {
    statesA.push(s);
    if (s.status === "ready") resolvedResolve();
  });
  const unsubB = clientCache.subscribe("alice", (s) => {
    statesB.push(s);
  });

  await resolvedPromise;
  unsubA();
  unsubB();

  assert.equal(requests.length, 3);
  assert.equal(requests[0].url, "/api/avatar/alice");
  assert.equal(requests[0].cache, "default");
  assert.equal(requests[1].url, "/api/avatar/alice");
  assert.equal(requests[1].cache, "reload");
  assert.equal(requests[2].cache, "reload");
  assert.equal(clientCache.getCachedUrl("alice"), "blob:mock-4");
  assert.equal(statesA.at(-1)?.status, "ready");
  assert.equal(statesB.at(-1)?.status, "ready");

  // Subsequent mount reads from session cache without extra fetch.
  const statesC = [];
  const unsubC = clientCache.subscribe("alice", (s) => statesC.push(s));
  unsubC();
  assert.equal(requests.length, 3);
  assert.equal(statesC[0]?.objectUrl, "blob:mock-4");
});

test("createAvatarClientCache stops retrying after 5 attempts on fallback/429 and stays stopped across remounts", async () => {
  let calls = 0;
  const delays = [];

  const clientCache = createAvatarClientCache({
    jitterFn: () => 0,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    fetchFn: async () => {
      calls += 1;
      if (calls % 2 === 1) {
        return new Response("Too Many Requests", { status: 429 });
      }
      return new Response("<svg>BO</svg>", {
        status: 200,
        headers: {
          "Content-Type": "image/svg+xml",
          "X-Avatar-Source": "fallback",
        },
      });
    },
  });

  const states = [];
  const unsub1 = clientCache.subscribe("bob", (s) => states.push(s));

  // Wait for async retry loop to finish.
  await new Promise((resolve) => setTimeout(resolve, 25));
  unsub1();

  assert.equal(calls, 5);
  assert.deepEqual(delays, [2000, 5000, 12000, 25000]);
  assert.equal(clientCache.getCachedUrl("bob"), null);
  assert.equal(states.at(-1)?.status, "fallback");

  // Remounting after exhaustion must not trigger a 6th request.
  const remountStates = [];
  const unsub2 = clientCache.subscribe("bob", (s) => remountStates.push(s));
  await new Promise((resolve) => setTimeout(resolve, 15));
  unsub2();

  assert.equal(calls, 5);
  assert.equal(remountStates.at(-1)?.status, "fallback");
});
