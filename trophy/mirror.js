/* A polished floor, done the honest way: the room is drawn a second time from
   under it, into a smaller picture the floor then looks up.

   The stone is not a mirror, so the picture is blurred as it is read and laid
   over the floor by Fresnel: next to nothing looking straight down, most of
   what there is at a glance along it. */

import * as THREE from "three";

const plane = new THREE.Plane();
const normal = new THREE.Vector3(0, 1, 0);
const target = new THREE.Vector3();
const clip = new THREE.Vector4();
const corner = new THREE.Vector4();

/* What the mirror leaves out: fine detail the camera sees and a dim reflection
   would not show. */
export const UNREFLECTED = 1;

export function buildMirror(material, { scale = 0.5, strength = 1 } = {}) {
  const picture = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType, samples: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter
  });
  const matrix = new THREE.Matrix4();
  const power = { value: strength };
  const under = new THREE.PerspectiveCamera();
  const size = new THREE.Vector2();

  material.onBeforeCompile = (shader) => {
    shader.uniforms.mirrorPicture = { value: picture.texture };
    shader.uniforms.mirrorMatrix = { value: matrix };
    shader.uniforms.mirrorStrength = power;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 mirrorMatrix;\nvarying vec4 vMirror;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvMirror = mirrorMatrix * modelMatrix * vec4( transformed, 1.0 );");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D mirrorPicture;
        uniform float mirrorStrength;
        varying vec4 vMirror;`)
      .replace("#include <opaque_fragment>", `
        vec2 mirrorAt = vMirror.xy / vMirror.w;
        vec3 mirrored = textureLod( mirrorPicture, mirrorAt, 1.0 ).rgb * 0.34;
        mirrored += textureLod( mirrorPicture, mirrorAt + vec2( 0.0, 0.006 ), 1.6 ).rgb * 0.24;
        mirrored += textureLod( mirrorPicture, mirrorAt - vec2( 0.0, 0.006 ), 1.6 ).rgb * 0.24;
        mirrored += textureLod( mirrorPicture, mirrorAt, 3.5 ).rgb * 0.18;
        float glance = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        outgoingLight += mirrored * mirrorStrength * ( 0.05 + 0.95 * pow( glance, 4.0 ) );
        #include <opaque_fragment>`);
  };

  return {
    picture,
    resize(renderer) {
      renderer.getDrawingBufferSize(size);
      picture.setSize(Math.max(2, Math.round(size.x * scale)), Math.max(2, Math.round(size.y * scale)));
    },
    /* Gives the floor back the studio's reflection in place of the room's. */
    dispose() {
      power.value = 0;
      material.envMapIntensity = 0.5;
      picture.dispose();
    },
    /* Draws the reflection. `floor` steps out of the way while it happens. */
    render(renderer, scene, camera, floor) {
      camera.updateMatrixWorld();
      under.projectionMatrix.copy(camera.projectionMatrix);
      under.position.setFromMatrixPosition(camera.matrixWorld);
      camera.getWorldDirection(target).add(under.position);
      under.position.y *= -1;
      target.y *= -1;
      under.up.set(0, 1, 0);
      under.lookAt(target);
      under.updateMatrixWorld();

      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);

      // The near plane tipped to lie along the floor, so nothing below it is in
      // the picture (Lengyel's oblique clipping).
      plane.setComponents(normal.x, normal.y, normal.z, 0).applyMatrix4(under.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = under.projectionMatrix.elements;
      corner.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
      clip.multiplyScalar(2 / clip.dot(corner));
      p[2] = clip.x;
      p[6] = clip.y;
      p[10] = clip.z + 1;
      p[14] = clip.w;

      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      floor.visible = false;
      renderer.setRenderTarget(picture);
      renderer.clear();
      renderer.render(scene, under);
      renderer.setRenderTarget(null);
      floor.visible = true;
      renderer.shadowMap.autoUpdate = shadows;
    }
  };
}
