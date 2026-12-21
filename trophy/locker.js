/* The team locker: one manager's wall, everything they have to be proud of on
   it at once.

   The hall's wings are league-wide and argue about who holds what. A locker
   does not argue — every manager has one, every one of them has something in
   it, and nothing on the wall is a lowlight. It reads as a wall rather than an
   aisle: you see the whole thing on arrival, then zoom into any piece of it.

   The wall is walnut and the case is cut into it. On a wide screen it is two
   bays side by side, who they are and then what they did:

     flag        the team's colours, over the shelf
     shelf       a league trophy per title, a bowl per podium
     pennants    one per playoff berth, hung point-down from a rail, with that
                 season's star and ribbon pinned to its two posts
     plaques     personal bests, mounted in a row

   The bays are cut to fit whatever a manager has, so one berth and five both
   get a composed case. The team's colour is in the flag and the lines
   of light: the wood, the metals and the plates are the same in every room. The
   whole thing is built when a locker is opened and thrown away when it closes:
   ten lockers of canvas textures resident at once is not worth the memory.

   On a screen held upright the same case is one tall bay, with the flag across
   the top and a column for each kind of thing under it. */

import * as THREE from "three";
import { fmt } from "./accolades.js";
import {
  buildLeagueTrophy, buildPennant, buildPlaque, buildPodiumBowl, buildScoringStar,
  HONOUR, buildTeamFlag, buildWinsRibbon, isShared, materials, teamLine
} from "./models.js";
import { block } from "./geometry.js";
import { buildMirror } from "./mirror.js";
import { PALETTE, captionTexture, mix, nicheLightTexture, walnutTextures } from "./textures.js";

/* Where the room sits. Far enough from the hall that neither is ever in the
   other's frustum, so the two can simply be shown and hidden. */
const LOCKER_ORIGIN = new THREE.Vector3(0, 0, -220);

/* Rows stack from the top down rather than sitting at fixed heights, because
   what a manager has decides how much room each of them needs. */
const ROW_GAP = 0.3;
const CAPTION_DROP = 0.26;

const SIZE = {
  flag: 0.94,
  flagHalf: 0.80,
  flagWidth: 3.35,    // rod and all, before any scaling
  pennant: 1.72,
  pennantDrop: 1.22,
  trophy: 1.02,       // how much height a row of them is given
  bowl: 0.5,
  trophyScale: 0.5,
  bowlScale: 1.2,
  plaque: 0.8,
  plaqueDrop: 1.08
};

/* The case. How deep the bays are cut, how high off the floor they start, and
   the air left round what is in them. */
const CASE = { depth: 0.8, foot: 0.62, side: 0.38, head: 0.34, sill: 0.3, between: 0.22 };

const WALL_Z = -0.55;

/* Pennant cloth. Every berth flies the same blue so a wall reads at a glance
   as "five Januaries in the bracket"; a division crown flies gold. */
const PENNANT_BLUE = PALETTE.cobalt;
const PENNANT_GOLD = "#8a5f12";

/* How wide the boards lining a case are. */
const LINING = 0.13;

/* How many of a thing go to a row before it wraps, and how far apart they are.
   A full row of berths shares its spacing with the bests under it. */
const ROWS = { trophies: 5, shelfGap: 0.67, honours: 6, honourGap: 0.94, pinnedGap: 1.34 };

/* One cell of the folded wall's grid, and how far each kind of piece is scaled
   down to sit inside one.

   The columns are set much further apart than a piece is wide. Every piece on
   this wall is taller than it is wide, so what a cell can hold is decided by its
   height and never by its width — spreading the columns costs nothing and is
   what stops three columns of small things reading as one narrow stripe down the
   middle of a phone. */
const COLUMN = {
  pitch: 1.32,   // across, from one column to the next
  drop: 1.16,    // down, from one cell to the next
  pennant: 1.3,  // before the cell takes it in — a berth is read before anything
  trophy: 0.9,   // on top of whatever the shelf scale already is
  plaque: 0.82,
  caption: 0.3
};

/* The air around a piece inside its cell. Without it two neighbours can be
   exactly the height of the gap between them and still read as touching. */
const CELL_PAD = 0.14;

/* A star or a ribbon pinned to a pennant's post: how wide it is against the
   pennant, how far out from the pennant's middle it sits and how far down from
   its top, all as fractions of the pennant as built, so one set of numbers does
   for a desktop wall and for a cell on a phone. Both are placed by the middle of
   the star or the rosette, so the two are always level. */
const BADGE = { span: 0.62, post: 0.62, drop: 0.17, out: 0.14 };

const ordinal = (n) => {
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n] || "th";
  return `${n}${suffix}`;
};

/* Lays out n items across a row, wrapping at `perRow`, and returns a position
   for each. Rows centre themselves, so one item sits in the middle rather than
   at the left edge. */
function spread(count, { perRow, gap, top, rowGap, middle = 0 }) {
  const spots = [];
  for (let index = 0; index < count; index += 1) {
    const row = Math.floor(index / perRow);
    const inRow = Math.min(perRow, count - row * perRow);
    const column = index - row * perRow;
    spots.push({
      x: middle + (column - (inRow - 1) / 2) * gap,
      y: top - row * rowGap
    });
  }
  return spots;
}

/* The room, less the wall: a polished floor, the light, and the walnut the wall
   is made of. The wall itself is cut to fit whoever it is for. */
export function buildLockerRoom(scene) {
  const mat = materials();
  const { quality } = mat;
  const room = new THREE.Group();
  room.position.copy(LOCKER_ORIGIN);
  room.visible = false;

  const light = nicheLightTexture();
  light.channel = 1;
  const walnut = walnutTextures();
  // The board that lines a case is a narrow one, lit from the strip over it. The
  // ones the wall is made of are four times as wide and kept in the dark.
  const lining = new THREE.MeshStandardMaterial({
    ...walnut, color: 0xdcd2ca, lightMap: light, lightMapIntensity: 5, metalness: 0, roughness: 0.5,
    envMap: mat.envMap, envMapIntensity: 0.5, dithering: true
  });
  const boards = (texture) => {
    const copy = texture.clone();
    copy.repeat.multiplyScalar(1 / (LINING * 32));
    copy.repeat.y = 1 / 3;
    return copy;
  };
  const panelling = new THREE.MeshPhysicalMaterial({
    map: boards(walnut.map), normalMap: boards(walnut.normalMap), color: 0x8a7a70, metalness: 0, roughness: 0.6,
    specularIntensity: 0.25, envMap: mat.envMap, envMapIntensity: 0.6, dithering: true
  });

  const front = WALL_Z - 0.1 + CASE.depth;
  const stone = new THREE.MeshStandardMaterial({
    map: mat.textures.stone, color: 0x10141f, metalness: 0.1, roughness: quality.lockerMirror ? 0.34 : 0.24,
    envMap: mat.envMap, envMapIntensity: quality.lockerMirror ? 0.12 : 0.6, dithering: true
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), stone);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, front + 6.9);
  floor.receiveShadow = true;

  // The line of light the hall has along the foot of its wall, in their colour.
  const skirting = new THREE.Mesh(new THREE.BoxGeometry(26, 0.016, 0.02), new THREE.MeshBasicMaterial());
  skirting.position.set(0, 0.012, front + 0.014);
  room.add(floor, skirting);

  /* One hard key over the viewer's left shoulder, so everything in the case
     throws a shadow down it and to the right, and a soft light with none to
     open the shadows up. A wall is read all at once rather than one plinth at a
     time, so the key has to cover all of it. */
  const key = new THREE.SpotLight(0xfff6ea, 1, 0, 0.5, 0.8, 2);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(quality.shadowMap);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = quality.light ? 2 : 3.5;
  const fill = new THREE.HemisphereLight(0xdfe7ff, 0x1a2036, 0.55);
  room.add(key, key.target, fill);
  scene.add(room);

  return {
    room,
    floor,
    lining,
    panelling,
    mirror: quality.lockerMirror ? buildMirror(stone, { scale: quality.lockerMirror }) : null,

    /* Points the key at the wall that has just gone up, and opens it to cover
       that wall and no more. */
    light({ centre, size }) {
      const at = centre.clone().sub(room.position);
      key.position.set(at.x - 4.4, at.y + 4.4, at.z + 12);
      key.target.position.copy(at);
      const away = key.position.distanceTo(at);
      key.angle = Math.atan((Math.hypot(size.x, size.y) / 2 + 0.7) / away);
      key.intensity = 6 * away * away;
      key.shadow.camera.near = away - 6;
      key.shadow.camera.far = away + 6;
    },

    setColour(colour) {
      skirting.material.color.set(mix(colour, "#ffffff", 0.3)).multiplyScalar(1.5);
    }
  };
}

/* Builds one manager's wall into `room`, and hands back the pieces the camera
   and the pointer need: what can be clicked, and how big the wall came out. */
export function buildLockerWall({ room, lining, panelling }, locker, { narrow = false } = {}) {
  const mat = materials();
  const wall = new THREE.Group();
  const items = [];
  const perishable = [];

  // Anything cut for this one manager is thrown away when they close.
  const track = (node) => {
    node.traverse((child) => {
      if (!child.isMesh) return;
      const { geometry, material } = child;
      perishable.push(...[geometry, material, !isShared(material) && material.map].filter((part) => part && !isShared(part)));
    });
    return node;
  };

  const accent = locker.color;

  /* Hangs one piece on the wall. The holder sits where the piece goes; the
     spinner inside it is pivoted on the piece's own centre, so inspecting a
     trophy turns it in place instead of swinging it around its foot.

     Turning a piece sweeps a sphere around that centre, and a wall has two
     surfaces close enough to be caught by it: the panelling behind, and the
     shelf underneath anything standing on one. So each piece works out how far
     it must come forward and lift to turn freely — and where coming forward
     far enough would fly it at the viewer, as it would for a banner three
     metres wide, how far it may turn instead. */
  const CLEAR = 0.06;
  const MAX_PUSH = 0.45;
  const wallFace = WALL_Z - 0.1;

  const mount = (object, x, y, z, meta, { standsOn = null } = {}) => {
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const localCentre = bounds.getCenter(new THREE.Vector3());
    const half = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5);

    const spinner = new THREE.Group();
    spinner.position.copy(localCentre);
    object.position.sub(localCentre);
    spinner.add(object);

    // A piece stands on its own underside, not on its origin. Several are
    // modelled with a bevelled base that reaches below y=0, and trusting the
    // origin sank them a couple of centimetres into the shelf.
    const seatY = standsOn === null ? y : standsOn - bounds.min.y;

    const holder = new THREE.Group();
    holder.position.set(x, seatY, z);
    holder.add(spinner);

    // Where the piece turns about, and how far its corners reach from there.
    const centreZ = z + localCentre.z;
    const centreY = seatY + localCentre.y;
    const sweep = half.length();

    const push = Math.min(MAX_PUSH, Math.max(0, sweep - (centreZ - wallFace) + CLEAR));
    const lift = standsOn === null
      ? 0
      : Math.max(0, sweep - (centreY - standsOn) + CLEAR);

    // Whatever depth is left once it has come forward decides how far it turns.
    const room = centreZ + push - wallFace - CLEAR;
    const limit = (reachAcross, reachDeep) => {
      const reach = Math.hypot(reachAcross, reachDeep);
      if (reach <= room) return Infinity;
      return Math.max(0.08, Math.asin(Math.min(1, room / reach)) - Math.atan2(reachDeep, reachAcross));
    };

    holder.userData.locker = meta;
    holder.userData.spinner = spinner;
    holder.userData.home = holder.position.clone();
    holder.userData.present = {
      push,
      lift,
      yaw: limit(half.x, half.z),
      pitch: limit(half.y, half.z)
    };
    wall.add(track(holder));
    items.push(holder);
    return holder;
  };
  const label = (text, x, y) => {
    const width = narrow ? 3.3 : 2.9;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width * 0.09),
      new THREE.MeshBasicMaterial({ map: captionTexture(text), transparent: true, depthWrite: false })
    );
    plate.position.set(x, y, WALL_Z + 0.06);
    wall.add(track(plate));
  };

  /* ---------------------------------------------------- what goes on the wall */

  /* Every piece the wall can carry, in the order a trophy case fills up, each
     with the words it says when it is tapped and a builder that makes it at
     whatever size the composition has room for.

     Gathering them before hanging any of them is what lets the same set go up
     two ways. A desktop wall hangs them in rows: it has width to spare and a
     viewer who reads left to right. A phone's wall hangs them in columns: it
     has height to spare instead, and a viewer who wants the whole case in one
     look rather than a wall to scroll. */
  const honourPiece = (honour, { compact = false } = {}) => ({
    kind: honour.kind,
    hangs: true,
    build: (scale) => {
      const badge = honour.kind === "star"
        ? buildScoringStar({ year: honour.year }, { compact })
        : buildWinsRibbon({ year: honour.year }, { compact });
      badge.scale.setScalar(scale);
      return badge;
    },
    meta: {
      id: honour.id,
      kind: honour.kind,
      title: honour.title,
      subtitle: honour.subtitle,
      blurb: honour.blurb,
      stats: honour.stats,
      links: [{ label: `${honour.year} Season`, href: `${honour.year}.html` }]
    }
  });

  const pennantPiece = (berth) => ({
    kind: "pennant",
    hangs: true,
    // The star for that season on the left post, the ribbon on the right.
    badges: [
      ...(berth.star ? [{ side: -1, piece: honourPiece(berth.star, { compact: true }) }] : []),
      ...(berth.ribbon ? [{ side: 1, piece: honourPiece(berth.ribbon, { compact: true }) }] : [])
    ],
    build: (scale) => {
      const pennant = buildPennant({
        year: berth.year,
        // Pennant cloth says what the berth was, not who won it: league blue
        // for a berth, gold for a division crown. The team's own colour is
        // already everywhere else on the wall, and using it here meant a row
        // of pennants only ever told you whose locker you were standing in.
        cloth: berth.division ? PENNANT_GOLD : PENNANT_BLUE,
        crown: berth.division,
        note: berth.division ? "DIVISION CHAMPS" : "PLAYOFFS"
      });
      pennant.scale.setScalar(scale);
      return pennant;
    },
    meta: {
      id: `berth-${berth.year}`,
      kind: "pennant",
      title: berth.division ? `${berth.year} Division Champs` : `${berth.year} Playoffs`,
      subtitle: berth.team.name,
      // A berth clinched in the season being played: the bracket is still to
      // come, and until the regular season ends the record is still moving.
      blurb: berth.live && berth.division
        ? `${locker.name} has clinched the ${berth.team.division} division in ${berth.year}, ${berth.team.wins}–${berth.team.losses} ${berth.final ? "in the regular season" : `through week ${berth.throughWeek}`}, and with it a first-round bye.`
        : berth.live
        ? `${locker.name} has clinched a place in the ${berth.year} playoffs with ${berth.team.name}, ${berth.team.wins}–${berth.team.losses} ${berth.final ? "in the regular season" : `through week ${berth.throughWeek}`}.`
        : berth.division
        ? `${locker.name} topped their division in ${berth.year} at ${berth.team.wins}–${berth.team.losses} and sat out the first round.`
        : `${locker.name} reached the ${berth.year} bracket with ${berth.team.name}, ${berth.team.wins}–${berth.team.losses} in the regular season.`,
      stats: [
        { label: berth.live && !berth.final ? `Record, Week ${berth.throughWeek}` : "Record", value: `${berth.team.wins}–${berth.team.losses}` },
        { label: "Points For", value: fmt(berth.team.pf) },
        // A season still being played has no finish and no round reached yet.
        ...(berth.live ? [] : [
          { label: "Finish", value: `${berth.team.finalRank}` },
          { label: "Reached", value: ["Quarterfinal", "Semifinal", "Championship"][berth.depth] }
        ]),
        ...(berth.division ? [{ label: "First Round", value: "Bye" }] : [])
      ],
      links: [{ label: `${berth.year} Season`, href: `${berth.year}.html` }]
    }
  });

  const PLACE = { 1: "Champion", 2: "Runner-up", 3: "Third place" };
  const trophyPiece = (entry) => ({
    kind: entry.place === 1 ? "title" : "bowl",
    stands: true,
    build: (scale) => {
      let object;
      if (entry.place === 1) {
        object = buildLeagueTrophy({
          year: entry.year,
          color: accent,
          // Without an ownerId the plaque between the columns falls back to the
          // manager's emoji, which is what every locker trophy was wearing.
          ownerId: locker.ownerId,
          icon: locker.icon,
          subtitle: locker.team,
          accent
        });
        object.scale.setScalar(SIZE.trophyScale * scale);
      } else {
        object = buildPodiumBowl({ year: entry.year, metal: entry.metal });
        object.scale.setScalar(SIZE.bowlScale * scale);
      }
      return object;
    },
    meta: {
      id: `place-${entry.year}`,
      kind: entry.place === 1 ? "title" : "bowl",
      title: `${entry.year} ${PLACE[entry.place]}`,
      subtitle: entry.team.name,
      blurb: entry.lost
        ? `${locker.name} won the ${entry.year} league title. The season's box scores did not survive.`
        : `${locker.name} finished ${ordinal(entry.place)} of ${entry.size} in ${entry.year} at ${entry.team.wins}–${entry.team.losses}.`,
      stats: entry.lost ? [] : [
        { label: "Record", value: `${entry.team.wins}–${entry.team.losses}` },
        { label: "Points For", value: fmt(entry.team.pf) },
        { label: "Points Against", value: fmt(entry.team.pa) }
      ],
      links: [{ label: `${entry.year} Season`, href: `${entry.year}.html` }]
    }
  });

  const plaquePiece = (entry) => ({
    kind: "plaque",
    build: (scale) => {
      const plaque = buildPlaque({
        title: entry.title,
        subtitle: entry.bigValue,
        bigValue: entry.bigValue,
        meta: entry.meta,
        accent,
        color: accent,
        icon: locker.icon,
        ownerId: locker.ownerId
      }, { mounted: true });
      plaque.scale.setScalar(scale);
      return plaque;
    },
    meta: {
      id: `plaque-${entry.id}`,
      kind: "plaque",
      title: entry.title,
      subtitle: entry.bigValue,
      meta: entry.meta,
      blurb: entry.blurb,
      stats: entry.stats,
      links: []
    }
  });

  /* The berths carry the season's honours on their own corners, so there is no
     row of stars and no row of ribbons: an honour whose season never reached the
     bracket has no pennant to sit on and joins the berths as a piece in its own
     right, which is the only way one ever appears on its own. */
  const sections = [
    {
      id: "pennants",
      caption: "PLAYOFF BERTHS",
      pieces: [...locker.berths.map(pennantPiece), ...locker.looseHonours.map((honour) => honourPiece(honour))]
    },
    { id: "trophies", caption: "TROPHIES", pieces: locker.trophies.map(trophyPiece) },
    { id: "plaques", caption: "PERSONAL BESTS", pieces: locker.plaques.map(plaquePiece) }
  ];
  const sectionOf = (id) => sections.find((section) => section.id === id);

  /* A shelf, with its top surface at `topY` — which is the line whatever stands
     on it is seated on. A long one down a wall carries a case of trophies; a
     short one carries exactly one, which is what a column of them is made of. */
  const hangShelf = (centreX, width, topY, { depth = 0.62, thickness = 0.09 } = {}) => {
    const shelf = new THREE.Mesh(block(width, thickness, depth, 0.012, 0.006), mat.lacquer);
    shelf.position.set(centreX, topY - thickness, WALL_Z - 0.09 + depth / 2);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    // The light under its front edge, in the team's colour.
    const line = new THREE.Mesh(new THREE.BoxGeometry(width - 0.03, 0.01, 0.012), teamLine(accent));
    line.position.set(centreX, topY - thickness - 0.004, WALL_Z - 0.09 + depth - 0.02);
    wall.add(track(shelf), track(line));
  };

  /* Hangs one piece, then pins whatever belongs to it on its own top corners.

     A star and a ribbon are won over a season, and the pennant for that season
     is already on the wall saying which season it was — so rather than taking a
     row of their own they sit on its two posts, the star on the left and the
     ribbon on the right. They are mounted separately from the pennant, not
     built into it, because each is still its own thing to tap.

     Both the pin's size and where it goes are measured off the piece as built,
     so the same line works for a pennant at full size on a desktop wall and one
     cut to a cell on a phone. */
  const measure = (object) => {
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    return { centre: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) };
  };

  const hangPiece = (piece, object, x, y, z) => {
    /* Everything is placed by where it looks like it is, not by where its
       origin happens to be. A pennant is modelled hanging off its rail and a
       plaque around its own middle, so mounting both at the same point put one
       of them half its own height below the other. Measuring first and offsetting
       by the difference lands every piece dead centre on the slot it was given,
       whatever it is. */
    const { centre, size } = measure(object);
    const holder = mount(object, x - centre.x, y - centre.y, z, piece.meta);

    (piece.badges || []).forEach(({ side, piece: badge }) => {
      const pin = badge.build((size.x * BADGE.span) / (HONOUR.radius * 2));
      mount(pin, x + side * size.x * BADGE.post, y + size.y * (0.5 - BADGE.drop), z + BADGE.out, badge.meta);
    });
    return holder;
  };

  // Everything is hung downward from here, and the finished case is then lifted
  // to stand where it should off the floor.
  let cursor = 0;
  const bays = [];

  const hangFlag = (scale, x) => {
    const flag = buildTeamFlag(locker);
    flag.scale.setScalar(scale);
    const half = SIZE.flagHalf * scale;
    mount(flag, x, cursor - half - 0.06, WALL_Z + 0.14, {
      id: "flag",
      kind: "flag",
      title: locker.team,
      subtitle: locker.name,
      blurb: `${locker.name} has run ${locker.team} for ${locker.seasons.length} ${locker.seasons.length === 1 ? "season" : "seasons"}. ${locker.summary}.`,
      stats: locker.stats,
      links: [{ label: "Full Profile", href: `alltime.html#owner=${locker.ownerId}` }]
    });
    cursor -= half * 2 + 0.06;
  };

  if (narrow) layoutColumns(); else layoutBays();

  /* ------------------------------------------------------------------ bays */

  /* Two bays: the flag over the trophy shelf in one, the berths over the bests
     in the other, both cut to the height of the taller. */
  function layoutBays() {
    const pennants = sectionOf("pennants").pieces;
    const plaques = sectionOf("plaques").pieces;
    const longest = Math.max(4, Math.min(ROWS.honours, Math.max(pennants.length, plaques.length)));
    // The berths spread along the row they are given, and further if one's
    // ribbon would otherwise be pinned over the next one's star.
    const pinned = (piece, side) => (piece.badges || []).some((badge) => badge.side === side);
    const crowded = pennants.some((piece, i) => i > 0 && pinned(pennants[i - 1], 1) && pinned(piece, -1));
    const abreast = Math.min(ROWS.honours, pennants.length);
    const berthGap = crowded ? ROWS.pinnedGap
      : Math.min(ROWS.pinnedGap, ((longest - 1) * ROWS.honourGap) / Math.max(1, abreast - 1));
    const left = SIZE.flagWidth * SIZE.flag + CASE.side + 0.1;
    const right = Math.max((longest - 1) * ROWS.honourGap, (abreast - 1) * berthGap) + 0.86 + CASE.side * 2;
    const total = left + CASE.between + right;
    const flagX = -total / 2 + left / 2;
    const honoursX = total / 2 - right / 2;

    // Each bay's own height, and then the one they are both cut to.
    const tallest = locker.trophies.some((entry) => entry.place === 1) ? SIZE.trophy : SIZE.bowl;
    const shelves = Math.max(1, Math.ceil(locker.trophies.length / ROWS.trophies));
    const shelfGap = tallest + 0.28;
    const deepLeft = SIZE.flagHalf * 2 * SIZE.flag + 0.78 + tallest + (shelves - 1) * shelfGap;
    const bands = [
      { pieces: pennants, gap: berthGap, drop: SIZE.pennantDrop, caption: "PLAYOFF BERTHS", z: 0.2, scale: SIZE.pennant },
      { pieces: plaques, gap: ROWS.honourGap, drop: SIZE.plaqueDrop, caption: "PERSONAL BESTS", z: 0.14, scale: SIZE.plaque }
    ].filter((band) => band.pieces.length);
    const deepRight = bands.reduce((sum, { pieces, drop }) => (
      sum + CAPTION_DROP + Math.ceil(pieces.length / ROWS.honours) * (drop + 0.2) - 0.2 + ROW_GAP), -ROW_GAP);
    const foot = -Math.max(deepLeft, deepRight + CASE.sill);

    hangFlag(SIZE.flag, flagX);

    /* The shelf is always here, stocked or bare. A manager with nothing on it
       should see the space their trophies are going to occupy, and a manager
       with more than one shelf's worth gets a second shelf rather than a second
       row of trophies standing in mid-air on top of the first. */
    const trophies = sectionOf("trophies").pieces;
    const lowest = foot + 0.3;
    const firstY = lowest + (shelves - 1) * shelfGap;
    label("TROPHIES", flagX, (cursor + firstY + tallest) / 2);
    for (let row = 0; row < shelves; row += 1) hangShelf(flagX, left, firstY - row * shelfGap);
    const spots = spread(trophies.length, {
      perRow: ROWS.trophies, gap: ROWS.shelfGap, top: firstY, rowGap: shelfGap, middle: flagX
    });
    trophies.forEach((piece, index) => {
      mount(piece.build(1), spots[index].x, spots[index].y, WALL_Z + 0.34, piece.meta, { standsOn: spots[index].y });
    });

    /* One band of one kind of thing. `drop` is how much height a row of them
       takes, and everything is hung by its middle inside that band. */
    cursor = -Math.max(0, (-foot - CASE.sill - deepRight) / 2);
    bands.forEach(({ pieces, gap, drop, caption, z, scale }) => {
      label(caption, honoursX, cursor);
      const top = cursor - CAPTION_DROP;
      const spots = spread(pieces.length, {
        perRow: ROWS.honours, gap, top, rowGap: drop + 0.2, middle: honoursX
      });
      pieces.forEach((piece, index) => {
        hangPiece(piece, piece.build(scale), spots[index].x, spots[index].y - drop / 2, WALL_Z + z);
      });
      cursor = top - Math.ceil(pieces.length / ROWS.honours) * (drop + 0.2) + 0.2 - ROW_GAP;
    });

    bays.push(
      { x: flagX, width: left, top: CASE.head, foot },
      { x: honoursX, width: right, top: CASE.head, foot }
    );
  }

  /* --------------------------------------------------------------- columns */

  /* The folded wall: one column per kind of thing — berths, trophies, personal
     bests — reading down, so a glance across the wall is a glance at what sort of
     career this is. One piece to a cell and never two in one, whatever a manager
     has.

     Everything is on the screen at once. That is the point of folding it — a
     phone that has to be scrolled to find out whether a manager has a trophy is
     a phone that never gets scrolled. What it costs is size: six personal bests
     down a column is six rows deep however wide the phone is, and a piece comes
     out about a third of what it is on a desktop wall. Reading a plaque means
     tapping it, which is what tapping it has always been for. */
  function layoutColumns() {
    const lanes = sections.filter((section) => section.pieces.length);

    const across = Math.max(1, lanes.length);
    // Two columns stand further apart than three do, to fill the same screen.
    const pitch = across < 3 ? COLUMN.pitch * 1.22 : COLUMN.pitch;
    const laneX = (index) => (index - (across - 1) / 2) * pitch;

    // The flag is cut to the width of the columns under it and held to one row's
    // worth of height, so it introduces the case rather than crowding it.
    const width = across * pitch;
    hangFlag(Math.min(COLUMN.drop * 1.02 / (SIZE.flagHalf * 2), (width * 0.78) / SIZE.flagWidth), 0);
    cursor -= 0.3;

    /* Nothing may grow out of its cell. The pieces are modelled at whatever size
       suited a wall with room to spread — a pennant is nearly twice a plaque's
       height — so each is measured once it is built and taken in if it does not
       fit. Trusting a scale per kind instead was what put the point of a
       one-berth manager's only pennant through the top of the plaque under it. */
    const fitCell = (object, height = COLUMN.drop) => {
      object.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
      const room = Math.min(
        (pitch - CELL_PAD * 2) / Math.max(0.001, size.x),
        (height - CELL_PAD) / Math.max(0.001, size.y),
        1
      );
      if (room < 1) object.scale.multiplyScalar(room);
      return object;
    };

    const hangInCell = (piece, x, cellTop) => {
      if (piece.stands) {
        // Its own shelf, because a column of trophies standing on one shelf is a
        // column of trophies standing on nothing.
        const trophy = fitCell(piece.build(COLUMN.trophy), COLUMN.drop - 0.2);
        trophy.updateMatrixWorld(true);
        const span = new THREE.Box3().setFromObject(trophy).getSize(new THREE.Vector3()).x;
        const shelfY = cellTop - COLUMN.drop + 0.14;
        // A shelf a little wider than what stands on it, rather than the width of
        // the whole column: a cup on a shelf three times its width is a cup that
        // has been left on a windowsill.
        hangShelf(x, Math.max(0.34, span * 1.5), shelfY, { depth: 0.36, thickness: 0.05 });
        mount(trophy, x, shelfY, WALL_Z + 0.34, piece.meta, { standsOn: shelfY });
        return;
      }
      // Everything else is centred in its cell: `mount` hangs a piece by its own
      // middle, so one line does for a pennant, a rosette and a plaque however
      // differently each of them is modelled.
      const scale = piece.hangs ? COLUMN.pennant : COLUMN.plaque;
      const z = piece.hangs ? WALL_Z + 0.2 : WALL_Z + 0.14;
      hangPiece(piece, fitCell(piece.build(scale)), x, cellTop - COLUMN.drop / 2, z);
    };

    /* ------------------------------------------------------------- columns */
    const top = cursor - COLUMN.caption / 2;
    let deepest = 0;
    lanes.forEach(({ caption, pieces }, index) => {
      label(caption, laneX(index), cursor);
      pieces.forEach((piece, row) => hangInCell(piece, laneX(index), top - row * COLUMN.drop));
      deepest = Math.max(deepest, pieces.length);
    });

    bays.push({ x: 0, width: Math.max(2.3, width) + 0.12, top: CASE.head, foot: top - deepest * COLUMN.drop - 0.12 });
  }

  /* ------------------------------------------------------------------ case */

  const lift = CASE.foot - bays[0].foot;
  wall.position.y = lift;

  /* The wall in one piece, with the bays cut out of it, and behind each bay its
     lining and the strip of light hidden at its head. */
  const back = WALL_Z - 0.1;
  const face = new THREE.Shape();
  const corners = (path, x0, y0, x1, y1) => path.moveTo(x0, y0).lineTo(x1, y0).lineTo(x1, y1).lineTo(x0, y1).closePath();
  corners(face, -13, -lift, 13, 14);
  bays.forEach(({ x, width, top, foot }) => {
    const opening = new THREE.Path();
    corners(opening, x - width / 2, foot, x + width / 2, top);
    face.holes.push(opening);

    const lined = new THREE.PlaneGeometry(width + 0.04, top - foot + 0.04);
    lined.setAttribute("uv1", lined.attributes.uv.clone());
    for (let i = 0; i < lined.attributes.uv.count; i += 1) lined.attributes.uv.setX(i, lined.attributes.uv.getX(i) * Math.round(width / LINING) / 8);
    const panel = new THREE.Mesh(lined, lining);
    panel.position.set(x, (top + foot) / 2, back);
    panel.receiveShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.018, 0.04), teamLine(accent));
    strip.position.set(x, top - 0.012, back + CASE.depth - 0.12);
    wall.add(panel, strip);
    perishable.push(lined, strip.geometry);
  });
  const cut = new THREE.ExtrudeGeometry(face, {
    depth: CASE.depth - 0.024, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2
  });
  const cased = new THREE.Mesh(cut, [panelling, mat.wall]);
  cased.position.z = back + 0.012;
  cased.castShadow = true;
  cased.receiveShadow = true;
  wall.add(cased);
  perishable.push(cut);

  room.add(wall);
  wall.updateMatrixWorld(true);

  // Measure each piece where it ended up, so inspecting one needs no guesswork.
  items.forEach((holder) => {
    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    holder.userData.frame = {
      centre: box.getCenter(new THREE.Vector3()),
      halfWidth: Math.hypot(size.x, size.z) / 2,
      halfHeight: size.y / 2
    };
  });

  // What the camera has to hold: the bays, edge to edge.
  const edges = bays.flatMap(({ x, width }) => [x - width / 2, x + width / 2]);
  const { top, foot } = bays[0];
  const size = new THREE.Vector3(Math.max(...edges) - Math.min(...edges), top - foot, 1);
  const centre = new THREE.Vector3(0, lift + (top + foot) / 2, WALL_Z + 0.2).add(room.position);

  return {
    wall,
    items,
    centre,
    size,
    narrow,
    dispose() {
      room.remove(wall);
      perishable.forEach((resource) => resource.dispose?.());
    }
  };
}
