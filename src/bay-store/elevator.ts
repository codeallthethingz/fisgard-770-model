import * as THREE from 'three';
import { rectangle, type Point, type Rectangle } from '../building-dimensions';
import { elevatorCabin, elevatorShaft, outerCabins } from './departments';
import type { Obstacle } from './line-of-fire';
import { elevatorDoorWidth, type BuiltFloor } from './store-floors';
import { WalkingGrid } from './walking-grid';

const doorSeconds = 1.1;
const closedDoors = ({ west, north, south }: Rectangle): Obstacle => ({ ...rectangle(west - 0.12, north, west, south), isWall: true });
const middleDoors = closedDoors(elevatorCabin);
const outerDoors = outerCabins.map(closedDoors);
const cabins = [outerCabins[0], elevatorCabin, outerCabins[1]];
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

/** The middle elevator: doors that slide, a button outside to call it, and one inside to go up. The outer two only let mannequins out. */
export class Elevator {
  readonly group = new THREE.Group();
  private hall = buildButton('CALL');
  private up = buildButton('▲ UP');
  private open = 0;
  private wanted = 0;
  private outerOpen = 0;
  private outerWanted = 0;
  private built: BuiltFloor | null = null;
  /** The floor with the cabins open to it. Mannequins always use this one, so none gets stuck in a cabin. */
  mannequinGrid!: WalkingGrid;
  /** The floor with only the middle cabin open to it. */
  private openGrid!: WalkingGrid;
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
    this.group.position.y = built.floor.elevation;
    const { west, north, east, south } = elevatorShaft;
    const between = [north, ...cabins.flatMap((cabin) => [cabin.north, cabin.south]), south];
    const aroundCabins = [0, 2, 4, 6].map((i) => rectangle(west, between[i], elevatorCabin.east, between[i + 1]));
    this.walls = [...built.obstacles.filter((o) => o !== elevatorShaft), ...[...aroundCabins, rectangle(elevatorCabin.east, north, east, south)].map((wall) => ({ ...wall, isWall: true }))];
    this.mannequinGrid = new WalkingGrid(built.floor.extent, this.walls, 0.35);
    this.openGrid = new WalkingGrid(built.floor.extent, [...this.walls, ...outerCabins], 0.35);
    this.shopGrid = new WalkingGrid(built.floor.extent, built.obstacles, 0.35);
  }

  /** Lets walkers through where a display stood. */
  openGround(gone: Rectangle) {
    this.walls = this.walls.filter((wall) => wall !== gone);
    for (const grid of [this.mannequinGrid, this.openGrid, this.shopGrid]) grid.open(gone);
  }

  /** Puts the doors back as they are drawn outside the game. */
  restoreDoors() {
    this.open = this.wanted = this.outerOpen = this.outerWanted = 0;
    this.slideDoors();
  }

  setDoors(open: boolean) { this.wanted = open ? 1 : 0; }
  /** Opens or shuts all three elevators. */
  setAllDoors(open: boolean) { this.wanted = this.outerWanted = open ? 1 : 0; }
  get letsMannequinsOut() { return this.outerWanted === 1; }
  /** Whether the way out of every cabin is free. */
  get allOpen() { return this.isOpen && this.outerOpen > 0.85; }
  get isOpen() { return this.open > 0.85; }
  get isClosed() { return this.open === 0; }

  light(canBeCalled: boolean) {
    this.hall.knob.material = this.up.knob.material = canBeCalled ? lit : unlit;
  }

  update(seconds: number) {
    const step = seconds / doorSeconds;
    const slide = (from: number, to: number) => (to > from ? Math.min(1, from + step) : Math.max(to, from - step));
    this.open = slide(this.open, this.wanted);
    this.outerOpen = slide(this.outerOpen, this.outerWanted);
    this.slideDoors();
  }

  private slideDoors() {
    if (!this.built) return;
    const place = (doors: THREE.Object3D[], { north, south }: Rectangle, open: number) => doors.forEach((door, i) => { door.position.z = (north + south) / 2 + (i ? 1 : -1) * (elevatorDoorWidth / 2 + open * 1.08); });
    place(this.built.elevatorDoors, elevatorCabin, this.open);
    this.built.outerElevatorDoors.forEach((doors, i) => place(doors, outerCabins[i], this.outerOpen));
  }

  contains([east, south]: Point) { return east > elevatorCabin.west + 0.36 && east < elevatorCabin.east && south > elevatorCabin.north && south < elevatorCabin.south; }

  /** Where the player can walk just now. */
  gridFor([east, south]: Point): WalkingGrid {
    const c = elevatorCabin;
    // Mannequins come out of the elevators, and nobody goes in.
    if (this.isOpen && (!this.letsMannequinsOut || east > c.west - 0.36)) return this.openGrid;
    // The doors have closed on whoever stands inside. Beside or behind the shaft is still the shop.
    return east > c.west && east < c.east && south > c.north && south < c.south ? this.cabinGrid : this.shopGrid;
  }

  /** What stops a shot: the walls round the cabin, and the doors until they are open. */
  get shotObstacles(): Obstacle[] { return [...this.walls, ...(this.isOpen ? [] : [middleDoors]), ...(this.outerOpen > 0.85 ? [] : outerDoors)]; }

  /** Room for this many mannequins, packed into the three cabins. */
  placesInCabins(count: number): Point[] {
    return Array.from({ length: count }, (_, i): Point => {
      const { west, north, south } = cabins[i % 3];
      const inCabin = Math.floor(i / 3);
      return [west + 0.5 + Math.floor(inCabin / 3) * 0.7, (north + south) / 2 + ((inCabin % 3) - 1) * 0.7];
    });
  }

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
