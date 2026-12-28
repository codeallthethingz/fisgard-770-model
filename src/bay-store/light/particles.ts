import * as THREE from 'three';
import { usesTouch } from '../../screen-kind';

/** How one kind of particle behaves. */
interface Kind { most: number; blending: THREE.Blending; /** What the picture of one looks like: takes `from`, metres from its middle over its radius. */ picture: string }
const kinds = {
  glowing: { most: usesTouch ? 260 : 900, blending: THREE.AdditiveBlending, picture: 'float a = exp( - 5.0 * dot( from, from ) ); gl_FragColor = vec4( colour.rgb, colour.a * a );' },
  cloudy: { most: usesTouch ? 90 : 320, blending: THREE.NormalBlending, picture: /* glsl */ `
    // A round cloud with a ragged, turning edge, lighter on top.
    float turn = atan( from.y, from.x ) + seed * 40.0;
    float edge = 0.72 + 0.12 * sin( turn * 3.0 + seed * 9.0 ) + 0.09 * sin( turn * 7.0 - seed * 23.0 );
    float a = smoothstep( edge, edge * 0.15, length( from ) );
    gl_FragColor = vec4( colour.rgb * ( 0.8 - 0.3 * from.y ), colour.a * a );` },
} satisfies Record<string, Kind>;

interface Particle { velocity: THREE.Vector3; age: number; lasts: number; size: number; growth: number; falls: number; drag: number; opacity: number }
const spread = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2);

/** Many small things of one kind, drawn at once. The oldest go when there are too many. */
class ParticlePool {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private particles: (Particle | null)[];
  private next = 0;
  private place: THREE.BufferAttribute;
  private colour: THREE.BufferAttribute;
  private size: THREE.BufferAttribute;

  constructor({ most, blending, picture }: Kind) {
    this.particles = new Array(most).fill(null);
    const geometry = new THREE.BufferGeometry();
    this.place = new THREE.BufferAttribute(new Float32Array(most * 3), 3);
    this.colour = new THREE.BufferAttribute(new Float32Array(most * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(most), 1);
    geometry.setAttribute('position', this.place).setAttribute('tint', this.colour).setAttribute('size', this.size);
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending, uniforms: { pixelsHigh: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute vec4 tint; attribute float size; uniform float pixelsHigh; varying vec4 colour; varying float seed;
        void main() {
          colour = tint; seed = fract( float( gl_VertexID ) * 0.618 );
          vec4 seen = modelViewMatrix * vec4( position, 1.0 );
          gl_Position = projectionMatrix * seen;
          // Nothing fills the view when it flies past the eye.
          colour.a *= smoothstep( 0.15, 0.9, - seen.z );
          gl_PointSize = size * pixelsHigh * projectionMatrix[ 1 ][ 1 ] / max( 0.1, - seen.z );
        }`,
      fragmentShader: `varying vec4 colour; varying float seed; void main() { vec2 from = ( gl_PointCoord - 0.5 ) * vec2( 2.0, - 2.0 ); if ( colour.a < 0.003 ) discard; ${picture} }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  add(at: THREE.Vector3, colour: THREE.Color, brightness: number, particle: Omit<Particle, 'age'>) {
    const i = this.next;
    this.next = (i + 1) % this.particles.length;
    this.particles[i] = { ...particle, age: 0 };
    this.place.setXYZ(i, at.x, at.y, at.z);
    this.colour.setXYZW(i, colour.r * brightness, colour.g * brightness, colour.b * brightness, particle.opacity);
    this.size.setX(i, particle.size);
  }

  update(seconds: number, floor: number) {
    let isMoving = false;
    this.particles.forEach((p, i) => {
      if (!p) return;
      isMoving = true;
      p.age += seconds;
      if (p.age >= p.lasts) {
        this.particles[i] = null;
        this.colour.setW(i, 0);
        this.size.setX(i, 0);
        return;
      }
      p.velocity.y -= p.falls * seconds;
      p.velocity.multiplyScalar(Math.max(0, 1 - p.drag * seconds));
      const { x, y, z } = p.velocity;
      let up = this.place.getY(i) + y * seconds;
      if (up < floor + 0.01 && y < 0) {
        up = floor + 0.01;
        p.velocity.set(x * 0.6, -y * 0.35, z * 0.6);
      }
      this.place.setXYZ(i, this.place.getX(i) + x * seconds, up, this.place.getZ(i) + z * seconds);
      const share = p.age / p.lasts;
      this.colour.setW(i, p.opacity * Math.min(1, share * 12) * (1 - share) ** 1.3);
      this.size.setX(i, p.size + p.growth * Math.sqrt(p.age));
    });
    this.points.visible = isMoving;
    if (isMoving) this.place.needsUpdate = this.colour.needsUpdate = this.size.needsUpdate = true;
  }

  clear() {
    this.particles.fill(null);
    this.colour.array.fill(0);
    this.colour.needsUpdate = true;
  }
}

const flame = [0xffd58a, 0xff9a3a, 0xff5a1a];
const plasma = [0xc8ffd0, 0x6aff8a, 0x2fd86a];
const pick = <T>(from: T[]) => from[Math.floor(Math.random() * from.length)];

/** Sparks, smoke, dust and embers. Places are in the building. */
export class Particles {
  readonly group = new THREE.Group();
  private glowing = new ParticlePool(kinds.glowing);
  private cloudy = new ParticlePool(kinds.cloudy);
  constructor() { this.group.add(this.cloudy.points, this.glowing.points); }

  private glow(at: THREE.Vector3, colour: number, brightness: number, velocity: THREE.Vector3, lasts: number, size: number, { falls = 9, drag = 0.6 } = {}) {
    this.glowing.add(at, new THREE.Color(colour), brightness, { velocity, lasts, size, growth: 0, falls, drag, opacity: 1 });
  }
  private cloud(at: THREE.Vector3, colour: THREE.Color, brightness: number, velocity: THREE.Vector3, lasts: number, size: number, growth: number, opacity: number, falls = -0.25) {
    this.cloudy.add(at, colour, brightness, { velocity, lasts, size, growth, falls, drag: 2.2, opacity });
  }

  /** Where a bullet strikes: a spray away from the surface, and a puff of what it is made of. */
  chips(at: THREE.Vector3, normal: THREE.Vector3, colour: number, hasSparks: boolean) {
    if (hasSparks) for (let i = 0; i < 12; i++) this.glow(at, pick(flame), 5, normal.clone().multiplyScalar(1 + Math.random() * 3).addScaledVector(spread(), 1.6), 0.15 + Math.random() * 0.35, 0.02);
    for (let i = 0; i < 3; i++) this.cloud(at, new THREE.Color(colour), 0.55, normal.clone().multiplyScalar(0.7 + Math.random()).addScaledVector(spread(), 0.25), 0.6 + Math.random() * 0.7, 0.06, 0.3, 0.3);
  }

  /** Dust from a thing that breaks. */
  dust(box: THREE.Box3, colour: number, force: number) {
    const size = box.getSize(new THREE.Vector3());
    const reach = Math.min(1.2, size.length());
    const tint = new THREE.Color(colour);
    for (let i = 0; i < 2 + reach * 5; i++) {
      const at = new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiply(size).add(box.min);
      this.cloud(at, tint, 0.45, spread().multiplyScalar(0.3 + force * 0.08), 0.8 + Math.random() * 1.4, 0.1 + reach * 0.16, 0.25 + reach * 0.35, 0.22);
    }
  }

  explosion(at: THREE.Vector3, isPlasma: boolean) {
    const colours = isPlasma ? plasma : flame;
    for (let i = 0; i < 16; i++) this.glow(at.clone().addScaledVector(spread(), 0.3), pick(colours), 3.2, spread().multiplyScalar(2.4), (0.18 + Math.random() * 0.3) * (isPlasma ? 0.35 : 1), 0.7 + Math.random() * 0.9, { falls: -1, drag: 3 });
    for (let i = 0; i < (usesTouch ? 45 : 130); i++) this.glow(at, pick(colours), 6, spread().multiplyScalar(4 + Math.random() * 5).setY(Math.random() * 7), 0.5 + Math.random() * 1.3, 0.022 + Math.random() * 0.02);
    // Embers that hang in the air.
    for (let i = 0; i < 24; i++) this.glow(at.clone().addScaledVector(spread(), 1.1), pick(colours), 4, spread().multiplyScalar(0.7).setY(0.4 + Math.random()), 1.5 + Math.random() * 2.5, 0.018, { falls: -0.1, drag: 0.8 });
    if (isPlasma) return;
    for (let i = 0; i < (usesTouch ? 12 : 30); i++) this.cloud(at.clone().addScaledVector(spread(), 0.5), new THREE.Color(0x4a443e), 0.35 + Math.random() * 0.5, spread().multiplyScalar(2.6), 1.6 + Math.random() * 2.4, 0.5, 1.1, 0.42);
  }

  /** What a rocket leaves behind it. */
  trail(at: THREE.Vector3) {
    this.cloud(at, new THREE.Color(0x8a857e), 0.6, spread().multiplyScalar(0.2), 0.9 + Math.random() * 0.6, 0.08, 0.35, 0.3);
    this.glow(at, pick(flame), 3, spread().multiplyScalar(0.4), 0.15, 0.1, { falls: 0 });
  }

  muzzle(at: THREE.Vector3, ahead: THREE.Vector3, colour: number) {
    this.glow(at, colour, 4, ahead.clone(), 0.05, 0.3, { falls: 0 });
    this.cloud(at, new THREE.Color(0xb8b2a8), 0.5, ahead.clone().multiplyScalar(0.9), 0.7, 0.06, 0.25, 0.13);
  }

  update(seconds: number, floor: number, pixelsHigh: number) {
    for (const pool of [this.glowing, this.cloudy]) {
      pool.points.material.uniforms.pixelsHigh.value = pixelsHigh;
      pool.update(seconds, floor);
    }
  }

  clear() { for (const pool of [this.glowing, this.cloudy]) pool.clear(); }
}
