import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import type { Boss } from './boss';
import { HarbourBoats } from './harbour-boats';
import { guestSeat, HarbourDinner } from './harbour-dinner';
import { buildHarbourLand } from './harbour-land';
import { HarbourView } from './harbour-view';
import { holeCentre, WallHole } from './wall-hole';
import { ZipLine } from './zip-line';

/** What can be seen of the building from outside, hidden while the player is on the lower floors. */
export interface Outside { streets: THREE.Object3D; roof: THREE.Object3D; floors: THREE.Object3D[]; fourthFloor: THREE.Group }

/** From the boss's last charge at the wall to the dinner on the pier. */
export class BossEnding {
  private hole: WallHole | null = null;
  readonly zipLine = new ZipLine();
  private dinner = new HarbourDinner();
  private harbour = new HarbourView();
  private boats = new HarbourBoats();
  private land = buildHarbourLand();
  private seatedFor = 0;
  private landed: THREE.Vector3 | null = null;

  constructor(private building: THREE.Object3D, private outside: Outside, private boss: Boss) {}

  /** The boss runs at the wall. Returns true when it goes through. */
  charge(seconds: number): boolean {
    const [east, south] = this.boss.place;
    const toward: Point = [holeCentre.east - east, holeCentre.south - south];
    const away = Math.hypot(...toward);
    const step = 10 * seconds;
    if (away > step) {
      const next: Point = [east + (toward[0] / away) * step, south + (toward[1] / away) * step];
      this.boss.walk(seconds * 2.5, next);
      this.boss.moveTo(next);
      return false;
    }
    this.hole = new WallHole(this.outside.fourthFloor);
    this.building.add(this.hole.rubble, this.zipLine.group, this.dinner.group, this.harbour.group, this.boats.group, this.land);
    this.showOutside();
    return true;
  }

  /** Goes straight to the moment when the hole is there and everything has come down. */
  skipToHole() {
    this.boss.moveTo([holeCentre.east, holeCentre.south]);
    this.charge(0);
    for (let i = 0; i < 400; i++) this.update(1 / 40);
  }

  private showOutside() {
    this.outside.streets.visible = this.outside.roof.visible = true;
    for (const floor of this.outside.floors) floor.visible = true;
  }

  /** Falling rubble, the falling boss, the candles, the waves and the boats. */
  update(seconds: number) {
    this.hole?.update(seconds);
    this.boss.tumble(seconds);
    this.dinner.update(seconds);
    this.harbour.update(seconds);
    this.boats.update(seconds);
  }

  /** Walks the guest from the end of the zip line to the chair, turning them to the table if `turnsHead`. Returns how long they have been sitting. */
  sitDown(seconds: number, camera: THREE.Camera, turnsHead: boolean): number {
    this.landed ??= camera.position.clone();
    this.seatedFor += seconds;
    const share = THREE.MathUtils.smoothstep(this.seatedFor, 0, 2);
    camera.position.lerpVectors(this.landed, guestSeat.eye, share);
    this.dinner.bow(Math.max(0, this.seatedFor - 2));
    if (!turnsHead) return this.seatedFor;
    const turn = Math.atan2(Math.sin(guestSeat.yaw - camera.rotation.y), Math.cos(guestSeat.yaw - camera.rotation.y));
    const settle = Math.min(1, seconds * 2.5);
    camera.rotation.set(camera.rotation.x + (guestSeat.pitch - camera.rotation.x) * settle, camera.rotation.y + turn * settle, 0);
    return this.seatedFor;
  }

  /** Takes the harbour away and mends the building. */
  remove() {
    this.hole?.repair();
    this.zipLine.group.removeFromParent();
    this.dinner.group.removeFromParent();
    for (const group of [this.harbour.group, this.boats.group, this.land]) group.removeFromParent();
    this.harbour.dispose();
    this.outside.roof.visible = false;
  }
}
