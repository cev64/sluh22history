/* The shop floor: the few ways everything in the hall gets cut.

   What sells lacquer and silver is the edge, because that is where a softbox
   turns into a hard bright line. So nothing here is a plain box. A prism is an
   outline with rounded corners pushed up through a rolled bevel, with its
   normals worked out rather than averaged, which keeps the faces dead flat and
   the edges clean. A turned piece is a lathe drawn with real curves, and a
   swept one is a tube that can taper. */

import * as THREE from "three";

const TAU = Math.PI * 2;

/* ----------------------------------------------------------------- outlines */

/* Every corner of a convex polygon rounded to `radius`, as points carrying the
   way they face. Corners run anticlockwise seen from the front. */
function roundedOutline(corners, radius, steps) {
  const outline = [];
  corners.forEach((corner, i) => {
    const before = corners[(i + corners.length - 1) % corners.length];
    const after = corners[(i + 1) % corners.length];
    const into = new THREE.Vector2(corner[0] - before[0], corner[1] - before[1]).normalize();
    const out = new THREE.Vector2(after[0] - corner[0], after[1] - corner[1]).normalize();
    const from = Math.atan2(-into.x, into.y);
    let sweep = Math.atan2(-out.x, out.y) - from;
    if (sweep < 0) sweep += TAU;
    // A bend this slight is a point on a curve, not a corner.
    if (sweep < 0.3) {
      outline.push({ x: corner[0], y: corner[1], nx: Math.cos(from + sweep / 2), ny: Math.sin(from + sweep / 2) });
      return;
    }
    // Where the arc is centred: in from the corner along its bisector.
    const reach = radius / Math.cos(sweep / 2);
    const middle = from + sweep / 2;
    const cx = corner[0] - Math.cos(middle) * reach;
    const cy = corner[1] - Math.sin(middle) * reach;
    for (let s = 0; s <= steps; s += 1) {
      const angle = from + (sweep * s) / steps;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      outline.push({ x: cx + nx * radius, y: cy + ny * radius, nx, ny });
    }
  });
  return outline;
}

export function rectangle(width, height, radius = 0.02, steps = 5) {
  const w = width / 2;
  const h = height / 2;
  return roundedOutline([[w, -h], [w, h], [-w, h], [-w, -h]], radius, steps);
}

export function circle(radius, steps = 48) {
  return Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * TAU;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, nx: Math.cos(angle), ny: Math.sin(angle) };
  });
}

/* Any other convex shape, traced off a THREE.Shape. */
export function traced(shape, radius = 0.02, divisions = 18) {
  const points = shape.getPoints(divisions).map(({ x, y }) => [x, y]);
  const first = points[0];
  const last = points[points.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6) points.pop();
  if (THREE.ShapeUtils.isClockWise(points.map(([x, y]) => ({ x, y })))) points.reverse();
  return roundedOutline(points, radius, 5);
}

/* A hexagon with a flat face toward the viewer, `radius` to its corners. */
export function hexagon(radius, corner = 0.012, steps = 4) {
  const corners = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * TAU;
    corners.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return roundedOutline(corners, corner, steps);
}

/* ------------------------------------------------------------------- prisms */

/* An outline pushed through `depth`, front face at +z, centred on the origin,
   with both rims rolled over by `bevel`. `dome` swells the front face out by
   that much at its middle. UVs are in metres on the sides and across the
   bounding box on the faces. */
export function prism(outline, depth, bevel = 0.01, { steps = 4, dome = 0 } = {}) {
  const rings = [];
  const ring = (inset, z, side, up) => rings.push({ inset, z, side, up });
  const half = depth / 2;
  for (let s = 0; s <= steps; s += 1) {
    const a = (s / steps) * (Math.PI / 2);
    ring(bevel * (1 - Math.sin(a)), -half + bevel * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a));
  }
  for (let s = 0; s <= steps; s += 1) {
    const a = (s / steps) * (Math.PI / 2);
    ring(bevel * (1 - Math.cos(a)), half - bevel * (1 - Math.sin(a)), Math.cos(a), Math.sin(a));
  }

  const count = outline.length;
  const position = [];
  const normal = [];
  const uv = [];
  const index = [];
  const along = [0];
  for (let i = 1; i <= count; i += 1) {
    const a = outline[i - 1];
    const b = outline[i % count];
    along.push(along[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }

  rings.forEach(({ inset, z, side, up }) => {
    for (let i = 0; i <= count; i += 1) {
      const p = outline[i % count];
      position.push(p.x - p.nx * inset, p.y - p.ny * inset, z);
      normal.push(p.nx * side, p.ny * side, up);
      uv.push(along[i], z);
    }
  });
  const row = count + 1;
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let i = 0; i < count; i += 1) {
      const a = r * row + i;
      index.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
    }
  }

  let width = 0;
  let height = 0;
  outline.forEach((p) => { width = Math.max(width, Math.abs(p.x)); height = Math.max(height, Math.abs(p.y)); });
  for (const facing of [-1, 1]) {
    const swell = facing > 0 ? dome : 0;
    const bands = swell ? 8 : 1;
    const middle = position.length / 3;
    position.push(0, 0, facing * half + swell);
    normal.push(0, 0, facing);
    uv.push(0.5, 0.5);
    for (let band = 1; band <= bands; band += 1) {
      const f = band / bands;
      for (let i = 0; i <= count; i += 1) {
        const p = outline[i % count];
        const x = (p.x - p.nx * bevel) * f;
        const y = (p.y - p.ny * bevel) * f;
        const slope = (2 * swell * f * f) / (x * x + y * y);
        const length = Math.hypot(x * slope, y * slope, 1);
        position.push(x, y, facing * half + swell * (1 - f * f));
        normal.push((x * slope) / length, (y * slope) / length, facing / length);
        uv.push(0.5 + x / (width * 2), 0.5 + y / (height * 2));
        if (i === count) continue;
        const at = middle + 1 + (band - 1) * row + i;
        if (band === 1) {
          if (facing > 0) index.push(middle, at, at + 1);
          else index.push(middle, at + 1, at);
        } else {
          index.push(at - row, at, at + 1, at - row, at + 1, at + 1 - row);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/* The same thing laid on its back: the outline is the footprint and the piece
   stands `height` tall on y = 0. */
export function standing(outline, height, bevel = 0.01, options) {
  return prism(outline, height, bevel, options).rotateX(-Math.PI / 2).translate(0, height / 2, 0);
}

/* A board: `width` by `height` facing the viewer, `depth` thick, centred. */
export function roundedBox(width, height, depth, radius, bevel = Math.min(depth * 0.3, radius * 0.8)) {
  return prism(rectangle(width, height, Math.max(radius, bevel + 0.001)), depth, bevel);
}

/* A block: footprint `width` by `depth`, standing on y = 0. */
export function block(width, height, depth, radius = 0.02, bevel = 0.01) {
  return standing(rectangle(width, depth, Math.max(radius, bevel + 0.001)), height, bevel);
}

/* ------------------------------------------------------------------- turning */

/* How finely a curve is cut: by how far it bends, and never so coarsely that
   something chased into it later has nothing to hold on to. */
function divisions(curve, fine) {
  let bend = 0;
  for (let i = 0; i < 4; i += 1) bend += Math.abs(curve.getTangent(i / 4).angleTo(curve.getTangent((i + 1) / 4)));
  return Math.min(10, Math.max(2, Math.ceil((bend / 0.24) * fine), Math.ceil((curve.getLength() / 0.017) * fine)));
}

/* A lathe whose profile is drawn on a THREE.Path. Straight runs get an extra
   point just inside each end, so a flat meets a curve at an edge rather than
   shading its way round one. */
export function turned(draw, segments = 72, fine = 1) {
  const path = new THREE.Path();
  draw(path);
  const points = [];
  const add = (p) => {
    const last = points[points.length - 1];
    if (!last || last.distanceTo(p) > 1e-5) points.push(new THREE.Vector2(Math.max(0, p.x), p.y));
  };
  path.curves.forEach((curve) => {
    if (curve.isLineCurve) {
      const run = curve.v1.distanceTo(curve.v2);
      const hem = Math.min(0.0025, run * 0.3) / run;
      [0, hem, 1 - hem, 1].forEach((t) => add(curve.v1.clone().lerp(curve.v2, t)));
    } else {
      curve.getPoints(divisions(curve, fine)).forEach(add);
    }
  });
  const geometry = new THREE.LatheGeometry(points, segments);
  geometry.userData.rows = points.length;
  return geometry;
}

/* Lobes chased into part of a turned piece, the way silver is gadrooned.
   `amount(y)` is how deep they are cut at each height. */
export function chased(geometry, lobes, amount) {
  const { rows } = geometry.userData;
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const depth = amount(position.getY(i), Math.hypot(x, z));
    if (!depth) continue;
    const k = 1 - depth * (1 - Math.abs(Math.cos((Math.atan2(x, z) * lobes) / 2)));
    position.setX(i, x * k);
    position.setZ(i, z * k);
  }
  geometry.computeVertexNormals();
  // The lathe's first and last columns are the same line on the cup.
  const normal = geometry.attributes.normal;
  const last = position.count - rows;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let i = 0; i < rows; i += 1) {
    a.fromBufferAttribute(normal, i).add(b.fromBufferAttribute(normal, last + i)).normalize();
    normal.setXYZ(i, a.x, a.y, a.z);
    normal.setXYZ(last + i, a.x, a.y, a.z);
  }
  return geometry;
}

/* A tube swept through `points`, as thick at each point along it as
   `radius(t)` says. */
export function swept(points, radius, { segments = 48, sides = 12 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)), false, "centripetal");
  const frames = curve.computeFrenetFrames(segments);
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides, false);
  const position = geometry.attributes.position;
  const centre = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i <= segments; i += 1) {
    curve.getPointAt(i / segments, centre);
    const r = radius(i / segments);
    for (let j = 0; j <= sides; j += 1) {
      const angle = (j / sides) * TAU;
      n.copy(frames.normals[i]).multiplyScalar(-Math.cos(angle)).addScaledVector(frames.binormals[i], Math.sin(angle));
      const at = i * (sides + 1) + j;
      position.setXYZ(at, centre.x + n.x * r, centre.y + n.y * r, centre.z + n.z * r);
    }
  }
  return geometry;
}

/* ------------------------------------------------------------------- welding */

/* Pieces of one material fused into one mesh, each `[geometry, x, y, z]` or
   `[geometry, Matrix4]`. A cup is a dozen parts to make and one draw call to
   show. */
export function fuse(parts) {
  let vertices = 0;
  let indices = 0;
  parts.forEach(([geometry]) => {
    vertices += geometry.attributes.position.count;
    indices += geometry.index ? geometry.index.count : geometry.attributes.position.count;
  });
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
  let v = 0;
  let k = 0;
  parts.forEach(([source, x = 0, y = 0, z = 0]) => {
    const matrix = x.isMatrix4 ? x : new THREE.Matrix4().makeTranslation(x, y, z);
    const geometry = source.clone().applyMatrix4(matrix);
    const count = geometry.attributes.position.count;
    position.set(geometry.attributes.position.array, v * 3);
    normal.set(geometry.attributes.normal.array, v * 3);
    if (geometry.attributes.uv) uv.set(geometry.attributes.uv.array, v * 2);
    // A mirrored part has its faces turned inside out.
    const flip = matrix.determinant() < 0;
    const run = geometry.index ? geometry.index.count : count;
    for (let i = 0; i < run; i += 1) {
      const at = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      index[k + i] = v + (geometry.index ? geometry.index.getX(at) : at);
    }
    v += count;
    k += run;
    geometry.dispose();
  });
  const fused = new THREE.BufferGeometry();
  fused.setAttribute("position", new THREE.BufferAttribute(position, 3));
  fused.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  fused.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  fused.setIndex(new THREE.BufferAttribute(index, 1));
  return fused;
}

/* A move, a turn and a scale in one line, for `fuse`. */
export function placed([x = 0, y = 0, z = 0], [rx = 0, ry = 0, rz = 0] = [], [sx = 1, sy = 1, sz = 1] = []) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
}
