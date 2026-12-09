import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { computeLeaderboard, getOrderedSolvers, partitionAdventDays } = require("../.test-dist/lib/advent.js");
const {
  buildFallbackAvatarSvg,
  extractInstagramAvatarUrlFromHtml,
  isValidInstagramUsername,
  normalizeUsername,
} = require("../.test-dist/lib/instagram-avatar.js");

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
  assert.deepEqual(
    board.medals[0].players.map((p) => p.firstSolveCount),
    [3, 0]
  );

  assert.equal(board.medals[1].medal, "silver");
  assert.equal(board.medals[1].score, 2);
  assert.deepEqual(
    board.medals[1].players.map((p) => p.handle),
    ["elena", "zoe"]
  );
  assert.deepEqual(
    board.medals[1].players.map((p) => p.firstSolveCount),
    [0, 1]
  );

  assert.equal(board.medals[2].medal, "bronze");
  assert.equal(board.medals[2].score, null);
  assert.deepEqual(board.medals[2].players, []);
  assert.equal(board.otherTiers.length, 0);
});

test("getOrderedSolvers normalizes, deduplicates, and marks only the first solver", () => {
  assert.deepEqual(getOrderedSolvers([" @Anna ", "anna", "Marco", ""]), [
    { handle: "anna", isFirstSolver: true },
    { handle: "marco", isFirstSolver: false },
  ]);
  assert.deepEqual(getOrderedSolvers([]), []);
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
