import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import type { Boss } from './boss';
import { guestSeat, StreetDinner } from './street-dinner';
import { holeCentre, WallHole } from './wall-hole';
import { ZipLine } from './zip-line';

/** What can be seen from the street, hidden while the player is on the lower floors. */
export interface Outside { streets: THREE.Object3D; roof: THREE.Object3D; floors: THREE.Object3D[]; fourthFloor: THREE.Group }

/** From the boss's last charge at the wall to the dinner on the street. */
export class BossEnding {
  private hole: WallHole | null = null;
  readonly zipLine = new ZipLine();
  private dinner = new StreetDinner();
  private background: THREE.Scene['background'];
  private daylight: { light: THREE.Light; intensity: number }[] = [];
  private seatedFor = 0;
  private landed: THREE.Vector3 | null = null;

  constructor(private scene: THREE.Scene, private building: THREE.Object3D, private outside: Outside, private boss: Boss) {
    this.background = scene.background;
  }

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
    this.building.add(this.hole.rubble, this.zipLine.group, this.dinner.group);
    this.showNight();
    return true;
  }

  /** Goes straight to the moment when the hole is there and everything has come down. */
  skipToHole() {
    this.boss.moveTo([holeCentre.east, holeCentre.south]);
    this.charge(0);
    for (let i = 0; i < 400; i++) this.update(1 / 40);
  }

  private showNight() {
    this.scene.background = new THREE.Color(0x101a36);
    this.scene.traverse((light) => {
      if (light instanceof THREE.DirectionalLight || light instanceof THREE.HemisphereLight) {
        this.daylight.push({ light, intensity: light.intensity });
        light.intensity *= light instanceof THREE.DirectionalLight ? 0.12 : 0.3;
      }
    });
    this.outside.streets.visible = this.outside.roof.visible = true;
    for (const floor of this.outside.floors) floor.visible = true;
  }

  /** Falling rubble, the falling boss and the candles. */
  update(seconds: number) {
    this.hole?.update(seconds);
    this.boss.tumble(seconds);
    this.dinner.update(seconds);
  }

  /** Walks the guest from the end of the zip line to the chair. Returns how long they have been sitting. */
  sitDown(seconds: number, camera: THREE.Camera): number {
    this.landed ??= camera.position.clone();
    this.seatedFor += seconds;
    const share = THREE.MathUtils.smoothstep(this.seatedFor, 0, 2);
    camera.position.lerpVectors(this.landed, guestSeat.eye, share);
    const turn = Math.atan2(Math.sin(guestSeat.yaw - camera.rotation.y), Math.cos(guestSeat.yaw - camera.rotation.y));
    const settle = Math.min(1, seconds * 2.5);
    camera.rotation.set(camera.rotation.x + (guestSeat.pitch - camera.rotation.x) * settle, camera.rotation.y + turn * settle, 0);
    this.dinner.bow(Math.max(0, this.seatedFor - 2));
    return this.seatedFor;
  }

  /** Puts the building and the daylight back. */
  remove() {
    this.hole?.repair();
    this.zipLine.group.removeFromParent();
    this.dinner.group.removeFromParent();
    this.scene.background = this.background;
    for (const { light, intensity } of this.daylight) light.intensity = intensity;
    this.outside.roof.visible = false;
  }
}
