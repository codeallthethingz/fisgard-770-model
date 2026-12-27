import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import { Boss, mannequinsInBoss } from './boss';
import { BossEnding } from './boss-ending';
import { Elevator, isFacing } from './elevator';
import { floorChallenges } from './floor-challenges';
import { GameSounds } from './game-sounds';
import { instructionFor, knowsTheControls, type Phase, type Progress } from './instructions';
import { Mannequin } from './mannequin';
import { buildCannon, cannon } from './plasma-cannon';
import { PlasmaFire, reachesCeiling } from './plasma-fire';
import { PlayerInput } from './player-input';
import type { BuiltFloor } from './store-floors';
import { WalkingGrid } from './walking-grid';

const eyeHeight = 1.65;
const bodyRadius = 0.35;
const wakeDistance = 13;
const reach = 0.95;
const landing: Point = [44.4, 37];
/** Aisle crossings where the boss can put itself together. */
const bossPlaces: Point[] = [[22, 25], [22, 49], [43, 25], [43, 49]];

const controlsHelp = 'W A S D or arrow keys to move, Shift to run, mouse to look, click or space bar to charge and fire. The space bar also presses the button you look at.';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const levelDistance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** After closing time the shop's mannequins come alive. Fight up from the main floor, kill the boss, and slide down to dinner. */
export class MannequinGame {
  isOpen = false;
  private camera = new THREE.PerspectiveCamera(72, 1, 0.05, 300);
  private gun = buildCannon();
  private lights = new THREE.Group();
  private input: PlayerInput;
  private sounds: GameSounds | null = null;
  private fire: PlasmaFire;
  private elevator = new Elevator();
  private floors: BuiltFloor[] = [];
  private outside: { streets: THREE.Object3D; roof: THREE.Object3D } | null = null;
  /** The mannequins of each floor reached so far, standing or fallen. */
  private mannequins: Mannequin[][] = [];
  private grid!: WalkingGrid;
  private bossGrid!: WalkingGrid;
  private challenge = 0;
  private phase: Phase = 'fighting';
  private boss: Boss | null = null;
  private ending: BossEnding | null = null;
  private place: Point = landing;
  private health = 100;
  private energy = 100;
  private charging: number | null = null;
  private paused = false;
  private afterMessage: () => void = () => undefined;
  private practice = { metresWalked: 0, radiansTurned: 0, shotsFired: 0 };
  private rideSeconds = 0;
  private untilNewPaths = 0;
  private untilNextWakes = 0;
  private untilHurtAgain = 0;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private building: THREE.Group, private onClose: () => void) {
    this.camera.add(this.gun.model);
    this.camera.rotation.order = 'YXZ';
    this.lights.add(new THREE.HemisphereLight(0xfff1d6, 0x8a7a66, 0.6));
    this.fire = new PlasmaFire(building);
    this.input = new PlayerInput(renderer.domElement, { shoot: () => this.beginCharge(), pressSpace: () => this.pressSpace(), pause: () => this.pause() });
    element('game-resume').addEventListener('click', () => {
      this.afterMessage();
      this.resume();
    });
    element('game-leave').addEventListener('click', () => this.close());
  }

  start(floors: BuiltFloor[], outside: { streets: THREE.Object3D; roof: THREE.Object3D }) {
    this.clearThings();
    this.floors = floors;
    this.outside = outside;
    this.sounds ??= new GameSounds();
    this.isOpen = true;
    this.practice = { metresWalked: 0, radiansTurned: 0, shotsFired: 0 };
    this.building.add(this.camera, this.lights, this.elevator.group);
    document.body.classList.add('playing');
    element('game').hidden = false;
    this.startFloor(0, landing);
    this.input.yaw = Math.PI / 2;
    this.input.pitch = 0;
    this.camera.rotation.y = this.input.yaw;
    this.resize();
    // Shows the floor and full bars behind the start message.
    this.movePlayer(0);
    this.showStatus();
    this.showMessage('The store is closed', `The mannequins have come alive, on five floors. The main floor teaches you how to fight them. ${controlsHelp}`, 'Start');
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
      if (this.phase === 'zipLine') this.slide(seconds);
      else if (this.phase === 'dinner') this.dine(seconds);
      else {
        this.movePlayer(seconds);
        this.updateCannon(seconds);
        this.moveMannequins(seconds);
        this.updateElevator(seconds);
        this.updateBoss(seconds);
      }
      if (this.phase === 'wallOpen' || this.phase === 'zipLine' || this.phase === 'dinner') this.ending?.update(seconds);
      if (!this.paused) this.showStatus();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private get built() { return this.floors[floorChallenges[this.challenge].floor]; }
  private get here() { return this.mannequins[this.challenge]; }
  private get standing() { return this.here.filter((m) => m.standing); }
  private get ahead() { return new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation); }
  private get progress(): Progress {
    const left = this.standing.length;
    return { ...this.practice, phase: this.phase, isFirstFloor: this.challenge === 0, killed: this.here.length - left, left, doorsOpen: this.elevator.isOpen, inCabin: this.elevator.contains(this.place) };
  }

  /** Fills a floor with fresh mannequins and puts the player on it. */
  private startFloor(challenge: number, place: Point) {
    const { floor: index, mannequins, hitsToKill, speed } = floorChallenges[challenge];
    for (const m of this.mannequins[challenge] ?? []) this.building.remove(m.figure);
    this.challenge = challenge;
    this.phase = 'fighting';
    this.place = place;
    this.health = this.energy = 100;
    this.charging = null;
    this.untilNewPaths = 0;
    this.untilNextWakes = 5;
    this.fire.clear();
    const { floor, obstacles } = this.built;
    this.grid = new WalkingGrid(floor.extent, obstacles, bodyRadius);
    // The boss is too big for the aisles and wades through the goods.
    this.bossGrid = new WalkingGrid(floor.extent, obstacles.filter(reachesCeiling), 0.8);
    const open = this.grid.openPlaces().filter((at) => levelDistance(at, landing) > 9);
    this.mannequins[challenge] = Array.from({ length: mannequins }, () => new Mannequin(open[Math.floor(Math.random() * open.length)], floor.elevation, hitsToKill, speed));
    this.elevator.goTo(this.built);
    this.showFloor(index);
  }

  private showFloor(index: number) {
    this.floors.forEach(({ group, hangingSigns, ceiling, nameLabels }, i) => {
      // The mezzanine looks down on the main floor, so those two are seen together, under the main floor's ceiling.
      const seen = i === index || (i === 1 && index === 2) || (i === 2 && index === 1);
      group.visible = hangingSigns.visible = seen;
      ceiling.visible = i === (index === 2 ? 1 : index);
      nameLabels.visible = false;
    });
    this.mannequins.forEach((those, challenge) => {
      const seen = challenge === this.challenge || (challenge === 0 && index === 2);
      for (const m of those) if (seen) this.building.add(m.figure); else this.building.remove(m.figure);
    });
  }

  private movePlayer(seconds: number) {
    const { forward, right, turn, running } = this.input.movement();
    this.input.yaw += turn * seconds * 2.2;
    this.practice.radiansTurned += Math.abs(this.input.yaw - this.camera.rotation.y);
    const yaw = this.input.yaw;
    const step = ((running ? 7.5 : 4.6) * seconds) / Math.max(1, Math.hypot(forward, right));
    const before = this.place;
    this.place = this.elevator.gridFor(before, this.grid).move(before, (-Math.sin(yaw) * forward + Math.cos(yaw) * right) * step, (-Math.cos(yaw) * forward - Math.sin(yaw) * right) * step);
    this.practice.metresWalked += levelDistance(before, this.place);
    const shake = this.phase === 'riding' ? 0.008 * Math.sin(this.rideSeconds * 47) : 0;
    this.camera.position.set(this.place[0], this.built.floor.elevation + eyeHeight + shake, this.place[1]);
    this.camera.rotation.set(this.input.pitch, yaw, 0);
  }

  /** The space bar presses what the player looks at; otherwise it fires. */
  private pressSpace() {
    if (this.paused) return;
    if (this.phase === 'wallOpen' && isFacing(this.camera.position, this.ahead, this.ending!.zipLine.handlePlace)) {
      this.phase = 'zipLine';
      this.gun.model.visible = false;
      this.sounds?.wind();
      return;
    }
    const button = this.elevator.buttonFaced(this.camera.position, this.ahead);
    if (!button) return this.beginCharge();
    if (this.phase !== 'cleared') return this.sounds?.refuse();
    if (button === 'call') {
      this.elevator.setDoors(true);
      this.sounds?.elevator();
    } else if (this.elevator.isOpen) {
      this.phase = 'riding';
      this.rideSeconds = 0;
      this.elevator.setDoors(false);
      this.sounds?.elevator();
    }
  }

  private updateElevator(seconds: number) {
    this.elevator.light(this.phase === 'cleared');
    this.elevator.update(seconds);
    if (this.phase === 'riding') {
      const before = this.rideSeconds;
      this.rideSeconds += seconds;
      if (before < 1.2 && this.rideSeconds >= 1.2) this.sounds?.ride();
      if (this.rideSeconds >= 3.6) {
        this.startFloor(this.challenge + 1, this.place);
        this.elevator.setDoors(true);
        this.sounds?.elevator();
      }
    } else if (this.phase === 'fighting' && levelDistance(this.place, [46.5, 37]) > 2.5 && this.elevator.isOpen) this.elevator.setDoors(false);
  }

  private beginCharge() {
    if (this.paused || this.charging !== null || this.energy < cannon.shotEnergy || !this.gun.model.visible || this.elevator.contains(this.place)) return;
    this.energy -= cannon.shotEnergy;
    this.charging = 0;
    this.sounds?.charge();
  }

  private updateCannon(seconds: number) {
    if (this.charging === null) this.energy = Math.min(100, this.energy + cannon.energyPerSecond * seconds);
    else if ((this.charging += seconds) >= cannon.chargeSeconds) {
      this.charging = null;
      this.practice.shotsFired++;
      this.fire.shoot(this.camera.position, this.ahead);
      this.sounds?.fire();
    }
    this.gun.setCharge(this.charging === null ? 0 : this.charging / cannon.chargeSeconds);
    const targets = [...this.standing, ...(this.boss && this.phase === 'bossFight' ? [this.boss] : [])];
    this.fire.update(seconds, this.built, targets, this.camera.position, this.ahead, (caught, from) => this.strike(caught, from));
  }

  private strike(caught: (Mannequin | Boss)[], from: THREE.Vector3) {
    this.sounds?.blast();
    caught.forEach((target, i) => {
      if (target instanceof Boss) target.hit();
      else this.hitMannequin(target, from);
      // A few voices at a time, one just after the other, so that each can be made out.
      if (i < 5) this.sounds?.[target.standing ? 'ugh' : 'argh'](target.voice, i * 0.13);
    });
    if (this.boss && !this.boss.standing && this.phase === 'bossFight') this.phase = 'bossFalling';
    if (this.phase === 'fighting' && !this.standing.length) this.clearFloor();
  }

  private hitMannequin(m: Mannequin, from: THREE.Vector3) {
    const away = m.middle.sub(from).setY(0);
    if (away.length() < 0.01) away.copy(this.ahead).setY(0);
    away.normalize();
    m.moveTo(this.grid.move(m.place, away.x * 0.6, away.z * 0.6));
    // Topples away from the blast, or as near to that as there is floor to lie on.
    const turns = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI];
    const directions = turns.map((turn) => away.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn));
    m.hit(directions.find((d) => [0.6, 1.2, 1.7].every((far) => this.grid.canStand(m.place[0] + d.x * far, m.place[1] + d.z * far))) ?? away);
  }

  private clearFloor() {
    if (this.challenge < floorChallenges.length - 1) {
      this.phase = 'cleared';
      return;
    }
    this.phase = 'bossAssembling';
    this.health = 100;
    // The nearest fallen mannequins become the boss; the others stay where they lie.
    const place = this.bossPlace();
    const nearest = [...this.here].sort((a, b) => levelDistance(a.place, place) - levelDistance(b.place, place)).slice(0, mannequinsInBoss);
    for (const m of nearest) m.recoil(1);
    this.boss = new Boss(this.building, nearest.map((m) => m.figure), place, this.built.floor.elevation);
    this.sounds?.crash();
  }

  private bossPlace() {
    return bossPlaces.reduce((best, at) => (levelDistance(at, this.place) > levelDistance(best, this.place) ? at : best));
  }

  private updateBoss(seconds: number) {
    const { boss } = this;
    if (!boss) return;
    if (this.phase === 'bossAssembling' && boss.assemble(seconds)) {
      this.phase = 'bossFight';
      this.sounds?.argh(boss.voice);
    } else if (this.phase === 'bossFight') {
      boss.untilNextBlow -= seconds;
      if (levelDistance(boss.place, this.place) < 2.1) {
        if (boss.untilNextBlow <= 0) {
          boss.untilNextBlow = 1.4;
          this.hurt(15);
        }
      } else {
        const next = this.bossGrid.stepToward(boss.place, this.place, boss.speed * seconds);
        if (boss.walk(seconds, next === boss.place ? this.place : next)) this.sounds?.stomp();
        boss.moveTo(next);
      }
    } else if (this.phase === 'bossFalling') {
      this.ending ??= new BossEnding(this.scene, this.building, { ...this.outside!, floors: this.floors.filter((_, i) => i > 0 && i !== 2).map((f) => f.group), fourthFloor: this.built.group }, boss);
      if (this.ending.charge(seconds)) {
        this.phase = 'wallOpen';
        this.sounds?.crash();
      }
    }
  }

  private slide(seconds: number) {
    const { zipLine } = this.ending!;
    this.camera.position.copy(zipLine.slide(seconds));
    this.camera.rotation.set(this.input.pitch, this.input.yaw, 0);
    if (zipLine.hasArrived) this.phase = 'dinner';
  }

  private dine(seconds: number) {
    if (this.ending!.sitDown(seconds, this.camera) < 7) return;
    this.showMessage('Dinner is served', 'The store is quiet, the boss is on the pavement, and your table is ready.', 'Play again', () => this.start(this.floors, this.outside!));
    element('game-message').classList.add('beside-dinner');
  }

  private moveMannequins(seconds: number) {
    this.untilHurtAgain -= seconds;
    if ((this.untilNewPaths -= seconds) <= 0) {
      this.untilNewPaths = 0.25;
      this.grid.aimAt(this.place);
      if (this.boss) this.bossGrid.aimAt(this.place);
      this.wakeMannequins();
    }
    if ((this.untilNextWakes -= seconds) <= 0) {
      this.untilNextWakes = 5;
      if (this.challenge > 0) for (const m of this.standing.filter((m) => !m.awake).slice(0, 2)) m.wake();
    }
    for (const m of this.here) {
      m.recoil(seconds);
      if (m.standing && m.awake && !m.staggering) this.chase(m, seconds);
    }
  }

  private wakeMannequins() {
    const asleep = this.standing.filter((m) => !m.awake);
    if (this.challenge > 0) {
      for (const m of asleep) if (this.grid.distance(m.place) < wakeDistance) m.wake();
      return;
    }
    // While learning, they come one at a time until the first is dead, then two at a time.
    if (!knowsTheControls(this.progress)) return;
    const atOnce = this.progress.killed ? 2 : 1;
    asleep.sort((a, b) => this.grid.distance(a.place) - this.grid.distance(b.place)).slice(0, Math.max(0, atOnce - (this.standing.length - asleep.length))).forEach((m) => m.wake());
  }

  private chase(m: Mannequin, seconds: number) {
    m.untilNextBlow -= seconds;
    if (levelDistance(m.place, this.place) < reach) {
      if (m.untilNextBlow <= 0 && this.untilHurtAgain <= 0) {
        this.untilHurtAgain = 0.6;
        m.untilNextBlow = 0.9;
        this.hurt(5);
      }
      return;
    }
    const before = m.place;
    const after = this.grid.stepToward(before, this.place, m.speed * seconds);
    let [east, south] = [0, 0];
    for (const other of this.standing) {
      const apart = levelDistance(before, other.place);
      if (other === m || apart > 0.7 || apart === 0) continue;
      east += (before[0] - other.place[0]) / apart;
      south += (before[1] - other.place[1]) / apart;
    }
    const push = 0.6 * m.speed * seconds;
    m.walk(seconds, after === before ? this.place : after);
    m.moveTo(this.grid.move(after, east * push, south * push));
  }

  private hurt(damage: number) {
    this.health -= damage;
    this.sounds?.hurt();
    element('game-hurt').animate([{ opacity: 0.3 }, { opacity: 0 }], 350);
    if (this.health > 0 || this.paused) return;
    if (this.boss) this.showMessage('The boss got you', 'It is back to full strength, and so are you.', 'Fight the boss again', () => this.restartBoss());
    else this.showMessage('The mannequins got you', `${this.standing.length} are still standing on this floor.`, 'Try this floor again', () => this.startFloor(this.challenge, landing));
  }

  private restartBoss() {
    this.health = this.energy = 100;
    this.charging = null;
    this.fire.clear();
    this.place = landing;
    this.boss!.restart(this.bossPlace());
  }

  private showStatus() {
    const { progress } = this;
    element('game-status').hidden = !this.gun.model.visible;
    element('game-floor').textContent = this.built.floor.name;
    element('game-left').textContent = this.boss ? '' : `${progress.left} left on this floor`;
    element<HTMLMeterElement>('game-health').value = this.health;
    element<HTMLMeterElement>('game-energy').value = this.energy;
    const instruction = instructionFor(progress);
    // Written only when it changes, so that screen readers do not repeat it.
    if (element('game-instruction').textContent !== instruction) element('game-instruction').textContent = instruction;
    element('game-instruction').hidden = !instruction;
    this.showDirection();
    element('game-crosshair').hidden = !this.gun.model.visible;
  }

  /** Where the arrow on the screen points: the last mannequins, the elevator button or the zip line. */
  private get goal(): Point | null {
    if (this.phase === 'cleared') return this.elevator.isOpen && !this.elevator.contains(this.place) ? [47.7, 37] : this.elevator.nextButton(this.place);
    if (this.phase === 'wallOpen') {
      const { x, z } = this.ending!.zipLine.handlePlace;
      return [x, z];
    }
    const { standing } = this;
    if (this.phase !== 'fighting' || !standing.length || standing.length > 3) return null;
    return standing.reduce((a, b) => (levelDistance(a.place, this.place) < levelDistance(b.place, this.place) ? a : b)).place;
  }

  private showDirection() {
    const { goal, place } = this;
    element('game-direction').hidden = !goal;
    if (goal) element('game-direction').style.rotate = `${this.input.yaw - Math.atan2(place[0] - goal[0], place[1] - goal[1])}rad`;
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

  private showMessage(title: string, text: string, button: string, afterwards: () => void = () => undefined) {
    this.paused = true;
    this.afterMessage = afterwards;
    this.input.release();
    element('game-title').textContent = title;
    element('game-text').textContent = text;
    element('game-resume').textContent = button;
    element('game-message').classList.remove('beside-dinner');
    element('game-message').hidden = false;
  }

  private clearThings() {
    for (const m of this.mannequins.flat()) this.building.remove(m.figure);
    this.mannequins = [];
    this.boss?.group.removeFromParent();
    this.boss = null;
    this.ending?.remove();
    this.ending = null;
    if (this.outside) this.outside.streets.visible = this.outside.roof.visible = false;
    this.gun.model.visible = true;
    this.fire.clear();
    this.elevator.restoreDoors();
  }

  private close() {
    this.clearThings();
    this.floors = [];
    this.isOpen = false;
    this.sounds?.close();
    this.sounds = null;
    this.building.remove(this.camera, this.lights, this.elevator.group);
    this.input.release();
    document.body.classList.remove('playing');
    element('game').hidden = true;
    this.onClose();
  }
}
