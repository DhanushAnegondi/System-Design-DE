// Cinematic demo GIF of the built public site, for the public README: five scenes, a drawn cursor, eased scrolling,
// a camera push-in, per-scene captions, crossfades and a loop-safe last frame.
// Run: node "docs/case-study/demo.mjs" [baseUrl=http://localhost:4331] [outFile=docs/case-study/figures/demo.gif]  (serve site/out first)
// Needs ffmpeg and ffprobe on PATH. Frames and clips go to a folder in the OS temp dir and are removed at the end unless DEMO_KEEP=1.
// Tuning knobs: DEMO_W (gif width, 960), DEMO_FPS (12), DEMO_COLORS (128), DEMO_DITHER (none: error diffusion costs size, flat UI needs none).
//
// How it is made: Playwright drives real mouse input (scrolling is scripted with an eased window.scrollTo), CDP Page.startScreencast hands over lossless-quality frames
// with timestamps (Playwright's own recordVideo is a soft, low-bitrate VP8), ffmpeg zooms, captions, crossfades and encodes.
// The camera is applied in ffmpeg because a CSS transform on the page root would break the sticky step bar and the fixed menu.
import { createRequire } from "node:module";
import { mkdirSync, rmSync, writeFileSync, existsSync, statSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const base = (process.argv[2] ?? "http://localhost:4331").replace(/\/$/, "");
const outFile = resolve(process.argv[3] ?? join(here, "figures/demo.gif"));
const work = join(tmpdir(), "system-design-demo");
const GIF_W = Number(process.env.DEMO_W ?? 960);
const DITHER = process.env.DEMO_DITHER ?? "none";
const COLORS = Number(process.env.DEMO_COLORS ?? 128);
const FPS = Number(process.env.DEMO_FPS ?? 12);
const FADE = 0.4; // crossfade between scenes, seconds
const W = 1280;
const H = 720;

// playwright lives in a site/node_modules: the dev repo's, or the export copy named by SHOTS_NODE_MODULES.
const require = createRequire(process.env.SHOTS_NODE_MODULES ? join(process.env.SHOTS_NODE_MODULES, "x.js") : join(here, "../../site/package.json"));
const { chromium } = require("playwright");

const QUESTION = "/questions/idempotent-hourly-orders-load/";
const CONCEPT = "/concepts/iceberg-one-commit/";

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
mkdirSync(dirname(outFile), { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2); // ease-in-out cubic

// ffmpeg and ffprobe, never through a shell: paths here hold spaces and parentheses.
function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${cmd} failed (${r.status}): ${(r.stderr ?? "").slice(-1500)}`);
  return r.stdout;
}
const ffmpeg = (...args) => run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args]);
const probe = (file, entry) => Number(run("ffprobe", ["-v", "error", "-show_entries", entry, "-of", "default=nw=1:nk=1", file]).trim());

// ---------- the drawn cursor, the click ring and the caption: overlays injected by this script, not site content ----------
async function installOverlay(page, at) {
  await page.evaluate(([x, y]) => {
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#6D28D9";
    const host = document.createElement("div");
    host.id = "__demo";
    host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden";
    host.innerHTML =
      `<div id="__ring" style="position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:2px solid ${accent};opacity:0"></div>` +
      `<svg id="__cur" width="26" height="26" viewBox="0 0 24 24" style="position:absolute;left:0;top:0"><path d="M3 2 L3 18.5 L7.6 14.6 L10.6 21.4 L13.4 20.2 L10.5 13.6 L16.6 13.2 Z" fill="#111114" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    document.documentElement.append(host);
    const cur = host.querySelector("#__cur");
    const ring = host.querySelector("#__ring");
    const place = (e) => {
      cur.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      ring.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    };
    addEventListener("mousemove", place, true);
    addEventListener("mousedown", (e) => {
      place(e);
      ring.animate([{ opacity: 0.9, scale: "0.3" }, { opacity: 0, scale: "1.15" }], { duration: 520, easing: "ease-out" });
    }, true);
    cur.style.transform = `translate(${x}px,${y}px)`;
    ring.style.transform = `translate(${x}px,${y}px)`;
  }, [at.x, at.y]);
  await page.mouse.move(at.x, at.y);
}

// Renders the caption as a transparent PNG in the site's own font, text colour, surface colour and radius.
async function renderCaption(page, text, file) {
  await page.evaluate((t) => {
    const cs = getComputedStyle(document.documentElement);
    const css = (v) => cs.getPropertyValue(v).trim();
    const style = document.createElement("style");
    style.id = "__cap_style";
    style.textContent = "html,body{background:transparent!important}body>*,#__demo{visibility:hidden!important}";
    document.head.append(style);
    const el = document.createElement("div");
    el.id = "__cap";
    el.textContent = t;
    el.style.cssText = `position:fixed;left:24px;top:24px;z-index:2147483647;padding:10px 16px;max-width:232px;
      font:500 17px/1.3 ${getComputedStyle(document.body).fontFamily};color:${css("--ink")};background:${css("--plate")};
      border:1px solid ${css("--divider")};border-radius:${css("--r-sm")}`;
    document.documentElement.append(el);
  }, text);
  await page.locator("#__cap").screenshot({ path: file, omitBackground: true });
  await page.evaluate(() => {
    document.getElementById("__cap")?.remove();
    document.getElementById("__cap_style")?.remove();
  });
}

// ---------- real input, eased: every move is many small mouse.move calls ----------
const pos = { x: 640, y: 380 };
async function glide(page, x, y, ms = 900) {
  ms = Math.max(1, ms); // 0 would divide by zero in the easing below
  const from = { ...pos };
  const dist = Math.hypot(x - from.x, y - from.y);
  if (dist < 6) return page.mouse.move(x, y);
  const arc = Math.min(60, dist * 0.08) * (x >= from.x ? -1 : 1); // a slight curve, like a hand
  const t0 = Date.now();
  for (;;) {
    const u = Math.min(1, (Date.now() - t0) / ms);
    const e = ease(u);
    const bend = Math.sin(Math.PI * e) * arc;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e + bend);
    if (u >= 1) break;
    await sleep(6);
  }
  pos.x = x;
  pos.y = y;
}

async function center(locator) {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function click(page, locator, ms = 800) {
  const c = await center(locator);
  await glide(page, c.x, c.y, ms);
  await page.mouse.down();
  await sleep(90);
  await page.mouse.up();
}

async function hover(page, locator, ms = 800) {
  const c = await center(locator);
  await glide(page, c.x, c.y, ms);
}

// Scroll with rAF, eased, instant behaviour so the site's own scroll-behavior cannot add a second ease.
async function scrollTo(page, y, ms = 1400) {
  await page.evaluate(([to, dur]) => new Promise((done) => {
    const from = scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    const target = Math.max(0, Math.min(max, to));
    const t0 = performance.now();
    const e = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
    const step = (now) => {
      const u = Math.min(1, (now - t0) / dur);
      scrollTo({ top: from + (target - from) * e(u), behavior: "instant" });
      u < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  }), [y, ms]);
}

const scrollToElement = async (page, locator, ms = 1400, offset = 140) => {
  const y = await locator.evaluate((el, o) => el.getBoundingClientRect().top + scrollY - o, offset);
  await scrollTo(page, y, ms);
};

// ---------- one scene = one browser context, one screencast, one fx clip ----------
const browser = await chromium.launch();
const scenes = [];

async function scene(n, { path, theme = "light", captions, prep, play }) {
  const dir = join(work, `s${n}`);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: W, height: H }, colorScheme: theme, deviceScaleFactor: 1 });
  // The site reads its theme from localStorage, not from prefers-color-scheme. Motion stays on: the site's own animations play.
  await context.addInitScript((t) => localStorage.setItem("theme", t), theme);
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await installOverlay(page, pos);
  for (const [i, text] of captions.entries()) await renderCaption(page, text, join(dir, `caption${i}.png`));
  if (prep) await prep(page); // set up before capture, off screen: real clicks that pick the view or the starting step
  await page.waitForTimeout(500); // let the prep animations settle before the first captured frame

  const cdp = await context.newCDPSession(page);
  const frames = [];
  const writes = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const i = frames.length;
    frames.push(metadata.timestamp);
    writes.push(writeFile(join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(data, "base64")));
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 100, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  // Camera keys [absolute seconds, zoom, focus x, focus y]. Each move is its own short ease: a drifting zoom would change every
  // pixel of every frame, which a GIF pays for in megabytes. Holds between moves are static and cheap.
  const cam = [];
  let at = [1, W / 2, H / 2];
  const camera = (z, x = at[1], y = at[2], dur = 1.4) => {
    const t = Date.now() / 1000;
    cam.push([t, ...at], [t + dur, z, x, y]);
    at = [z, x, y];
  };
  const marks = []; // caption i starts when play() calls cap(i); caption 0 starts after the crossfade-in
  const cap = (i) => (marks[i] = Date.now() / 1000);
  await play(page, camera, cap);
  await sleep(250);
  const stop = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await Promise.all(writes);
  await context.close();

  // frames -> constant-rate clip with the zoom and the caption applied
  const t0 = frames[0];
  const list = frames.map((ts, i) => `file '${join(dir, String(i).padStart(5, "0") + ".jpg").replaceAll("\\", "/")}'\nduration ${((frames[i + 1] ?? stop) - ts).toFixed(5)}`);
  list.push(list.at(-1).split("\n")[0]); // concat demuxer drops the last duration without a repeat
  writeFileSync(join(dir, "list.txt"), list.join("\n"));
  const length = stop - t0;
  const keys = cam.map(([t, z, x, y]) => [t - t0, z, x, y]);
  const piece = (k) => { // eased interpolation of one camera channel across the keys
    const tail = keys.length - 1;
    let e = `${keys[tail][k]}`;
    for (let i = tail - 1; i >= 0; i--) {
      const [a, b] = [keys[i], keys[i + 1]];
      const u = `((t-${a[0].toFixed(3)})/${Math.max(0.001, b[0] - a[0]).toFixed(3)})`;
      e = `if(lt(t,${b[0].toFixed(3)}),${a[k]}+(${b[k] - a[k]})*${u}*${u}*(3-2*${u}),${e})`;
    }
    return `if(lt(t,${keys[0][0].toFixed(3)}),${keys[0][k]},${e})`;
  };
  // crop's iw stays the size it was configured with, so the zoom factor is recomputed here, not read from iw
  const zoom = keys.length > 1
    ? `scale=w='2*ceil(${W}*(${piece(1)})/2)':h='2*ceil(${H}*(${piece(1)})/2)':eval=frame:flags=lanczos,crop=${W}:${H}:x='(${piece(2)})*((${piece(1)})-1)':y='(${piece(3)})*((${piece(1)})-1)'`
    : "null";
  const fx = join(work, `fx${n}.mkv`);
  const starts = captions.map((_, i) => (i === 0 ? FADE : marks[i] - t0));
  const ends = captions.map((_, i) => (i === captions.length - 1 ? length - FADE - 0.3 : starts[i + 1] - 0.05));
  let chain = `[0:v]fps=${FPS},format=yuv444p,${zoom},setsar=1[v0];`;
  captions.forEach((_, i) => {
    chain += `[${i + 1}:v]format=rgba,fade=t=in:st=${starts[i].toFixed(2)}:d=0.35:alpha=1,fade=t=out:st=${(ends[i] - 0.3).toFixed(2)}:d=0.3:alpha=1[c${i}];` +
      `[v${i}][c${i}]overlay=24:main_h-overlay_h-24:shortest=1[v${i + 1}];`;
  });
  ffmpeg(
    "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"),
    ...captions.flatMap((_, i) => ["-loop", "1", "-framerate", String(FPS), "-i", join(dir, `caption${i}.png`)]),
    "-filter_complex", `${chain}[v${captions.length}]format=yuv444p[o]`,
    "-map", "[o]", "-t", length.toFixed(3), "-c:v", "ffv1", fx,
  );
  const d = probe(fx, "format=duration");
  scenes.push({ fx, d, first: join(dir, "00000.jpg") });
  console.log(`scene ${n}: ${frames.length} frames, ${d.toFixed(2)} s`);
}

// ---------- the storyboard ----------
const next = (page) => page.getByRole("group", { name: "Step controls" }).getByRole("button", { name: "next" });

// 1. Home: hold, a slow scroll through the topic tracks and back, the cursor settles on Start.
await scene(1, {
  path: "/",
  captions: ["112 topics in 9 tracks"],
  play: async (page) => {
    await sleep(600);
    await glide(page, 760, 330, 700);
    await scrollTo(page, 900, 1200);
    await sleep(200);
    await scrollTo(page, 0, 1000);
    await hover(page, page.getByRole("link", { name: /^Start with/ }).first(), 700);
    await sleep(400);
  },
});

await scene(2, {
  path: CONCEPT,
  captions: ["Step through one Iceberg commit"],
  play: async (page, camera) => {
    const btn = next(page);
    await sleep(400);
    camera(1.04, 340, 330);
    for (let i = 0; i < 7; i++) {
      await click(page, btn, i === 0 ? 900 : 0);
      await sleep(i === 0 ? 800 : 750);
    }
    camera(1, undefined, undefined, 1.2);
    await sleep(1000);
  },
});

await scene(3, {
  path: QUESTION,
  captions: ["Hover a node to see what it does", "Replay the load step by step"],
  prep: async (page) => {
    await page.getByRole("radio", { name: "Interactive" }).click();
    await page.getByRole("radio", { name: "idempotent load" }).click();
    await scrollToElement(page, page.getByRole("region", { name: "Pipeline walkthrough" }), 10, 140);
    await page.mouse.move(pos.x, pos.y);
  },
  play: async (page, camera, cap) => {
    await sleep(500);
    camera(1.04, 340, 330);
    for (const name of [/^PyIceberg load:/, /^Iceberg table:/]) {
      await hover(page, page.getByRole("button", { name }), 850);
      await sleep(900);
    }
    camera(1, undefined, undefined, 1.0);
    cap(1);
    for (let i = 0; i < 5; i++) {
      await click(page, next(page), i === 0 ? 1000 : 0);
      await sleep(850);
    }
  },
});

await scene(4, {
  path: CONCEPT,
  captions: ["Practice with hidden answers"],
  play: async (page) => {
    const section = page.locator('[data-section="practice"]');
    await sleep(400);
    await scrollToElement(page, section, 1600);
    await click(page, section.locator("[data-practice-question] summary").first(), 800);
    await sleep(1200);
  },
});

await scene(5, {
  path: CONCEPT,
  theme: "dark",
  captions: ["Dark theme"],
  prep: async (page) => {
    for (let i = 0; i < 6; i++) await next(page).click();
    await page.mouse.move(pos.x, pos.y);
  },
  play: async (page) => {
    await sleep(800);
    await click(page, next(page), 800);
    await sleep(1500);
  },
});

await browser.close();

// ---------- assemble: crossfade the scenes, fade the last frame back into the first, two-pass palette ----------
const tail = join(work, "tail.mkv"); // scene 1's opening frame: the loop's seam is a crossfade, not a cut
ffmpeg("-loop", "1", "-framerate", String(FPS), "-i", scenes[0].first, "-t", String(FADE + 0.2), "-vf", `scale=${W}:${H},format=yuv444p,setsar=1`, "-c:v", "ffv1", tail);
const clips = [...scenes, { fx: tail, d: FADE + 0.2 }];
let graph = "";
let acc = clips[0].d;
let label = "[0:v]";
for (let i = 1; i < clips.length; i++) {
  const out = i === clips.length - 1 ? "[x]" : `[m${i}]`;
  graph += `${label}[${i}:v]xfade=transition=fade:duration=${FADE}:offset=${(acc - FADE).toFixed(3)}${out};`;
  acc += clips[i].d - FADE;
  label = out;
}
const master = join(work, "master.mkv");
ffmpeg(...clips.flatMap((c) => ["-i", c.fx]), "-filter_complex", graph.slice(0, -1), "-map", "[x]", "-an", "-c:v", "ffv1", master);
const total = probe(master, "format=duration");
const palette = join(work, "palette.png");
const scale = `fps=${FPS},scale=${GIF_W}:-1:flags=lanczos`;
ffmpeg("-i", master, "-vf", `${scale},palettegen=stats_mode=diff:max_colors=${COLORS}`, palette);
// the master's last frame equals its first: drop it so the loop does not hold the seam frame twice
ffmpeg("-i", master, "-i", palette, "-lavfi", `${scale}[x];[x][1:v]paletteuse=dither=${DITHER}:diff_mode=rectangle`, "-t", (total - 1 / FPS).toFixed(3), "-loop", "0", outFile);
if (!process.env.DEMO_KEEP) rmSync(work, { recursive: true, force: true });

// ---------- assert on the result ----------
const seconds = probe(outFile, "format=duration");
const width = probe(outFile, "stream=width");
const mb = statSync(outFile).size / 1048576;
console.log(`wrote ${outFile}: ${seconds.toFixed(1)} s, ${width} px wide, ${mb.toFixed(2)} MB`);
const problems = [];
if (!existsSync(outFile)) problems.push("file missing");
if (!(seconds >= 20 && seconds <= 45)) problems.push(`duration ${seconds.toFixed(1)} s outside 20-45`);
if (!(mb < 10)) problems.push(`size ${mb.toFixed(2)} MB not under 10`);
if (!(width >= 900)) problems.push(`width ${width} px under 900`);
if (problems.length) {
  console.error("demo.mjs: " + problems.join("; "));
  process.exit(1);
}
