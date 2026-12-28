import * as THREE from 'three';

/** Low in the southwest over the harbour: it glitters on the water and shines in through the windows. */
export const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(74.5), THREE.MathUtils.degToRad(180 - 212));
/** Where the sun is in the picture, as a share of its width. */
const sunInPicture = 0.608;
const skyTurn = Math.atan2(sunDirection.z, sunDirection.x) - (sunInPicture - 0.5) * 2 * Math.PI;

let loading: Promise<THREE.Texture> | null = null;
/** A photograph of an evening sky, brighter than a screen can show: the picture holds `(x / (1 + x)) ^ (1 / 2.2)`. */
export const loadSky = () => (loading ??= new THREE.TextureLoader().loadAsync('surfaces/evening-sky.webp').then((picture) => {
  picture.wrapS = THREE.RepeatWrapping;
  picture.anisotropy = 4;
  skyUniforms.sky.value = picture;
  return picture;
}));

/** For every shader that uses `skyColour`. */
export const skyUniforms = { sky: { value: null as THREE.Texture | null }, sunDirection: { value: sunDirection } };

/** The light that comes from a direction. A higher `blur` smears the clouds. */
export const skyColour = /* glsl */ `
  uniform sampler2D sky;
  uniform vec3 sunDirection;
  vec3 skyColour(vec3 direction, float blur) {
    float turn = (atan(direction.z, direction.x) - ${skyTurn.toFixed(5)}) / 6.2831853 + 0.5;
    float up = clamp(asin(clamp(direction.y, -1.0, 1.0)) / 1.5707963, 0.002, 0.998);
    vec3 held = pow(textureLod(sky, vec2(turn, up), blur).rgb, vec3(2.2));
    vec3 colour = 0.5 * held / max(vec3(0.02), 1.0 - held);
    float toSun = max(0.0, dot(direction, sunDirection));
    return colour + vec3(1.0, 0.82, 0.56) * 30.0 * smoothstep(0.99988, 0.99996, toSun);
  }`;

export function buildSky(radius: number) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 direction;
      void main() { direction = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 direction;
      ${skyColour}
      void main() { gl_FragColor = vec4(skyColour(normalize(direction), 0.0), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
  mesh.renderOrder = -1;
  return mesh;
}
