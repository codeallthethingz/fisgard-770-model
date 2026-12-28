import * as THREE from 'three';
import { materials } from '../materials';
import { loadReflection, pictureStartsAt, ring } from './harbour-view';
import type { BuiltFloor } from './store-floors';

/**
 * Glass with thick mist on it. What shows through is the harbour of the last scene, too blurred to make out:
 * only light, water and patches of colour that shift as the player walks past.
 */
const mistedGlass = new THREE.ShaderMaterial({
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
  uniforms: { picture: { value: null }, hasPicture: { value: 0 }, startsAt: { value: THREE.MathUtils.degToRad(pictureStartsAt) } },
  vertexShader: /* glsl */ `
    varying vec3 place;
    void main() { place = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D picture;
    uniform float startsAt, hasPicture;
    varying vec3 place;
    float random(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(random(i), random(i + vec2(1, 0)), f.x), mix(random(i + vec2(0, 1)), random(i + vec2(1, 1)), f.x), f.y);
    }
    vec3 outside(vec2 at) {
      // Smears a small copy of the picture, so that no edge is left in it.
      vec3 colour = vec3(0.0);
      for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) colour += textureLod(picture, vec2(at.x + float(x) * 0.006, clamp(at.y + float(y) * 0.06, 0.03, 0.97)), 5.0).rgb;
      return colour / 25.0;
    }
    void main() {
      vec3 along = place - cameraPosition;
      float turn = fract((atan(along.x, -along.z) - startsAt) / 6.2831853);
      float height = (along.y / max(length(along.xz), 0.01) * ${ring.radius}.0 + 14.0) / ${ring.height}.0;
      vec3 mist = vec3(0.52, 0.58, 0.62);
      vec3 colour = mix(mist, outside(vec2(turn, height)), 0.62 * hasPicture);
      vec2 pane = vec2(place.x + place.z, place.y);
      // Thicker low down and in patches, with a few drops that have run.
      float patches = 0.6 * noise(pane * 1.7) + 0.4 * noise(pane * 6.0);
      float run = smoothstep(0.86, 0.95, noise(vec2(pane.x * 26.0, pane.y * 0.7)));
      colour = mix(colour, mist * 1.25, 0.15 + 0.3 * patches);
      colour *= 1.0 - 0.16 * run;
      gl_FragColor = vec4(colour + (random(gl_FragCoord.xy) - 0.5) * 0.012, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** Puts mist on the store's windows for the game and hides the drawn edges, or puts all back. */
export function mistWindows(floors: BuiltFloor[], misted: boolean) {
  const [from, to] = misted ? [materials.windowGlass, mistedGlass] : [mistedGlass, materials.windowGlass];
  for (const { group } of floors) for (const part of group.children) {
    // The drawn edges belong to the model that is looked at from outside.
    if (part instanceof THREE.LineSegments) part.visible = !misted;
    if (!(part instanceof THREE.Mesh) || part.material !== from) continue;
    part.material = to;
    // The sun shines through them.
    part.castShadow = !misted;
  }
  if (misted) void loadReflection().then((reflection) => {
    mistedGlass.uniforms.picture.value = reflection;
    mistedGlass.uniforms.hasPicture.value = 1;
  });
}
