/* The hall itself: builds the room, hangs the exhibits along one rail, and
   turns pointers, wheels and keys into movement through it.

   There are two states and one transition between them. In `hall` you travel
   sideways past the pedestals. In `focus` one exhibit lifts off its plinth and
   turns under your finger while its record opens beside it. The camera is never
   driven directly — every frame it eases toward a target pose, which is what
   makes a flick, a tap and a keypress all feel like the same room. */

import * as THREE from "three";
import { buildHall } from "./accolades.js";
import { PALETTE, loadTeamLogos, setTextureQuality, waitForFonts } from "./textures.js";
import { PLINTH, buildExhibitObject, buildPedestal, initMaterials } from "./models.js";
import { studioEnvironment } from "./environment.js";
import { LAYOUT, buildRoom, buildTravellingLights, contactShadow, moodOf, planLayout, railPlace } from "./hall.js";
import { buildLockerRoom, buildLockerWall } from "./locker.js";
import { UNREFLECTED } from "./mirror.js";
import { buildTucker } from "./tucker.js";

const clamp = THREE.MathUtils.clamp;
const damp = THREE.MathUtils.damp;

const state = {
  mode: "intro",
  rail: 0,
  railTarget: 0,
  velocity: 0,
  dragging: false,
  pointerMoved: 0,
  focusIndex: -1,
  focusYaw: 0,
  focusPitch: 0,
  focusZoom: 1,
  lift: 0,
  intro: 1,
  lastIndex: -1,
  // What the nameplate is currently showing: a rail index, or "tucker". He is
  // a stop without being an exhibit, so the two cannot be the same number.
  lastStop: null,
  // The team locker: which manager's wall is open, which piece of it is being
  // inspected, and where the viewer has panned and zoomed the wall itself.
  lockerId: null,
  lockerIndex: -1,
  lockerPanX: 0,
  lockerPanY: 0,
  lockerWallZoom: 1,
  // The mascot sitting between the Champions and the Hall of Fame. `petFocus`
  // is whether the viewer has crouched down to him; `pet` is how far the
  // camera has actually got, so leaving him is a glide rather than a cut.
  petFocus: false,
  pet: 0
};

const IN_LOCKER = (mode) => mode === "locker" || mode === "lockerFocus";

/* Small screens, and the subset of them that are phones held upright.

   `isNarrow` is the HUD's long-standing breakpoint: below it the chrome is
   measured for a phone.

   `isUpright` is narrower still, narrow AND taller than it is wide, and it is
   what the room reshapes itself around: the drag axis in the hall, the fold of a
   locker wall, where the record sheet opens. A phone on its side is a short,
   wide rectangle, which wants exactly what a desktop wants and none of what a
   phone held upright does, so it is not upright and nothing changes for it.
   Above the breakpoint, neither is ever true and nothing changes at all. */
const NARROW_AT = 860;
const isNarrow = () => innerWidth <= NARROW_AT;
const isUpright = () => isNarrow() && innerHeight > innerWidth;
// A locker wall is folded for any screen that is taller than it is wide, however
// big it is: nothing about it is being held in one hand.
const isTall = () => innerHeight > innerWidth;

const dom = {};
let hall;
let layout;
let scene;
let camera;
let renderer;
let lights;
let focusFill;
let raycaster;
let hallGroup;
let hallFog;
let room;
let lockerRoom;
let lockerWall = null;
let tucker = null;
// Where he sits on the rail: halfway between the last champion and the first
// manager, which is the gap the arch stands in.
let tuckerRail = -1;
let exhibits = [];
let quality;
const pointer = new THREE.Vector2();
// Where the mouse is, kept whether or not anything is being dragged, so the
// cursor can tell you the dog is a thing you may touch.
const hoverPointer = new THREE.Vector2();
let hovering = false;
let overTucker = false;
const camTarget = { position: new THREE.Vector3(), look: new THREE.Vector3() };
const lookAt = new THREE.Vector3();
// Where the lights have got to on their way to whatever is in front of you.
const litSpot = new THREE.Vector3();
const litTarget = new THREE.Vector3();
// How far the viewer is leaning toward the mouse, which is what makes the
// silver move.
const glance = new THREE.Vector2();

/* ------------------------------------------------------------------- setup */

/* What this device is asked for. A weak phone gets one layer of polish instead
   of two, half-size plates, a smaller shadow and no second drawing of the room
   in the floor; everything stands where it stood. `?tier=light` and `?tier=full`
   override the guess, for looking at both on one machine. */
function detectQuality() {
  const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 820;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  const forced = new URLSearchParams(location.search).get("tier");
  const light = forced ? forced === "light" : mobile && (cores <= 4 || memory <= 4);
  return {
    light,
    // Someone who has asked the system for less motion should not be handed a
    // room where every object sways.
    calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
    pixelRatio: light ? 1.5 : 2,
    shadowMap: light || mobile ? 1024 : 2048,
    mirror: light ? 0 : mobile ? 0.35 : 0.5,
    // A phone framing a locker sees a finger of its floor, which is not worth a second drawing.
    lockerMirror: light || mobile ? 0 : 0.5,
    fur: light ? 0 : mobile ? 7 : 12,
    textureDetail: light ? 0.5 : mobile ? 0.75 : 1,
    anisotropy: light ? 2 : 8,
    steady: Boolean(forced)
  };
}

/* The guess can be wrong, and a wrong guess is a room that stutters. So the
   first thing the loop does with its time is watch it: a run of slow frames
   takes a step down in resolution, and when there is no more of that to give,
   the reflection goes. */
const pace = { frames: 0, spent: 0 };

function keepPace(elapsed) {
  // A tab coming back from the background is not a slow frame.
  if (quality.steady || elapsed > 0.5 || state.mode === "intro") return;
  pace.frames += 1;
  pace.spent += elapsed;
  if (pace.frames < 50) return;
  const average = pace.spent / pace.frames;
  pace.frames = 0;
  pace.spent = 0;
  if (average < 1 / 42) return;
  const ratio = renderer.getPixelRatio();
  if (ratio > 1) {
    quality.pixelRatio = Math.max(1, ratio * 0.8);
    onResize();
  } else {
    [room, lockerRoom].forEach((place) => {
      if (place.mirror) place.mirror.dispose();
      place.mirror = null;
    });
  }
}

/* The season being played lives on its own page, not in league-data.js, which
   only holds finished seasons. The hall counts it as far as it has got — its
   games toward the single-game marks, the career totals and the streaks, the
   same as the record book does — so every week posted there shows up here with
   nothing else to update: read the page's `teams` and `results` blocks the way
   the newsletter does. If the page is missing or unreadable the hall is built
   from the archives alone. */
function readBlock(src, name) {
  const decl = new RegExp(`const\\s+${name}\\s*=\\s*`).exec(src);
  if (!decl) return null;
  const start = decl.index + decl[0].length;
  const open = src[start];
  if (open !== "{" && open !== "[") return null;
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let quote = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) {
      return new Function(`"use strict"; return (${src.slice(start, i + 1)});`)();
    }
  }
  return null;
}

async function loadLiveSeason(data) {
  const year = Math.max(...data.seasons.map((season) => season.year)) + 1;
  try {
    const response = await fetch(`${year}.html`);
    if (!response.ok) return null;
    const src = await response.text();
    const teams = readBlock(src, "teams");
    const results = readBlock(src, "results");
    // How long the regular season runs, so the lockers can tell when it is over
    // and the scoring title and the best record are settled.
    const weeks = /const\s+REGULAR_WEEKS\s*=\s*(\d+)/.exec(src);
    return teams && results ? { year, teams, results, regularWeeks: weeks ? Number(weeks[1]) : null } : null;
  } catch (error) {
    return null;
  }
}

async function boot() {
  cacheDom();

  if (!window.LEAGUE_DATA && typeof LEAGUE_DATA === "undefined") {
    fail("The league record didn't load.");
    return;
  }

  const data = window.LEAGUE_DATA || LEAGUE_DATA;
  hall = buildHall({ ...data, liveSeason: await loadLiveSeason(data) });
  /* Which way the gallery runs is settled here, once, because the room is built
     around it: a corridor and a shaft are different buildings, not two views of
     one. Turning the phone afterwards refolds a locker wall but leaves the hall
     as it was built — the rail's own axis follows the room, so the swipe and
     the exhibits always agree, which is the whole point of having two. */
  layout = planLayout(hall, { vertical: isUpright() });

  const canvas = dom.canvas;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (error) {
    fail("This device can't open WebGL, so the hall can't be rendered.");
    return;
  }
  if (!renderer.getContext()) {
    fail("This device can't open WebGL, so the hall can't be rendered.");
    return;
  }

  quality = detectQuality();
  quality.anisotropy = Math.min(quality.anisotropy, renderer.capabilities.getMaxAnisotropy());
  // Khronos Neutral leaves a colour the colour it was painted, which is what a
  // wall of team crests needs, and only bends the highlights.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  setTextureQuality(quality);
  // Both gates for the same reason: every texture here is painted once, on a
  // canvas, synchronously. A font or a logo that arrives afterwards is too late
  // to appear in one.
  await Promise.all([waitForFonts(), loadTeamLogos()]);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04060c);
  hallFog = new THREE.Fog(0x04060c, 13, 34);
  scene.fog = hallFog;

  // A long lens. The exhibit fills the frame from far enough back that it keeps
  // its proportions, and its neighbours stand at the edges of the picture.
  camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.3, 90);
  camera.layers.enable(UNREFLECTED);

  const envMap = studioEnvironment(renderer);
  initMaterials({ envMap, quality });

  hallGroup = new THREE.Group();
  scene.add(hallGroup);
  room = buildRoom(hallGroup, hall, layout);
  buildExhibits();
  buildMascot();
  buildRailStops();
  lockerRoom = buildLockerRoom(scene);
  lights = buildTravellingLights(hallGroup, quality, { vertical: layout.vertical });
  focusFill = new THREE.PointLight(0xffffff, 0, 0, 2);
  scene.add(focusFill);

  raycaster = new THREE.Raycaster();

  buildHud();
  bindInput();
  if (dom.petCount) {
    const known = loadPats();
    dom.petCount.textContent = known === 1 ? "1 pat" : `${known.toLocaleString()} pats`;
  }
  applyDeepLink();

  addEventListener("resize", onResize);
  onResize();
  litSpot.copy(railToPlace(state.rail));
  updateCameraTarget(SNAP);

  /* A console handle for tuning the room and for driving it from a headless
     browser. Nothing in the page reads it. `camTarget`/`lookAt` are the poses
     the camera is easing toward — useful because at a low frame rate the
     camera can be a long way behind them. */
  window.__hall = {
    scene, camera, renderer, exhibits, state, hall, layout,
    camTarget, lookAt, settle, goTo, focus: focusExhibit, exitFocus,
    openLocker, closeLocker, focusLockerItem, exitLockerFocus,
    lockerWall: () => lockerWall,
    lockerRoom: () => lockerRoom,
    tucker: () => tucker,
    pet: petTucker
  };

  dom.stage.classList.add("ready");
  renderer.setAnimationLoop(tick);
  // Nothing is drawn for a tab nobody is looking at.
  document.addEventListener("visibilitychange", () => renderer.setAnimationLoop(document.hidden ? null : tick));

  // Nothing to press: the splash covered the build, and the camera's dolly-in
  // plays underneath it as it fades.
  enterHall();
}

function fail(message) {
  dom.loader.classList.add("failed");
  dom.loaderNote.textContent = message;
}

function cacheDom() {
  const id = (name) => document.getElementById(name);
  Object.assign(dom, {
    stage: id("stage"),
    canvas: id("scene"),
    loader: id("loader"),
    loaderNote: id("loaderNote"),
    loaderExit: id("loaderExit"),
    top: document.querySelector("#hud .top"),
    bottom: document.querySelector("#hud .bottom"),
    label: id("label"),
    labelWing: id("labelWing"),
    labelTitle: id("labelTitle"),
    labelSub: id("labelSub"),
    hint: id("hint"),
    wings: id("wings"),
    progress: id("progress"),
    prev: id("prevItem"),
    next: id("nextItem"),
    sheet: id("sheet"),
    sheetWing: id("sheetWing"),
    sheetTitle: id("sheetTitle"),
    sheetSub: id("sheetSub"),
    sheetBlurb: id("sheetBlurb"),
    sheetStats: id("sheetStats"),
    sheetLinks: id("sheetLinks"),
    sheetClose: id("sheetClose"),
    counter: id("counter"),
    summary: id("summary"),
    wipe: id("wipe"),
    wipeCrest: id("wipeCrest"),
    wipeLabel: id("wipeLabel"),
    lockerBack: id("lockerBack"),
    lockerBackLabel: id("lockerBackLabel"),
    lockerHint: id("lockerHint"),
    petCard: id("petCard"),
    petLine: id("petLine"),
    petCount: id("petCount"),
    petButton: id("petButton"),
    petExit: id("petExit")
  });
}

/* --------------------------------------------------------------- exhibits */

function buildExhibits() {
  exhibits = hall.rail.map((item, index) => {
    const place = railPlace(layout, layout.positions[index]);
    const stand = new THREE.Group();
    stand.position.set(place.x, place.y, place.z);

    const pedestal = buildPedestalFor(item);
    const riser = new THREE.Group();
    riser.position.y = pedestal.userData.topY;
    const pivot = new THREE.Group();
    const spinner = new THREE.Group();

    const object = buildExhibitObject(item);
    spinner.add(object);

    /* Measure what was actually built rather than trusting a hand-set radius.
       Half-width is the diagonal of the footprint, not the width face-on,
       because the exhibit turns under the viewer's finger and has to stay in
       frame all the way round. */
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const size = bounds.getSize(new THREE.Vector3());
    const middle = bounds.getCenter(new THREE.Vector3());
    pivot.add(spinner);
    riser.add(pivot);

    stand.add(contactShadow(PLINTH.width * 1.34), pedestal, riser);
    hallGroup.add(stand);

    stand.userData.exhibitIndex = index;
    return {
      item,
      index,
      stand,
      pedestal,
      riser,
      pivot,
      spinner,
      object,
      // Where the exhibit stands, and how far along the rail that is. In a
      // corridor the two are the same number; in a shaft they are not.
      place,
      along: layout.positions[index],
      focusHeight: middle.y,
      focusHalfWidth: Math.hypot(size.x, size.z) / 2,
      focusHalfHeight: size.y / 2,
      stars: object.userData.stars || [],
      sway: object.userData.faceForward ? 0.07 : 0.2,
      idlePhase: Math.random() * Math.PI * 2
    };
  });
}

/* ------------------------------------------------------------------ mascot */

/* Tucker sits in the gap between the Champions and the Hall of Fame — the one
   place in the hall wide enough for something that is not on a pedestal, and
   the threshold the arch already marks.

   He is not an exhibit: he has no rail index of his own, no record sheet and
   no place in the wing counts. What he has is a fractional spot on the rail
   between the two wings, which is all the camera needs to be able to stop at
   him, and a hit sphere, which is all a fingertip needs to be able to reach
   him. */
function buildMascot() {
  const managers = hall.wings.findIndex((wing) => wing.id === "hall");
  if (managers < 1) return;
  // The last champion and the first manager, with the arch between them.
  const before = hall.wings[managers].start - 1;
  if (before < 0 || before + 1 >= exhibits.length) return;

  tuckerRail = before + 0.5;
  // He stands in the gap between two wings, wherever that gap has ended up: on
  // the floor of the corridor, or on his own shelf partway down the shaft.
  const spot = railToPlace(tuckerRail);
  tucker = buildTucker({
    x: spot.x,
    y: spot.y,
    z: LAYOUT.itemZ - (layout.vertical ? 0.16 : 0),
    quality
  });
  hallGroup.add(tucker.group);
}

/* Where the rail is allowed to come to rest, and the coordinate a drag is
   actually measured in.

   The rail is indexed by exhibit, and that index is not evenly spaced on the
   floor: one index unit is a pedestal's width everywhere except at a wing
   boundary, where the same unit spans the whole gap the arch stands in.
   Tucker stands in the middle of one of those gaps, half an index from the
   champion on one side and the first manager on the other.

   Measured in indices he is therefore half the size of a target that every
   other stop is, and a flick with any momentum in it steps clean over him —
   which is exactly what it did. So a drag is worked out in stop space, where
   every stop is one unit from the next, and converted back to the index the
   rest of the room reads. Nothing else has to know. */
let railStops = [];

function buildRailStops() {
  railStops = exhibits.map((exhibit, index) => index);
  if (tuckerRail >= 0) railStops.push(tuckerRail);
  railStops.sort((a, b) => a - b);
}

function railToStop(rail) {
  const last = railStops.length - 1;
  if (last < 1) return rail;
  // Outside the ends the two spaces run at the same rate, so the rubber band
  // past the last pedestal behaves the way it always did.
  if (rail <= railStops[0]) return rail - railStops[0];
  if (rail >= railStops[last]) return last + (rail - railStops[last]);
  for (let i = 0; i < last; i += 1) {
    const from = railStops[i];
    const to = railStops[i + 1];
    if (rail <= to) return i + (rail - from) / (to - from);
  }
  return last;
}

function stopToRail(stop) {
  const last = railStops.length - 1;
  if (last < 1) return stop;
  if (stop <= 0) return railStops[0] + stop;
  if (stop >= last) return railStops[last] + (stop - last);
  const low = Math.floor(stop);
  return THREE.MathUtils.lerp(railStops[low], railStops[low + 1], stop - low);
}

function snapRail(rail) {
  if (railStops.length < 2) return clamp(Math.round(rail), 0, Math.max(0, exhibits.length - 1));
  return stopToRail(clamp(Math.round(railToStop(rail)), 0, railStops.length - 1));
}

function stepRail(from, direction) {
  if (railStops.length < 2) return clamp(Math.round(from) + direction, 0, exhibits.length - 1);
  return stopToRail(clamp(Math.round(railToStop(from)) + direction, 0, railStops.length - 1));
}

/* Whether the rail has come to rest on him rather than on a pedestal. His stop
   is half an index from each neighbour, so a quarter either way is his. */
function atTucker() {
  return Boolean(tucker) && Math.abs(state.rail - tuckerRail) < 0.25;
}

/* Petting him. The camera crouches to his level, he reacts, and the HUD swaps
   the exhibit label for his card. Petting him again while already down there
   just pets him again — which is the point of him. */
function petTucker() {
  if (!tucker || state.mode === "intro" || IN_LOCKER(state.mode)) return;
  if (state.mode === "focus") exitFocus();
  state.petFocus = true;
  state.rail = tuckerRail;
  state.railTarget = tuckerRail;
  state.velocity = 0;
  dom.stage.classList.add("petting");
  measureCard();
  dom.hint.classList.remove("show");
  if (history.replaceState) history.replaceState(null, "", "#tucker");

  const reaction = tucker.pet();
  storePats();
  showPetCard(reaction);
  if (state.lastStop === "tucker") showMascotPlate();
}

function leavePet() {
  if (!state.petFocus) return;
  state.petFocus = false;
  dom.stage.classList.remove("petting");
  state.railTarget = tuckerRail;
  state.lastStop = null;
}

/* The pat count is his, not the browser's, so it survives a reload the way a
   scoreboard would. A browser that refuses storage simply forgets him. */
const PAT_KEY = "sluh-tucker-pats";
let pats = 0;

function loadPats() {
  try {
    pats = Math.max(0, parseInt(localStorage.getItem(PAT_KEY), 10) || 0);
  } catch (error) {
    pats = 0;
  }
  return pats;
}

function storePats() {
  pats = loadPats() + 1;
  try {
    localStorage.setItem(PAT_KEY, String(pats));
  } catch (error) {
    // Private browsing. He still enjoyed it.
  }
}

const PET_LINES = [
  "Tucker leans into it.",
  "Tail going like a metronome.",
  "He tips his head at you.",
  "Ears up. Fully committed.",
  "He would like this to continue.",
  "Good boy. Certified.",
  "He has decided you are his favourite."
];

function showPetCard(reaction) {
  if (!dom.petLine) return;
  const line = reaction && reaction.bow
    ? "Play bow. He wants the ball."
    : PET_LINES[Math.floor(Math.random() * PET_LINES.length)];
  dom.petLine.textContent = line;
  dom.petCount.textContent = pats === 1 ? "1 pat" : `${pats.toLocaleString()} pats`;
  dom.petCard.classList.remove("pop");
  // Restart the animation rather than letting a second pat land silently.
  void dom.petCard.offsetWidth;
  dom.petCard.classList.add("pop");
}

// A pillar is most of a plinth already, and a plaque has to land at reading
// height; the plinth under each exhibit is cut to suit what stands on it.
const PLINTH_HEIGHT = { cup: 0.72, pillar: 0.82, plaque: 0.96, toilet: 0.78 };

function buildPedestalFor(item) {
  return buildPedestal(item, { height: PLINTH_HEIGHT[item.kind] });
}

/* ------------------------------------------------------------------ camera */

/* How far along the rail a fractional index is. A point in the room comes from
   handing this to `railPlace`; the number itself is what the travelling lights
   ride. */
function railToAlong(t) {
  const clamped = clamp(t, 0, exhibits.length - 1);
  const low = Math.floor(clamped);
  const high = Math.min(exhibits.length - 1, low + 1);
  const fraction = clamped - low;
  return THREE.MathUtils.lerp(layout.positions[low], layout.positions[high], fraction);
}

/* Where the camera's own position on the rail is, in the room. */
const railSpot = {};

function railToPlace(t) {
  return railPlace(layout, railToAlong(t), railSpot);
}

/* Framing the walk.

   The exhibit and its plinth are fitted, top to toe, between the bar across the
   top and the plate along the bottom, whatever shape that leaves. One height is
   used for all of them so that the camera holds its distance the whole way down
   the hall. */
const STAND_HEIGHT = 2.86;
const band = { top: 80, bottom: 200, card: 200 };

function measureHud() {
  band.top = dom.top.offsetHeight;
  band.bottom = dom.bottom.offsetHeight;
  measureCard();
}

/* His card stands under him on a small screen and beside him on a wide one. */
function measureCard() {
  if (dom.petCard.offsetHeight) band.card = innerWidth < 1080 ? dom.petCard.offsetHeight + 28 : 96;
}

// Worked out every frame, so each is one object refilled rather than a new one.
const walk = { distance: 8, aim: 1.4 };
const framing = { distance: 12, offsetX: 0, offsetY: 0 };

function walkFraming() {
  const free = Math.max(120, innerHeight - band.top - band.bottom - (isNarrow() ? 18 : 34));
  const perMetre = Math.min(free / STAND_HEIGHT, (innerWidth * 0.86) / 1.5);
  const visible = innerHeight / perMetre;
  walk.distance = visible / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + 0.6;
  // The middle of the stand goes to the middle of what is free.
  walk.aim = STAND_HEIGHT / 2 - 0.03 - ((band.bottom - band.top) / 2) / perMetre;
  return walk;
}

/* Framing an inspected exhibit.

   The HUD does not leave the exhibit the whole screen: the record sheet takes a
   column down the right of a desktop or the lower part of a phone, and the back
   button and wordmark sit across the top. So the framing works out the
   rectangle of screen that is actually free, pushes the camera back until the
   object fits inside that rectangle rather than inside the viewport, and aims
   so it lands in the middle of it.

   The camera stays level — it shifts rather than tilts — because tilting to
   place an object skews it, and a trophy you are turning in your hands should
   not lean as you turn it. */
function focusFraming(halfWidth, halfHeight) {
  const narrow = isUpright();
  const pad = isNarrow() ? 14 : 24;

  // The top chrome, and whatever the sheet is currently covering.
  const topChrome = isNarrow() ? 62 : 72;
  const sheetHeight = dom.sheet.offsetHeight || innerHeight * 0.46;
  const sheetWidth = dom.sheet.offsetWidth || 372;

  const left = pad;
  const right = narrow ? innerWidth - pad : innerWidth - sheetWidth - 32 - pad;
  const top = topChrome + pad;
  const bottom = narrow ? innerHeight - sheetHeight - pad : innerHeight - pad;
  const bandWidth = Math.max(140, right - left);
  const bandHeight = Math.max(140, bottom - top);

  const vertical = THREE.MathUtils.degToRad(camera.fov);
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);

  /* Fit into the free rectangle, not the viewport: the object subtends only
     that fraction of the frame, in each direction independently.

     Turning the exhibit sweeps a cylinder of radius `reach`, and the near
     face of that cylinder is what the perspective makes largest — a trophy
     fitted at its centre plane still overruns the frame by the depth of its
     own handles. So each fit is measured to the near face and the reach is
     added back. */
  const reach = halfWidth;
  const fitHeight = halfHeight / (Math.tan(vertical / 2) * (bandHeight / innerHeight)) + reach;
  const fitWidth = reach / (Math.tan(horizontal / 2) * (bandWidth / innerWidth)) + reach;
  const distance = Math.max(fitHeight, fitWidth) * 1.06 * state.focusZoom;

  const visibleHeight = 2 * distance * Math.tan(vertical / 2);
  const visibleWidth = visibleHeight * camera.aspect;

  // Shift the level camera so the object projects onto the middle of the band.
  framing.distance = distance;
  framing.offsetX = (0.5 - (left + right) / 2 / innerWidth) * visibleWidth;
  framing.offsetY = ((top + bottom) / 2 / innerHeight - 0.5) * visibleHeight;
  return framing;
}

/* Framing the locker wall. Same near-face reasoning as an inspected exhibit,
   but the thing being fitted is the whole wall, and there is no record sheet
   covering the screen — only the top bar and the strip of HUD along the
   bottom. Whatever will not fit is reachable by dragging. */
function wallFraming() {
  const narrow = isNarrow();
  const pad = narrow ? 12 : 24;
  const bandWidth = Math.max(160, innerWidth - pad * 2);
  const bandHeight = Math.max(160, innerHeight - (narrow ? LOCKER_CHROME.narrow : LOCKER_CHROME.wide));
  const centreY = (narrow ? 84 : 92) + bandHeight / 2;

  const vertical = THREE.MathUtils.degToRad(camera.fov);
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
  // A wall does not turn, so the only depth in front of its centre is its own
  // thickness — using the width here pushed the camera into the next room.
  const reach = lockerWall.size.z / 2;
  const fitHeight = lockerWall.size.y / 2 / (Math.tan(vertical / 2) * (bandHeight / innerHeight)) + reach;
  const fitWidth = lockerWall.size.x / 2 / (Math.tan(horizontal / 2) * (bandWidth / innerWidth)) + reach;
  // Both shapes are framed whole. The folded wall is folded precisely so that it
  // can be: a case you have to scroll is a case you cannot take in.
  const distance = Math.max(fitHeight, fitWidth) * 1.01 / state.lockerWallZoom;

  const visibleHeight = 2 * distance * Math.tan(vertical / 2);
  framing.distance = distance;
  framing.offsetX = 0;
  framing.offsetY = (centreY / innerHeight - 0.5) * visibleHeight;
  return framing;
}

/* What the locker's own chrome takes off the screen: the top bar, and the hint
   pill along the bottom. Nothing else is on it since the team bar came off, and
   every pixel counted back here is a bigger pennant. */
const LOCKER_CHROME = { narrow: 152, wide: 168 };

/* How far the wall may be dragged from that resting frame. Both shapes are
   framed whole, so there is never anything off screen to reach for and the drag
   is only ever a nudge around the room. */
const WALL_PAN = { x: 3.2, y: 2.6 };

/* Crouching to him. The hall pose is worked out as usual and then bent toward
   his eye level by however far into petting we are, so approaching him and
   leaving him are the same glide run in opposite directions — and a drag part
   way through hands the camera straight back to the rail. */
const petPose = { position: new THREE.Vector3(), look: new THREE.Vector3() };

function applyPetFraming() {
  if (!tucker || state.pet < 0.001) return;
  // From the plate on his dais to the tips of his ears, in whatever his card
  // leaves free.
  const free = Math.max(120, innerHeight - band.top - band.card - 24);
  const perMetre = Math.min(free / 1.46, innerWidth / 1.5);
  const distance = innerHeight / perMetre / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + 0.5;
  const look = tucker.daisTop + 0.31 - ((band.card - band.top) / 2) / perMetre;
  petPose.position.set(tucker.x + distance * (isUpright() ? 0.02 : 0.1), look + distance * 0.12, tucker.z + distance);
  petPose.look.set(tucker.x, look, tucker.z);
  camTarget.position.lerp(petPose.position, state.pet);
  camTarget.look.lerp(petPose.look, state.pet);
}

// A step long enough that everything damped arrives in it.
const SNAP = 60;

function updateCameraTarget(dt) {
  if (state.mode === "lockerFocus" && lockerWall && lockerWall.items[state.lockerIndex]) {
    const holder = lockerWall.items[state.lockerIndex];
    const frame = holder.userData.frame;
    const present = holder.userData.present;
    focusFraming(frame.halfWidth, frame.halfHeight);
    // A pennant is a small thing. Fitting it to the frame the way a trophy is
    // fitted blows it up until its neighbours crowd in around it, so nothing
    // comes closer than arm's length.
    const distance = Math.max(framing.distance, 2.4 * state.focusZoom);
    const { offsetX, offsetY } = framing;
    const shownY = frame.centre.y + present.lift;
    const shownZ = frame.centre.z + present.push;
    camTarget.position.set(frame.centre.x + offsetX, shownY + offsetY, shownZ + distance);
    camTarget.look.set(frame.centre.x + offsetX, shownY + offsetY, shownZ);
  } else if (state.mode === "locker" && lockerWall) {
    // The wall's centre is measured in world space, origin included, so it is
    // used as it comes.
    const { distance, offsetX, offsetY } = wallFraming();
    const x = lockerWall.centre.x + state.lockerPanX + offsetX;
    const y = lockerWall.centre.y + state.lockerPanY + offsetY;
    camTarget.position.set(x, y, lockerWall.centre.z + distance);
    camTarget.look.set(x, y, lockerWall.centre.z);
  } else if (state.mode === "focus" && exhibits[state.focusIndex]) {
    const exhibit = exhibits[state.focusIndex];
    // An exhibit's own base, wherever the rail put it, plus everything that
    // stands on top of it.
    const centerY = exhibit.place.y + exhibit.pedestal.userData.topY + state.lift + exhibit.focusHeight;
    const { distance, offsetX, offsetY } = focusFraming(exhibit.focusHalfWidth, exhibit.focusHalfHeight);
    const axisY = centerY + offsetY;
    camTarget.position.set(exhibit.place.x + offsetX, axisY, LAYOUT.itemZ + distance);
    camTarget.look.set(exhibit.place.x + offsetX, axisY, LAYOUT.itemZ);
  } else {
    const spot = railToPlace(state.rail);
    // The camera leans into a flick, which reads as momentum without moving
    // the exhibits themselves — down the corridor, or down the shaft.
    const lean = clamp(state.velocity * 0.14, -0.7, 0.7);
    const ease = state.intro * state.intro;
    const { distance, aim } = walkFraming();
    // A little above what it looks at, so there is floor to see things
    // reflected in.
    const eye = spot.y + aim + distance * 0.062 + glance.y * 0.14 + ease * 0.9;
    const look = spot.y + aim + ease * 0.5;
    const z = LAYOUT.itemZ + distance + ease * 3.4;
    if (layout.vertical) {
      camTarget.position.set(spot.x, eye - lean * 0.4, z);
      camTarget.look.set(spot.x, look - lean * 1.1, LAYOUT.itemZ);
    } else {
      camTarget.position.set(spot.x + lean * 0.4 + glance.x * 0.42, eye, z);
      camTarget.look.set(spot.x + lean * 1.1, look, LAYOUT.itemZ);
    }
    applyPetFraming();
  }

  const speed = state.mode === "focus" ? 5.4 : 4.2;
  camera.position.x = damp(camera.position.x, camTarget.position.x, speed, dt);
  camera.position.y = damp(camera.position.y, camTarget.position.y, speed, dt);
  camera.position.z = damp(camera.position.z, camTarget.position.z, speed, dt);
  lookAt.x = damp(lookAt.x, camTarget.look.x, speed, dt);
  lookAt.y = damp(lookAt.y, camTarget.look.y, speed, dt);
  lookAt.z = damp(lookAt.z, camTarget.look.z, speed, dt);
  camera.lookAt(lookAt);
}

/* -------------------------------------------------------------------- loop */

let previous = performance.now();

function tick(now) {
  const elapsed = (now - previous) / 1000;
  previous = now;
  keepPace(elapsed);
  advance(Math.min(0.05, Math.max(0, elapsed)), now / 1000);
  draw();
}

/* Runs the room forward until everything that eases has arrived, then draws it
   once. Only a headless browser needs this. */
function settle(seconds = 5) {
  const time = performance.now() / 1000;
  for (let t = 0; t < seconds; t += 1 / 30) advance(1 / 30, time);
  draw();
}

function draw() {
  const { mirror, floor } = IN_LOCKER(state.mode) ? lockerRoom : room;
  if (mirror) mirror.render(renderer, scene, camera, floor);
  renderer.render(scene, camera);
}

function advance(dt, time) {
  if (state.mode !== "intro") {
    state.intro = damp(state.intro, 0, 2.4, dt);
  }

  if (state.mode === "hall") {
    if (!state.dragging) {
      state.rail = damp(state.rail, state.railTarget, 6.5, dt);
      state.velocity = damp(state.velocity, 0, 6, dt);
    }
  }
  const leaning = hovering && !quality.calm && !state.dragging && state.mode === "hall";
  glance.x = damp(glance.x, leaning ? hoverPointer.x : 0, 2.2, dt);
  glance.y = damp(glance.y, leaning ? hoverPointer.y : 0, 2.2, dt);

  // Damped here rather than below the locker branch so that stepping through a
  // door while crouched at him does not leave the camera half way to him when
  // you come back out.
  state.pet = damp(state.pet, state.petFocus && state.mode === "hall" ? 1 : 0, 4.2, dt);

  // The fill rides just off the camera's shoulder, so it lights whatever face
  // the viewer has turned toward themselves.
  const inspecting = state.mode === "focus" || state.mode === "lockerFocus";
  focusFill.intensity = damp(focusFill.intensity, inspecting ? 7 : 0, 4, dt);

  if (IN_LOCKER(state.mode)) {
    updateLocker(dt, time);
    updateCameraTarget(dt);
    focusFill.position.set(camera.position.x - 1.2, camera.position.y + 0.9, camera.position.z);
    return;
  }

  state.lift = damp(state.lift, state.mode === "focus" ? LIFT : 0, 5, dt);

  updateExhibits(dt, time);
  updateMascot(dt, time);
  updateCameraTarget(dt);
  focusFill.position.set(camera.position.x - 1.2, camera.position.y + 0.9, camera.position.z);

  const current = nearestIndex();
  state.lastIndex = current;
  // The nameplate follows the stop, not the nearest pedestal: standing at
  // Tucker, the plate is his.
  const stop = atTucker() && state.mode !== "focus" ? "tucker" : current;
  if (stop !== state.lastStop) {
    state.lastStop = stop;
    if (stop === "tucker") showMascotPlate();
    else onCurrentChanged(current);
  }

  // The lights walk to whatever is in front of you a beat behind you, and to
  // the dog like anybody else.
  const atDog = stop === "tucker";
  if (atDog) litTarget.set(tucker.x, tucker.y, tucker.z);
  else litTarget.copy(exhibits[current].place);
  const step = 1 - Math.exp(-dt * 5.5);
  litSpot.lerp(litTarget, step);
  lights.update(litSpot, moodOf(exhibits[current].item.wing).key, step);
  room.follow(layout.vertical ? -litSpot.y : litSpot.x, layout.spacing);
}

// How far an exhibit rises off its plinth to be looked at.
const LIFT = 0.3;
// How far along the rail from the camera anything is still in the picture.
const SIGHT = 9;

function updateExhibits(dt, time) {
  const eye = layout.vertical ? -camera.position.y : camera.position.x;

  exhibits.forEach((exhibit, index) => {
    exhibit.stand.visible = Math.abs(exhibit.along - eye) < SIGHT;
    if (!exhibit.stand.visible) return;

    const focused = state.mode === "focus" && index === state.focusIndex;

    if (focused) {
      exhibit.spinner.rotation.y = damp(exhibit.spinner.rotation.y, state.focusYaw, 9, dt);
      exhibit.pivot.rotation.x = damp(exhibit.pivot.rotation.x, state.focusPitch, 9, dt);
      exhibit.riser.position.y = damp(
        exhibit.riser.position.y,
        exhibit.pedestal.userData.topY + state.lift,
        5,
        dt
      );
    } else {
      // Idle: a slow sway, so the room is never still but nothing ever spins
      // away from you.
      const sway = quality.calm ? 0 : Math.sin(time * 0.32 + exhibit.idlePhase) * exhibit.sway;
      exhibit.spinner.rotation.y = damp(exhibit.spinner.rotation.y, sway, 2.2, dt);
      exhibit.pivot.rotation.x = damp(exhibit.pivot.rotation.x, 0, 4, dt);
      exhibit.riser.position.y = damp(exhibit.riser.position.y, exhibit.pedestal.userData.topY, 4, dt);
    }

    if (!quality.calm) exhibit.stars.forEach((star, i) => { star.rotation.y = Math.sin(time * 0.9 + i) * 0.7; });
  });
}

// Whether the hall has already introduced him. It points him out once.
let metTucker = false;

/* Tucker, every frame he is anywhere near. He is culled by distance down the
   hall rather than by rail index, because he does not have one. */
function updateMascot(dt, time) {
  if (!tucker) return;
  const distance = layout.vertical
    ? Math.abs(camera.position.y - tucker.y)
    : Math.abs(camera.position.x - tucker.x);
  tucker.group.visible = distance < SIGHT;
  tucker.update(dt, time, {
    cameraPosition: camera.position,
    calm: quality.calm,
    near: tucker.group.visible
  });

  // One ray against one sphere, once a frame, only while a mouse is actually
  // over the canvas.
  if (hovering && !state.dragging && state.mode === "hall" && tucker.group.visible) {
    raycaster.setFromCamera(hoverPointer, camera);
    const over = raycaster.intersectObject(tucker.proxy, false).length > 0;
    if (over !== overTucker) {
      overTucker = over;
      dom.canvas.style.cursor = over ? "pointer" : "";
    }
  } else if (overTucker) {
    overTucker = false;
    dom.canvas.style.cursor = "";
  }

  // The one time the hall points him out: the first time you walk up to him
  // without having met him.
  if (!metTucker && !state.petFocus && distance < 3.4 && state.mode === "hall" && state.intro < 0.2) {
    metTucker = true;
    dom.hint.textContent = "That's Tucker, the league mascot · tap him to say hello";
    dom.hint.classList.add("show");
    setTimeout(() => dom.hint.classList.remove("show"), 5200);
  }
}

/* The wall breathes a little: the piece being inspected turns under the
   finger, and everything else drifts back to square. */
function updateLocker(dt, time) {
  if (!lockerWall) return;
  lockerWall.items.forEach((holder, index) => {
    const spinner = holder.userData.spinner;
    const home = holder.userData.home;
    const present = holder.userData.present;
    if (!spinner || !home || !present) return;

    if (state.mode === "lockerFocus" && index === state.lockerIndex) {
      // Off the shelf and clear of the panelling before it turns, and no
      // further round than the room it has allows.
      spinner.rotation.y = damp(spinner.rotation.y, clamp(state.focusYaw, -present.yaw, present.yaw), 9, dt);
      spinner.rotation.x = damp(spinner.rotation.x, clamp(state.focusPitch, -present.pitch, present.pitch), 9, dt);
      holder.position.y = damp(holder.position.y, home.y + present.lift, 6, dt);
      holder.position.z = damp(holder.position.z, home.z + present.push, 6, dt);
    } else {
      const sway = quality.calm ? 0 : Math.sin(time * 0.28 + index) * 0.03;
      spinner.rotation.y = damp(spinner.rotation.y, sway, 2.4, dt);
      spinner.rotation.x = damp(spinner.rotation.x, 0, 4, dt);
      holder.position.y = damp(holder.position.y, home.y, 5, dt);
      holder.position.z = damp(holder.position.z, home.z, 5, dt);
    }
  });
}

function nearestIndex() {
  return clamp(Math.round(state.mode === "focus" ? state.focusIndex : state.rail), 0, exhibits.length - 1);
}

/* -------------------------------------------------------------------- HUD */

function buildHud() {
  dom.wings.innerHTML = hall.wings.map((wing) => `
    <button class="wing" data-wing="${wing.id}" style="--accent:${wing.accent}">
      <span class="wing-name">${wing.name}</span>
      <span class="wing-count">${wing.count}</span>
    </button>
  `).join("");

  dom.progress.innerHTML = hall.wings.map((wing) => `
    <span class="progress-wing" data-wing="${wing.id}" style="--accent:${wing.accent}; flex-grow:${wing.count}"></span>
  `).join("");

  const { summary } = hall;
  dom.summary.textContent =
    `${summary.titles} titles · ${summary.managers} managers · ${summary.seasons} seasons on record · ${summary.games} games played`
    + (summary.through
      ? (summary.through.final
        ? ` · through the ${summary.through.year} regular season`
        : ` · through ${summary.through.year}, week ${summary.through.week}`)
      : "");

  dom.wings.addEventListener("click", (event) => {
    const button = event.target.closest("[data-wing]");
    if (!button) return;
    const wing = hall.wings.find((entry) => entry.id === button.dataset.wing);
    if (wing) goTo(wing.start, { exitFocus: true });
  });

  dom.prev.addEventListener("click", () => step(-1));
  dom.next.addEventListener("click", () => step(1));
  dom.sheet.querySelectorAll("[data-sheet-step]").forEach((button) => {
    button.addEventListener("click", () => {
      const direction = Number(button.dataset.sheetStep);
      if (state.mode === "lockerFocus") stepLocker(direction);
      else step(direction);
    });
  });

  dom.lockerBack.addEventListener("click", () => {
    if (state.mode === "lockerFocus") exitLockerFocus();
    else closeLocker();
  });

  const inspect = () => {
    if (state.mode !== "hall") return;
    // Standing at the dog, the nameplate pets him.
    if (atTucker()) { petTucker(); return; }
    // The nameplate is the same door the shield is.
    const item = exhibits[nearestIndex()]?.item;
    if (item && item.wing === "hall" && item.ownerId) openLocker(item.ownerId);
    else focusExhibit(nearestIndex());
  };
  if (dom.petButton) dom.petButton.addEventListener("click", () => petTucker());
  if (dom.petExit) dom.petExit.addEventListener("click", () => leavePet());

  dom.label.addEventListener("click", inspect);
  dom.label.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inspect(); }
  });
  dom.sheetClose.addEventListener("click", () => {
    if (state.mode === "lockerFocus") exitLockerFocus();
    else exitFocus();
  });
}

/* A long name is set smaller to fit the space between the arrows. */
function setTitle(text) {
  const { labelTitle } = dom;
  labelTitle.textContent = text;
  labelTitle.style.fontSize = "";
  const over = labelTitle.clientWidth / labelTitle.scrollWidth;
  if (over < 1) labelTitle.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(labelTitle).fontSize) * Math.max(0.6, over))}px`;
}

function onCurrentChanged(index) {
  const exhibit = exhibits[index];
  if (!exhibit) return;
  const { item } = exhibit;

  dom.labelWing.textContent = item.wingName;
  dom.labelWing.style.color = item.accent;
  setTitle(item.title);
  dom.labelSub.textContent = item.kind === "plaque"
    ? `${item.bigValue} · ${item.subtitle}`
    : `${item.subtitle}${item.owner && item.owner !== item.subtitle ? ` · ${item.owner}` : ""}`;
  dom.counter.textContent = `${item.itemIndex + 1} / ${hall.wings[item.wingIndex].count}`;
  dom.stage.classList.toggle("is-team", item.wing === "hall" && Boolean(item.ownerId));
  dom.stage.classList.remove("is-tucker");

  dom.wings.querySelectorAll(".wing").forEach((button) => {
    const active = button.dataset.wing === item.wing;
    button.classList.toggle("active", active);
    // On a phone the pill row scrolls; walking into a wing should bring its
    // pill into view rather than leaving the highlight off-screen.
    if (active && button.dataset.wing !== dom.wings.dataset.shown) {
      dom.wings.dataset.shown = button.dataset.wing;
      button.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  });
  dom.progress.querySelectorAll(".progress-wing").forEach((bar) => {
    bar.classList.toggle("active", bar.dataset.wing === item.wing);
  });
  dom.stage.style.setProperty("--accent", item.accent);

  if (state.mode === "focus" && index === state.focusIndex) fillSheet(item);
  // While you are down with Tucker the address bar belongs to him, not to
  // whichever exhibit happens to be nearest.
  if (history.replaceState && !state.petFocus) history.replaceState(null, "", `#${item.id}`);
}

/* His nameplate. He gets the same slab the exhibits get, because from the rail
   he is one more thing you have walked up to — but the cue on it says pet
   rather than inspect, and the wing pills and the progress bar are left alone,
   since he stands on the threshold and belongs to neither side. */
function showMascotPlate() {
  dom.labelWing.textContent = "League Mascot";
  dom.labelWing.style.color = PALETTE.cobaltBright;
  setTitle("Tucker");
  // No count until he has been petted at least once: "0 pats" is a scoreboard,
  // and it reads as a reproach.
  dom.labelSub.textContent = pats === 0
    ? "Border collie · he is watching you"
    : `Border collie · ${pats === 1 ? "1 pat" : `${pats.toLocaleString()} pats`}`;
  dom.counter.textContent = "Mascot";
  dom.stage.classList.remove("is-team");
  dom.stage.classList.add("is-tucker");
  dom.stage.style.setProperty("--accent", PALETTE.cobaltBright);
  if (history.replaceState && !state.petFocus) history.replaceState(null, "", "#tucker");
}

function fillSheet(item) {
  dom.sheetWing.textContent = item.wingName;
  dom.sheetWing.style.color = item.accent;
  dom.sheetTitle.textContent = item.kind === "plaque" ? item.bigValue : item.title;
  dom.sheetSub.innerHTML = item.kind === "plaque"
    ? `<strong>${item.title}</strong> · ${item.subtitle}`
    : `<strong>${item.subtitle}</strong>${item.owner && item.owner !== item.subtitle ? ` · ${item.owner}` : ""}`;
  dom.sheetBlurb.textContent = item.blurb || "";

  dom.sheetStats.innerHTML = (item.stats || []).map((stat) => `
    <div class="stat">
      <dt>${stat.label}</dt>
      <dd>${stat.value}</dd>
    </div>
  `).join("");

  dom.sheetLinks.innerHTML = (item.links || []).map((link) => `
    <a class="sheet-link" href="${link.href}">${link.label} <span aria-hidden="true">→</span></a>
  `).join("");
}

/* -------------------------------------------------------------- navigation */

function goTo(index, { exitFocus: leave = false } = {}) {
  if (leave && state.mode === "focus") exitFocus({ silent: true });
  if (index !== tuckerRail) leavePet();
  state.railTarget = clamp(index, 0, exhibits.length - 1);
  state.velocity = 0;
  if (state.mode === "focus") {
    state.focusIndex = state.railTarget;
    state.rail = state.railTarget;
    resetFocusPose();
    fillSheet(exhibits[state.focusIndex].item);
  }
}

function step(direction) {
  leavePet();
  if (state.mode === "focus") {
    const next = clamp(state.focusIndex + direction, 0, exhibits.length - 1);
    if (next === state.focusIndex) return;
    state.focusIndex = next;
    state.rail = next;
    state.railTarget = next;
    resetFocusPose();
    fillSheet(exhibits[next].item);
    return;
  }
  goTo(stepRail(state.railTarget, direction));
}

function resetFocusPose() {
  state.focusYaw = 0;
  state.focusPitch = 0;
  state.focusZoom = 1;
}

function focusExhibit(index) {
  if (state.mode === "intro") return;
  leavePet();
  state.mode = "focus";
  state.focusIndex = clamp(index, 0, exhibits.length - 1);
  state.rail = state.focusIndex;
  state.railTarget = state.focusIndex;
  state.velocity = 0;
  resetFocusPose();
  fillSheet(exhibits[state.focusIndex].item);
  dom.stage.classList.add("focused");
  dom.sheet.setAttribute("aria-hidden", "false");
}

function exitFocus() {
  if (state.mode !== "focus") return;
  state.railTarget = state.focusIndex;
  state.rail = state.focusIndex;
  state.mode = "hall";
  state.focusIndex = -1;
  dom.stage.classList.remove("focused");
  dom.sheet.setAttribute("aria-hidden", "true");
}

function enterHall() {
  if (state.mode !== "intro") return;
  state.mode = "hall";
  dom.stage.classList.add("entered");
  dom.loader.classList.add("done", "gone");
  // The hints name the gesture, and on a phone held upright it is not the same
  // gesture. Set once on the way in: the hall is not re-entered on a rotation,
  // and a hint that rewrote itself mid-swipe would be its own distraction.
  if (isUpright()) {
    dom.hint.textContent = "Swipe up to walk the hall · tap a trophy to inspect it";
    dom.lockerHint.textContent = "Tap anything on the wall to see it up close";
  }
  setTimeout(() => dom.hint.classList.add("show"), 900);
  setTimeout(() => dom.hint.classList.remove("show"), 6500);
}

/* ------------------------------------------------------------ team lockers */

/* Opening a locker swaps rooms rather than travelling to one: the hall is
   switched off, the wall is built for this manager, and the camera is already
   there when the wipe clears. The wipe is what sells it as a door. */
/* Puts a manager's wall up in place of whichever one is there, in the shape the
   screen is in now. */
function hangLockerWall(locker) {
  if (lockerWall) lockerWall.dispose();
  lockerWall = buildLockerWall(lockerRoom, locker, { narrow: isTall() });
  lockerRoom.light(lockerWall);
}

function openLocker(ownerId) {
  const locker = hall.lockers[ownerId];
  if (!locker || state.lockerId === ownerId) return;
  leavePet();

  wipe({ color: locker.color, icon: locker.icon, ownerId: locker.ownerId, label: `Opening ${locker.team}` }, () => {
    lockerRoom.setColour(locker.color);
    hangLockerWall(locker);

    state.lockerId = ownerId;
    state.lockerIndex = -1;
    state.lockerPanX = 0;
    state.lockerPanY = 0;
    state.lockerWallZoom = 1;
    state.mode = "locker";

    hallGroup.visible = false;
    lockerRoom.room.visible = true;
    // The hall's fog is tuned to a long aisle; a wall two rooms away would sit
    // in the middle of it.
    scene.fog = null;

    const framing = wallFraming();
    camera.position.set(
      lockerWall.centre.x,
      lockerWall.centre.y + framing.offsetY,
      lockerWall.centre.z + framing.distance
    );
    lookAt.copy(camera.position).setZ(lockerWall.centre.z);
    camera.lookAt(lookAt);

    dom.stage.classList.add("in-locker");
    dom.stage.classList.remove("focused");
    dom.sheet.setAttribute("aria-hidden", "true");
    dom.stage.style.setProperty("--accent", locker.color);
    dom.lockerBackLabel.textContent = "Hall of Fame";
    if (history.replaceState) history.replaceState(null, "", `#locker=${ownerId}`);
  });
}

function closeLocker() {
  if (!IN_LOCKER(state.mode)) return;
  const returning = state.lockerId;

  wipe({ color: PALETTE.cobaltBright, image: "icons/crest.png", label: "Back to the Hall" }, () => {
    if (lockerWall) lockerWall.dispose();
    lockerWall = null;
    state.lockerId = null;
    state.lockerIndex = -1;
    state.mode = "hall";

    lockerRoom.room.visible = false;
    hallGroup.visible = true;
    scene.fog = hallFog;

    dom.stage.classList.remove("in-locker", "focused");
    dom.sheet.setAttribute("aria-hidden", "true");

    // Back to the shield you came in through.
    const shield = hall.rail.find((entry) => entry.wing === "hall" && entry.ownerId === returning);
    const index = shield ? shield.railIndex : state.lastIndex;
    state.rail = index;
    state.railTarget = index;
    state.lastStop = null;
    glance.set(0, 0);
    updateCameraTarget(SNAP);
  });
}

function focusLockerItem(index) {
  if (!lockerWall || !lockerWall.items[index]) return;
  state.mode = "lockerFocus";
  state.lockerIndex = index;
  state.focusYaw = 0;
  state.focusPitch = 0;
  state.focusZoom = 1;
  fillSheet(lockerWall.items[index].userData.locker);
  dom.stage.classList.add("focused");
  dom.sheet.setAttribute("aria-hidden", "false");
  dom.lockerBackLabel.textContent = "The Wall";
}

function exitLockerFocus() {
  if (state.mode !== "lockerFocus") return;
  state.mode = "locker";
  state.lockerIndex = -1;
  dom.stage.classList.remove("focused");
  dom.sheet.setAttribute("aria-hidden", "true");
  dom.lockerBackLabel.textContent = "Hall of Fame";
}

/* A short curtain over a change of room, so neither the build nor the camera
   jump is ever on screen.

   A request arriving mid-curtain is held rather than dropped: clicking through
   two managers quickly used to leave the second one's click doing nothing at
   all, with the first one's wall still on the screen. Only the most recent
   request is kept — the ones in between are rooms nobody asked to stay in. */
let wiping = false;
let pendingWipe = null;
/* Paints a team's mark into one of the HUD's crest chips. The logo is the same
   data URI the 3D textures are drawn from, so nothing extra is fetched; an
   owner without one (the two departed 2021 teams) keeps their emoji. */
function paintCrest(node, { ownerId, image: given, icon: fallback }) {
  const src = given || (ownerId && window.TEAM_LOGOS && window.TEAM_LOGOS[ownerId]);
  node.textContent = "";
  if (!src) {
    node.textContent = fallback || "\u{1F3C8}";
    return;
  }
  const image = document.createElement("img");
  image.src = src;
  image.alt = "";
  node.append(image);
}

function wipe(look, midpoint) {
  if (wiping) {
    pendingWipe = { look, midpoint };
    return;
  }
  wiping = true;
  dom.wipe.style.setProperty("--wipe-team", look.color);
  paintCrest(dom.wipeCrest, look);
  dom.wipeLabel.textContent = look.label;
  dom.wipe.classList.add("on");
  setTimeout(() => {
    midpoint();
    dom.wipe.classList.remove("on");
    setTimeout(() => {
      wiping = false;
      if (pendingWipe) {
        const next = pendingWipe;
        pendingWipe = null;
        wipe(next.look, next.midpoint);
      }
    }, 380);
  }, 300);
}

function applyDeepLink() {
  const target = location.hash.replace("#", "");
  if (!target) return;

  if (target === "tucker" && tucker) {
    state.rail = tuckerRail;
    state.railTarget = tuckerRail;
    state.lastStop = null;
    setTimeout(() => petTucker(), 80);
    return;
  }

  const team = target.match(/^locker=(.+)$/);
  if (team) {
    const ownerId = decodeURIComponent(team[1]);
    if (hall.lockers[ownerId]) setTimeout(() => openLocker(ownerId), 60);
    return;
  }

  const wing = hall.wings.find((entry) => entry.id === target);
  const item = hall.rail.find((entry) => entry.id === target);
  const index = wing ? wing.start : item ? item.railIndex : -1;
  if (index < 0) return;
  state.rail = index;
  state.railTarget = index;
  state.lastStop = null;
}

/* ------------------------------------------------------------------ input */

function bindInput() {
  const canvas = dom.canvas;
  const active = new Map();
  let startStop = 0;
  let startX = 0;
  let startY = 0;
  let startYaw = 0;
  let startPitch = 0;
  let startPanX = 0;
  let startPanY = 0;
  let pinchStart = 0;
  let zoomStart = 1;
  let lastAlong = 0;
  let movedAlong = 0;
  let lastTime = 0;
  let pinching = false;

  /* Dragging the length of the screen walks about four stops, on a phone and on
     a desktop alike. Stops, not indices: see `railToStop`.

     Which way you drag depends on the shape of the screen. A desktop drags the
     hall sideways, because that is the direction the hall runs and there is a
     screen's width to do it in. A phone held upright has that width in the
     wrong direction and a thumb that swings up and down, so the same walk is
     driven by a vertical swipe — swipe up to go further along, exactly like
     scrolling anything else on a phone. Only the axis changes: a stop is the
     same distance, and the flick carries the same way. */
  const railAxis = () => (layout.vertical ? "y" : "x");
  const stopsPerPixel = () =>
    (railAxis() === "y" ? 4.2 / Math.max(360, innerHeight) : 4.2 / Math.max(360, innerWidth));

  canvas.addEventListener("pointerdown", (event) => {
    if (state.mode === "intro") return;
    canvas.setPointerCapture(event.pointerId);
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (active.size === 2) {
      const [a, b] = [...active.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      zoomStart = state.mode === "locker" ? state.lockerWallZoom : state.focusZoom;
      // A pinch is not a drag, and must not land as a tap when the fingers lift.
      pinching = true;
      state.dragging = false;
      return;
    }

    if (active.size === 1) pinching = false;
    state.dragging = true;
    state.pointerMoved = 0;
    movedAlong = 0;
    startStop = railToStop(state.rail);
    startX = event.clientX;
    startY = event.clientY;
    lastAlong = railAxis() === "y" ? event.clientY : event.clientX;
    startYaw = state.focusYaw;
    startPitch = state.focusPitch;
    startPanX = state.lockerPanX;
    startPanY = state.lockerPanY;
    lastTime = performance.now();
    state.velocity = 0;
    dom.hint.classList.remove("show");
  });

  // Hover is tracked separately from the drag: this one fires whether or not a
  // button is down, which is what the cursor needs.
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const rect = canvas.getBoundingClientRect();
    hoverPointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    hoverPointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    hovering = true;
  });
  canvas.addEventListener("pointerleave", () => { hovering = false; });

  canvas.addEventListener("pointermove", (event) => {
    if (!active.has(event.pointerId)) return;
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (active.size === 2) {
      const [a, b] = [...active.values()];
      const spread = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0) {
        if (state.mode === "focus" || state.mode === "lockerFocus") {
          state.focusZoom = clamp(zoomStart * (pinchStart / spread), 0.62, 2.2);
        } else if (state.mode === "locker") {
          state.lockerWallZoom = clamp(zoomStart * (spread / pinchStart), 0.85, 3.2);
        }
      }
      return;
    }
    if (!state.dragging) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    state.pointerMoved = Math.max(state.pointerMoved, Math.hypot(dx, dy));

    if (state.mode === "focus" || state.mode === "lockerFocus") {
      // Drag right and the exhibit turns to show its right side; drag down and
      // it tips to show its top. This is the direction of orbiting a camera
      // around the object rather than pushing the face nearest you, and it is
      // the one that reads as "grabbing" it.
      state.focusYaw = startYaw + dx * 0.0085;
      state.focusPitch = clamp(startPitch + dy * 0.0055, -0.55, 0.55);
      return;
    }

    if (state.mode === "locker") {
      // A wall is panned, not travelled: drag moves the view across it, and
      // the reach is bounded by how much of the wall is off-screen.
      const metresPerPixel = wallFraming().distance * 0.0016;
      state.lockerPanX = clamp(startPanX - dx * metresPerPixel, -WALL_PAN.x, WALL_PAN.x);
      state.lockerPanY = clamp(startPanY + dy * metresPerPixel, -WALL_PAN.y, WALL_PAN.y);
      return;
    }

    // Walking away from him is how you stop petting him.
    if (state.petFocus && state.pointerMoved > 12) leavePet();
    const along = railAxis() === "y" ? dy : dx;
    const at = railAxis() === "y" ? event.clientY : event.clientX;
    movedAlong = Math.max(movedAlong, Math.abs(along));
    state.rail = clamp(stopToRail(startStop - along * stopsPerPixel()), -0.4, exhibits.length - 0.6);
    const now = performance.now();
    const elapsed = Math.max(8, now - lastTime);
    // Also in stops per second, so the throw below carries the same number of
    // stops wherever on the rail it is let go.
    state.velocity = -(at - lastAlong) * stopsPerPixel() * (1000 / elapsed);
    lastAlong = at;
    lastTime = now;
  });

  const release = (event) => {
    if (!active.has(event.pointerId)) return;
    active.delete(event.pointerId);
    if (active.size > 0) return;
    if (pinching) {
      pinching = false;
      pinchStart = 0;
      return;
    }
    if (!state.dragging) return;
    state.dragging = false;

    if (state.pointerMoved < 9) {
      handleTap(event);
      return;
    }
    // A drag across the rail's axis is a drag; a drag along the other one never
    // touched the rail, and re-snapping from wherever the camera happens to
    // have glided to would answer it by walking you back a stop.
    if (state.mode === "hall" && movedAlong >= 9) {
      // Carry the flick a little way, then let the stops pull the camera in.
      const projected = railToStop(state.rail) + clamp(state.velocity * 0.28, -3.2, 3.2);
      state.railTarget = snapRail(stopToRail(projected));
    }
  };

  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  // Trackpads report continuous deltas and mice report notches; accumulating
  // into one budget and spending it a pedestal at a time makes both feel the same.
  let wheelBudget = 0;
  canvas.addEventListener("wheel", (event) => {
    if (state.mode === "intro") return;
    event.preventDefault();
    if (state.mode === "focus" || state.mode === "lockerFocus") {
      state.focusZoom = clamp(state.focusZoom + event.deltaY * 0.0016, 0.62, 2.2);
      return;
    }
    if (state.mode === "locker") {
      state.lockerWallZoom = clamp(state.lockerWallZoom - event.deltaY * 0.0018, 0.85, 3.2);
      return;
    }
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (state.petFocus && Math.abs(delta) > 4) leavePet();
    wheelBudget += delta;
    const steps = Math.trunc(wheelBudget / 55);
    if (!steps) return;
    wheelBudget -= steps * 55;
    const direction = Math.sign(steps);
    for (let i = 0; i < Math.abs(steps); i += 1) {
      state.railTarget = stepRail(state.railTarget, direction);
    }
  }, { passive: false });

  addEventListener("keydown", (event) => {
    if (state.mode === "intro") return;
    if (IN_LOCKER(state.mode)) {
      switch (event.key) {
        case "Escape": case "Backspace":
          if (state.mode === "lockerFocus") exitLockerFocus();
          else closeLocker();
          break;
        case "ArrowRight": stepLocker(1); break;
        case "ArrowLeft": stepLocker(-1); break;
        case "Enter":
          if (state.mode === "locker") focusLockerItem(0);
          break;
        default: return;
      }
      event.preventDefault();
      return;
    }

    switch (event.key) {
      case "ArrowRight": case "d": step(1); break;
      case "ArrowLeft": case "a": step(-1); break;
      case "ArrowUp": case "Enter":
        if (state.mode !== "hall") break;
        if (atTucker()) petTucker();
        else focusExhibit(nearestIndex());
        break;
      case "p": case "P": petTucker(); break;
      case "ArrowDown": case "Escape":
        if (state.petFocus) leavePet();
        else exitFocus();
        break;
      case "Home": goTo(0, { exitFocus: true }); break;
      case "End": goTo(exhibits.length - 1, { exitFocus: true }); break;
      default: return;
    }
    event.preventDefault();
  });

  addEventListener("hashchange", () => {
    applyDeepLink();
  });
}

function stepLocker(direction) {
  if (!lockerWall || state.mode !== "lockerFocus") return;
  const next = clamp(state.lockerIndex + direction, 0, lockerWall.items.length - 1);
  if (next !== state.lockerIndex) focusLockerItem(next);
}

function handleTap(event) {
  const rect = dom.canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  if (IN_LOCKER(state.mode)) {
    const hits = lockerWall ? raycaster.intersectObjects(lockerWall.items, true) : [];
    if (!hits.length) {
      // Tapping the room around the wall steps back out of a piece.
      if (state.mode === "lockerFocus") exitLockerFocus();
      return;
    }
    let node = hits[0].object;
    while (node && !node.userData.locker) node = node.parent;
    if (!node) return;
    const index = lockerWall.items.indexOf(node);
    if (state.mode === "lockerFocus" && index === state.lockerIndex) exitLockerFocus();
    else focusLockerItem(index);
    return;
  }

  const candidates = exhibits
    .filter((exhibit) => exhibit.stand.visible)
    .map((exhibit) => exhibit.stand);
  const hits = raycaster.intersectObjects(candidates, true);

  // The dog is checked against the same ray as the exhibits and wins only if
  // he is genuinely in front of one, so he can never swallow a tap meant for
  // the trophy behind him.
  if (tucker && tucker.group.visible) {
    const dog = raycaster.intersectObject(tucker.proxy, false);
    if (dog.length && (!hits.length || dog[0].distance < hits[0].distance)) {
      petTucker();
      return;
    }
  }

  if (!hits.length) {
    if (state.mode === "focus") exitFocus();
    else leavePet();
    return;
  }

  let node = hits[0].object;
  while (node && node.userData.exhibitIndex === undefined) node = node.parent;
  if (!node) return;

  const index = node.userData.exhibitIndex;
  const item = exhibits[index].item;

  // A manager in the hall of fame is a door, not an exhibit: tapping their
  // shield opens their locker rather than turning the shield around.
  if (item.wing === "hall" && item.ownerId) {
    openLocker(item.ownerId);
    return;
  }

  if (state.mode === "focus") {
    if (index === state.focusIndex) exitFocus();
    else { state.focusIndex = index; state.rail = index; state.railTarget = index; resetFocusPose(); fillSheet(item); }
    return;
  }
  focusExhibit(index);
}

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, quality.pixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  [room, lockerRoom].forEach(({ mirror }) => mirror && mirror.resize(renderer));
  measureHud();

  /* A wall is folded at build time, so turning a phone on its side while one is
     open has to cut it again. Only when the breakpoint is actually crossed: an
     ordinary resize, or a mobile browser's address bar sliding away, must not
     throw away a wall and drop the viewer back at the top of it. */
  const locker = lockerWall && hall.lockers[state.lockerId];
  if (locker && lockerWall.narrow !== isTall()) {
    // The two folds hang the same pieces in a different order.
    const held = state.mode === "lockerFocus" && lockerWall.items[state.lockerIndex].userData.locker.id;
    hangLockerWall(locker);
    state.lockerPanX = 0;
    state.lockerPanY = 0;
    state.lockerWallZoom = 1;
    if (held) state.lockerIndex = lockerWall.items.findIndex((item) => item.userData.locker.id === held);
  }
}

boot();
