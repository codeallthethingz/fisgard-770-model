import * as THREE from 'three';
import { storeFloors, type StoreYear } from './departments';
import { shade } from './light/surface-shading';

/** Bottom floor first, as on the buttons of the store's elevators. */
const floorMarks = ['L', 'M', 'Z', '2', '3', '4'].slice(0, storeFloors.length);
const metal = (color: number, roughness: number) => shade(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.9 }));
const [brass, steel, iron] = [metal(0xc79a4a, 0.28), metal(0xb9c0c5, 0.3), metal(0x33363a, 0.5)];
const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x46ff5e).multiplyScalar(1.5) });
const unlit = new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.4 });

function picture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d')!;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
const write = (context: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, font: string) => {
  context.fillStyle = colour;
  context.font = `600 ${size}px ${font}`;
  context.fillText(text, x, y);
};
const engraving = (text: string) => new THREE.MeshBasicMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -1, map: picture(64, 64, (context) => write(context, text, 32, 34, 50, '#15171a', 'system-ui, sans-serif')) });

/** A round button in a metal ring, facing the way that +z does. */
function button(mark: string) {
  const group = new THREE.Group();
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.02, 28).rotateX(Math.PI / 2), unlit);
  knob.position.z = 0.012;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 8, 32), steel);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.042), engraving(mark));
  sign.position.z = 0.0235;
  group.add(knob, ring, sign);
  return { group, knob };
}

/** A metal plate with buttons. Each is a mark with its place on the plate. */
export class ButtonPlate {
  readonly group = new THREE.Group();
  private knobs: THREE.Mesh[];
  private plate: THREE.Mesh;
  constructor(width: number, height: number, buttons: [string, number, number][]) {
    this.plate = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.016), steel);
    this.group.add(this.plate);
    this.knobs = buttons.map(([mark, x, y]) => {
      const { group, knob } = button(mark);
      group.position.set(x, y, 0.01);
      this.group.add(group);
      return knob;
    });
  }
  dress(year: StoreYear) { this.plate.material = year === 1921 ? brass : steel; }
  light(which: number | null) { this.knobs.forEach((knob, i) => { knob.material = i === which ? lit : unlit; }); }
}
/** Outside, to call the elevator. The first button is up. */
export const hallPlate = () => new ButtonPlate(0.16, 0.36, [['▲', 0, 0.075], ['▼', 0, -0.075]]);
/** Inside, with a button for each floor. */
export const cabinPlate = () => new ButtonPlate(0.3, 0.52, floorMarks.map((mark, i) => [mark, i % 2 ? 0.065 : -0.065, -0.15 + Math.floor(i / 2) * 0.15]));

const [dialRadius, dialSweep] = [0.4, Math.PI * 0.82];
const dialTurn = (floor: number) => dialSweep * (0.5 - floor / (floorMarks.length - 1));

/** Stands on the frame of a door and shows where its elevator is: a hand on a half round dial in 1921, a row of numbers that light up in 1977. */
export class FloorIndicator {
  readonly group = new THREE.Group();
  private dial = new THREE.Group();
  private hand = new THREE.Group();
  private row = new THREE.Group();
  private glow = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9a3c).multiplyScalar(1.8) }));
  private at = 0;

  constructor() {
    const face = picture(512, 256, (context) => {
      context.fillStyle = '#efe4c8';
      context.fillRect(0, 0, 512, 256);
      floorMarks.forEach((mark, i) => {
        const turn = dialTurn(i);
        write(context, mark, 256 - Math.sin(turn) * 200, 256 - Math.cos(turn) * 200, 52, '#2a1c10', 'Georgia, serif');
      });
    });
    const half = new THREE.CircleGeometry(dialRadius, 48, 0, Math.PI);
    const uv = half.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2 - 1);
    const plate = new THREE.Mesh(half, new THREE.MeshStandardMaterial({ map: face, roughness: 0.5 }));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(dialRadius, 0.018, 10, 48, Math.PI), brass);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(dialRadius * 2 + 0.05, 0.035, 0.03), brass);
    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.27, 8).translate(0, 0.135, 0), iron);
    this.hand.add(pointer, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20).rotateX(Math.PI / 2), brass));
    this.hand.position.z = 0.02;
    this.dial.add(plate, rim, foot, this.hand);
    this.dial.position.y = 0.05;

    const width = floorMarks.length * 0.17;
    const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 0.22, 0.02), steel);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.17), new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.15 }));
    glass.position.z = 0.011;
    this.glow.position.z = 0.013;
    const marks = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.17), new THREE.MeshBasicMaterial({ transparent: true, map: picture(1020, 170, (context) => {
      floorMarks.forEach((mark, i) => write(context, mark, 85 + i * 170, 90, 120, '#6d6a64', 'system-ui, sans-serif'));
    }) }));
    marks.position.z = 0.015;
    this.row.add(back, glass, this.glow, marks);
    this.group.add(this.dial, this.row);
    this.group.rotation.y = -Math.PI / 2;
  }

  /** Under a low ceiling there is only room for the numbers, or for nothing. */
  dress(year: StoreYear, room: number) {
    this.dial.visible = year === 1921 && room > 0.5;
    this.row.visible = !this.dial.visible && room > 0.1;
    this.row.scale.setScalar(Math.min(1, room / 0.25));
    this.row.position.y = Math.min(0.26, room / 2);
  }
  /** Goes to a floor at once, or as fast as an elevator does. */
  show(floor: number, seconds = Infinity) {
    this.at += THREE.MathUtils.clamp(floor - this.at, -seconds * 2.5, seconds * 2.5);
    this.hand.rotation.z = dialTurn(this.at);
    this.glow.position.x = (Math.round(this.at) - (floorMarks.length - 1) / 2) * 0.17;
  }
}
