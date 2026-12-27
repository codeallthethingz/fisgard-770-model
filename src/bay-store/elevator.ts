import * as THREE from 'three';
import { rectangle, type Point } from '../building-dimensions';
import { elevatorCabin, elevatorShaft } from './departments';
import type { Obstacle } from './line-of-fire';
import { elevatorDoorWidth, type BuiltFloor } from './store-floors';
import { WalkingGrid } from './walking-grid';

const doorSeconds = 1.1;
const closedDoors: Obstacle = { ...rectangle(elevatorCabin.west - 0.12, elevatorCabin.north, elevatorCabin.west, elevatorCabin.south), isWall: true };
const lit = new THREE.MeshBasicMaterial({ color: 0x46ff5e });
const unlit = new THREE.MeshBasicMaterial({ color: 0x9c3a30 });
const plate = new THREE.MeshStandardMaterial({ color: 0x767f86, roughness: 0.4 });
const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3cf });

/** Whether someone stands close to a thing and faces it. Looking up or down does not matter. */
export function isFacing(eye: THREE.Vector3, ahead: THREE.Vector3, thing: THREE.Vector3): boolean {
  const toward = thing.clone().sub(eye).setY(0);
  return toward.length() < 2.6 && toward.angleTo(ahead.clone().setY(0)) < 0.5;
}

function buildButton(text: string): { group: THREE.Group; knob: THREE.Mesh } {
  const group = new THREE.Group();
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 96 });
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#10151a';
  context.fillRect(0, 0, 256, 96);
  context.fillStyle = '#ffffff';
  context.font = '700 58px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 128, 52);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.12), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) }));
  sign.position.set(0, 0.16, 0.03);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 24).rotateX(Math.PI / 2), unlit);
  knob.position.set(0, -0.04, 0.04);
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.04), plate), sign, knob);
  // Faces west, toward the shop.
  group.rotation.y = -Math.PI / 2;
  return { group, knob };
}

/** The middle elevator: doors that slide, a button outside to call it, and one inside to go up. */
export class Elevator {
  readonly group = new THREE.Group();
  private hall = buildButton('CALL');
  private up = buildButton('▲ UP');
  private open = 0;
  private wanted = 0;
  private built: BuiltFloor | null = null;
  /** The floor with the cabin open to it. Mannequins always use this one, so none gets stuck in the cabin. */
  openGrid!: WalkingGrid;
  private shopGrid!: WalkingGrid;
  private walls: Obstacle[] = [];
  private cabinGrid = new WalkingGrid(elevatorCabin, [], 0.35);

  constructor() {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.9), lamp);
    light.position.set(47.7, 2.28, 37);
    this.hall.group.position.set(elevatorShaft.west - 0.03, 1.4, 39.7);
    this.up.group.position.set(elevatorCabin.east - 0.03, 1.45, 37);
    this.group.add(light, this.hall.group, this.up.group);
  }

  goTo(built: BuiltFloor) {
    this.restoreDoors();
    this.built = built;
    this.open = this.wanted = 0;
    this.group.position.y = built.floor.elevation;
    const { west, north, east, south } = elevatorShaft;
    const aroundCabin = [rectangle(west, north, east, elevatorCabin.north), rectangle(west, elevatorCabin.south, east, south), rectangle(elevatorCabin.east, north, east, south)];
    this.walls = [...built.obstacles.filter((o) => o !== elevatorShaft), ...aroundCabin.map((wall) => ({ ...wall, isWall: true }))];
    this.openGrid = new WalkingGrid(built.floor.extent, this.walls, 0.35);
    this.shopGrid = new WalkingGrid(built.floor.extent, built.obstacles, 0.35);
  }

  /** Puts the doors back as they are drawn outside the game. */
  restoreDoors() {
    this.open = this.wanted = 0;
    this.slideDoors();
  }

  setDoors(open: boolean) { this.wanted = open ? 1 : 0; }
  get isOpen() { return this.open > 0.85; }
  get isClosed() { return this.open === 0; }

  light(canBeCalled: boolean) {
    this.hall.knob.material = this.up.knob.material = canBeCalled ? lit : unlit;
  }

  update(seconds: number) {
    const step = seconds / doorSeconds;
    this.open = this.wanted > this.open ? Math.min(1, this.open + step) : Math.max(this.wanted, this.open - step);
    this.slideDoors();
  }

  private slideDoors() {
    this.built?.elevatorDoors.forEach((door, i) => { door.position.z = 37 + (i ? 1 : -1) * (elevatorDoorWidth / 2 + this.open * 1.08); });
  }

  contains([east, south]: Point) { return east > elevatorCabin.west + 0.36 && east < elevatorCabin.east && south > elevatorCabin.north && south < elevatorCabin.south; }

  /** Where the player can walk just now. */
  gridFor([east, south]: Point): WalkingGrid {
    if (this.isOpen) return this.openGrid;
    const c = elevatorCabin;
    // The doors have closed on whoever stands inside. Beside or behind the shaft is still the shop.
    return east > c.west && east < c.east && south > c.north && south < c.south ? this.cabinGrid : this.shopGrid;
  }

  /** What stops a shot: the walls round the cabin, and the doors until they are open. */
  get shotObstacles(): Obstacle[] { return this.isOpen ? this.walls : [...this.walls, closedDoors]; }

  /** The button the player needs next: the one inside when they stand in the cabin. */
  nextButton([east, south]: Point): Point {
    const { x, z } = (this.contains([east, south]) ? this.up : this.hall).group.position;
    return [x, z];
  }

  /** The button the player is looking at. */
  buttonFaced(eye: THREE.Vector3, ahead: THREE.Vector3): 'call' | 'up' | null {
    const at = (button: THREE.Group) => button.position.clone().setY(eye.y);
    if (this.contains([eye.x, eye.z])) return isFacing(eye, ahead, at(this.up.group)) ? 'up' : null;
    return isFacing(eye, ahead, at(this.hall.group)) ? 'call' : null;
  }
}
