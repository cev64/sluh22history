/* Everything in the hall that is drawn rather than cut. Engraved plates, team
   crests, flags, the light on the walls and the lettering between the wings are
   all painted onto 2D canvases and handed to three.js as textures, which leaves
   nothing to download.

   The one exception is the team logos, which are real artwork rather than
   something a canvas can invent. They arrive as data URIs (see team-logos.js)
   and get painted into these same canvases. */

import * as THREE from "three";

/* The league's materials, the same ones theme.css names. */
export const PALETTE = {
  lacquer: "#070c18",
  silver: "#d5dcea",
  cobalt: "#2a4fdc",
  cobaltBright: "#7f9bff",
  brass: "#c99b3f",
  brassBright: "#efcb78",
  cellar: "#c2322c"
};

// The three widths, each for the job DESIGN.md gives it: wide names a thing,
// condensed is for years, numbers and long team names, text labels them.
const WIDE = '"League Wide", "Segoe UI", Arial, sans-serif';
const CONDENSED = '"League Condensed", "Arial Narrow", sans-serif';
const TEXT = '"League Text", "Segoe UI", Arial, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

/* Every texture here is painted once, synchronously, so the fonts have to be in
   before the first canvas is: a face that turns up later is too late. Asking
   for the exact weights is what makes the browser fetch them, since nothing on
   the page may have used them yet. */
export async function waitForFonts() {
  if (!document.fonts) return;
  const faces = [`750 60px ${WIDE}`, `700 60px ${CONDENSED}`, `600 60px ${TEXT}`];
  // A missing webfont costs the plates some character, not their legibility.
  await Promise.allSettled(faces.map((face) => document.fonts.load(face, "Champions 2026")));
}

/* Team logos, decoded up front. A logo that is still loading would silently
   paint nothing and bake an empty crest into a texture that is never
   regenerated. `loadTeamLogos` is awaited before the hall is built; anything
   missing falls back to the owner's emoji. */
const logos = new Map();

export function loadTeamLogos(sources) {
  const table = sources || (typeof window !== "undefined" && window.TEAM_LOGOS) || {};
  return Promise.all(Object.entries(table).map(([ownerId, src]) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => { logos.set(ownerId, image); resolve(); };
    image.onerror = () => resolve();
    image.src = src;
  })));
}

function teamLogo(ownerId) {
  return (ownerId && logos.get(ownerId)) || null;
}

/* Draws a logo to fit a box, centred, keeping its aspect. The files are not all
   square: they come in at 72×72, 73×72 and 64.8×64.8, so nothing may assume
   one, and an SVG sized only by its viewBox reports that size here. */
function drawLogo(ctx, image, cx, cy, box) {
  const w = image.naturalWidth || image.width || 1;
  const h = image.naturalHeight || image.height || 1;
  const scale = box / Math.max(w, h);
  ctx.drawImage(image, cx - (w * scale) / 2, cy - (h * scale) / 2, w * scale, h * scale);
}

/* A team's mark: the logo, or the emoji of an owner who never had one. */
function drawMark(ctx, { ownerId, icon }, cx, cy, box) {
  const logo = teamLogo(ownerId);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.45)";
  ctx.shadowBlur = box * 0.06 * detail;
  ctx.shadowOffsetY = box * 0.02 * detail;
  if (logo) drawLogo(ctx, logo, cx, cy, box);
  else {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${box * 0.86}px ${EMOJI}`;
    ctx.fillText(icon || "🏈", cx, cy);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ canvases */

let anisotropy = 4;
// How many real pixels a canvas gets for each one it is drawn in. A small
// phone has neither the memory for full plates nor the screen to show them.
let detail = 1;

export function setTextureQuality(quality) {
  anisotropy = quality.anisotropy;
  detail = quality.textureDetail;
}

function canvas(width, height) {
  const element = document.createElement("canvas");
  element.width = Math.round(width * detail);
  element.height = Math.round(height * detail);
  const ctx = element.getContext("2d");
  ctx.scale(detail, detail);
  return { element, ctx };
}

function finish(element, { repeat, srgb = true } = {}) {
  const texture = new THREE.CanvasTexture(element);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  return texture;
}

function noise(ctx, amount) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = (Math.random() - 0.5) * amount;
    data[i] += grain;
    data[i + 1] += grain;
    data[i + 2] += grain;
  }
  ctx.putImageData(image, 0, 0);
}

export function mix(colorA, colorB, amount) {
  return `#${new THREE.Color(colorA).lerp(new THREE.Color(colorB), amount).getHexString()}`;
}

/* ----------------------------------------------------------------- lettering */

/* Sets the largest size at which a line still fits, and leaves the context set
   to it. The letter spacing goes on first: it is part of the measured width,
   and `ctx.letterSpacing` persists between draws. */
function fit(ctx, text, maxWidth, size, weight, font, tracking = 0) {
  for (let s = size; ; s -= 1) {
    ctx.font = `${weight} ${s}px ${font}`;
    ctx.letterSpacing = `${tracking * s}px`;
    if (s <= 8 || ctx.measureText(text).width <= maxWidth) return s;
  }
}

/* A line of type centred on a point, `ink` over an optional `lip`: a pale edge
   just below a dark stroke reads as a cut in metal lit from above. */
function line(ctx, text, x, y, { width, size, weight = 700, font = CONDENSED, tracking = 0, ink, lip, align = "center" }) {
  const set = fit(ctx, text, width, size, weight, font, tracking);
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  // Tracking is added after every letter, the last one included.
  const nudge = align === "center" ? (tracking * set) / 2 : 0;
  if (lip) {
    ctx.fillStyle = lip;
    ctx.fillText(text, x + nudge, y + Math.max(1.5, set * 0.035));
  }
  ctx.fillStyle = ink;
  ctx.fillText(text, x + nudge, y);
  return set;
}

/* ------------------------------------------------------------------- metal */

/* The ground under every engraved plate. Brass is a championship's, silver a
   record's or a manager's, and gunmetal is for the marks nobody wanted. */
const PLATE = {
  brass: { stops: ["#eed9a4", "#cfae68", "#bd9546"], ink: "#1d1405", soft: "rgba(45,31,6,.86)", lip: "rgba(255,244,212,.7)", rule: "rgba(72,50,12,.55)" },
  silver: { stops: ["#f2f5fa", "#ccd4e2", "#b7c0d1"], ink: "#0b1120", soft: "#1d2947", lip: "rgba(255,255,255,.85)", rule: "rgba(38,52,86,.4)" },
  gunmetal: { stops: ["#8d96a6", "#6d7788", "#596273"], ink: "#080b12", soft: "rgba(12,16,26,.86)", lip: "rgba(214,224,240,.4)", rule: "rgba(14,20,32,.5)" }
};

function brushed(ctx, width, height, plate) {
  const sweep = ctx.createLinearGradient(0, 0, width * 0.35, height);
  plate.stops.forEach((stop, i) => sweep.addColorStop(i / (plate.stops.length - 1), stop));
  ctx.fillStyle = sweep;
  ctx.fillRect(0, 0, width, height);
  ctx.lineWidth = 1;
  for (let y = 0; y < height; y += 1.5) {
    ctx.strokeStyle = Math.random() > 0.5 ? "#ffffff" : "#000000";
    ctx.globalAlpha = Math.random() * 0.045;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y + (Math.random() - 0.5));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function keyline(ctx, width, height, inset, color, weight) {
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
}

/* The engraved plate on the front of a plinth: what it is, and whose. */
export function nameplateTexture({ title, sub, metal = "silver" }) {
  const width = 1024;
  const height = 256;
  const { element, ctx } = canvas(width, height);
  const plate = PLATE[metal];
  brushed(ctx, width, height, plate);
  keyline(ctx, width, height, 16, plate.rule, 3);
  line(ctx, title, width / 2, sub ? 104 : 134, { width: 900, size: sub ? 112 : 136, weight: 750, ink: plate.ink, lip: plate.lip });
  if (sub) line(ctx, sub, width / 2, 196, { width: 880, size: 58, weight: 600, ink: plate.soft, lip: plate.lip });
  return finish(element);
}

/* The face of a record plaque: the number first, then what it is and who owns
   it. */
export function recordFaceTexture({ value, label, holder, meta, accent, metal = "silver" }) {
  const width = 1024;
  const height = 768;
  const { element, ctx } = canvas(width, height);
  const plate = PLATE[metal];
  brushed(ctx, width, height, plate);
  keyline(ctx, width, height, 26, plate.rule, 4);
  // A personal best is its own holder, so the words round the number get the
  // room a name would have had.
  const alone = !holder || holder === value;
  line(ctx, label.toUpperCase(), width / 2, 142, {
    width: 880, size: alone ? 76 : 66, weight: 700, font: TEXT, tracking: 0.04, ink: plate.soft
  });
  ctx.fillStyle = accent;
  ctx.fillRect(width / 2 - 60, 200, 120, 8);
  line(ctx, value, width / 2, 370, { width: 880, size: 290, weight: 780, tracking: -0.01, ink: plate.ink, lip: plate.lip });
  if (!alone) line(ctx, holder, width / 2, 560, { width: 880, size: 82, weight: 700, ink: plate.ink, lip: plate.lip });
  if (meta) line(ctx, meta, width / 2, alone ? 610 : 654, { width: 860, size: alone ? 78 : 58, weight: 600, font: TEXT, ink: plate.soft });
  return finish(element);
}

/* The year, on the plate across the front of a trophy's base. */
export function yearPlateTexture({ year, metal = "brass" }) {
  const width = 768;
  const height = 345;
  const { element, ctx } = canvas(width, height);
  const plate = PLATE[metal];
  brushed(ctx, width, height, plate);
  keyline(ctx, width, height, 18, plate.rule, 4);
  line(ctx, String(year), width / 2, height / 2 + 10, { width: 600, size: 280, weight: 780, tracking: 0.02, ink: plate.ink, lip: plate.lip });
  return finish(element);
}

/* --------------------------------------------------------------- team marks */

/* A crest is only the mark. The medallion it is set in is modelled, so the
   canvas stays clear round it. */
export function crestTexture({ icon, ownerId }) {
  const size = 512;
  const { element, ctx } = canvas(size, size);
  drawMark(ctx, { icon, ownerId }, size / 2, size / 2, size * 0.72);
  return finish(element);
}

/* The card that hangs between the columns of the league trophy: the champion's
   mark on enamel in their own colour. */
export function teamPlaqueTexture({ icon, color, label, ownerId }) {
  const width = 512;
  const height = 800;
  const middle = label ? 330 : 400;
  const { element, ctx } = canvas(width, height);
  ctx.fillStyle = mix(color, PALETTE.lacquer, 0.5);
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width / 2, middle, 20, width / 2, middle, 460);
  glow.addColorStop(0, mix(color, "#ffffff", 0.22));
  glow.addColorStop(0.55, color);
  glow.addColorStop(1, mix(color, PALETTE.lacquer, 0.62));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  rays(ctx, width / 2, middle, 700, "rgba(255,255,255,.06)");
  drawMark(ctx, { icon, ownerId }, width / 2, middle, 350);
  if (label) plaqueLabel(ctx, label, width / 2, 650, 420);
  return finish(element);
}

/* A team's name on its card, broken over two lines when one would come out too
   small to read. */
function plaqueLabel(ctx, label, x, y, width) {
  const words = label.trim().split(/\s+/);
  const style = { width, size: 92, weight: 750, ink: "#ffffff" };
  if (words.length < 2 || fit(ctx, label.trim(), width, 92, 750, CONDENSED) > 70) {
    line(ctx, label.trim(), x, y, style);
    return;
  }
  // The break that leaves the longer line shortest.
  let best = null;
  for (let i = 1; i < words.length; i += 1) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(...pair.map((part) => ctx.measureText(part).width));
    if (!best || longest < best.longest) best = { pair, longest };
  }
  const size = Math.min(...best.pair.map((part) => fit(ctx, part, width, 84, 750, CONDENSED)));
  best.pair.forEach((part, i) => line(ctx, part, x, y + (i - 0.5) * size * 1.02, { ...style, size }));
}

/* The crest's engraving: fine rays fanning out from behind the mark. */
function rays(ctx, x, y, reach, color, count = 60) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    ctx.lineTo(x + Math.cos(a + 0.022) * reach, y + Math.sin(a + 0.022) * reach);
    ctx.fill();
  }
}

/* A manager's shield, enamelled: their colour, deeper toward the edge, with the
   crest's rays cut into it. */
export function enamelTexture({ color }) {
  const size = 512;
  const { element, ctx } = canvas(size, size);
  const deep = ctx.createRadialGradient(size / 2, size * 0.42, 20, size / 2, size * 0.42, size * 0.72);
  deep.addColorStop(0, mix(color, "#ffffff", 0.16));
  deep.addColorStop(0.5, color);
  deep.addColorStop(1, mix(color, PALETTE.lacquer, 0.55));
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, size, size);
  rays(ctx, size / 2, size * 0.42, size, "rgba(255,255,255,.075)", 72);
  return finish(element);
}

/* ------------------------------------------------ the team locker's cloth */

/* A team's flag, hung across the top of their locker wall: the mark on the
   hoist, name and manager on the fly, the way a club banner is laid out. */
export function teamFlagTexture({ icon, color, team, owner, since, ownerId }) {
  const width = 1280;
  const height = 678;
  const { element, ctx } = canvas(width, height);
  const field = ctx.createLinearGradient(0, 0, width, height);
  // Light behind the crest and dark behind the words, whatever the colour is.
  field.addColorStop(0, mix(color, "#ffffff", 0.06));
  field.addColorStop(0.3, color);
  field.addColorStop(0.5, mix(color, PALETTE.lacquer, 0.55));
  field.addColorStop(1, mix(color, PALETTE.lacquer, 0.8));
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.2;
  const cy = height * 0.5;
  rays(ctx, cx, cy, width, "rgba(255,255,255,.05)", 80);

  ctx.strokeStyle = "rgba(255,255,255,.5)";
  ctx.lineWidth = 5;
  ctx.strokeRect(28, 28, width - 56, height - 56);
  drawMark(ctx, { icon, ownerId }, cx, cy, height * 0.52);

  const left = width * 0.4;
  const room = width - left - 90;
  ctx.shadowColor = "rgba(4,6,12,.55)";
  ctx.shadowBlur = 18 * detail;
  line(ctx, team.trim(), left, height * 0.42, { width: room, size: 132, weight: 780, ink: "#ffffff", align: "left" });
  line(ctx, owner, left, height * 0.6, { width: room, size: 62, weight: 600, ink: mix(color, "#ffffff", 0.78), align: "left" });
  if (since) {
    line(ctx, `EST. ${since}`, left, height * 0.71, {
      width: room, size: 28, weight: 600, font: TEXT, tracking: 0.05, ink: "rgba(255,255,255,.62)", align: "left"
    });
  }
  return finish(element);
}

/* One pennant per playoff berth. Drawn with its own silhouette so the mesh can
   stay a single quad: the corners outside the triangle are transparent. */
export function pennantTexture({ year, color, note = "PLAYOFFS", crown = false }) {
  const width = 320;
  const height = 720;
  const { element, ctx } = canvas(width, height);
  ctx.beginPath();
  ctx.moveTo(14, 12);
  ctx.lineTo(width - 14, 12);
  ctx.lineTo(width / 2, height - 10);
  ctx.closePath();
  ctx.clip();

  const cloth = ctx.createLinearGradient(0, 0, 0, height);
  cloth.addColorStop(0, mix(color, "#ffffff", 0.06));
  cloth.addColorStop(0.45, color);
  cloth.addColorStop(1, mix(color, PALETTE.lacquer, 0.4));
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, width, height);

  // The stitched bands across the hoist. A division pennant wears gold braid.
  ctx.fillStyle = crown ? PALETTE.brassBright : "#ffffff";
  ctx.fillRect(0, 18, width, crown ? 16 : 10);
  ctx.fillRect(0, 154, width, crown ? 12 : 6);
  line(ctx, String(year), width / 2, 96, { width: 236, size: 118, weight: 780, ink: "#ffffff" });
  note.split(" ").forEach((word, i) => {
    line(ctx, word, width / 2, 196 + i * 40, { width: 190 - i * 24, size: 36, weight: 650, font: TEXT, tracking: 0.04, ink: "#ffffff" });
  });
  return finish(element);
}

/* A caption over a row of a locker, the same small label the record book puts
   over a column. */
export function captionTexture(text) {
  const { element, ctx } = canvas(1024, 92);
  line(ctx, text, 512, 48, { width: 1000, size: 40, weight: 600, font: TEXT, tracking: 0.05, ink: PALETTE.silver });
  return finish(element);
}

/* ------------------------------------------------------------ the building */

/* Honed black stone: a cloudy ground with a few hair-thin veins. Kept close to
   one value so nothing on a wall ever competes with what stands in front. */
export function stoneTexture({ size = 512 } = {}) {
  const { element, ctx } = canvas(size, size);
  ctx.fillStyle = "#b9bec8";
  ctx.fillRect(0, 0, size, size);
  // Drawn nine times over so it meets itself at every edge.
  const tiled = (draw) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      ctx.save();
      ctx.translate(ox, oy);
      draw();
      ctx.restore();
    }
  };
  for (let i = 0; i < 26; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = size * (0.12 + Math.random() * 0.26);
    const pale = Math.random() > 0.5;
    tiled(() => {
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, pale ? "rgba(235,240,250,.16)" : "rgba(90,98,116,.2)");
      cloud.addColorStop(1, "rgba(128,134,150,0)");
      ctx.fillStyle = cloud;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < 7; i += 1) {
    const vein = [[Math.random() * size, Math.random() * size]];
    const heading = Math.random() * Math.PI;
    for (let s = 0; s < 14; s += 1) {
      const [x, y] = vein[s];
      const a = heading + (Math.random() - 0.5) * 1.1;
      vein.push([x + Math.cos(a) * size * 0.06, y + Math.sin(a) * size * 0.06]);
    }
    ctx.strokeStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.16})`;
    ctx.lineWidth = 0.5 + Math.random() * 0.9;
    tiled(() => {
      ctx.beginPath();
      vein.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    });
  }
  noise(ctx, 9);
  return finish(element, { repeat: [1, 1] });
}

/* One reed of the panelling behind the exhibits: a half-round rib, as the way
   it faces and as the shade down in the groove beside it. */
export function reedTextures() {
  const width = 64;
  const normal = document.createElement("canvas");
  const shade = document.createElement("canvas");
  normal.width = shade.width = width;
  normal.height = shade.height = 4;
  const n = normal.getContext("2d");
  const s = shade.getContext("2d");
  for (let x = 0; x < width; x += 1) {
    const u = ((x + 0.5) / width) * 2 - 1;
    const nx = u * 0.86;
    const nz = Math.sqrt(1 - nx * nx);
    n.fillStyle = `rgb(${Math.round(nx * 127 + 128)},128,${Math.round(nz * 127 + 128)})`;
    n.fillRect(x, 0, 1, 4);
    const v = Math.round(255 * (0.16 + 0.84 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 4)), 0.8)));
    s.fillStyle = `rgb(${v},${v},${v})`;
    s.fillRect(x, 0, 1, 4);
  }
  return { normalMap: finish(normal, { repeat: [1, 1], srgb: false }), map: finish(shade, { repeat: [1, 1] }) };
}

/* Walnut boards, for the lockers. Eight of them side by side, no two off the
   same part of the tree, with a groove between each and the next. `normalMap`
   is one board wide, so it repeats eight times to the picture's once. */
export function walnutTextures() {
  const boards = 8;
  const width = 1024;
  const height = 1024;
  const { element, ctx } = canvas(width, height);
  const wide = width / boards;
  for (let i = 0; i < boards; i += 1) {
    const left = i * wide;
    const age = Math.random();
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, 0, wide, height);
    ctx.clip();
    ctx.fillStyle = mix("#6b4427", age > 0.5 ? "#8a5c36" : "#4a2c18", Math.abs(age - 0.5));
    ctx.fillRect(left, 0, wide, height);
    // The figure: long lines drifting together round where a branch was. Each
    // one ends where it started, so the board runs on without a seam.
    const heart = left + wide * (0.2 + Math.random() * 0.6);
    const pull = height * (0.2 + Math.random() * 0.6);
    for (let n = 0; n < 74; n += 1) {
      const at = left + (n / 74) * wide * 1.1 - wide * 0.05;
      const swell = (at - heart) * 0.55;
      const drift = (Math.random() - 0.5) * 5;
      ctx.strokeStyle = Math.random() > 0.32
        ? `rgba(38,20,9,${0.08 + Math.random() * 0.3})`
        : `rgba(196,142,92,${0.05 + Math.random() * 0.14})`;
      ctx.lineWidth = 0.6 + Math.random() * 2.2;
      ctx.beginPath();
      ctx.moveTo(at, 0);
      for (let y = 0; y <= height; y += 32) {
        const near = Math.exp(-Math.pow((y - pull) / 150, 2));
        ctx.lineTo(at + swell * near * 0.6 + drift * Math.sin((y / height) * TURN), y);
      }
      ctx.stroke();
    }
    // Pores, short and dark, which is what tells wood from a brown stripe.
    ctx.fillStyle = "rgba(24,12,5,.42)";
    for (let n = 0; n < 420; n += 1) ctx.fillRect(left + Math.random() * wide, Math.random() * height, 1.1, 5 + Math.random() * 16);
    const edge = ctx.createLinearGradient(left, 0, left + wide, 0);
    edge.addColorStop(0, "rgba(10,5,2,.95)");
    edge.addColorStop(0.05, "rgba(10,5,2,.15)");
    edge.addColorStop(0.12, "rgba(10,5,2,0)");
    edge.addColorStop(0.88, "rgba(10,5,2,0)");
    edge.addColorStop(0.95, "rgba(10,5,2,.15)");
    edge.addColorStop(1, "rgba(10,5,2,.95)");
    ctx.fillStyle = edge;
    ctx.fillRect(left, 0, wide, height);
    ctx.restore();
  }

  const plain = document.createElement("canvas");
  plain.width = 64;
  plain.height = 4;
  const n = plain.getContext("2d");
  for (let x = 0; x < 64; x += 1) {
    const u = ((x + 0.5) / 64) * 2 - 1;
    const nx = Math.sign(u) * Math.pow(Math.abs(u), 9) * 0.8;
    n.fillStyle = `rgb(${Math.round(nx * 127 + 128)},128,${Math.round(Math.sqrt(1 - nx * nx) * 127 + 128)})`;
    n.fillRect(x, 0, 1, 4);
  }
  return { map: finish(element, { repeat: [1, 1] }), normalMap: finish(plain, { repeat: [boards, 1], srgb: false }) };
}
const TURN = Math.PI * 2;

/* The Cellar's walls: the square glazed tile of a public washroom that nobody
   has regrouted, which is where the last-place prize belongs. The bevel round
   each one goes in the normal map, and the grime in the colour. */
export function tileTextures() {
  const size = 512;
  const across = 4;
  const grout = 5;
  const plain = document.createElement("canvas");
  plain.width = plain.height = size;
  const ctx = plain.getContext("2d");
  const colour = document.createElement("canvas");
  colour.width = colour.height = size;
  const c = colour.getContext("2d");
  c.fillStyle = "#1c1a1c";
  c.fillRect(0, 0, size, size);
  ctx.fillStyle = "rgb(128,128,255)";
  ctx.fillRect(0, 0, size, size);
  const pitch = size / across;
  const face = pitch - grout;
  const edge = 5;
  for (let i = 0; i < across * across; i += 1) {
    const x = (i % across) * pitch + grout / 2;
    const y = Math.floor(i / across) * pitch + grout / 2;
    // Each one set a hair out of true, so they catch the light one by one.
    const lean = () => 128 + (Math.random() - 0.5) * 12;
    ctx.fillStyle = `rgb(${lean()},${lean()},254)`;
    ctx.fillRect(x, y, face, face);
    [["rgb(76,128,226)", x, y, edge, face], ["rgb(180,128,226)", x + face - edge, y, edge, face],
      ["rgb(128,180,226)", x, y, face, edge], ["rgb(128,76,226)", x, y + face - edge, face, edge]].forEach(([fill, ...box]) => {
      ctx.fillStyle = fill;
      ctx.fillRect(...box);
    });
    const value = 178 + Math.random() * 46;
    const glaze = c.createLinearGradient(0, y, 0, y + face);
    glaze.addColorStop(0, `rgb(${value},${value * 0.98},${value * 0.95})`);
    glaze.addColorStop(1, `rgb(${value * 0.72},${value * 0.69},${value * 0.66})`);
    c.fillStyle = glaze;
    c.fillRect(x, y, face, face);
  }
  return { normalMap: finish(plain, { repeat: [1, 1], srgb: false }), map: finish(colour, { repeat: [1, 1] }) };
}

/* The light in a niche, painted rather than lit: a strip hidden behind the
   lintel washing down the back, two more up the sides, all of it gone before it
   reaches the floor. Forty niches with a lamp each is forty lamps. */
export function nicheLightTexture() {
  const width = 256;
  const height = 384;
  const { element, ctx } = canvas(width, height);
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y += 1) {
    const v = (y + 0.5) / h;
    const down = Math.exp(-v * 4.4) + 0.12 * Math.exp(-Math.pow((v - 0.4) / 0.26, 2));
    for (let x = 0; x < w; x += 1) {
      const u = Math.abs(((x + 0.5) / w) * 2 - 1);
      const side = Math.exp(-(1 - u) * 8) * 0.5 * Math.exp(-v * 2.2);
      const corner = 1 - 0.35 * Math.pow(u, 6);
      const lit = Math.min(1, down * corner * 0.86 + side);
      // Stored on the sRGB curve, dithered, so the long fade never bands.
      const value = Math.pow(lit, 1 / 2.2) * 255 + (Math.random() - 0.5) * 2;
      const at = (y * w + x) * 4;
      image.data[at] = image.data[at + 1] = image.data[at + 2] = value;
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return finish(element);
}

/* The wing's name, standing on the wall you pass to get into it. White on
   clear, so the material can give it its colour. */
export function wingTitleTexture({ name, kicker }) {
  const width = 1024;
  const height = 384;
  const { element, ctx } = canvas(width, height);
  line(ctx, name, width / 2, 150, { width: 980, size: 168, weight: 750, font: WIDE, tracking: -0.015, ink: "#ffffff" });
  line(ctx, kicker, width / 2, 290, { width: 900, size: 58, weight: 500, font: TEXT, ink: "rgba(255,255,255,.62)" });
  return finish(element);
}

/* The soft dark a heavy thing presses into the floor round its own foot. */
export function contactTexture() {
  const size = 128;
  const { element, ctx } = canvas(size, size);
  const patch = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  patch.addColorStop(0, "rgba(0,0,0,1)");
  patch.addColorStop(0.55, "rgba(0,0,0,.72)");
  patch.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = patch;
  ctx.fillRect(0, 0, size, size);
  return finish(element);
}

/* ------------------------------------------------------------------ Tucker */

/* The league mascot's coat, taken off two photographs of him sitting in a
   hallway: a border collie, white from the chin down the chest and front legs,
   black over the back and haunches, black over one whole side of the face and
   both ears, with a broad white blaze up the middle. Everything below paints
   that; `tucker.js` builds the dog it wraps. */

export const TUCKER_COAT = {
  white: "#f2ede2",       // the ruff is cream rather than paper white
  whiteShade: "#cfc6b6",
  black: "#0b0c11",       // as dark as the coat material, or the patch goes brown
  blackWarm: "#2e2822",
  nose: "#171417",
  skin: "#d99b93",        // the pink of his muzzle freckles and inner ears
  eye: "#3c2214"
};

/* Fur, painted once and used as the bump and roughness map on every part of
   him. It is grey on purpose: the colour comes from the material, this only
   says where the coat lies flat and where it stands up. */
export function furTexture({ size = 512, strokes = 5200, length = 20 } = {}) {
  const { element, ctx } = canvas(size, size);
  // Near white, not mid grey: this is multiplied into the material's own
  // roughness, and a grey map halves it and turns the coat to satin.
  ctx.fillStyle = "#e4e4e4";
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = "round";
  for (let i = 0; i < strokes; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const run = length * (0.3 + Math.random());
    const lean = (Math.random() - 0.5) * 0.8;
    ctx.strokeStyle = Math.random() > 0.5
      ? `rgba(255,255,255,${0.03 + Math.random() * 0.09})`
      : `rgba(0,0,0,${0.03 + Math.random() * 0.10})`;
    ctx.lineWidth = 0.5 + Math.random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * run * 0.5, y + run * 0.55, x + lean * run, y + run);
    ctx.stroke();
  }
  return finish(element, { repeat: [3, 3], srgb: false });
}

/* A blob with a coat rather than an outline. The polygon is smoothed through
   its points and filled, then hairs are stamped along every edge in the same
   ink — which is the whole difference between a marking and a sticker. */
function smoothPolygon(ctx, points) {
  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.moveTo((points[0][0] + last[0]) / 2, (points[0][1] + last[1]) / 2);
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    ctx.quadraticCurveTo(current[0], current[1], (current[0] + next[0]) / 2, (current[1] + next[1]) / 2);
  }
  ctx.closePath();
}

function furredRegion(ctx, points, fill, { hair = 13, density = 0.32 } = {}) {
  ctx.fillStyle = fill;
  smoothPolygon(ctx, points);
  ctx.fill();

  // Hairs go out both ways from the boundary. The inward half lands on ink of
  // its own colour and disappears; the outward half is the ragged edge.
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const run = Math.hypot(dx, dy) || 1;
    const steps = Math.max(1, Math.round(run * density));
    for (let step = 0; step < steps; step += 1) {
      const t = (step + Math.random()) / steps;
      const px = a[0] + dx * t;
      const py = a[1] + dy * t;
      const nx = dy / run;
      const ny = -dx / run;
      const side = Math.random() > 0.5 ? 1 : -1;
      const reach = hair * (0.3 + Math.random() * 1.1) * side;
      const width = 1 + Math.random() * 2.4;
      ctx.beginPath();
      ctx.moveTo(px + (dx / run) * width, py + (dy / run) * width);
      ctx.lineTo(px - (dx / run) * width, py - (dy / run) * width);
      ctx.lineTo(px + nx * reach, py + ny * reach);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function speckle(ctx, x, y, radius, count, color, size = 3) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.sqrt(Math.random()) * radius;
    ctx.globalAlpha = 0.25 + Math.random() * 0.45;
    ctx.beginPath();
    ctx.ellipse(
      x + Math.cos(angle) * distance,
      y + Math.sin(angle) * distance,
      size * (0.4 + Math.random() * 0.8),
      size * (0.4 + Math.random() * 0.7),
      Math.random() * Math.PI, 0, Math.PI * 2
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* His head, unwrapped.

   The skull is a sphere, so the map is equirectangular and every marking is
   placed by the direction it faces rather than by pixels: `yaw` runs from 0
   straight ahead round to 180 at the back of the skull, positive toward his
   left; `pitch` is +90 at the crown and -90 under the jaw. Those two lines are
   the only thing `tucker.js` has to agree with, and it does — the eyes are
   seated by the same pair of angles. */
export function tuckerFaceTexture() {
  const width = 1024;
  const height = 512;
  const { element, ctx } = canvas(width, height);
  const U = (yaw) => (0.25 + yaw / 360) * width;
  const V = (pitch) => (0.5 - pitch / 180) * height;

  const wash = ctx.createLinearGradient(0, 0, 0, height);
  wash.addColorStop(0, "#f7f3ea");
  wash.addColorStop(0.45, TUCKER_COAT.white);
  wash.addColorStop(1, "#ddd5c6");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);

  // Two passes so a marking that runs off one edge of the map arrives back on
  // the other: the seam sits on his right cheek, and the patch round that ear
  // straddles it.
  for (const shift of [0, -width]) {
    const P = (yaw, pitch) => [U(yaw) + shift, V(pitch)];

    // The nape and the back of the skull, which run on into the black of his
    // back without a break.
    furredRegion(ctx, [
      P(104, 90), P(111, 55), P(116, 20), P(113, -20), P(108, -55), P(104, -90),
      P(250, -90), P(248, -50), P(256, 0), P(250, 45), P(248, 90)
    ], TUCKER_COAT.black, { hair: 16 });

    // The big patch: his left ear, his left eye, and the whole cheek under it.
    // The front edge is what the photographs are really about — it runs down
    // the middle of his forehead, bows in to take the eye, then swings out
    // along the jaw.
    furredRegion(ctx, [
      P(4, 92), P(8, 64), P(15, 42), P(10, 16), P(13, -4), P(22, -24), P(36, -40),
      P(58, -49), P(92, -50), P(126, -46), P(142, 0), P(138, 50), P(128, 92)
    ], TUCKER_COAT.black, { hair: 15 });

    // His right ear is black too, but only the ear: the cheek below it stays
    // white, so the patch is a small cap sitting behind that eye.
    furredRegion(ctx, [
      P(306, 92), P(316, 62), P(318, 42), P(306, 26), P(288, 20), P(264, 22),
      P(244, 32), P(238, 62), P(238, 92)
    ], TUCKER_COAT.black, { hair: 13 });

    // A warm brown breaking the black where the light catches it, so the coat
    // is not one flat ink.
    for (const [yaw, pitch, size] of [[62, 26, 130], [282, 58, 80]]) {
      const warm = ctx.createRadialGradient(U(yaw) + shift, V(pitch), 4, U(yaw) + shift, V(pitch), size);
      warm.addColorStop(0, "rgba(46,40,34,.5)");
      warm.addColorStop(1, "rgba(46,40,34,0)");
      ctx.fillStyle = warm;
      ctx.beginPath();
      ctx.arc(U(yaw) + shift, V(pitch), size, 0, Math.PI * 2);
      ctx.fill();
    }

    // The pink freckled skin round the eye that sits in the white, and a
    // dusting of it up the bridge of his nose.
    speckle(ctx, U(336) + shift, V(6), 46, 60, TUCKER_COAT.skin, 3.4);
    speckle(ctx, U(352) + shift, V(-26), 40, 34, TUCKER_COAT.skin, 2.6);

    // Sockets. The eyes themselves are modelled; this is only the shadow they
    // sit in, which is what stops them reading as beads stuck on a ball.
    for (const yaw of [24, 336]) {
      const socket = ctx.createRadialGradient(U(yaw) + shift, V(4), 2, U(yaw) + shift, V(4), 30);
      socket.addColorStop(0, "rgba(70,52,36,.42)");
      socket.addColorStop(1, "rgba(70,52,36,0)");
      ctx.fillStyle = socket;
      ctx.beginPath();
      ctx.arc(U(yaw) + shift, V(4), 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // The blaze is not flat white either — it has a shaded channel down the
    // middle of the forehead where the fur parts.
    const parting = ctx.createRadialGradient(U(-6) + shift, V(48), 4, U(-6) + shift, V(48), 96);
    parting.addColorStop(0, "rgba(196,186,170,.34)");
    parting.addColorStop(1, "rgba(196,186,170,0)");
    ctx.fillStyle = parting;
    ctx.beginPath();
    ctx.ellipse(U(-6) + shift, V(48), 44, 110, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  noise(ctx, 16);
  return finish(element);
}

/* The red webbing collar, with the black figures repeated along it and the
   worn edge where it has been buckled and unbuckled. Mapped round a torus, so
   the horizontal axis is the way round his neck. */
export function tuckerCollarTexture() {
  const width = 1024;
  const height = 128;
  const { element, ctx } = canvas(width, height);

  const weave = ctx.createLinearGradient(0, 0, 0, height);
  weave.addColorStop(0, "#7d1414");
  weave.addColorStop(0.2, "#c8221d");
  weave.addColorStop(0.55, "#e03a2c");
  weave.addColorStop(0.85, "#a81a17");
  weave.addColorStop(1, "#6d1010");
  ctx.fillStyle = weave;
  ctx.fillRect(0, 0, width, height);

  // The nylon's own ribbing.
  ctx.globalAlpha = 0.16;
  for (let x = 0; x < width; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? "#000" : "#fff";
    ctx.fillRect(x, 0, 2, height);
  }
  ctx.globalAlpha = 1;

  // The black motif: a paw between two bars, repeated the way a printed collar
  // repeats it.
  ctx.fillStyle = "#15100f";
  for (let i = 0; i < 16; i += 1) {
    const x = (i + 0.5) * (width / 16);
    ctx.fillRect(x - 34, height * 0.3, 8, height * 0.4);
    ctx.fillRect(x + 26, height * 0.3, 8, height * 0.4);
    ctx.beginPath();
    ctx.ellipse(x, height * 0.58, 12, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let toe = -1.5; toe <= 1.5; toe += 1) {
      ctx.beginPath();
      ctx.ellipse(x + toe * 9, height * 0.34, 4, 5.5, toe * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Edges, darkened and rubbed.
  const edge = ctx.createLinearGradient(0, 0, 0, height);
  edge.addColorStop(0, "rgba(0,0,0,.55)");
  edge.addColorStop(0.12, "rgba(0,0,0,0)");
  edge.addColorStop(0.88, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(0,0,0,.55)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, width, height);

  noise(ctx, 20);
  return finish(element, { repeat: [1, 1] });
}

/* The tag on the collar: a stamped disc with his name on it. */
export function tuckerTagTexture({ size = 256 } = {}) {
  const { element, ctx } = canvas(size, size);
  const half = size / 2;
  brushed(ctx, size, size, PLATE.silver);
  ctx.beginPath();
  ctx.arc(half, half, half * 0.86, 0, Math.PI * 2);
  ctx.strokeStyle = PLATE.silver.rule;
  ctx.lineWidth = size * 0.03;
  ctx.stroke();
  line(ctx, "TUCKER", half, half * 0.88, { width: size * 0.7, size: 74, weight: 780, ink: PLATE.silver.ink, lip: PLATE.silver.lip });
  line(ctx, "GOOD BOY", half, half * 1.28, {
    width: size * 0.6, size: 26, weight: 650, font: TEXT, tracking: 0.05, ink: PLATE.silver.soft, lip: PLATE.silver.lip
  });
  return finish(element);
}

/* What comes off him when he is made a fuss of: a heart and a paw print, in
   one map each, thrown as sprites that rise and fade. */
export function affectionTexture(kind = "heart", { size = 128 } = {}) {
  const { element, ctx } = canvas(size, size);
  const unit = size / 100;
  ctx.fillStyle = "#ffffff";
  ctx.translate(size / 2, size / 2);

  if (kind === "heart") {
    ctx.beginPath();
    ctx.moveTo(0, 34 * unit);
    ctx.bezierCurveTo(-46 * unit, 2 * unit, -34 * unit, -40 * unit, 0, -16 * unit);
    ctx.bezierCurveTo(34 * unit, -40 * unit, 46 * unit, 2 * unit, 0, 34 * unit);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 14 * unit, 24 * unit, 20 * unit, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y, lean] of [[-26, -16, -0.4], [-10, -30, -0.14], [10, -30, 0.14], [26, -16, 0.4]]) {
      ctx.beginPath();
      ctx.ellipse(x * unit, y * unit, 9 * unit, 12 * unit, lean, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finish(element, { srgb: false });
}

/* His muzzle, which is cream rather than white and freckled pink around the
   nose. Mapped on the same sphere convention as the head: the front of the
   muzzle sits a quarter of the way across, the underside at the bottom. */
export function tuckerMuzzleTexture() {
  const width = 512;
  const height = 256;
  const { element, ctx } = canvas(width, height);

  const wash = ctx.createLinearGradient(0, 0, 0, height);
  wash.addColorStop(0, "#f5f1e8");
  wash.addColorStop(0.6, TUCKER_COAT.white);
  wash.addColorStop(1, "#c9bfae");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);

  // Freckles, heaviest at the front and thinning back along the cheeks.
  speckle(ctx, width * 0.25, height * 0.44, 62, 90, TUCKER_COAT.skin, 3.6);
  speckle(ctx, width * 0.14, height * 0.5, 42, 40, TUCKER_COAT.skin, 3);
  speckle(ctx, width * 0.36, height * 0.5, 42, 40, TUCKER_COAT.skin, 3);
  speckle(ctx, width * 0.25, height * 0.28, 46, 26, TUCKER_COAT.skin, 2.4);

  // The dark lip line under the muzzle.
  const lip = ctx.createLinearGradient(0, height * 0.7, 0, height);
  lip.addColorStop(0, "rgba(24,20,24,0)");
  lip.addColorStop(1, "rgba(24,20,24,.85)");
  ctx.fillStyle = lip;
  ctx.fillRect(0, height * 0.7, width, height * 0.3);

  noise(ctx, 14);
  return finish(element);
}
