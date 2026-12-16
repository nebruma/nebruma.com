import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

test("required static assets exist in dist/", () => {
  for (const f of [
    "index.html", "palette.css", "logo.svg", "favicon.svg", "apple-touch-icon.png", "og.png", "CNAME",
    "universe.webp", "universe-light.webp", "space-grotesk.woff2", "space-grotesk-LICENSE.txt",
  ]) {
    assert.ok(existsSync(join(dist, f)), `missing dist/${f}`);
  }
  assert.equal(readFileSync(join(dist, "CNAME"), "utf8").trim(), "nebruma.com");
});

test("the built site includes both skies, the local font and motion controls", () => {
  const html = readFileSync(join(dist, "index.html"), "utf8");
  for (const sky of ["universe.webp", "universe-light.webp"]) {
    assert.ok(html.includes(`url("${sky}")`));
    const bytes = readFileSync(join(dist, sky));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.deepEqual(bytes, readFileSync(join(root, "assets", sky)));
  }
  assert.ok(html.includes('url("space-grotesk.woff2")'));
  assert.equal(readFileSync(join(dist, "space-grotesk.woff2")).toString("ascii", 0, 4), "wOF2");
  assert.match(html, /<canvas id="stars" aria-hidden="true"/);
  assert.match(html, /<button id="motion"[^>]+aria-label="Pause animations"/);
  assert.ok(html.includes(readFileSync(join(root, "assets", "motion.js"), "utf8")));
});

test("index.html renders cleanly with every port, valid inline JS, and zero placeholders", () => {
  const html = readFileSync(join(dist, "index.html"), "utf8");
  assert.match(html, /<!doctype html>/i);
  assert.doesNotMatch(html, /\bundefined\b|\bNaN\b/);
  for (const repo of ["nvim", "vim", "vscode", "jetbrains", "zed", "ghostty", "iterm2", "highlightjs", "t3code", "wallpapers", "palette", "opencode", "obsidian", "chrome", "hyper", "monkeytype", "slack", "raycast", "notepad-plus-plus"]) {
    assert.ok(html.includes(`github.com/nebruma/${repo}`), `missing link for ${repo}`);
  }
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 2, "inline scripts present");
  for (const [, code] of scripts) {
    assert.doesNotThrow(() => new Function(code), "inline script parses cleanly");
  }
});

test("og.png is a valid 1200x630 PNG", () => {
  const buf = readFileSync(join(dist, "og.png"));
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(buf.readUInt32BE(16), 1200);
  assert.equal(buf.readUInt32BE(20), 630);
});

test("category filter listens only to the filter buttons, not the port cards", () => {
  const html = readFileSync(join(dist, "index.html"), "utf8");
  // Port cards also carry data-cat, so a bare [data-cat] selector makes a card click filter the grid.
  assert.ok(!html.includes('querySelectorAll("[data-cat]")'), "filter script selects every [data-cat] element");
  assert.ok(html.includes('querySelectorAll(".filter-pills [data-cat]")'), "filter script is not scoped to .filter-pills");
});
