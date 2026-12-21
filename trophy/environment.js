/* What the metal sees.

   A polished cup has no colour of its own, only the room around it, so this is
   the room that matters most: a photographer's studio, never drawn, with the
   softboxes hung where the highlights should fall. A long one overhead for the
   rims, a tall cool one to the left and a narrower warm one to the right to
   draw the two bright lines down every column and bowl, two strips behind for
   the edges, and a great deal of dark between them. The dark is what makes it
   silver; light it evenly and it turns to grey plastic. */

import * as THREE from "three";

export function studioEnvironment(renderer) {
  const studio = new THREE.Scene();
  const box = new THREE.BoxGeometry();
  const spent = [box];

  const panel = (color, power, [w, h, d], [x, y, z], aim = true) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(box, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    if (aim) mesh.lookAt(0, 0, 0);
    studio.add(mesh);
    spent.push(material);
    return mesh;
  };

  // The room itself: navy going to black underfoot.
  const shell = new THREE.SphereGeometry(20, 32, 24);
  const shade = [];
  const top = new THREE.Color(0x1a2338);
  const waist = new THREE.Color(0x121a2b);
  const foot = new THREE.Color(0x05070c);
  const c = new THREE.Color();
  for (let i = 0; i < shell.attributes.position.count; i += 1) {
    const y = shell.attributes.position.getY(i) / 20;
    if (y > 0) c.lerpColors(waist, top, y); else c.lerpColors(waist, foot, Math.min(1, -y * 3));
    shade.push(c.r, c.g, c.b);
  }
  shell.setAttribute("color", new THREE.Float32BufferAttribute(shade, 3));
  const walls = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  studio.add(new THREE.Mesh(shell, walls));
  spent.push(shell, walls);

  panel(0xfff4e2, 9, [7, 2.4, 0.1], [0, 7.5, 3.2]);
  panel(0xdfe8ff, 11, [1.5, 7.5, 0.1], [-7.4, 2.2, 3.4]);
  panel(0xffe9cc, 8, [0.8, 6.5, 0.1], [7.6, 2.0, 2.4]);
  // Behind the piece, for the bright edge down either side of it.
  panel(0xb9ccff, 9, [0.9, 7, 0.1], [-6, 2.4, -5.6]);
  panel(0xb9ccff, 9, [0.9, 7, 0.1], [6, 2.4, -5.6]);
  // Behind the viewer, big and faint: a sheen across anything flat and black.
  panel(0xa9b9dc, 1.3, [13, 4.6, 0.1], [0, 4.4, 9]);
  // Either side of the viewer, where only something round will find them. These
  // are what make a cup silver and not black.
  panel(0xeaf0ff, 5, [3.2, 5.2, 0.1], [-5.6, 2.4, 6.2]);
  panel(0xfff0dc, 3, [1.8, 4.6, 0.1], [5.4, 2.2, 6.4]);
  // The floor throws a little of the light back up under the bowls.
  panel(0x8fa6d8, 0.5, [14, 14, 0.1], [0, -6, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, 0.012, 0.1, 60);
  pmrem.dispose();
  spent.forEach((resource) => resource.dispose());
  return target.texture;
}
