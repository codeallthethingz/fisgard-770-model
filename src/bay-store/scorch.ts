import * as THREE from 'three';

export const mostScorches = 20;
/** Places in the world, with how far the soot reaches as the fourth number. All materials share them. */
const uniforms = { scorches: { value: Array.from({ length: mostScorches }, () => new THREE.Vector4()) }, scorchCount: { value: 0 } };

export function setScorches(scorches: THREE.Vector4[]) {
  scorches.forEach((scorch, i) => uniforms.scorches.value[i].copy(scorch));
  uniforms.scorchCount.value = scorches.length;
}

function addSoot(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 scorchPlace;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nscorchPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', /* glsl */ `#include <common>
      varying vec3 scorchPlace;
      uniform vec4 scorches[${mostScorches}];
      uniform int scorchCount;`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      for (int i = 0; i < ${mostScorches}; i++) {
        if (i >= scorchCount) break;
        vec3 away = scorchPlace - scorches[i].xyz;
        float far = length(away) / scorches[i].w;
        if (far > 1.3) continue;
        // Tongues of soot that reach out from the middle.
        vec3 way = normalize(away + 0.001);
        float ragged = 0.13 * sin(way.x * 17.0 + way.y * 11.0) + 0.1 * sin(way.z * 23.0 - way.y * 19.0) + 0.07 * sin((way.x + way.z) * 47.0);
        diffuseColor.rgb *= mix(0.05, 1.0, smoothstep(0.35, 1.0, far + ragged));
      }`);
}

/** Lets rockets blacken everything in these groups. */
export function takeScorches(groups: THREE.Object3D[]) {
  for (const part of groups.flatMap((group) => group.children)) {
    if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial) || part.material.onBeforeCompile === addSoot) continue;
    part.material.onBeforeCompile = addSoot;
    part.material.needsUpdate = true;
  }
}
