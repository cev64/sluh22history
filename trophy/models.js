/* Every object in the hall is cut at load time: turned cups, bevelled hexagons,
   domed enamel. No model files, so the whole room is a few hundred lines of
   geometry and it streams instantly.

   Each builder returns a Group whose origin sits on the surface it stands on.
   `userData.stars` lists the parts that turn on their own and
   `userData.faceForward` marks a piece meant to be read, which holds stiller. */

import * as THREE from "three";
import {
  PALETTE, crestTexture, enamelTexture, mix, nameplateTexture, pennantTexture, recordFaceTexture,
  reedTextures, stoneTexture, teamFlagTexture, teamPlaqueTexture, tileTextures, yearPlateTexture
} from "./textures.js";
import {
  block, chased, circle, fuse, hexagon, placed, prism, roundedBox, standing, swept, traced, turned
} from "./geometry.js";

const TAU = Math.PI * 2;

/* Geometry that never varies, cut the first time something asks for it. It
   outlives any one locker, along with the materials above, so whoever clears a
   wall away has to be able to tell it from what was made for that wall. */
const cuts = {};
const kept = new Set();
const cut = (name, make) => {
  if (!cuts[name]) {
    cuts[name] = make();
    (cuts[name].isBufferGeometry ? [cuts[name]] : Object.values(cuts[name])).forEach((geometry) => kept.add(geometry));
  }
  return cuts[name];
};

export function isShared(resource) {
  return kept.has(resource);
}

/* ---------------------------------------------------------------- materials */

let shared = null;

export function initMaterials({ envMap, quality }) {
  const metal = (color, roughness, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, envMap, envMapIntensity: 1, ...extra });

  /* A clear coat over a colour is what lacquer is, and it costs a second look
     at the environment for every pixel. A weak device gets the same surface as
     one polished layer. */
  const lacquered = (color, { roughness = 0.42, metalness = 0, envMapIntensity = 1, coat = 1, ...extra } = {}) => (quality.light
    ? new THREE.MeshStandardMaterial({ color, metalness, roughness: roughness > 0.6 ? roughness : Math.min(roughness, 0.18), envMap, envMapIntensity, ...extra })
    : new THREE.MeshPhysicalMaterial({
      color, metalness, roughness, envMap, envMapIntensity, clearcoat: coat, clearcoatRoughness: 0.05,
      // The shine is the coat's to give; what is under it only has its colour.
      specularIntensity: metalness ? 1 : 0.2, ...extra
    }));

  const stone = stoneTexture();
  const reed = reedTextures();
  const tile = tileTextures();

  shared = {
    envMap,
    quality,
    lacquered,
    // The league trophy's own four: the lacquer of its base, the cobalt of its
    // columns, the silver of its cup and the brass of its plate.
    lacquer: lacquered(0x05070d),
    cobalt: lacquered(0x1a45e6, { metalness: 0.82, roughness: 0.3, envMapIntensity: 1.25 }),
    silver: metal(0xe9edf4, 0.11, { envMapIntensity: 1.15 }),
    brass: metal(0xdba94a, 0.2, { envMapIntensity: 1.15 }),
    // For stars, which are small and have to be seen: a softer gold than the
    // brass, with a little light of its own.
    gilt: metal(0xffc23d, 0.36, { metalness: 0.62, envMapIntensity: 1.5, emissive: 0x7a4603 }),
    satin: metal(0xaeb8c9, 0.36),
    gunmetal: metal(0x5b6577, 0.42),
    bronze: metal(0xa8683a, 0.26),
    cobaltLacquer: lacquered(0x0a2596, { roughness: 0.8, envMapIntensity: 0.6 }),
    slate: new THREE.MeshStandardMaterial({ color: 0x1a1f2b, metalness: 0.1, roughness: 0.62, envMap, envMapIntensity: 0.7 }),
    porcelain: lacquered(0xdfe3e8, { roughness: 0.4, envMapIntensity: 0.75 }),
    water: new THREE.MeshStandardMaterial({
      color: 0x35708f, metalness: 0.1, roughness: 0.03, envMap, transparent: true, opacity: 0.9
    }),
    tissue: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, metalness: 0, roughness: 0.9, side: THREE.DoubleSide }),
    // The building: honed stone for what you stand on, black for what you do not.
    stone: new THREE.MeshStandardMaterial({ map: stone, color: 0x141a28, metalness: 0.1, roughness: 0.46, envMap, envMapIntensity: 0.7 }),
    pier: new THREE.MeshStandardMaterial({ color: 0x080c16, metalness: 0.2, roughness: 0.3, envMap, envMapIntensity: 0.55 }),
    // The shaft's front wall faces the key square on, so it has no gloss to give
    // the lamp back.
    wall: new THREE.MeshPhysicalMaterial({
      color: 0x060a16, metalness: 0, roughness: 0.6, specularIntensity: 0.3, envMap, envMapIntensity: 1.2
    }),
    textures: { stone, reed, tile }
  };
  Object.values(shared).forEach((entry) => { if (entry?.isMaterial) kept.add(entry); });
  kept.add(stone);
  return shared;
}

export function materials() {
  return shared;
}

/* A plate with something engraved on it. Half a metal: enough to take a sheen
   as it turns, not so much that the lettering goes with it. */
function plateMaterial(map) {
  return new THREE.MeshStandardMaterial({
    map, metalness: 0.24, roughness: 0.62, envMap: shared.envMap, envMapIntensity: 0.8
  });
}

/* A printed card or a disc of enamel: colour first, then a glaze over it. */
function glazedMaterial(options) {
  return shared.lacquered(0xffffff, { roughness: 0.5, envMapIntensity: 0.6, ...options });
}

/* A line of a team's own colour, bright enough to find across a dark room. */
const teamLineCache = new Map();
export function teamLine(color) {
  if (!teamLineCache.has(color)) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(mix(color, "#ffffff", 0.16)).multiplyScalar(1.5)
    });
    kept.add(material);
    teamLineCache.set(color, material);
  }
  return teamLineCache.get(color);
}

const shadowed = (mesh) => {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

// One picture of each mark, however many boards and shields it turns up on.
const crests = new Map();
function crestMap(item) {
  const key = item.ownerId || item.icon;
  if (!crests.has(key)) {
    crests.set(key, crestTexture(item));
    kept.add(crests.get(key));
  }
  return crests.get(key);
}

/* A team crest set in a medallion: a ring of metal round a dark ground, with
   the mark standing on it. The circle is its own face rather than the cap of a
   cylinder, whose UVs would lay the mark on its side. */
function crestDisc(item, { radius = 0.3, thickness = 0.055, metal = null } = {}) {
  const surround = metal || (item.tarnished ? shared.gunmetal : shared.silver);
  const body = new THREE.Mesh(cut("medallion", () => prism(circle(1, 64), 0.16, 0.05)), shared.lacquer);
  body.scale.set(radius, radius, thickness / 0.16);
  const ring = new THREE.Mesh(cut("medallionRing", () => new THREE.TorusGeometry(1, 0.075, 14, 72)), surround);
  ring.scale.set(radius, radius, radius);
  ring.position.z = thickness * 0.35;
  const face = new THREE.Mesh(cut("medallionFace", () => new THREE.CircleGeometry(0.94, 48)), new THREE.MeshStandardMaterial({
    map: crestMap(item), transparent: true, depthWrite: false, metalness: 0.05, roughness: 0.5,
    envMap: shared.envMap, envMapIntensity: 0.6
  }));
  face.scale.set(radius, radius, 1);
  face.position.z = thickness / 2 + 0.003;
  const group = new THREE.Group();
  group.add(body, ring, face);
  return group;
}

/* ---------------------------------------------------------------- pedestals */

export const PLINTH = { width: 1.18, toe: 0.05, inset: 0.07 };

/* A plinth is one block of lacquer floating on a recessed foot, with a line of
   the team's colour let into it just under the top and a plate on the front.
   The metal of the plate is the first thing that says which kind of exhibit
   this is: brass under a title, silver under a mark or a manager, gunmetal
   under what somebody would rather forget. */
export function buildPedestal(item, { height = 1.1 } = {}) {
  const { width, toe, inset } = PLINTH;
  const line = height - 0.075;
  const group = new THREE.Group();

  const body = shadowed(new THREE.Mesh(cut(`plinth:${height}`, () => fuse([
    [block(width - inset * 2, toe + 0.01, width - inset * 2, 0.01, 0.002)],
    [block(width, line - toe, width, 0.022, 0.012), 0, toe],
    [block(width - 0.02, 0.012, width - 0.02, 0.014, 0.001), 0, line - 0.001],
    [block(width, height - line - 0.01, width, 0.022, 0.012), 0, line + 0.01]
  ])), shared.lacquer));

  const band = new THREE.Mesh(
    cut("plinthLine", () => block(width - 0.006, 0.011, width - 0.006, 0.02, 0.001)), teamLine(item.color)
  );
  band.position.y = line - 0.0005;

  const metal = metalFor(item);
  const middle = (toe + line) / 2;
  const back = new THREE.Mesh(cut("nameplate", () => roundedBox(0.8, 0.206, 0.014, 0.008, 0.004)), shared[metal]);
  back.position.set(0, middle, width / 2 + 0.006);
  const plate = new THREE.Mesh(cut("nameplateFace", () => new THREE.PlaneGeometry(0.784, 0.19)), plateMaterial(
    nameplateTexture({ title: item.title, sub: item.subtitle, metal })
  ));
  plate.position.set(0, middle, width / 2 + 0.0145);

  group.add(body, band, back, plate);
  group.userData.topY = height;
  return group;
}

function metalFor(item) {
  if (item.kind === "cup") return "brass";
  return item.tarnished || item.kind === "toilet" ? "gunmetal" : "silver";
}

/* -------------------------------------------------------- the league trophy */

/* The league's own trophy, measured off a photograph of it.

   Bottom to top: a stepped hexagonal base carrying a plate, three blue columns
   rising from it, a hexagonal shelf across their tops, and a silver loving cup
   with scroll handles standing on that. A plaque hangs between the columns on a
   small silver bracket.

   The two inserts are the league's to fill: the plaque takes the champion's
   crest, the base plate takes the year. Everything else is the same on all of
   them, so it is cut once and fused into one mesh to a material. */
const TROPHY = {
  baseTop: 0.533, columnTop: 1.19, shelfTop: 1.246, columnX: 0.245, columnZ: -0.08, plaqueY: 0.83, plaqueZ: 0.115
};

/* The cup, turned in one piece: a fluted drum on a rolled foot, a waisted stem
   through a knop, then a bowl lobed round its belly with a lip that rolls over.
   The path walks back down the inside, so it is hollow when you look in. */
function cupGeometry() {
  const { light } = shared.quality;
  const cup = turned((p) => {
    p.moveTo(0, 0);
    p.lineTo(0.13, 0);
    p.quadraticCurveTo(0.138, 0, 0.138, 0.009);
    p.quadraticCurveTo(0.138, 0.018, 0.128, 0.019);
    p.lineTo(0.12, 0.02);
    p.quadraticCurveTo(0.098, 0.023, 0.094, 0.05);
    p.lineTo(0.09, 0.158);
    p.quadraticCurveTo(0.09, 0.166, 0.098, 0.168);
    p.quadraticCurveTo(0.108, 0.176, 0.098, 0.186);
    p.quadraticCurveTo(0.084, 0.19, 0.076, 0.21);
    p.bezierCurveTo(0.052, 0.262, 0.03, 0.29, 0.027, 0.345);
    p.quadraticCurveTo(0.026, 0.356, 0.038, 0.358);
    p.bezierCurveTo(0.068, 0.366, 0.068, 0.408, 0.038, 0.416);
    p.quadraticCurveTo(0.027, 0.418, 0.029, 0.434);
    p.quadraticCurveTo(0.032, 0.452, 0.056, 0.462);
    p.bezierCurveTo(0.12, 0.478, 0.148, 0.512, 0.153, 0.562);
    p.bezierCurveTo(0.156, 0.62, 0.15, 0.668, 0.166, 0.716);
    p.quadraticCurveTo(0.172, 0.738, 0.194, 0.752);
    p.quadraticCurveTo(0.203, 0.758, 0.2, 0.765);
    p.quadraticCurveTo(0.194, 0.771, 0.184, 0.764);
    p.bezierCurveTo(0.16, 0.744, 0.152, 0.716, 0.146, 0.67);
    p.bezierCurveTo(0.142, 0.62, 0.146, 0.56, 0.11, 0.51);
    p.quadraticCurveTo(0.07, 0.478, 0, 0.476);
  }, light ? 96 : 144, light ? 0.6 : 1);
  return chased(cup, 24, (y, r) => {
    // Flutes up the drum, lobes round the belly, nothing on the inside.
    if (y > 0.045 && y < 0.162 && r > 0.08) return 0.05 * Math.sin(((y - 0.045) / 0.117) * Math.PI) ** 0.5;
    if (y > 0.462 && y < 0.585 && r > 0.032 + (y - 0.462) * 0.9) return 0.075 * Math.sin(((y - 0.462) / 0.123) * Math.PI);
    return 0;
  });
}

function handleGeometry() {
  // From under the lip, out over a high shoulder and back in to the belly,
  // with a scroll thrown off at each turn.
  const grip = swept([
    [0.150, 0.676], [0.176, 0.708], [0.218, 0.738], [0.262, 0.736], [0.288, 0.7], [0.286, 0.65],
    [0.262, 0.606], [0.226, 0.572], [0.186, 0.548], [0.142, 0.53]
  ], (t) => 0.0088 + 0.0052 * Math.sin(t * Math.PI), { segments: 44, sides: 12 });
  const curl = (points, thick) => swept(points, (t) => thick * (1 - t * 0.55), { segments: 26, sides: 10 });
  const upper = curl([
    [0.262, 0.736], [0.236, 0.722], [0.224, 0.696], [0.234, 0.672], [0.255, 0.671], [0.264, 0.688], [0.254, 0.7], [0.245, 0.692]
  ], 0.0095);
  const lower = curl([
    [0.226, 0.572], [0.25, 0.56], [0.264, 0.536], [0.256, 0.512], [0.236, 0.508], [0.226, 0.522], [0.234, 0.535], [0.243, 0.529]
  ], 0.0085);
  const tip = new THREE.SphereGeometry(0.0085, 12, 10);
  return fuse([[grip], [upper], [lower], [tip, 0.246, 0.692], [tip, 0.242, 0.529]]);
}

function trophyParts() {
  return cut("trophy", () => {
    const { baseTop, columnTop, shelfTop, columnX, columnZ, plaqueY, plaqueZ } = TROPHY;
    const frame = roundedBox(0.314, 0.482, 0.034, 0.014, 0.008);
    const bezel = fuse([
      [roundedBox(0.268, 0.008, 0.008, 0.003), 0, 0.2085],
      [roundedBox(0.268, 0.008, 0.008, 0.003), 0, -0.2085],
      [roundedBox(0.008, 0.425, 0.008, 0.003), 0.13],
      [roundedBox(0.008, 0.425, 0.008, 0.003), -0.13]
    ]);
    // How finely the small turnings on the columns are cut.
    const small = shared.quality.light ? [24, 0.5] : [40, 1];
    const ring = turned((p) => {
      p.moveTo(0.03, 0);
      p.lineTo(0.05, 0);
      p.quadraticCurveTo(0.057, 0, 0.057, 0.008);
      p.quadraticCurveTo(0.057, 0.016, 0.049, 0.017);
      p.quadraticCurveTo(0.043, 0.019, 0.042, 0.03);
      p.lineTo(0.036, 0.031);
    }, ...small);
    const bracket = turned((p) => {
      p.moveTo(0, 0);
      p.lineTo(0.066, 0);
      p.quadraticCurveTo(0.073, 0.002, 0.07, 0.01);
      p.bezierCurveTo(0.05, 0.018, 0.03, 0.03, 0.028, 0.05);
      p.quadraticCurveTo(0.04, 0.054, 0.034, 0.064);
      p.lineTo(0, 0.066);
    }, ...small);
    const peg = turned((p) => {
      p.moveTo(0, 0);
      p.lineTo(0.015, 0);
      p.quadraticCurveTo(0.008, 0.01, 0.008, 0.018);
      p.bezierCurveTo(0.02, 0.022, 0.018, 0.042, 0, 0.043);
    }, 20);
    const handle = handleGeometry();
    const columns = [-columnX, 0, columnX];
    const at = (geometry, y) => columns.map((x) => [geometry, x, y, columnZ]);

    return {
      lacquer: fuse([
        [standing(hexagon(0.512, 0.02), 0.062, 0.016)],
        [standing(hexagon(0.482, 0.018), 0.05, 0.014), 0, 0.06],
        [standing(hexagon(0.452, 0.016), baseTop - 0.108, 0.013), 0, 0.108],
        [standing(hexagon(0.372, 0.014), 0.026, 0.009), 0, columnTop],
        [standing(hexagon(0.392, 0.014), 0.032, 0.012), 0, shelfTop - 0.032],
        [frame, 0, plaqueY, plaqueZ]
      ]),
      silver: fuse([
        ...at(ring, baseTop),
        ...columns.map((x) => [ring, placed([x, columnTop, columnZ], [Math.PI, 0, 0])]),
        [bracket, 0, baseTop, plaqueZ],
        [peg, -0.24, shelfTop, 0.16],
        [peg, 0.24, shelfTop, 0.16],
        [bezel, 0, plaqueY, plaqueZ + 0.017],
        [cupGeometry(), 0, shelfTop],
        [handle, 0, shelfTop],
        [handle, placed([0, shelfTop, 0], [], [-1, 1, 1])]
      ]),
      cobalt: fuse(at(new THREE.CylinderGeometry(0.0385, 0.0385, columnTop - baseTop - 0.03, 40), (baseTop + columnTop) / 2)),
      plateBack: roundedBox(0.43, 0.2, 0.014, 0.008, 0.004),
      plate: new THREE.PlaneGeometry(0.414, 0.186),
      card: new THREE.PlaneGeometry(0.262, 0.41)
    };
  });
}

/* `year` and `ownerId` may both be left off, for a trophy that is nobody's. */
export function buildLeagueTrophy(item) {
  const parts = trophyParts();
  const group = new THREE.Group();
  const face = 0.452 * Math.cos(Math.PI / 6);

  const plateBack = new THREE.Mesh(parts.plateBack, shared.brass);
  plateBack.position.set(0, 0.318, face + 0.005);
  const plate = new THREE.Mesh(parts.plate, plateMaterial(yearPlateTexture({ year: item.year ?? "" })));
  plate.position.set(0, 0.318, face + 0.0135);
  const card = new THREE.Mesh(parts.card, glazedMaterial({
    map: teamPlaqueTexture({ icon: item.icon, color: item.color, label: item.subtitle, ownerId: item.ownerId })
  }));
  card.position.set(0, TROPHY.plaqueY, TROPHY.plaqueZ + 0.0178);

  group.add(
    shadowed(new THREE.Mesh(parts.lacquer, shared.lacquer)),
    shadowed(new THREE.Mesh(parts.silver, shared.silver)),
    shadowed(new THREE.Mesh(parts.cobalt, shared.cobalt)),
    plateBack, plate, card
  );

  // The 2020 trophy is a ghost: the title is on the record, the season is not.
  if (item.lost) {
    group.children.forEach((mesh) => {
      mesh.material = ghost(mesh.material);
      mesh.castShadow = false;
    });
  }

  group.userData.faceForward = true;
  return group;
}

/* The same trophy blown in glass: clear where you look straight at it, bright
   where it turns away or catches a lamp. The crest and the year stay readable. */
function ghost(material) {
  const clone = material.clone();
  clone.transparent = true;
  clone.depthWrite = false;
  clone.metalness = 0;
  if (clone.map) {
    clone.opacity = 0.5;
    return clone;
  }
  clone.roughness = 0.1;
  clone.envMapIntensity = 1.8;
  clone.color.set(PALETTE.cobaltBright);
  clone.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float rim = pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 2.4 );
      diffuseColor.a = clamp( 0.05 + 0.7 * rim + dot( totalSpecular, vec3( 0.6 ) ), 0.0, 1.0 );
      #include <opaque_fragment>`);
  };
  clone.customProgramCacheKey = () => "glass";
  return clone;
}

/* --------------------------------------------------------- the hall of fame */

/* A manager's own colours, struck as a heraldic shield: domed enamel in a
   silver rim, their crest at the middle of it, and one brass star turning
   overhead for every title. */
function shieldShape(scale) {
  const width = 0.46 * scale;
  const shoulder = 0.56 * scale;
  const point = 0.64 * scale;
  const shape = new THREE.Shape();
  shape.moveTo(-width, shoulder);
  shape.quadraticCurveTo(0, shoulder + 0.07 * scale, width, shoulder);
  shape.lineTo(width, 0.06);
  shape.bezierCurveTo(width, -0.3 * scale, width * 0.62, -point * 0.75, 0, -point);
  shape.bezierCurveTo(-width * 0.62, -point * 0.75, -width, -0.3 * scale, -width, 0.06);
  shape.closePath();
  return shape;
}

/* Ten facets a side, folded up to a peak in the middle. */
function starGeometry(outer, inner, peak) {
  const rim = Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 ? inner : outer;
    const angle = (i / 10) * TAU + Math.PI / 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
  });
  const corners = rim.flatMap((point, i) => {
    const next = rim[(i + 1) % 10];
    return [...point, ...next, 0, 0, peak, ...next, ...point, 0, 0, -peak];
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildShield(item) {
  const group = new THREE.Group();
  const metal = shadowed(new THREE.Mesh(cut("shieldMetal", () => fuse([
    [prism(traced(shieldShape(1.07), 0.03), 0.1, 0.024, { steps: 6 }), 0, 1.02],
    [turned((p) => {
      p.moveTo(0, 0.05);
      p.lineTo(0.15, 0.05);
      p.quadraticCurveTo(0.166, 0.052, 0.162, 0.066);
      p.bezierCurveTo(0.1, 0.078, 0.048, 0.1, 0.044, 0.17);
      p.quadraticCurveTo(0.066, 0.184, 0.044, 0.2);
      p.lineTo(0.04, 0.5);
      p.lineTo(0, 0.5);
    }, 48)]
  ])), shared.silver));
  const foot = shadowed(new THREE.Mesh(cut("shieldFoot", () => standing(circle(0.24, 64), 0.052, 0.012)), shared.lacquer));
  const enamel = shadowed(new THREE.Mesh(
    cut("shieldEnamel", () => prism(traced(shieldShape(0.97), 0.024), 0.05, 0.01, { dome: 0.045 })),
    glazedMaterial({ map: enamelTexture({ color: item.color }) })
  ));
  enamel.position.set(0, 1.02, 0.042);

  const crest = crestDisc(item, { radius: 0.31, thickness: 0.06 });
  crest.position.set(0, 1.1, 0.128);
  group.add(foot, metal, enamel, crest);

  if (item.rings) {
    // Along the top edge of the shield in a shallow arc, each turning to and fro on
    // its own axis but never far enough to be edge on.
    group.userData.stars = Array.from({ length: item.rings }, (_, i) => {
      const star = shadowed(new THREE.Mesh(cut("star", () => starGeometry(0.105, 0.043, 0.03)), shared.gilt));
      const out = i - (item.rings - 1) / 2;
      star.position.set(out * 0.27, 1.84 - out * out * 0.03, 0);
      group.add(star);
      return star;
    });
  }
  return group;
}

/* -------------------------------------------------------------- the records */

/* A record plaque: a lacquered board leaning on its stand with the mark
   engraved across it. Records are silver on cobalt. The lowlights get the same
   board in slate with a gunmetal plate, so the two walls are told apart from
   down the hall rather than only by what they say. */
export function buildPlaque(item, { mounted = false } = {}) {
  const metal = item.tarnished ? "gunmetal" : "silver";
  const trim = item.tarnished ? shared.gunmetal : shared.silver;
  const board = new THREE.Group();

  const backing = shadowed(new THREE.Mesh(
    cut("plaqueBoard", () => roundedBox(1.08, 1.34, 0.085, 0.045, 0.02)), item.tarnished ? shared.slate : shared.cobaltLacquer
  ));
  const fittings = new THREE.Mesh(cut("plaqueTrim", () => fuse([
    [roundedBox(0.944, 0.715, 0.02, 0.016, 0.008), 0, -0.2, 0.048],
    ...[[-0.475, 0.6], [0.475, 0.6]].map(([x, y]) => [new THREE.SphereGeometry(0.024, 20, 14), placed([x, y, 0.044], [], [1, 1, 0.55])])
  ])), trim);
  const face = new THREE.Mesh(cut("plaqueFace", () => new THREE.PlaneGeometry(0.916, 0.687)), plateMaterial(recordFaceTexture({
    value: item.bigValue, label: item.title, holder: item.subtitle, meta: item.meta, accent: item.accent, metal
  })));
  face.position.set(0, -0.2, 0.0592);
  board.add(backing, fittings, face);

  // One crest, or a row of smaller ones when the mark is shared.
  const holders = item.holders || [item];
  const spacing = Math.min(0.4, 0.86 / holders.length);
  const radius = Math.min(0.185, spacing * 0.42);
  holders.forEach((holder, i) => {
    const crest = crestDisc({ ...item, ownerId: holder.ownerId, icon: holder.icon }, { radius, thickness: 0.045 });
    crest.position.set((i - (holders.length - 1) / 2) * spacing, 0.41, 0.058);
    board.add(crest);
  });

  const group = new THREE.Group();
  group.add(board);
  if (!mounted) {
    board.position.y = 0.82;
    board.rotation.x = -0.12;
    const foot = shadowed(new THREE.Mesh(cut("plaqueFoot", () => block(0.74, 0.07, 0.4, 0.02, 0.01)), shared.lacquer));
    const struts = shadowed(new THREE.Mesh(cut("plaqueStruts", () => {
      const rod = new THREE.CylinderGeometry(0.017, 0.017, 0.62, 20);
      return fuse([-0.26, 0.26].map((x) => [rod, placed([x, 0.36, -0.03], [-0.12, 0, 0])]));
    }), trim));
    group.add(foot, struts);
  }
  group.userData.faceForward = true;
  return group;
}

/* --------------------------------------------------------------- the Cellar */

/* The last-place prize. A trophy would be too kind, so it's a throne.

   Built the way the league trophy is, so the two read as a set from down the
   hall: a lacquer base with the year on a plate, and on it a glazed toilet
   dressed in the same silver as the cup (seat, flush lever, bolt caps, the trim
   on the cistern). Modelled facing +Z: the bowl reaches toward the viewer and
   the lid stands up against the cistern, which makes it the one broad face on
   show, so that's where the last-place crest goes. A roll of paper waits on a
   spindle beside it. */
const THRONE = {
  base: 0.36,
  baseDepth: 0.58,
  // the bowl is lathed round and stretched front to back
  bowlZ: 0.07,
  long: 1.28,
  rim: 0.452
};

function slab(rx, rz, depth, bevel, hole = null) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, rx, rz, 0, TAU, false, 0);
  if (!hole) return prism(traced(shape, 0.01, 72), depth, bevel, { steps: 6 });
  const path = new THREE.Path();
  path.absellipse(0, hole.z, hole.rx, hole.rz, 0, TAU, true, 0);
  shape.holes.push(path);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 64
  });
  return geometry.translate(0, 0, -depth / 2);
}

function throneParts() {
  return cut("throne", () => {
    const { base, baseDepth, bowlZ, long, rim } = THRONE;
    const tankZ = bowlZ - 0.435;
    const flat = (y, z) => placed([0, y, z], [-Math.PI / 2, 0, 0]);
    // Foot, trap and bowl in one, walking back down the inside to the
    // waterline so the bowl is hollow from above.
    const bowl = turned((p) => {
      p.moveTo(0, 0);
      p.lineTo(0.172, 0);
      p.quadraticCurveTo(0.186, 0.002, 0.182, 0.018);
      p.bezierCurveTo(0.17, 0.05, 0.122, 0.07, 0.12, 0.17);
      p.bezierCurveTo(0.12, 0.27, 0.236, 0.29, 0.258, 0.4);
      p.quadraticCurveTo(0.268, 0.45, 0.246, rim);
      p.quadraticCurveTo(0.224, rim, 0.206, 0.426);
      p.bezierCurveTo(0.184, 0.39, 0.16, 0.345, 0, 0.338);
    }, 72);
    const lid = placed([0, base + rim + 0.335, tankZ + 0.15], [-0.1, 0, 0]);
    const onLid = (z) => new THREE.Matrix4().multiplyMatrices(lid, placed([0, 0, z]));
    const cap = new THREE.SphereGeometry(0.024, 20, 10, 0, TAU, 0, Math.PI / 2);
    const lever = fuse([
      [new THREE.CylinderGeometry(0.026, 0.026, 0.016, 28), placed([0, 0, 0], [Math.PI / 2, 0, 0])],
      [roundedBox(0.085, 0.017, 0.016, 0.007), 0.04, 0, 0.012],
      [new THREE.SphereGeometry(0.015, 16, 12), 0.084, 0, 0.012]
    ]);
    const roll = placed([0.27, base + 0.12, 0.18], [0, -0.35, 0]);
    const onRoll = (matrix) => new THREE.Matrix4().multiplyMatrices(roll, matrix);
    const sideways = placed([0, 0, 0], [0, 0, Math.PI / 2]);

    return {
      lacquer: fuse([
        [block(0.88, 0.07, 0.74, 0.025, 0.014)],
        [block(0.74, base - 0.068, baseDepth, 0.022, 0.012), 0, 0.068]
      ]),
      china: fuse([
        [bowl, placed([0, base, bowlZ], [], [1, 1, long])],
        [roundedBox(0.3, 0.44, 0.36, 0.09, 0.05), 0, base + 0.22, tankZ + 0.1],
        [roundedBox(0.56, 0.52, 0.22, 0.07, 0.035), 0, base + 0.7, tankZ],
        [roundedBox(0.61, 0.05, 0.27, 0.024, 0.018), 0, base + 0.996, tankZ],
        [slab(0.238, 0.286, 0.026, 0.012), onLid(0.024)]
      ]),
      silver: fuse([
        [slab(0.262, 0.335, 0.018, 0.012, { rx: 0.165, rz: 0.222, z: -0.012 }), flat(base + rim + 0.024, bowlZ)],
        [slab(0.254, 0.302, 0.02, 0.009), onLid(0)],
        [roundedBox(0.612, 0.014, 0.272, 0.007, 0.004), 0, base + 0.964, tankZ],
        [lever, -0.235, base + 0.89, tankZ + 0.116],
        [cap, -0.15, base, bowlZ + 0.1],
        [cap, 0.15, base, bowlZ + 0.1],
        [new THREE.CylinderGeometry(0.012, 0.016, 0.12, 16), onRoll(placed([0, -0.06, 0]))],
        [new THREE.CylinderGeometry(0.011, 0.011, 0.16, 16), onRoll(sideways)]
      ]),
      paper: fuse([
        [new THREE.CylinderGeometry(0.066, 0.066, 0.11, 40, 1, true), onRoll(sideways)],
        [new THREE.RingGeometry(0.02, 0.066, 40), onRoll(placed([-0.055, 0, 0], [0, -Math.PI / 2, 0]))],
        [new THREE.RingGeometry(0.02, 0.066, 40), onRoll(placed([0.055, 0, 0], [0, Math.PI / 2, 0]))]
      ]),
      water: new THREE.CircleGeometry(0.16, 40),
      plateBack: roundedBox(0.44, 0.21, 0.014, 0.008, 0.004),
      plate: new THREE.PlaneGeometry(0.424, 0.1905)
    };
  });
}

export function buildToilet(item) {
  const parts = throneParts();
  const { base, baseDepth, bowlZ, long, rim } = THRONE;
  const group = new THREE.Group();

  const water = new THREE.Mesh(parts.water, shared.water);
  water.rotation.x = -Math.PI / 2;
  water.scale.y = long;
  water.position.set(0, base + 0.36, bowlZ);

  const plateBack = new THREE.Mesh(parts.plateBack, shared.gunmetal);
  plateBack.position.set(0, 0.212, baseDepth / 2 + 0.005);
  const plate = new THREE.Mesh(parts.plate, plateMaterial(yearPlateTexture({ year: item.year, metal: "gunmetal" })));
  plate.position.set(0, 0.212, baseDepth / 2 + 0.0135);

  const crest = crestDisc(item, { radius: 0.15, thickness: 0.036, metal: shared.silver });
  crest.rotation.x = -0.1;
  crest.position.set(0, base + rim + 0.372, bowlZ - 0.435 + 0.15 + 0.054);

  group.add(
    shadowed(new THREE.Mesh(parts.lacquer, shared.lacquer)),
    shadowed(new THREE.Mesh(parts.china, shared.porcelain)),
    shadowed(new THREE.Mesh(parts.silver, shared.silver)),
    shadowed(new THREE.Mesh(parts.paper, shared.tissue)),
    water, plateBack, plate, crest
  );
  group.scale.setScalar(1.12);
  group.userData.faceForward = true;
  return group;
}

/* ------------------------------------------------- the team locker's pieces */

/* The bowl the second and third place finishers take home, struck in the metal
   of the place it marks. */
export function buildPodiumBowl(item) {
  const bronze = item.metal === "bronze";
  const group = new THREE.Group();
  const plinth = shadowed(new THREE.Mesh(cut("bowlPlinth", () => block(0.29, 0.085, 0.29, 0.014, 0.007)), shared.lacquer));
  const bowl = shadowed(new THREE.Mesh(cut("bowl", () => chased(turned((p) => {
    p.moveTo(0, 0);
    p.lineTo(0.098, 0);
    p.quadraticCurveTo(0.106, 0.002, 0.102, 0.014);
    p.bezierCurveTo(0.06, 0.03, 0.046, 0.045, 0.047, 0.07);
    p.quadraticCurveTo(0.048, 0.086, 0.08, 0.098);
    p.bezierCurveTo(0.17, 0.125, 0.2, 0.2, 0.216, 0.29);
    p.quadraticCurveTo(0.222, 0.308, 0.238, 0.314);
    p.quadraticCurveTo(0.244, 0.32, 0.236, 0.326);
    p.quadraticCurveTo(0.218, 0.326, 0.208, 0.3);
    p.bezierCurveTo(0.19, 0.21, 0.15, 0.13, 0, 0.12);
  }, 120), 20, (y, r) => (y > 0.09 && y < 0.22 && r > 0.05 + (y - 0.09) * 1.05
    ? 0.07 * Math.sin(((y - 0.09) / 0.13) * Math.PI) : 0))), bronze ? shared.bronze : shared.silver));
  bowl.position.y = 0.085;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.055), plateMaterial(
    nameplateTexture({ title: String(item.year), metal: bronze ? "gunmetal" : "silver" })
  ));
  plate.position.set(0, 0.0425, 0.1465);
  group.add(plinth, bowl, plate);
  return group;
}

/* Cloth hung from a rod, with a slow wave down it so a row of them does not
   read as cardboard. */
function hung(cloth, wave) {
  const position = cloth.geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) position.setZ(i, wave(position.getX(i), position.getY(i)));
  cloth.geometry.computeVertexNormals();
  return shadowed(cloth);
}

/* A pennant per playoff berth, hung point-down from its own short rail. */
export function buildPennant(item) {
  const group = new THREE.Group();
  const rail = new THREE.Mesh(cut("pennantRail", () => {
    const end = new THREE.SphereGeometry(0.018, 16, 12);
    return fuse([
      [new THREE.CylinderGeometry(0.012, 0.012, 0.34, 16), placed([], [0, 0, Math.PI / 2])],
      [end, -0.17], [end, 0.17]
    ]);
  }), shared.silver);
  const cloth = hung(new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.675, 12, 10), new THREE.MeshStandardMaterial({
    map: pennantTexture({ year: item.year, color: item.cloth || item.color, note: item.note, crown: item.crown }),
    alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0, roughness: 0.78, envMap: shared.envMap, envMapIntensity: 0.5
  })), (x, y) => Math.sin(x * 6.5 + y * 1.2) * 0.02 * (0.4 + (0.34 - y) / 0.68));
  cloth.position.y = -0.35;
  group.add(rail, cloth);
  return group;
}

/* Both honours hang by their ring from a point at their own origin, the way a
   pennant hangs from its rail, so a row of stars and ribbons lines up along its
   top edge no matter how far each one drops below it. */
function hanger(drop) {
  return new THREE.Mesh(fuse([
    [new THREE.TorusGeometry(0.03, 0.007, 10, 28), 0, -0.03],
    [new THREE.CylinderGeometry(0.005, 0.005, drop, 8), 0, -0.06 - drop / 2]
  ]), shared.silver);
}

/* The season each honour belongs to, on the plate the league trophy carries
   its year on. */
function yearPlate(item, metal) {
  return new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.135), plateMaterial(yearPlateTexture({ year: item.year, metal })));
}

/* The star and the ribbon are a pair, so they are cut to one size and hang from
   one height: the middle of each is its origin, or this far under its ring. */
export const HONOUR = { radius: 0.2, drop: 0.28, plate: 0.71 };

/* The gold star for leading the league in regular-season scoring. A star and
   nothing else: it is the one honour the standings hand out for putting up
   points rather than for winning with them, and it should read as a gold star
   from across the room.

   Compact is the form that gets pinned to the corner of a pennant. It loses the
   ring, the chain and the year plate: the pennant it is pinned to is already
   saying which season this was. */
export function buildScoringStar(item, { compact = false } = {}) {
  const group = new THREE.Group();
  const medal = new THREE.Group();
  const backing = shadowed(new THREE.Mesh(prism(circle(0.158, 56), 0.03, 0.008), shared.cobaltLacquer));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.01, 12, 56), shared.gilt);
  // Its points break the edge of the disc, and it stands well proud of it.
  const star = shadowed(new THREE.Mesh(starGeometry(HONOUR.radius * 1.16, 0.1, 0.085), shared.gilt));
  star.position.z = 0.03;
  medal.add(backing, rim, star);
  group.add(medal);
  // Built around the origin when it is a pin, so it sits where it is put.
  if (compact) return group;

  medal.position.y = -HONOUR.drop;
  const plate = yearPlate(item, "brass");
  plate.position.set(0, -HONOUR.plate, 0.004);
  group.add(hanger(0.05), plate);
  return group;
}

/* The scalloped edge of a rosette, drawn as one closed curve whose radius
   ripples rather than as a ring of separate pleats. */
function rosetteLayer(radius, color, { lobes = 15, depth = 0.16 } = {}) {
  const shape = new THREE.Shape();
  const steps = lobes * 10;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * TAU;
    const r = radius * (1 - depth / 2 + (depth / 2) * Math.cos(angle * lobes));
    shape[i ? "lineTo" : "moveTo"](Math.cos(angle) * r, Math.sin(angle) * r);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2
  });
  return shadowed(new THREE.Mesh(geometry, satinCloth(color)));
}

function satinCloth(color) {
  return new THREE.MeshStandardMaterial({
    color, metalness: 0, roughness: 0.6, side: THREE.DoubleSide, envMap: shared.envMap, envMapIntensity: 0.6
  });
}

/* A prize ribbon's swallow-tailed tail. */
function ribbonTail(width, length, color) {
  const shape = new THREE.Shape();
  const half = width / 2;
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, -length);
  shape.lineTo(0, -length + width * 0.44);
  shape.lineTo(-half, -length);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.01, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1
  });
  return shadowed(new THREE.Mesh(geometry, satinCloth(color)));
}

/* The red, white and blue ribbon for finishing a season with the most wins.
   A rosette pleated red, white and blue from the middle out, with two tails
   under it, so it reads as a first-place ribbon at a glance rather than as one
   more team colour on a wall already full of them. */
const RIBBON = { red: 0xb3122c, white: 0xeef2f8, blue: 0x1c3fb0 };

export function buildWinsRibbon(item, { compact = false } = {}) {
  const group = new THREE.Group();

  // Tails first, so the rosette sits over the top of where they are pinned.
  const tails = new THREE.Group();
  tails.position.set(0, 0.03, -0.012);
  [[-0.10, 0.28, RIBBON.blue], [0.10, -0.28, RIBBON.red]].forEach(([x, lean, color]) => {
    const tail = ribbonTail(0.125, 0.38, color);
    tail.position.x = x;
    tail.rotation.z = lean;
    tails.add(tail);
  });

  const rosette = new THREE.Group();
  const white = rosetteLayer(0.138, RIBBON.white, { lobes: 13, depth: 0.18 });
  white.position.z = 0.016;
  white.rotation.z = Math.PI / 13;
  const red = rosetteLayer(0.09, RIBBON.red, { lobes: 11, depth: 0.2 });
  red.position.z = 0.032;
  const button = new THREE.Mesh(prism(circle(0.042, 32), 0.026, 0.008), shared.silver);
  button.position.z = 0.054;
  rosette.add(rosetteLayer(HONOUR.radius * 0.94, RIBBON.blue), white, red, button);

  group.add(tails, rosette);
  if (compact) return group;

  [tails, rosette].forEach((part) => { part.position.y -= HONOUR.drop; });
  const plate = yearPlate(item, "silver");
  plate.position.set(0, -HONOUR.plate, 0.004);
  group.add(hanger(0.05), plate);
  return group;
}

/* The team's flag, across the top of their wall. */
export function buildTeamFlag(locker) {
  const group = new THREE.Group();
  const rod = shadowed(new THREE.Mesh(cut("flagRod", () => {
    const finial = new THREE.SphereGeometry(0.045, 24, 16);
    return fuse([
      [new THREE.CylinderGeometry(0.024, 0.024, 3.25, 20), placed([], [0, 0, Math.PI / 2])],
      [finial, -1.65], [finial, 1.65]
    ]);
  }), shared.silver));
  rod.position.y = 0.86;

  const cloth = hung(new THREE.Mesh(new THREE.PlaneGeometry(3.02, 1.60, 32, 8), new THREE.MeshStandardMaterial({
    map: teamFlagTexture({
      icon: locker.icon,
      color: locker.color,
      team: locker.team,
      owner: locker.name,
      ownerId: locker.ownerId,
      since: locker.seasons.length ? locker.seasons[0].year : null
    }),
    metalness: 0, roughness: 0.7, side: THREE.DoubleSide, envMap: shared.envMap, envMapIntensity: 0.5
  })), (x, y) => Math.sin(x * 2.1) * 0.05 * (0.55 + (0.8 - y) * 0.4));
  cloth.position.y = 0.03;
  group.add(rod, cloth);
  return group;
}

export function buildExhibitObject(item) {
  switch (item.kind) {
    case "pillar": return buildShield(item);
    case "plaque": return buildPlaque(item);
    case "toilet": return buildToilet(item);
    default: return buildLeagueTrophy(item);
  }
}
