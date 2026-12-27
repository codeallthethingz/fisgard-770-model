import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import { elevatorLanding } from './departments';
import { GameSounds } from './game-sounds';
import { Mannequin } from './mannequin';
import { buildCannon, cannon, caughtInBlast, caughtInSweep, PlasmaBall, PlasmaBlast } from './plasma-cannon';
import { PlayerInput } from './player-input';
import type { BuiltFloor } from './store-floors';
import { WalkingGrid } from './walking-grid';

const eyeHeight = 1.65;
const bodyRadius = 0.35;
const wakeDistance = 13;
const reach = 0.95;
const landing: Point = [44.4, 37];
interface FloorInPlay { built: BuiltFloor; grid: WalkingGrid; mannequins: Mannequin[] }

const controlsHelp = 'W A S D or arrow keys to move, Shift to run, mouse to look, click to charge and fire. At the elevators, press 1 to 6 for a floor.';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** After closing time the shop's mannequins come alive. Clear every floor of them. */
export class MannequinGame {
  isOpen = false;
  private camera = new THREE.PerspectiveCamera(72, 1, 0.05, 200);
  private gun = buildCannon();
  private lights = new THREE.Group();
  private input: PlayerInput;
  private sounds: GameSounds | null = null;
  private floors: FloorInPlay[] = [];
  private floor = 0;
  private place: Point = landing;
  private health = 100;
  private energy = 100;
  private charging: number | null = null;
  private paused = false;
  private over = false;
  private balls: PlasmaBall[] = [];
  private blasts: PlasmaBlast[] = [];
  private untilNewPaths = 0;
  private untilNextWakes = 0;
  private untilHurtAgain = 0;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private building: THREE.Group, private onClose: () => void) {
    this.camera.add(this.gun.model);
    this.camera.rotation.order = 'YXZ';
    this.lights.add(new THREE.HemisphereLight(0xfff1d6, 0x8a7a66, 0.6));
    this.input = new PlayerInput(renderer.domElement, { shoot: () => this.beginCharge(), digit: (n) => this.takeElevator(n - 1), pause: () => this.pause() });
    element('game-resume').addEventListener('click', () => {
      if (this.over) this.start(this.floors.map((f) => f.built), 1);
      this.resume();
    });
    element('game-leave').addEventListener('click', () => this.close());
  }

  start(built: BuiltFloor[], firstFloor: number) {
    this.clearThings();
    this.sounds ??= new GameSounds();
    this.isOpen = true;
    this.over = false;
    this.health = this.energy = 100;
    this.charging = null;
    this.building.add(this.camera, this.lights);
    this.floors = built.map((floor) => {
      const grid = new WalkingGrid(floor.floor.extent, floor.obstacles, bodyRadius);
      const open = grid.openPlaces().filter(([east, south]) => Math.hypot(east - landing[0], south - landing[1]) > 9);
      const count = Math.round(((floor.floor.extent.east - floor.floor.extent.west) * 74) / 150);
      const mannequins = Array.from({ length: count }, () => new Mannequin(open[Math.floor(Math.random() * open.length)], floor.floor.elevation));
      return { built: floor, grid, mannequins };
    });
    document.body.classList.add('playing');
    element('game').hidden = false;
    this.goToFloor(firstFloor);
    this.resize();
    // Shows the floor and full bars behind the start message.
    this.movePlayer(0);
    this.showStatus();
    this.showMessage('The store is closed', `The mannequins on all six floors have come alive. Break every one. ${controlsHelp}`, 'Start');
  }

  resize() {
    if (!this.isOpen) return;
    const { clientWidth, clientHeight } = this.renderer.domElement.parentElement!;
    this.renderer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
  }

  update(seconds: number) {
    if (!this.paused) {
      this.movePlayer(seconds);
      this.updateCannon(seconds);
      this.moveMannequins(seconds);
      this.showStatus();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private get current() { return this.floors[this.floor]; }
  private get standing() { return this.current.mannequins.filter((m) => m.standing); }

  private movePlayer(seconds: number) {
    const { forward, right, turn, running } = this.input.movement();
    this.input.yaw += turn * seconds * 2.2;
    const yaw = this.input.yaw;
    const step = ((running ? 7.5 : 4.6) * seconds) / Math.max(1, Math.hypot(forward, right));
    this.place = this.current.grid.move(this.place, (-Math.sin(yaw) * forward + Math.cos(yaw) * right) * step, (-Math.cos(yaw) * forward - Math.sin(yaw) * right) * step);
    this.camera.position.set(this.place[0], this.current.built.floor.elevation + eyeHeight, this.place[1]);
    this.camera.rotation.set(this.input.pitch, yaw, 0);
  }

  private beginCharge() {
    if (this.paused || this.charging !== null || this.energy < cannon.shotEnergy) return;
    this.energy -= cannon.shotEnergy;
    this.charging = 0;
    this.sounds?.charge();
  }

  private updateCannon(seconds: number) {
    if (this.charging === null) this.energy = Math.min(100, this.energy + cannon.energyPerSecond * seconds);
    else if ((this.charging += seconds) >= cannon.chargeSeconds) this.fire();
    this.gun.setCharge(this.charging === null ? 0 : this.charging / cannon.chargeSeconds);
    this.balls = this.balls.filter((ball) => {
      if (!ball.fly(seconds, (at) => this.isSolid(at) || this.standing.some((m) => Math.hypot(m.place[0] - at.x, m.place[1] - at.z) < 0.3 + cannon.ballRadius))) return true;
      this.explode(ball.mesh.position);
      this.building.remove(ball.mesh);
      return false;
    });
    this.blasts = this.blasts.filter((blast) => {
      if (blast.fade(seconds)) return true;
      this.building.remove(blast.mesh);
      blast.dispose();
      return false;
    });
  }

  private fire() {
    this.charging = null;
    const direction = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
    const ball = new PlasmaBall(this.camera.position.clone().addScaledVector(direction, 0.6).add(new THREE.Vector3(0, -0.15, 0)), direction);
    this.balls.push(ball);
    this.building.add(ball.mesh);
    this.sounds?.fire();
  }

  private isSolid(at: THREE.Vector3): boolean {
    const { floor, obstacles } = this.current.built;
    const { extent: e } = floor;
    if (at.y < floor.elevation + 0.1 || at.y > floor.ceiling - 0.1 || at.x < e.west || at.x > e.east || at.z < e.north || at.z > e.south) return true;
    // Goods stand up to about chest height; plasma passes over them. Columns and the elevator shaft reach the ceiling.
    return obstacles.some((o) => at.x > o.west && at.x < o.east && at.z > o.north && at.z < o.south && (at.y < floor.elevation + 1.2 || this.reachesCeiling(o)));
  }

  private reachesCeiling(o: { west: number; east: number; north: number; south: number }) {
    const [width, depth] = [o.east - o.west, o.south - o.north];
    return Math.abs(width - depth) < 0.01 || width > 7;
  }

  private explode(at: THREE.Vector3) {
    const canReach = (from: THREE.Vector3, to: THREE.Vector3) => {
      const steps = Math.ceil(from.distanceTo(to) / 0.3);
      const over = this.current.built.floor.elevation + 1.5;
      // Skips the first half metre, which may lie inside whatever the ball struck.
      for (let i = 2; i < steps; i++) if (this.isSolid(from.clone().lerp(to, i / steps).setY(over))) return false;
      return true;
    };
    const ahead = this.camera.getWorldDirection(new THREE.Vector3());
    const caught = [...new Set([...caughtInBlast(at, this.standing, canReach), ...caughtInSweep(this.camera.position, ahead, this.standing, canReach)])];
    const blast = new PlasmaBlast(at, caught.map((m) => m.middle));
    this.blasts.push(blast);
    this.building.add(blast.mesh);
    for (const mannequin of caught) mannequin.breakApart(at);
    this.sounds?.blast();
    if (caught.length) this.sounds?.clatter();
    if (caught.length && !this.standing.length) this.health = Math.min(100, this.health + 35);
    if (this.floors.every((f) => f.mannequins.every((m) => !m.standing))) this.finish('Store cleared', 'Every mannequin on all six floors is in pieces.');
  }

  private moveMannequins(seconds: number) {
    const { grid, mannequins } = this.current;
    if ((this.untilNewPaths -= seconds) <= 0) {
      grid.aimAt(this.place);
      this.untilNewPaths = 0.25;
      for (const m of this.standing) if (!m.awake && grid.distance(m.place) < wakeDistance) m.wake();
    }
    if ((this.untilNextWakes -= seconds) <= 0) {
      this.untilNextWakes = 5;
      for (const m of this.standing.filter((m) => !m.awake).slice(0, 2)) m.wake();
    }
    this.untilHurtAgain -= seconds;
    this.current.mannequins = mannequins.filter((m) => {
      if (m.standing) this.chase(m, seconds);
      else if (!m.scatter(seconds)) {
        this.building.remove(m.figure);
        return false;
      }
      return true;
    });
  }

  private chase(m: Mannequin, seconds: number) {
    if (!m.awake) return;
    m.untilNextBlow -= seconds;
    const away = Math.hypot(m.place[0] - this.place[0], m.place[1] - this.place[1]);
    if (away < reach) {
      if (m.untilNextBlow <= 0 && this.untilHurtAgain <= 0) {
        this.untilHurtAgain = 0.6;
        m.untilNextBlow = 0.9;
        this.health -= 5;
        this.sounds?.hurt();
        element('game-hurt').animate([{ opacity: 0.3 }, { opacity: 0 }], 350);
        if (this.health <= 0) this.finish('The mannequins got you', `${this.remaining()} are still standing.`);
      }
      return;
    }
    const toward = away < 2 ? this.place : this.current.grid.next(m.place) ?? this.place;
    const length = Math.hypot(toward[0] - m.place[0], toward[1] - m.place[1]) || 1;
    let [east, south] = [(toward[0] - m.place[0]) / length, (toward[1] - m.place[1]) / length];
    for (const other of this.standing) {
      const apart = Math.hypot(m.place[0] - other.place[0], m.place[1] - other.place[1]);
      if (other === m || apart > 0.7 || apart === 0) continue;
      east += ((m.place[0] - other.place[0]) / apart) * 0.6;
      south += ((m.place[1] - other.place[1]) / apart) * 0.6;
    }
    m.walk(seconds, toward);
    m.moveTo(this.current.grid.move(m.place, east * m.speed * seconds, south * m.speed * seconds));
  }

  private get atElevator() {
    const [east, south] = this.place;
    return east > elevatorLanding.west && south > elevatorLanding.north && south < elevatorLanding.south;
  }

  private takeElevator(index: number) {
    if (this.paused || !this.atElevator || index === this.floor || !this.floors[index]) return;
    this.sounds?.elevator();
    this.goToFloor(index);
  }

  private goToFloor(index: number) {
    for (const thing of [...this.balls, ...this.blasts]) this.building.remove(thing.mesh);
    this.balls = [];
    this.blasts = [];
    this.floors.forEach(({ built, mannequins }, i) => {
      // The mezzanine looks down on the main floor, so those two are seen together, under the main floor's ceiling.
      const seen = i === index || (i === 1 && index === 2) || (i === 2 && index === 1);
      built.group.visible = built.hangingSigns.visible = seen;
      built.ceiling.visible = i === (index === 2 ? 1 : index);
      built.nameLabels.visible = false;
      for (const m of mannequins) if (i === index) this.building.add(m.figure); else this.building.remove(m.figure);
    });
    this.floor = index;
    this.place = landing;
    this.input.yaw = Math.PI / 2;
    this.input.pitch = 0;
    this.untilNewPaths = 0;
  }

  private remaining() { return this.floors.reduce((sum, f) => sum + f.mannequins.filter((m) => m.standing).length, 0); }

  private showStatus() {
    element('game-floor').textContent = this.current.built.floor.name;
    element('game-left').textContent = `${this.standing.length} on this floor, ${this.remaining()} in the store`;
    element<HTMLMeterElement>('game-health').value = this.health;
    element<HTMLMeterElement>('game-energy').value = this.energy;
    element('game-elevator').hidden = !this.atElevator;
  }

  private pause() {
    if (!this.isOpen || this.paused) return;
    this.showMessage('Paused', controlsHelp, 'Resume');
  }

  private resume() {
    this.paused = false;
    element('game-message').hidden = true;
    this.input.capture();
  }

  private finish(title: string, text: string) {
    this.over = true;
    this.showMessage(title, text, 'Play again');
  }

  private showMessage(title: string, text: string, button: string) {
    this.paused = true;
    this.input.release();
    element('game-title').textContent = title;
    element('game-text').textContent = text;
    element('game-resume').textContent = button;
    element('game-message').hidden = false;
  }

  private clearThings() {
    for (const { mannequins } of this.floors) for (const m of mannequins) this.building.remove(m.figure);
    for (const thing of [...this.balls, ...this.blasts]) this.building.remove(thing.mesh);
    this.balls = [];
    this.blasts = [];
  }

  private close() {
    this.clearThings();
    this.floors = [];
    this.isOpen = false;
    this.sounds?.close();
    this.sounds = null;
    this.building.remove(this.camera, this.lights);
    this.input.release();
    document.body.classList.remove('playing');
    element('game').hidden = true;
    this.onClose();
  }
}
