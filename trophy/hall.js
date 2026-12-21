/* The building. Everything here spans the whole gallery in one mesh, or is an
   InstancedMesh of a repeated element, so the room costs a couple of dozen draw
   calls no matter how many wings the league grows into.

   It is one idea repeated: black piers with a lit niche between each pair, an
   exhibit standing in front of every niche, and a stone floor polished enough
   to show all of it again upside down. The light in the niches is painted on,
   and follows you: each one comes up as you reach it and goes down behind you,
   in the mood of the wing it belongs to. */

import * as THREE from "three";
import { contactTexture, nicheLightTexture, wingTitleTexture } from "./textures.js";
import { materials } from "./models.js";
import { block, roundedBox } from "./geometry.js";
import { buildMirror } from "./mirror.js";

export const LAYOUT = {
  spacing: 3.1,       // metres between neighbouring pedestals
  wingGap: 5.6,       // extra room at a wing boundary, for the wing's name
  mascotGap: 7,       // and at the one where the dog sits
  itemZ: 0,           // the pedestals all stand on one line
  pierZ: -1.3,        // the face of the piers behind them
  nicheZ: -2.1,       // the back of the niches between the piers
  nicheWidth: 2.34,
  nicheHeight: 3.62,
  frontZ: 11,         // where the floor stops, behind the viewer
  ceilingY: 5.6
};

/* The same gallery, stood on its end.

   A phone held upright is a tall window onto a room that runs sideways, and
   walking it by swiping up asks the viewer to hold two directions in their head
   at once: the swipe goes one way, the hall goes the other. So on a phone the
   hall is not a corridor at all: it is a shaft, and the exhibits are stacked
   one above another down it, each in its own niche. Swiping up moves you down
   the stack, which is the only thing a vertical swipe has ever meant.

   The rail is unchanged: same order, same stops, same distances between them.
   Only which axis those distances are spent on changes, and everything that
   places something in the room asks `railPlace` rather than assuming x. */
export const SHAFT = {
  spacing: 3.86,
  wingGap: 5.7,
  mascotGap: 7.9,
  frontZ: 0.74,       // the face of the wall the niches are cut into
  nicheZ: -1.12,
  nicheWidth: 2.02,
  nicheHeight: 3.52,
  mascotHeight: 2.35,
  slab: 0.16,
  half: 4             // how far the wall runs either side
};

/* What the light in each wing is made of, and how bright its niches get.

   Brass light for the titles, cobalt for the managers, plain silver for the
   records, the same silver with the life gone out of it for the lowlights, and
   one bad tube over the tiles in the Cellar. */
const MOOD = {
  champions: { light: "#ffdcae", key: "#fff1de", level: 1 },
  hall: { light: "#5478ff", key: "#f2f4ff", level: 0.85 },
  records: { light: "#c3d2f2", key: "#f4f7ff", level: 0.8 },
  lowlights: { light: "#8794b4", key: "#d9e2f7", level: 0.42 },
  cellar: { light: "#ff6f6a", key: "#fff3ea", level: 0.55, tiled: true }
};

export function moodOf(wingId) {
  return MOOD[wingId] || MOOD.records;
}

/* Walks the rail once and fixes where every exhibit stands, plus where each
   wing begins and where the wall between it and the last one is. Everything
   downstream reads these numbers rather than recomputing them.

   Positions are distances along the rail, not coordinates. `railPlace` turns a
   distance into a point, and it is the only place that knows which way the
   gallery runs. */
export function planLayout(hall, { vertical = false } = {}) {
  const room = vertical ? SHAFT : LAYOUT;
  let x = 0;
  const positions = [];
  hall.wings.forEach((wing, index) => {
    // The dog sits on the threshold of the hall of fame, and needs the floor.
    const gap = wing.id === "hall" ? room.mascotGap : room.wingGap;
    if (index > 0) x += gap;
    wing.startX = x;
    wing.gap = index > 0 ? gap : room.wingGap;
    wing.items.forEach((item, itemIndex) => {
      positions[item.railIndex] = x + itemIndex * room.spacing;
    });
    x += (wing.items.length - 1) * room.spacing;
  });
  return { positions, minX: positions[0] - room.wingGap, maxX: x + room.wingGap, vertical, spacing: room.spacing };
}

/* A distance along the rail, as a point in the room. A corridor spends it going
   right; a shaft spends it going down, so the first exhibit is at the top and
   the rail reads like a page. */
export function railPlace(layout, distance, into = {}) {
  into.x = layout.vertical ? 0 : distance;
  into.y = layout.vertical ? -distance : 0;
  into.z = LAYOUT.itemZ;
  return into;
}

/* Builds the room, and hands back the two things the frame loop needs from it:
   `follow`, which brings the niches up around a point on the rail, and `floor`,
   if there is a polished one to draw reflections in. */
export function buildRoom(parent, hall, layout) {
  const room = new THREE.Group();
  const niches = hall.rail.map((item, index) => ({
    along: layout.positions[index], mood: moodOf(item.wing)
  }));
  const built = layout.vertical ? buildShaft(room, hall, layout, niches) : buildCorridor(room, hall, layout, niches);
  parent.add(room);
  return { room, floor: null, mirror: null, ...built, follow: nicheFollower(niches) };
}

/* ------------------------------------------------------------------- niches */

const dummy = new THREE.Object3D();
const tint = new THREE.Color();

/* Every niche's back in two instanced meshes, reeded and tiled, and the strip
   of light at the head of each in a third. `height` is the opening's, since the
   dog's is lower than the rest. */
function hangNiches(room, layout, niches, { width, height, backZ, stripZ }) {
  const { reed, tile } = materials().textures;
  const light = nicheLightTexture();
  // The painted light runs once over the opening; the reeds and tiles repeat.
  light.channel = 1;
  const surface = (textures, across, down, extra) => {
    const repeat = (texture) => {
      const copy = texture.clone();
      copy.repeat.set(across, down);
      return copy;
    };
    return new THREE.MeshStandardMaterial({
      map: repeat(textures.map), normalMap: repeat(textures.normalMap),
      lightMap: light, envMap: materials().envMap, dithering: true, ...extra
    });
  };
  const reeded = surface(reed, 26, 1, { lightMapIntensity: 5.4, metalness: 0, roughness: 0.55, envMapIntensity: 0.4 });
  const tiled = surface(tile, 2.25, 3.5, { lightMapIntensity: 3, metalness: 0, roughness: 0.36, envMapIntensity: 0.9 });

  const plane = new THREE.PlaneGeometry(width, 1);
  plane.setAttribute("uv1", plane.attributes.uv);
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(width - 0.12, 0.022, 0.05), new THREE.MeshBasicMaterial(), niches.length);
  room.add(strips);

  [false, true].forEach((isTiled) => {
    const mine = niches.filter((niche) => Boolean(niche.mood.tiled) === isTiled);
    if (!mine.length) return;
    const backs = new THREE.InstancedMesh(plane, isTiled ? tiled : reeded, mine.length);
    backs.receiveShadow = true;
    mine.forEach((niche, i) => {
      const spot = railPlace(layout, niche.along);
      const tall = niche.height || height;
      dummy.position.set(spot.x, spot.y + tall / 2, backZ);
      dummy.scale.set(1, tall, 1);
      dummy.updateMatrix();
      backs.setMatrixAt(i, dummy.matrix);
      niche.back = { mesh: backs, index: i };
    });
    backs.frustumCulled = false;
    room.add(backs);
  });

  dummy.scale.set(1, 1, 1);
  niches.forEach((niche, i) => {
    const spot = railPlace(layout, niche.along);
    dummy.position.set(spot.x, spot.y + (niche.height || height) - 0.012, stripZ);
    dummy.updateMatrix();
    strips.setMatrixAt(i, dummy.matrix);
    niche.strip = { mesh: strips, index: i };
  });
  strips.frustumCulled = false;
}

/* Brings each niche up as the viewer reaches it. Only the ones whose light has
   actually changed are written. */
function nicheFollower(niches) {
  return (along, spacing) => {
    niches.forEach((niche) => {
      const near = Math.max(0, 1 - Math.abs(niche.along - along) / (spacing * 1.45));
      const lit = 0.07 + 0.93 * near * near * (3 - 2 * near);
      if (Math.abs(lit - (niche.lit ?? -1)) < 0.002) return;
      niche.lit = lit;
      tint.set(niche.mood.light).multiplyScalar(0.28 * lit * niche.mood.level);
      niche.back.mesh.setColorAt(niche.back.index, tint);
      niche.back.mesh.instanceColor.needsUpdate = true;
      tint.set(niche.mood.light).lerp(WHITE, 0.45).multiplyScalar(0.15 + 3.2 * lit * niche.mood.level);
      niche.strip.mesh.setColorAt(niche.strip.index, tint);
      niche.strip.mesh.instanceColor.needsUpdate = true;
    });
  };
}
const WHITE = new THREE.Color(1, 1, 1);

/* The name of a wing, standing on the wall you pass to get into it. */
function hangTitle(room, wing, width, [x, y, z]) {
  const mood = moodOf(wing.id);
  const title = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width * 0.375),
    new THREE.MeshBasicMaterial({
      map: wingTitleTexture({ name: wing.name, kicker: wing.kicker }),
      color: new THREE.Color(mood.light).lerp(WHITE, 0.55), transparent: true, depthWrite: false
    })
  );
  title.position.set(x, y, z);
  room.add(title);
}

/* A run of pieces of one shape, stretched along x to whatever each gap needs. */
function instanced(room, geometry, material, places) {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length);
  places.forEach(([x, y, z, sx = 1, sy = 1, sz = 1], i) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  room.add(mesh);
  return mesh;
}

/* ---------------------------------------------------------------- corridor */

function buildCorridor(room, hall, layout, niches) {
  const mat = materials();
  const { quality } = mat;
  const { minX, maxX, positions } = layout;
  const { pierZ, nicheZ, nicheWidth, nicheHeight, ceilingY, frontZ } = LAYOUT;
  const span = maxX - minX;
  const centre = (minX + maxX) / 2;

  hangNiches(room, layout, niches, { width: nicheWidth, height: nicheHeight, backZ: nicheZ, stripZ: pierZ - 0.1 });

  /* The wall is what is left between the niches: a pier between neighbours, a
     broad one at a threshold, and a lintel set back a hand's width over the
     lot. A pier's edge is where it catches the light, so no two widths share a
     stretched geometry. */
  const depth = pierZ - nicheZ + 0.3;
  const runs = new Map();
  let from = minX;
  const pier = (to) => {
    const width = Number((to - from).toFixed(3));
    if (!runs.has(width)) runs.set(width, []);
    runs.get(width).push([(from + to) / 2, 0, pierZ - depth / 2]);
  };
  positions.forEach((x) => {
    pier(x - nicheWidth / 2);
    from = x + nicheWidth / 2;
  });
  pier(maxX);
  runs.forEach((places, width) => instanced(room, block(width, ceilingY, depth, 0.03, 0.01), mat.pier, places));

  const lintel = new THREE.Mesh(roundedBox(span, ceilingY - nicheHeight, 0.5, 0.012), mat.pier);
  lintel.position.set(centre, (ceilingY + nicheHeight) / 2, pierZ - 0.31);
  lintel.receiveShadow = true;
  room.add(lintel);

  /* The floor. It draws the room again in itself where the device can stand a
     second pass, and settles for the studio's reflection where it cannot. */
  const depthZ = frontZ - nicheZ;
  const stone = mat.textures.stone.clone();
  stone.repeat.set(span / 3.4, depthZ / 3.4);
  const surface = new THREE.MeshStandardMaterial({
    map: stone, color: 0x10141f, metalness: 0.1, roughness: quality.mirror ? 0.34 : 0.22,
    envMap: mat.envMap, envMapIntensity: quality.mirror ? 0.12 : 0.5, dithering: true
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(span + 12, depthZ), surface);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centre, 0, (nicheZ + frontZ) / 2);
  floor.receiveShadow = true;
  room.add(floor);

  // A line of light where the wall meets the floor, which is what makes the
  // length of the room legible, and the ceiling's own slot over the rail.
  const line = (z, y, power, height, deep) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(span, height, deep),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fb4ff).multiplyScalar(power) })
    );
    mesh.position.set(centre, y, z);
    room.add(mesh);
  };
  line(pierZ + 0.004, 0.012, 0.75, 0.014, 0.02);
  line(1.6, ceilingY - 0.02, 1.6, 0.03, 0.1);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(span + 12, depthZ), mat.pier);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(centre, ceilingY, (nicheZ + frontZ) / 2);
  room.add(ceiling);

  for (const [x, facing] of [[minX, 1], [maxX, -1]]) {
    const end = new THREE.Mesh(new THREE.PlaneGeometry(depthZ, ceilingY), mat.pier);
    end.rotation.y = facing * Math.PI / 2;
    end.position.set(x, ceilingY / 2, (nicheZ + frontZ) / 2);
    room.add(end);
  }

  hall.wings.forEach((wing, index) => {
    // The first wing has no neighbour on its left to be halfway from, so its
    // name stands close enough in to be read from the first exhibit.
    const width = index === 0 ? 2.5 : 2.9;
    const x = index === 0 ? wing.startX - nicheWidth / 2 - 0.12 - width / 2 : wing.startX - wing.gap / 2;
    hangTitle(room, wing, width, [x, 2.35, pierZ + 0.012]);
  });

  return { floor, mirror: quality.mirror ? buildMirror(surface, { scale: quality.mirror }) : null };
}

/* ------------------------------------------------------------------- shaft */

/* The same niches cut one above another into a single black wall, each with a
   slab of stone for the exhibit to stand on. */
function buildShaft(room, hall, layout, niches) {
  const mat = materials();
  const { minX, maxX, positions } = layout;
  const { frontZ, nicheZ, nicheWidth, nicheHeight, mascotHeight, slab, half } = SHAFT;
  const span = maxX - minX + 8;
  const middle = -(minX + maxX) / 2;

  // The dog's shelf is a niche like any other, halfway across his threshold.
  const threshold = hall.wings.find((wing) => wing.id === "hall");
  if (threshold) {
    niches.push({
      along: threshold.startX - threshold.gap / 2, mood: moodOf("champions"), height: mascotHeight
    });
  }
  hangNiches(room, layout, niches, { width: nicheWidth, height: nicheHeight, backZ: nicheZ, stripZ: frontZ - 0.16 });

  const deep = frontZ - nicheZ + 0.2;
  const side = half - nicheWidth / 2;
  const cheeks = roundedBox(side, span, deep, 0.02, 0.008);
  instanced(room, cheeks, mat.wall, [-1, 1].map((s) => [s * (nicheWidth / 2 + side / 2), middle, frontZ - deep / 2]));

  /* What is solid between one opening and the next, from the slab an exhibit
     stands on down to the head of the niche below it. */
  const openings = niches
    .map((niche) => ({ top: -niche.along + (niche.height || nicheHeight), foot: -niche.along }))
    .sort((a, b) => b.foot - a.foot);
  const slabs = [];
  const solids = [];
  openings.forEach((opening, i) => {
    slabs.push([0, opening.foot - slab, frontZ - deep / 2 + 0.03]);
    const next = openings[i + 1];
    const bottom = next ? next.top : opening.foot - 6;
    solids.push([0, bottom, frontZ - deep / 2 - 0.02, 1, opening.foot - slab - bottom, 1]);
  });
  solids.push([0, openings[0].top, frontZ - deep / 2 - 0.02, 1, 8, 1]);
  instanced(room, block(nicheWidth, slab, deep, 0.012, 0.007), mat.stone, slabs);
  const solid = new THREE.BoxGeometry(nicheWidth, 1, deep - 0.02).translate(0, 0.5, 0);
  instanced(room, solid, mat.wall, solids);

  // One thin line down each side of the opening, so the shaft has a length you
  // can feel even where there is no shelf in frame.
  instanced(room, new THREE.BoxGeometry(0.012, span, 0.012), new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x9fb4ff).multiplyScalar(0.45)
  }), [-1, 1].map((s) => [s * (nicheWidth / 2 + 0.07), middle, frontZ]));

  hall.wings.forEach((wing, index) => {
    // On the solid wall over the first opening you come to in the new wing,
    // which at the hall of fame is the dog's.
    const threshold = wing.id === "hall";
    const head = threshold
      ? -(wing.startX - wing.gap / 2) + mascotHeight
      : -wing.startX + nicheHeight;
    const above = index === 0 ? head + 1.6 : -positions[wing.start - 1] - slab;
    hangTitle(room, wing, 1.5, [0, threshold ? head + 0.36 : (head + above) / 2, frontZ - 0.005]);
  });

  return {};
}

/* ------------------------------------------------------------------ lights */

/* Three lights ride along with the viewer: one hard key with the only shadow in
   the room, and two behind the exhibit that draw its edges. Everything else is
   the studio in the environment map, or painted on.

   A shaft's key comes from lower and further out than a corridor's, because the
   space above an exhibit is the shelf the last one is standing on. */
export function buildTravellingLights(parent, quality, { vertical = false } = {}) {
  const pose = vertical
    ? { key: [-1.5, 3.3, 5.2], aim: [0, 1.35, 0], rims: [[-0.86, 3.1, -0.7], [0.86, 3.1, -0.7]], power: 210, rim: 30, angle: 0.31 }
    : { key: [-2.1, 5.4, 4.6], aim: [0, 1.3, 0], rims: [[-1.5, 3.9, -1.0], [1.5, 3.9, -1.0]], power: 250, rim: 70, angle: 0.29 };

  const key = new THREE.SpotLight(0xffffff, pose.power, 16, pose.angle, 0.85, 2);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(quality.shadowMap);
  key.shadow.camera.near = 2.5;
  key.shadow.camera.far = 11;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = quality.light ? 2.5 : 4;
  const rims = pose.rims.map((at) => {
    const light = new THREE.SpotLight(0xb9caff, pose.rim, 7, 0.7, 0.8, 2);
    return { light, at };
  });
  parent.add(key, key.target);
  rims.forEach(({ light }) => parent.add(light, light.target));

  const colour = new THREE.Color();
  const base = new THREE.Vector3();
  const put = (node, [x, y, z]) => {
    node.position.set(base.x + x, base.y + y, base.z + z);
    node.updateMatrixWorld();
  };

  return {
    key,
    /* `spot` is the foot of whatever is being lit. */
    update(spot, keyColour, ease) {
      base.set(spot.x, spot.y, spot.z);
      put(key, pose.key);
      put(key.target, pose.aim);
      rims.forEach(({ light, at }) => {
        put(light, at);
        put(light.target, pose.aim);
      });
      key.color.lerp(colour.set(keyColour), ease);
    }
  };
}

/* The soft dark patch a pedestal presses into the floor, under the shadow the
   key throws. */
let contact = null;
export function contactShadow(width, opacity = 0.85) {
  contact ??= new THREE.MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false });
  const material = opacity === 1 ? contact : contact.clone();
  material.opacity = opacity;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  mesh.renderOrder = -1;
  return mesh;
}
