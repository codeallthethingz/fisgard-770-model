import * as THREE from 'three';
import { buildSky, loadSky, skyColour, skyUniforms } from './light/sky';

/** Metres above sea level, below the lowest corner of the streets. */
export const waterLevel = 16.5;
/** The photographs stand in a ring round this place. */
export const ring = { centre: new THREE.Vector2(-110, 45), radius: 260, height: 102 };
/** Where the left edge of the ring picture is, in degrees clockwise from north. The Empress is then straight out from the hole. */
export const pictureStartsAt = 232;
const files = ['harbour-1.webp', 'harbour-2.webp', 'harbour-reflection.webp', 'harbour-sky.webp'];
const textures = new Map<string, Promise<THREE.Texture>>();
/** Loads a picture once; later calls get the same one. */
function loadPicture(file: string) {
  if (!textures.has(file)) textures.set(file, load(file));
  return textures.get(file)!;
}
async function load(file: string) {
  const texture = await new THREE.TextureLoader().loadAsync(`photos/${file}`);
  texture.colorSpace = file.endsWith('sky.webp') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
export const loadHarbourPictures = () => Promise.all([...files.map(loadPicture), loadSky()]);
export const loadReflection = () => loadPicture(files[2]);

/** The photographs in a ring, open at the top. They fade out in the last metre above the water. */
function buildRing(): { group: THREE.Group; materials: THREE.ShaderMaterial[] } {
  const group = new THREE.Group();
  const materials = [0, 1].map((half) => {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: { picture: { value: null }, photographedSky: { value: null }, side: { value: half }, ...skyUniforms },
      vertexShader: /* glsl */ `
        varying vec2 at;
        varying vec3 place;
        void main() { at = uv; place = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D picture, photographedSky;
        uniform float side;
        ${skyColour}
        varying vec2 at;
        varying vec3 place;
        void main() {
          vec3 colour = texture2D(picture, at).rgb;
          // Where the photograph shows its own sky, the evening sky takes its place.
          float isSky = max(texture2D(photographedSky, vec2((side + at.x) / 2.0, at.y)).r, smoothstep(0.9, 0.98, at.y));
          vec3 warm = colour * vec3(1.18, 0.98, 0.80);
          colour = mix(warm, skyColour(normalize(place - cameraPosition), 0.0), isSky);
          gl_FragColor = vec4(colour, smoothstep(0.0, 0.012, at.y));
          #include <colorspace_fragment>
        }`,
    });
    const steps = 96;
    const position: number[] = [], uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const azimuth = THREE.MathUtils.degToRad(pictureStartsAt + 180 * (half + i / steps));
      const [x, z] = [ring.centre.x + ring.radius * Math.sin(azimuth), ring.centre.y - ring.radius * Math.cos(azimuth)];
      // Kept half a pixel from the edges, where the next picture takes over.
      const u = THREE.MathUtils.clamp(i / steps, 0.5 / 8192, 1 - 0.5 / 8192);
      position.push(x, waterLevel, z, x, waterLevel + ring.height, z);
      uv.push(u, 0, u, 1);
      if (i < steps) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    group.add(mesh);
    return material;
  });
  return { group, materials };
}

/** Waves in several sizes. Each point mirrors the photographs, the sky, the sun and the store. */
function buildWater() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      seconds: { value: 0 }, reflection: { value: null }, ...skyUniforms,
      centre: { value: ring.centre }, startsAt: { value: THREE.MathUtils.degToRad(pictureStartsAt) }, origin: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec3 place;
      void main() { vec4 world = modelMatrix * vec4(position, 1.0); place = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }`,
    fragmentShader: /* glsl */ `
      uniform float seconds, startsAt;
      uniform sampler2D reflection;
      uniform vec2 centre;
      uniform vec3 origin;
      varying vec3 place;
      ${skyColour}
      float random(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(random(i), random(i + vec2(1, 0)), f.x), mix(random(i + vec2(0, 1)), random(i + vec2(1, 1)), f.x), f.y);
      }
      float waves(vec2 p, float away) {
        float height = 0.0, size = 1.0;
        mat2 turn = mat2(0.80, 0.60, -0.60, 0.80);
        vec2 at = p * 0.16;
        for (int i = 0; i < 6; i++) {
          // Waves too small to see from here only make it flicker.
          float seen = 1.0 - smoothstep(0.12, 0.42, away * 0.0016 * 0.16 * pow(2.05, float(i)));
          height += size * seen * noise(at * vec2(1.0, 1.7) + seconds * vec2(0.55, 0.32) * (1.0 + 0.25 * float(i)));
          at = turn * at * 2.05;
          size *= 0.56;
        }
        return height;
      }
      vec3 mirrored(vec3 from, vec3 along, float blur) {
        // Where the ray leaves the ring of photographs.
        vec2 start = from.xz - centre;
        float a = dot(along.xz, along.xz), b = dot(start, along.xz), c = dot(start, start) - ${ring.radius ** 2}.0;
        float far = (-b + sqrt(max(0.0, b * b - a * c))) / max(a, 1e-4);
        vec2 end = start + along.xz * far;
        float height = along.y * far / ${ring.height}.0;
        float turn = fract((atan(end.x, -end.y) - startsAt) / 6.2831853);
        // Ripples too small to draw smear the picture up and down.
        float smear = 0.022 * far / ${ring.height}.0;
        vec3 colour = vec3(0.0);
        for (int i = 0; i < 7; i++) {
          float at = height + (float(i) - 2.0) * smear;
          colour += mix(textureLod(reflection, vec2(turn, clamp(at, 0.06, 0.99)), blur).rgb, skyColour(along, 3.0), smoothstep(0.85, 1.0, at)) / 7.0;
        }
        // The Bay itself: a box in the colour of its terracotta, with its rows of windows.
        vec3 low = vec3(0.0, 0.0, 0.0), high = vec3(58.7, 27.0, 74.1);
        vec3 one = (low - from) / along, two = (high - from) / along;
        vec3 near3 = min(one, two), far3 = max(one, two);
        float enters = max(max(near3.x, near3.y), near3.z), leaves = min(min(far3.x, far3.y), far3.z);
        if (enters > 0.0 && enters < leaves) {
          vec3 hit = from + along * enters;
          float window = step(0.45, fract((hit.x + hit.z) / 6.74)) * step(0.4, fract((hit.y - 2.7) / 5.2));
          colour = mix(vec3(0.62, 0.55, 0.44), vec3(0.10, 0.13, 0.16), window * step(3.0, hit.y));
        }
        return colour;
      }
      void main() {
        vec3 toEye = cameraPosition - place;
        float away = length(toEye);
        toEye /= away;
        vec2 p = place.xz;
        float gap = 0.05 + away * 0.0022, here = waves(p, away);
        vec2 slope = vec2(waves(p + vec2(gap, 0.0), away) - here, waves(p + vec2(0.0, gap), away) - here) / gap;
        // Gusts darken some patches and leave others smooth.
        float gust = 0.55 + 0.75 * noise(p * 0.018 + seconds * 0.04);
        vec3 normal = normalize(vec3(-slope.x * 0.115 * gust, 1.0, -slope.y * 0.115 * gust));
        vec3 along = reflect(-toEye, normal);
        // A wave that leans away mirrors the sky low over the shore. No hard edge there, or distant water turns grainy.
        along.y = sqrt(along.y * along.y + 0.0016);
        vec3 from = place - origin;
        from.y = 0.0;
        vec3 mirror = mirrored(from, normalize(along), clamp(2.0 + log2(1.0 + away * 0.02), 2.0, 4.5));
        float share = 0.02 + 0.98 * pow(1.0 - max(0.0, dot(normal, toEye)), 5.0);
        vec3 deep = mix(vec3(0.006, 0.045, 0.085), vec3(0.018, 0.095, 0.125), 0.5 + 0.5 * dot(normal.xz, vec2(0.7)) * 6.0);
        float glint = pow(max(0.0, dot(normalize(along), sunDirection)), 420.0);
        float sheen = pow(max(0.0, dot(normalize(along), sunDirection)), 26.0);
        vec3 colour = mix(deep, mirror, clamp(share * 1.15, 0.0, 0.92)) + vec3(1.0, 0.9, 0.72) * (9.0 * glint + 0.10 * sheen);
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(600, 64).rotateX(-Math.PI / 2), material);
  water.position.set(ring.centre.x, waterLevel, ring.centre.y);
  return { water, material };
}

/** Victoria's harbour all round: photographs in a ring, a sky above them and moving water in front. */
export class HarbourView {
  readonly group = new THREE.Group();
  private pictures = buildRing();
  private water = buildWater();

  constructor() {
    const sky = buildSky(800);
    sky.position.set(ring.centre.x, waterLevel, ring.centre.y);
    this.group.add(sky, this.pictures.group, this.water.water);
    // The shaders work in world coordinates, and the building does not stand at their origin.
    const own = this.water.material.uniforms;
    this.water.water.onBeforeRender = () => {
      this.group.getWorldPosition(own.origin.value);
      own.origin.value.y = 0;
    };
    void loadHarbourPictures().then(([left, right, reflection, photographedSky]) => {
      for (const { uniforms } of this.pictures.materials) uniforms.photographedSky.value = photographedSky;
      this.pictures.materials[0].uniforms.picture.value = left;
      this.pictures.materials[1].uniforms.picture.value = right;
      own.reflection.value = reflection;
    });
  }

  update(seconds: number) { this.water.material.uniforms.seconds.value += seconds; }

  dispose() {
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      object.material.dispose();
    });
  }
}
