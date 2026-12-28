import * as THREE from 'three';
import { rectangle, type Point, type Rectangle } from '../building-dimensions';
import { elevatorCabin, elevatorShaft, outerCabins, storeFloors } from './departments';
import { doorSetback, elevatorDoorWidth } from './elevator-fittings';
import { cabinPlate, FloorIndicator, hallPlate } from './elevator-signals';
import type { Obstacle } from './line-of-fire';
import type { BuiltFloor } from './store-floors';
import { WalkingGrid } from './walking-grid';

const doorSeconds = 1.1;
const closedDoors = ({ west, north, south }: Rectangle): Obstacle => ({ ...rectangle(west + doorSetback - 0.03, north, west + doorSetback + 0.03, south), isWall: true });
const middleDoors = closedDoors(elevatorCabin);
const outerDoors = outerCabins.map(closedDoors);
const cabins = [outerCabins[0], elevatorCabin, outerCabins[1]];
/** Whether someone stands close to a thing and faces it. Looking up or down does not matter. */
export function isFacing(eye: THREE.Vector3, ahead: THREE.Vector3, thing: THREE.Vector3): boolean {
  const toward = thing.clone().sub(eye).setY(0);
  return toward.length() < 2.6 && toward.angleTo(ahead.clone().setY(0)) < 0.5;
}

/** The middle elevator: doors that slide, a button outside to call it, and one inside to go up. The outer two only let mannequins out. */
export class Elevator {
  readonly group = new THREE.Group();
  private hall = hallPlate();
  private up = cabinPlate();
  private indicators = cabins.map(() => new FloorIndicator());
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
    this.hall.group.position.set(elevatorShaft.west - 0.036, 1.3, 39.25);
    this.up.group.position.set(elevatorCabin.east - 0.032, 1.5, 37);
    // Both face west, toward the shop.
    for (const { group } of [this.hall, this.up]) group.rotation.y = -Math.PI / 2;
    this.indicators.forEach(({ group }, i) => group.position.set(elevatorShaft.west - 0.045, 2.45, (cabins[i].north + cabins[i].south) / 2));
    this.group.add(this.hall.group, this.up.group, ...this.indicators.map(({ group }) => group));
  }

  goTo(built: BuiltFloor) {
    this.restoreDoors();
    this.built = built;
    this.group.position.y = built.floor.elevation;
    this.hall.dress(built.year);
    this.up.dress(built.year);
    for (const indicator of this.indicators) indicator.dress(built.year, built.elevatorHeight - 2.45);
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
    this.hall.light(canBeCalled ? 0 : null);
    this.up.light(canBeCalled && this.built ? storeFloors.indexOf(this.built.floor) + 1 : null);
  }

  update(seconds: number) {
    const step = seconds / doorSeconds;
    const slide = (from: number, to: number) => (to > from ? Math.min(1, from + step) : Math.max(to, from - step));
    this.open = slide(this.open, this.wanted);
    this.outerOpen = slide(this.outerOpen, this.outerWanted);
    this.slideDoors();
    this.showFloors(seconds);
  }

  /** The elevators wait on other floors until they are wanted here. */
  private showFloors(seconds: number) {
    if (!this.built) return;
    const here = storeFloors.indexOf(this.built.floor);
    this.indicators.forEach((indicator, i) => {
      const comes = i === 1 ? this.wanted || this.open : this.outerWanted || this.outerOpen;
      indicator.show(comes ? here : [0, here ? here - 1 : 1, storeFloors.length - 2][i], seconds);
    });
  }

  private slideDoors() {
    if (!this.built) return;
    const place = (doors: THREE.Object3D[], { north, south }: Rectangle, open: number) => doors.forEach((door, i) => { door.position.z = (north + south) / 2 + (i ? 1 : -1) * (elevatorDoorWidth / 2 + open * 1.09); });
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

  /** Where someone in one of the cabins runs to get out: straight through the doors, then apart on the landing. Null for whoever is out. */
  wayOut([east, south]: Point): Point | null {
    const cabin = cabins.find(({ north, south: end }) => south > north - 1.2 && south < end + 1.2);
    const { west } = elevatorShaft;
    if (!cabin || east < west - 1.8) return null;
    const middle = (cabin.north + cabin.south) / 2;
    return east > west - 0.4 ? [west - 0.6, south] : [west - 2.5, middle + (south - middle) * 2.2];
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
