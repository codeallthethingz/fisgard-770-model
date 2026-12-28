import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import { usesTouch } from '../screen-kind';
import { Boss, mannequinsInBoss } from './boss';
import { BossEnding } from './boss-ending';
import { Elevator, isFacing } from './elevator';
import { SlowMotion } from './slow-motion';
import { bossHealth, floorChallenges, kindsOnFloor, macheteMannequins } from './floor-challenges';
import { GameSounds } from './game-sounds';
import { loadHarbourPictures } from './harbour-view';
import { strikeFallen } from './fallen-parts';
import { announcementRecording, floorAnnouncement } from './floor-announcement';
import { controlsHelp, GameScreen, type Message } from './game-screen';
import { knowsTheControls, type Phase, type Practice, type Progress } from './instructions';
import { Mannequin } from './mannequin';
import { alongLine, hasClearLine, reachesCeiling, type Obstacle } from './line-of-fire';
import { mannequinKinds, type KindName } from './mannequin-kinds';
import { MannequinPursuit } from './mannequin-pursuit';
import { mistWindows } from './misted-windows';
import { PlayerWeapons } from './player-weapons';
import { cannon } from './plasma-cannon';
import { rocket } from './rocket';
import { dustColours, stopsBullets } from './goods/goods-nature';
import type { FloorDisplays } from './goods/floor-displays';
import type { StoreDisplays } from './goods/store-displays';
import { DustMotes } from './light/dust-motes';
import { GameLight, type StageLights } from './light/game-light';
import { GamePicture } from './light/game-picture';
import { Particles } from './light/particles';
import { shadeAll, surroundings } from './light/surface-shading';
import { ShotMarks } from './shot-marks';
import { guestSeat } from './harbour-dinner';
import { WeaponFire, type Hit } from './weapon-fire';
import { WeaponPickups } from './weapon-pickups';
import { weapons, type Weapon, type WeaponName } from './weapons';
import { holeCentre, opening } from './wall-hole';
import { bodyRadius, PlayerBody } from './player-body';
import { PlayerInput } from './player-input';
import { forgetGame, readSavedGame, rememberOpen, saveGame, type SavedGame } from './saved-game';
import type { StoreYear } from './departments';
import type { BuiltFloor } from './store-floors';
import { WalkingGrid } from './walking-grid';

const eyeHeight = 1.65;
const wakeDistance = 13;
const landing: Point = [44.4, 37];
/** Aisle crossings where the boss can put itself together. */
const bossPlaces: Point[] = [[22, 25], [22, 49], [43, 25], [43, 49]];

const noPractice: Practice = { metresWalked: 0, radiansTurned: 0, jumps: 0, shotsFired: 0, weaponChanges: 0 };
/** Degrees up and down that the player sees, and the fewest from left to right, which count on an upright phone. */
const [tallView, narrowestView] = [72, 58];
/** Radians from a target within which firing by touch turns the view onto it. */
const aimHelpWithin = 0.16;
/** Metres across the holes that the guns leave. The others leave none. */
const holeWidths: Partial<Record<WeaponName, number>> = { pistol: 0.09, machineGun: 0.075, railGun: 0.2 };
/** Seconds after sitting down begins when the waiter has bowed. */
const servedAfter = 4.5;
const levelDistance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The parts of the game that a link can open, and what the first message calls them. */
export const startingPoints = { 'final-level': 'The final level', boss: 'The boss and the machetes', harbour: 'The harbour' };
export type StartingPoint = keyof typeof startingPoints;

/** After closing time the shop's mannequins come alive. Fight up from the main floor, kill the boss, and slide down to dinner. */
export class MannequinGame {
  isOpen = false;
  private camera = new THREE.PerspectiveCamera(tallView, 1, 0.05, 1200);
  private weapons = new PlayerWeapons();
  private input: PlayerInput;
  private screen: GameScreen;
  private sounds: GameSounds | null = null;
  private fire: WeaponFire;
  private pickups: WeaponPickups;
  private marks: ShotMarks;
  private particles = new Particles();
  private motes = new DustMotes();
  private light: GameLight;
  private picture: GamePicture;
  /** The share of full speed that the player moves at, which blurs the picture. */
  private running = 0;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private building: THREE.Group;
  private displays!: StoreDisplays;
  /** Until the player presses Start, which announces the main floor. */
  private isNewGame = false;
  private pursuit!: MannequinPursuit;
  private elevator = new Elevator();
  private floors: BuiltFloor[] = [];
  private outside: { streets: THREE.Object3D; roof: THREE.Object3D } | null = null;
  /** The mannequins of each floor reached so far, standing or fallen. */
  private mannequins: Mannequin[][] = [];
  private grid!: WalkingGrid;
  /** For the way round behind the player. */
  private gridBehind!: WalkingGrid;
  private bossGrid!: WalkingGrid;
  private challenge = 0;
  private phase: Phase = 'fighting';
  private boss: Boss | null = null;
  private ending: BossEnding | null = null;
  /** How dinner goes: the waiter still serves, the guest may look around, and the last message is there too. */
  private dinner: 'serving' | 'served' | 'over' = 'serving';
  private body = new PlayerBody();
  private year: StoreYear = 1921;
  private health = 100;
  private paused = false;
  private practice = { ...noPractice };
  private untilSaved = 1;
  private rideSeconds = 0;
  private untilNewPaths = 0;
  private untilNextWakes = 0;
  private untilHurtAgain = 0;
  private untilNextUgh = 0;
  /** Those that still run out of the elevators. */
  private arriving = new Set<Mannequin>();
  private slowMotion = new SlowMotion();

  constructor(stage: StageLights, private onClose: () => void) {
    const { renderer, scene, building } = stage;
    [this.renderer, this.scene, this.building] = [renderer, scene, building];
    this.light = new GameLight(stage);
    this.picture = new GamePicture(renderer, this.light, surroundings);
    this.camera.add(this.weapons.group);
    this.camera.rotation.order = 'YXZ';
    this.fire = new WeaponFire(building);
    this.pickups = new WeaponPickups(building);
    this.marks = new ShotMarks(building);
    this.input = new PlayerInput(renderer.domElement, {
      shoot: () => this.pullTrigger(),
      pressSpace: () => this.pressSpace(),
      chooseWeapon: (number) => this.countChange(this.weapons.choose(number)),
      stepWeapon: (by) => this.countChange(this.weapons.step(by)),
      pause: () => this.pause(),
    });
    this.screen = new GameScreen({ resume: () => this.resume(), startOver: () => this.newGame(), leave: () => this.close() });
  }

  /** Opens the game: at `startAt` if given, else where it was saved, or else at the beginning. */
  start(floors: BuiltFloor[], displays: StoreDisplays, outside: { streets: THREE.Object3D; roof: THREE.Object3D }, year: StoreYear, startAt: StartingPoint | null = null) {
    this.floors = floors;
    this.displays = displays;
    this.outside = outside;
    this.year = year;
    this.sounds ??= new GameSounds();
    this.isOpen = true;
    this.building.add(this.camera, this.elevator.group, this.particles.group, this.motes.points);
    this.light.enter();
    mistWindows(floors, true);
    shadeAll(floors.flatMap(({ group, ceiling }) => [group, ceiling]));
    this.screen.open(true);
    rememberOpen(true);
    const saved = readSavedGame();
    if (startAt) this.skipTo(startAt);
    else if (saved?.year === year) this.restore(saved);
    else this.newGame();
    this.resize();
    // Shows the floor and full bars behind the message.
    this.movePlayer(0);
    this.showStatus();
    if (startAt) this.showMessage({ title: startingPoints[startAt], text: `You have all six weapons. ${controlsHelp}`, button: 'Start' });
    else if (saved?.year === year) this.showMessage({ title: 'Welcome back', text: `You are where you left off. ${controlsHelp}`, button: 'Continue', canStartOver: true });
    else this.showMessage({ title: 'The store is closed', text: `The mannequins have come alive, on five floors. The main floor teaches you how to fight them. If they get you, you start over. ${controlsHelp}`, button: 'Start' });
  }

  private newGame() {
    forgetGame();
    this.clearThings();
    this.practice = { ...noPractice };
    this.weapons.reset([], null, 100);
    this.startFloor(0, landing);
    this.isNewGame = true;
    this.input.yaw = this.camera.rotation.y = Math.PI / 2;
    this.input.pitch = 0;
  }

  /** Goes straight to a late part of the game with every weapon, to try it out. */
  private skipTo(startAt: StartingPoint) {
    forgetGame();
    this.isNewGame = false;
    this.clearThings();
    this.practice = { ...noPractice };
    this.weapons.reset(weapons.map(({ name }) => name), 'rocketLauncher', 100);
    for (let challenge = 0; challenge < floorChallenges.length; challenge++) this.startFloor(challenge, landing);
    this.input.yaw = this.camera.rotation.y = Math.PI / 2;
    this.input.pitch = 0;
    if (startAt === 'final-level') return;
    for (const m of this.here) m.burst(new THREE.Vector3(), this.grid);
    if (startAt === 'boss') return this.checkFloorCleared();
    this.body.goTo(this.built, [5, holeCentre.south]);
    this.openWall(this.buildBoss(this.bossPlace(), bossHealth));
  }

  resize() {
    if (!this.isOpen) return;
    const { clientWidth, clientHeight } = this.renderer.domElement.parentElement!;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, usesTouch ? 1.5 : 2));
    this.renderer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
    const { degToRad, radToDeg } = THREE.MathUtils;
    this.camera.fov = Math.max(tallView, radToDeg(2 * Math.atan(Math.tan(degToRad(narrowestView / 2)) / this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    this.picture.resize();
  }

  update(playerSeconds: number) {
    const seconds = this.paused ? playerSeconds : this.slowMotion.secondsInStore(playerSeconds);
    if (!this.paused) {
      // The flash fades in the player's own time, or it would hide a blast in slow motion.
      this.light.update(playerSeconds);
      if (this.phase === 'zipLine') this.slide(seconds);
      else if (this.phase === 'dinner') this.dine(seconds);
      else {
        this.movePlayer(seconds);
        this.updateWeapons(seconds);
        this.moveMannequins(seconds);
        this.updateElevator(seconds);
        this.updateBoss(seconds);
      }
      if (this.phase === 'wallOpen' || this.phase === 'zipLine' || this.phase === 'dinner') this.ending?.update(seconds);
      this.floorDisplays.update(seconds);
      this.displays.lookFrom(this.camera.position);
      this.particles.update(seconds, this.built.floor.elevation, this.renderer.domElement.height);
      if (!this.paused) this.showStatus();
      if (!this.paused && this.dinner !== 'over' && (this.untilSaved -= seconds) <= 0) this.save();
    }
    this.lightScene(seconds);
    this.picture.draw(this.scene, this.camera, playerSeconds, this.running);
  }

  private lightScene(seconds: number) {
    const { light, place, challenge, phase } = this;
    if (phase === 'zipLine' || phase === 'dinner') light.lightOutdoors(this.camera.position);
    // The main floor's ceiling is also that of the mezzanine.
    else light.lightFloor(this.built.floor, this.floors[floorChallenges[challenge].floor === 2 ? 1 : floorChallenges[challenge].floor].floor.ceiling, place, this.ahead);
    this.motes.points.visible = !light.isOutdoors;
    this.motes.update(seconds, this.renderer.domElement.height, light.sun);
  }

  private get built() { return this.floors[floorChallenges[this.challenge].floor]; }
  private get floorDisplays(): FloorDisplays { return this.displays.of(floorChallenges[this.challenge].floor); }
  private get place() { return this.body.place; }
  private get here() { return this.mannequins[this.challenge]; }
  private get standing() { return this.here.filter((m) => m.standing); }
  private get ahead() { return new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation); }
  private get progress(): Progress {
    const left = this.standing.length;
    return { ...this.practice, phase: this.phase, collected: this.weapons.collected, weaponToFind: this.pickups.next?.weapon ?? null, isFirstFloor: this.challenge === 0, killed: this.here.length - left, left, doorsOpen: this.elevator.isOpen, inCabin: this.elevator.contains(this.place), bossLimb: this.boss?.nextLimb };
  }

  /** Fills a floor with fresh mannequins, or saved ones, and puts the player on it. */
  private startFloor(challenge: number, place: Point, saved?: SavedGame) {
    const { floor: index, speed } = floorChallenges[challenge];
    for (const m of this.mannequins[challenge] ?? []) this.building.remove(m.figure);
    this.challenge = challenge;
    this.phase = 'fighting';
    this.body.goTo(this.built, place);
    this.health = this.weapons.energy = 100;
    this.untilNewPaths = 0;
    this.untilNextWakes = 5;
    this.fire.clear();
    this.marks.clear();
    const { floor, obstacles } = this.built;
    this.elevator.goTo(this.built);
    this.grid = this.elevator.mannequinGrid;
    // The boss is too big for the aisles and wades through the goods.
    this.bossGrid = new WalkingGrid(floor.extent, obstacles.filter(reachesCeiling), 0.8);
    this.gridBehind = new WalkingGrid(floor.extent, obstacles, bodyRadius);
    this.pursuit = new MannequinPursuit(this.grid, this.gridBehind);
    this.setOutDisplays(saved);
    this.pickups.layOut(challenge, saved?.collected ?? this.weapons.collected, this.grid, floor.elevation);
    const open = this.grid.openPlaces().filter((at) => levelDistance(at, landing) > 9);
    const kinds: KindName[] = kindsOnFloor(floorChallenges[challenge]);
    // Those saved after them came out of the elevators.
    while (kinds.length < (saved?.mannequins[challenge].length ?? 0)) kinds.push('machete');
    this.mannequins[challenge] = kinds.map((kind, i) => {
      const before = saved?.mannequins[challenge][i];
      const m = new Mannequin(mannequinKinds[kind], before?.place ?? open[Math.floor(Math.random() * open.length)], floor.elevation, speed, floor.ceiling - floor.elevation);
      if (before) m.restore(before, this.grid);
      return m;
    });
    // They are large, so they load while the last fight goes on.
    if (challenge === floorChallenges.length - 1) void loadHarbourPictures().then((pictures) => pictures.forEach((picture) => this.renderer.initTexture(picture)));
    this.showFloor(index);
  }

  /** The goods as they were in the saved game, or as they are when the shop closes. */
  private setOutDisplays(saved?: SavedGame) {
    const displays = this.floorDisplays;
    displays.events = {
      broken: ({ nature, box, colour, force }) => {
        this.particles.dust(box, nature === 'cloth' ? colour : dustColours[nature], force);
        this.marks.removeWithin(box.clone().expandByScalar(0.02));
        this.sounds?.break(nature);
      },
      cleared: (ground) => {
        this.elevator.openGround(ground);
        this.gridBehind.open(ground);
      },
    };
    const before = saved?.displays?.[this.challenge];
    if (before) displays.restore(before);
  }

  private showFloor(index: number) {
    this.displays.show(index === 1 || index === 2 ? [1, 2] : [index]);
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
    const walked = this.body.move(seconds, this.input, this.elevator.gridFor(this.place));
    this.practice.metresWalked += walked;
    // Walking blurs nothing; above that, more with every step faster.
    const share = seconds ? THREE.MathUtils.clamp((walked / seconds - 4.8) / 2.7, 0, 1) : 0;
    this.running += (share - this.running) * Math.min(1, seconds * 7);
    this.practice.radiansTurned += Math.abs(this.input.yaw - this.camera.rotation.y);
    const shake = this.phase === 'riding' ? 0.008 * Math.sin(this.rideSeconds * 47) : 0;
    this.camera.position.set(this.place[0], this.built.floor.elevation + eyeHeight + this.body.height + shake, this.place[1]);
    this.camera.rotation.set(this.input.pitch, this.input.yaw, 0);
  }

  /** Whether the player looks at the handle of the zip line, within reach. */
  private get facesHandle() { return this.phase === 'wallOpen' && isFacing(this.camera.position, this.ahead, this.ending!.zipLine.handlePlace); }

  /** The space bar uses what the player looks at; otherwise it jumps. */
  private pressSpace() {
    if (this.dinner === 'over') return this.screen.pressButton();
    if (this.paused || this.phase === 'zipLine' || this.phase === 'dinner') return;
    if (this.facesHandle) {
      this.phase = 'zipLine';
      this.weapons.group.visible = false;
      this.sounds?.wind(16);
      return;
    }
    const button = this.elevator.buttonFaced(this.camera.position, this.ahead);
    if (button && this.phase === 'cleared' && this.useElevator(button)) return;
    if (button && this.phase !== 'cleared' && this.phase !== 'riding') this.sounds?.refuse();
    if (!this.body.jump()) return;
    this.practice.jumps++;
    this.sounds?.jump();
  }

  /** The elevator operator calls out what the floor sells. */
  private announceFloor() {
    const text = floorAnnouncement(this.built.floor, this.year, this.challenge);
    void this.sounds?.announce(announcementRecording(this.built.floor, this.year));
    this.screen.announce(text);
  }

  /** Returns false when the button has nothing left to do. */
  private useElevator(button: 'call' | 'up'): boolean {
    if (button === 'call') {
      if (this.elevator.isOpen) return false;
      this.elevator.setDoors(true);
      this.sounds?.elevator();
    } else if (this.elevator.isOpen) {
      this.phase = 'riding';
      this.rideSeconds = 0;
      this.elevator.setDoors(false);
      this.sounds?.elevator();
    }
    return true;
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
        this.announceFloor();
      }
    } else if (this.phase === 'fighting' && levelDistance(this.place, [46.5, 37]) > 2.5 && this.elevator.isOpen) this.elevator.setDoors(false);
    else if (this.boss && this.elevator.allOpen && !this.elevator.contains(this.place) && !this.standing.some((m) => this.elevator.wayOut(m.place))) this.elevator.setAllDoors(false);
  }

  private countChange(changed: boolean) { if (changed) this.practice.weaponChanges++; }

  private pullTrigger() {
    if (this.paused || this.phase === 'zipLine' || this.phase === 'dinner' || !this.weapons.pullTrigger()) return;
    if (this.weapons.held?.name === 'bfg') this.sounds?.charge();
  }

  private updateWeapons(seconds: number) {
    this.untilNextUgh -= seconds;
    const found = this.pickups.update(seconds, this.place);
    if (found) this.collect(found);
    const targets = [...this.standing, ...(this.boss && this.phase === 'bossFight' ? [this.boss] : [])];
    if (this.input.triggerHeld && usesTouch && !this.input.isLooking) this.helpAim(seconds, targets);
    // The thumb that fires also aims, so by touch every weapon goes on firing.
    if (this.input.triggerHeld && (usesTouch || this.weapons.held?.automatic)) this.pullTrigger();
    const aim = { built: this.shotSurroundings, displays: this.floorDisplays, targets, eye: this.camera.position.clone(), ahead: this.ahead };
    const fired = this.weapons.update(seconds);
    if (fired) {
      this.practice.shotsFired++;
      const hit = this.fire.shoot(fired, aim);
      // A bullet that strikes a mannequin stays in it, but the rail gun goes on into the wall.
      if (hit?.line && ((!hit.caught.length && !hit.goods.some(({ item }) => stopsBullets(item))) || fired.name === 'railGun')) this.leaveHole(hit.from, hit.line.direction, holeWidths[fired.name]!);
      this.soundOf(fired, hit);
      if (fired.name !== 'cleaver') {
        const right = new THREE.Vector3().crossVectors(this.ahead, this.camera.up).normalize();
        const muzzle = this.camera.position.clone().addScaledVector(this.ahead, 0.95).addScaledVector(right, 0.2).add(new THREE.Vector3(0, -0.17, 0));
        const colour = fired.name === 'railGun' ? 0x8ad8ff : fired.name === 'bfg' ? 0x6aff8a : 0xffc070;
        this.particles.muzzle(muzzle, this.ahead, colour);
        this.light.spark(muzzle, colour);
      }
      if (hit) this.strike(hit);
    }
    // What the shot has just killed no longer stops a rocket.
    this.fire.update(seconds, { ...aim, targets: targets.filter((t) => t.standing) }, (hit) => this.strike(hit));
  }

  /** What stops a shot besides the displays, which can be shot to pieces and look after themselves. */
  private get shotSurroundings() {
    const grounds = new Set<Obstacle>(this.built.displays.map(({ ground }) => ground));
    return { floor: this.built.floor, obstacles: this.elevator.shotObstacles.filter((o) => !grounds.has(o)) };
  }

  private leaveHole(from: THREE.Vector3, direction: THREE.Vector3, width: number) {
    // The main floor and the mezzanine are seen together, so a shot can strike the ceiling or the goods of the other.
    const solids = this.floors.flatMap(({ group, ceiling }) => [group, ceiling]).filter(({ visible }) => visible).flatMap(({ children }) => children);
    const { elevatorDoors, outerElevatorDoors } = this.built;
    const hole = this.marks.pierce(from, direction, width, solids, [...elevatorDoors, ...outerElevatorDoors.flat()]);
    if (hole) this.particles.chips(hole.at, hole.normal, 0xd8cdb8, true);
  }

  private collect(weapon: Weapon) {
    this.weapons.collect(weapon);
    this.sounds?.collect();
    this.checkFloorCleared();
  }

  private soundOf({ name }: Weapon, hit: Hit<Mannequin | Boss> | null) {
    if (name === 'cleaver') this.sounds?.[hit?.caught.length ? 'chop' : 'swing']();
    else if (name === 'bfg') this.sounds?.fire();
    else this.sounds?.[name]();
  }

  private strike(hit: Hit<Mannequin | Boss>) {
    const { caught, from, weapon, blast } = hit;
    const downBefore = this.fallen;
    if (blast) {
      if (weapon.name === 'bfg') {
        this.slowMotion.start();
        this.sounds?.slowBlast();
      } else this.sounds?.blast();
      this.particles.explosion(from, weapon.name === 'bfg');
      this.light.explode(from, weapon.name === 'bfg' ? 0x5aff7a : 0xffa050);
    }
    if (weapon.name === 'rocketLauncher') this.marks.scorch(from);
    this.strikeGoods(hit);
    caught.forEach((target, i) => {
      if (target instanceof Boss) {
        if (!this.hitBoss(target, hit)) return;
      }
      else this.hitMannequin(target, weapon, from);
      // A few voices at a time, one just after the other, so that each can be made out.
      if (i > 4 || (target.standing && this.untilNextUgh > 0)) return;
      this.sounds?.[target.standing ? 'ugh' : 'argh'](target.voice, i * 0.13);
    });
    if (caught.length && this.untilNextUgh <= 0) this.untilNextUgh = 0.35;
    // A blast also throws the parts of those it has just killed.
    this.disturbFallen(hit, blast ? this.fallen : downBefore);
    if (this.boss && !this.boss.standing && this.phase === 'bossFight') {
      this.phase = 'bossFalling';
      // Those that are left go down with the boss.
      for (const m of this.standing) m.burst(m.middle.sub(this.boss.middle).setY(0).normalize(), this.grid);
    }
    this.checkFloorCleared();
  }

  private strikeGoods({ goods, from, weapon, blast }: Hit<Mannequin | Boss>) {
    if (blast) return this.floorDisplays.blast(from, weapon.name === 'bfg' ? cannon.blastRadius : rocket.blastRadius);
    for (const { item, at, normal } of goods) {
      const push = at.clone().sub(from).normalize().multiplyScalar(weapon.name === 'railGun' ? 7 : 2.5);
      const hasBroken = this.floorDisplays.damage(item, weapon.name === 'railGun' ? 2 * weapon.damage : weapon.damage, push);
      this.particles.chips(at, normal, dustColours[item.nature], item.nature === 'metal');
      const width = holeWidths[weapon.name];
      if (!hasBroken && width && item.plan.kind === 'fitting') this.marks.addHole(at, normal, width);
      if (!hasBroken && weapon.name === 'cleaver') this.sounds?.chop();
    }
  }

  /** Those on this floor that are down and that the boss has not taken. */
  private get fallen() { return this.here.filter((m) => m.isDown && m.figure.parent === this.building); }

  private disturbFallen(hit: Hit<Mannequin | Boss>, fallen: Mannequin[]) {
    const built = { floor: this.built.floor, obstacles: this.elevator.shotObstacles };
    const view = { eye: this.camera.position, ahead: this.ahead, floorElevation: built.floor.elevation, canReach: (from: THREE.Vector3, to: THREE.Vector3) => hasClearLine(built, from, to) };
    const { thrown, shattered } = strikeFallen(hit, fallen, view, this.grid);
    for (const { at, colour } of shattered) this.fire.shatter(at, colour);
    if (thrown || shattered.length) this.sounds?.clatter();
    if (thrown && hit.weapon.name === 'cleaver') this.sounds?.chop();
  }

  /** Blasts and the cleaver always reach the limb that comes next, but bullets have to go through it. Returns whether it was harmed. */
  private hitBoss(boss: Boss, { weapon: { damage }, from, line }: Hit<Mannequin | Boss>): boolean {
    if (line && !boss.isWeakAlong(from, line.direction)) {
      this.sounds?.ricochet();
      return false;
    }
    const limb = boss.weakSpot;
    const lost = boss.hit(damage, boss.middle.sub(from).setY(0).normalize(), this.grid);
    if (!lost) return true;
    this.fire.explode(limb);
    this.sounds?.blast();
    this.sounds?.clatter();
    this.sounds?.argh(boss.voice);
    return true;
  }

  private hitMannequin(m: Mannequin, { damage, bursts }: Weapon, from: THREE.Vector3) {
    const away = m.middle.sub(from).setY(0);
    if (away.length() < 0.01) away.copy(this.ahead).setY(0);
    away.normalize();
    const push = 0.6 * Math.min(1, damage / m.kind.health);
    m.moveTo(this.grid.move(m.place, away.x * push, away.z * push));
    if (bursts && m.isKilledBy(damage)) {
      m.burst(away, this.grid);
      this.sounds?.clatter();
      return;
    }
    // Topples away from the blast, or as near to that as there is floor to lie on.
    const turns = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI];
    const directions = turns.map((turn) => away.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn));
    m.hit(damage, directions.find((d) => [0.6, 1.2, 1.7].every((far) => this.grid.canStand(m.place[0] + d.x * far, m.place[1] + d.z * far))) ?? away);
  }

  /** A floor is done when every mannequin is down and its weapons are collected. */
  private checkFloorCleared() {
    if (this.standing.length || this.pickups.next) return;
    if (this.phase !== 'fighting') return;
    if (this.challenge < floorChallenges.length - 1) {
      this.phase = 'cleared';
      return;
    }
    this.assembleBoss();
    this.sendMachetes();
  }

  /** The three elevators arrive, packed with mannequins that carry machetes. */
  private sendMachetes() {
    const { floor } = this.built;
    const { speed } = floorChallenges[this.challenge];
    // Nobody arrives on top of a player who stands in the middle cabin.
    const places = this.elevator.placesInCabins(macheteMannequins).map((at): Point => (this.elevator.contains(this.place) && at[1] > 35.9 && at[1] < 38.1 ? [at[0], at[1] + 4.5] : at));
    for (const place of places) {
      const m = new Mannequin(mannequinKinds.machete, place, floor.elevation, speed, floor.ceiling - floor.elevation);
      m.figure.rotation.y = -Math.PI / 2;
      this.here.push(m);
      this.arriving.add(m);
      this.building.add(m.figure);
    }
    this.elevator.setAllDoors(true);
    this.sounds?.elevator();
  }

  private assembleBoss() {
    this.phase = 'bossAssembling';
    this.health = 100;
    this.buildBoss(this.bossPlace());
    this.sounds?.crash();
  }

  /** The nearest fallen mannequins of this floor become the boss; the others stay where they lie, and those with machetes fight on. */
  private buildBoss(place: Point, damage = 0): Boss {
    const nearest = this.here.filter(({ kind }) => !kind.hasMachete).sort((a, b) => levelDistance(a.place, place) - levelDistance(b.place, place)).slice(0, mannequinsInBoss);
    for (const m of nearest) m.finishFalling();
    this.boss = new Boss(this.building, nearest, place, this.built.floor.elevation, damage);
    return this.boss;
  }

  private bossPlace() {
    return bossPlaces.reduce((best, at) => (levelDistance(at, this.place) > levelDistance(best, this.place) ? at : best));
  }

  private updateBoss(seconds: number) {
    const { boss } = this;
    if (!boss) return;
    if ((this.phase === 'bossFight' || this.phase === 'bossFalling') && boss.screams(seconds)) this.sounds?.argh(boss.voice * (0.9 + Math.random() * 0.5));
    if (this.phase === 'bossAssembling' && boss.assemble(seconds)) {
      this.phase = 'bossFight';
      this.sounds?.argh(boss.voice);
    } else if (this.phase === 'bossFight') {
      this.floorDisplays.trample(boss.place, 0.8);
      boss.untilNextBlow -= seconds;
      this.updateBossGun(boss, seconds);
      if (levelDistance(boss.place, this.place) < 2.1) {
        if (boss.untilNextBlow <= 0) {
          boss.untilNextBlow = 1.4;
          this.hurt(15);
        }
      } else if (!boss.isAiming) {
        const next = this.bossGrid.stepToward(boss.place, this.place, boss.speed * seconds);
        if (boss.walk(seconds, next === boss.place ? this.place : next)) this.sounds?.stomp();
        boss.moveTo(next);
      }
    } else if (this.phase === 'bossFalling') {
      this.ending ??= this.buildEnding(boss);
      if (this.ending.charge(seconds)) {
        this.phase = 'wallOpen';
        this.sounds?.crash();
      }
    }
  }

  private updateBossGun(boss: Boss, seconds: number) {
    const built = { floor: this.built.floor, obstacles: this.elevator.shotObstacles };
    const chest = this.camera.position.clone().add(new THREE.Vector3(0, -0.3, 0));
    const inSight = levelDistance(boss.place, this.place) > 3 && hasClearLine(built, boss.middle, chest);
    const wasAiming = boss.isAiming;
    const shot = boss.updateGun(seconds, inSight ? chest : null);
    if (!wasAiming && boss.isAiming) this.sounds?.charge();
    if (!shot) return;
    const { from, direction } = shot;
    const player = { place: this.place, middle: chest, radius: 0.3, height: 1.8 + this.body.height };
    const { struck, end } = alongLine({ ...built, obstacles: this.shotSurroundings.obstacles }, from, direction, [player], true);
    const far = end.distanceTo(from);
    for (const { item } of this.floorDisplays.along(from, direction, far, true)) this.floorDisplays.damage(item, 200, direction.clone().multiplyScalar(7));
    this.fire.streak(from, end);
    this.leaveHole(from, direction, holeWidths.railGun! * 1.5);
    this.sounds?.railGun();
    if (struck.length) this.hurt(25);
  }

  private buildEnding(boss: Boss) {
    this.marks.removeWithin(opening);
    return new BossEnding(this.building, { ...this.outside!, floors: this.floors.filter((_, i) => i > 0 && i !== 2).map((f) => f.group), fourthFloor: this.built.group }, boss);
  }

  private slide(seconds: number) {
    const { zipLine } = this.ending!;
    this.camera.position.copy(zipLine.slide(seconds));
    this.camera.rotation.set(this.input.pitch, this.input.yaw, 0);
    if (zipLine.hasArrived) this.phase = 'dinner';
  }

  private dine(seconds: number) {
    const { input, camera } = this;
    const seated = this.ending!.sitDown(seconds, camera, this.dinner === 'serving');
    if (this.dinner === 'serving') {
      input.yaw = camera.rotation.y;
      input.pitch = camera.rotation.x;
      if (seated > servedAfter) this.dinner = 'served';
      return;
    }
    // As far round as someone on a chair can look.
    input.yaw = THREE.MathUtils.clamp(input.yaw, guestSeat.yaw - 2.2, guestSeat.yaw + 2.2);
    input.pitch = THREE.MathUtils.clamp(input.pitch, -1, 1);
    camera.rotation.set(input.pitch, input.yaw, 0);
    if (seated < 9 || this.dinner === 'over') return;
    this.dinner = 'over';
    forgetGame();
    // The game goes on behind it, so that the player can keep looking around.
    this.screen.showMessage({ title: 'Dinner is served', text: `The store is quiet, the boss is on the pavement, and your table by the water is ready. ${usesTouch ? 'Drag to look around.' : 'Move the mouse to look around, or press Escape to get the pointer back and drag.'}`, button: usesTouch ? 'Play again' : 'Play again (space bar)', afterwards: () => this.newGame(), besideDinner: true });
  }

  private moveMannequins(seconds: number) {
    this.untilHurtAgain -= seconds;
    if ((this.untilNewPaths -= seconds) <= 0) {
      this.untilNewPaths = 0.25;
      this.pursuit.aimAt(this.place, this.ahead);
      if (this.boss) this.bossGrid.aimAt(this.place);
      this.wakeMannequins();
    }
    if ((this.untilNextWakes -= seconds) <= 0) {
      this.untilNextWakes = 5;
      if (this.challenge > 0 && !this.waitsForDoors) for (const m of this.standing.filter((m) => !m.awake).slice(0, 2)) m.wake();
    }
    for (const m of this.here) {
      m.recoil(seconds);
      if (!m.standing) this.arriving.delete(m);
      else if (this.arriving.has(m)) this.runOut(m, seconds);
      else if (m.awake && !m.staggering) this.chase(m, seconds);
    }
  }

  private get waitsForDoors() { return this.elevator.letsMannequinsOut && !this.elevator.allOpen; }

  /** Runs one from its cabin onto the landing, where it begins to hunt the player. */
  private runOut(m: Mannequin, seconds: number) {
    if (this.waitsForDoors) return;
    m.wake();
    const wayOut = this.elevator.wayOut(m.place);
    if (!wayOut || levelDistance(m.place, this.place) < 1.5 || !this.pursuit.run(m, wayOut, seconds)) this.arriving.delete(m);
  }

  private wakeMannequins() {
    if (this.waitsForDoors) return;
    const asleep = this.standing.filter((m) => !m.awake);
    if (this.challenge > 0) {
      for (const m of asleep) if (m.kind.hasMachete || this.grid.distance(m.place) < wakeDistance) m.wake();
      return;
    }
    // While learning, they come one at a time until the first is dead, then two at a time.
    if (!knowsTheControls(this.progress)) return;
    const atOnce = this.progress.killed ? 2 : 1;
    asleep.sort((a, b) => this.grid.distance(a.place) - this.grid.distance(b.place)).slice(0, Math.max(0, atOnce - (this.standing.length - asleep.length))).forEach((m) => m.wake());
  }

  private chase(m: Mannequin, seconds: number) {
    m.untilNextBlow -= seconds;
    if (!this.pursuit.chase(m, this.standing, seconds, this.place, this.ahead) || m.untilNextBlow > 0 || this.untilHurtAgain > 0) return;
    this.untilHurtAgain = 0.6;
    m.untilNextBlow = 0.9;
    if (m.kind.hasMachete) {
      m.slash();
      this.sounds?.chop();
    }
    this.hurt(m.kind.blow);
  }

  private hurt(damage: number) {
    this.health -= damage;
    this.sounds?.hurt();
    this.screen.flashHurt();
    if (this.health > 0 || this.paused) return;
    // Death is final: the next game begins on the main floor.
    forgetGame();
    this.showMessage({ title: this.boss ? 'The boss got you' : 'The mannequins got you', text: `You got as far as the ${this.built.floor.name.toLowerCase()}.`, button: 'Start over', afterwards: () => this.newGame() });
  }

  /** Turns the view onto the nearest target that is almost aimed at, as a thumb is less exact than a mouse. */
  private helpAim(seconds: number, targets: (Mannequin | Boss)[]) {
    const { ahead, input, camera: { position } } = this;
    const middleOf = (target: Mannequin | Boss) => (target instanceof Boss ? target.weakSpot : target.middle);
    const away = (target: Mannequin | Boss) => middleOf(target).distanceTo(position);
    // One that is close fills more of the view.
    const isAlmostAimedAt = (target: Mannequin | Boss) => middleOf(target).sub(position).angleTo(ahead) < Math.max(aimHelpWithin, 0.6 / away(target));
    const built = { floor: this.built.floor, obstacles: this.elevator.shotObstacles };
    const [target] = targets.filter((t) => isAlmostAimedAt(t) && hasClearLine(built, position, middleOf(t))).sort((a, b) => away(a) - away(b));
    if (!target) return;
    const to = middleOf(target).sub(position);
    const share = Math.min(1, seconds * 12);
    const turn = Math.atan2(-to.x, -to.z) - input.yaw;
    input.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * share;
    input.pitch += (Math.atan2(to.y, Math.hypot(to.x, to.z)) - input.pitch) * share;
  }

  private showStatus() {
    const { progress, goal, place } = this;
    this.screen.showStatus({
      floor: this.built.floor.name,
      left: this.boss && !progress.left ? '' : `${progress.left} left on this floor`,
      health: this.health,
      energy: this.weapons.energy,
      armed: this.weapons.group.visible,
      collected: this.weapons.collected,
      held: this.weapons.held,
      canUse: this.facesHandle || (this.phase === 'cleared' && !!this.elevator.buttonFaced(this.camera.position, this.ahead)),
      progress,
      direction: goal && this.input.yaw - Math.atan2(place[0] - goal[0], place[1] - goal[1]),
    });
  }

  /** Where the arrow on the screen points: a weapon, the last mannequins or the elevator button. Only the first floor has it. */
  private get goal(): Point | null {
    if (this.challenge > 0) return null;
    if (this.phase === 'cleared') return this.elevator.isOpen && !this.elevator.contains(this.place) ? [47.7, 37] : this.elevator.nextButton(this.place);
    const { standing, progress, pickups } = this;
    if (this.phase !== 'fighting') return null;
    // The two weapons are introduced one after the other.
    const isNext = !this.weapons.held || progress.killed > 0;
    if (pickups.next && isNext) return pickups.next.place;
    if (!standing.length || standing.length > 3) return null;
    return standing.reduce((a, b) => (levelDistance(a.place, this.place) < levelDistance(b.place, this.place) ? a : b)).place;
  }

  private save() {
    this.untilSaved = 1;
    const { year, challenge, phase, place, health, practice, boss } = this;
    const { collected, held, energy } = this.weapons;
    saveGame({
      version: 1, year, challenge, phase, place, health, energy, practice, collected, held: held?.name ?? null,
      yaw: this.input.yaw, pitch: this.input.pitch,
      mannequins: this.mannequins.map((those) => those.map((m) => m.save())),
      boss: boss && { assembledAt: boss.assembledAt, place: boss.place, damage: boss.damage },
      marks: this.marks.save(),
      displays: this.mannequins.map((_, challenge) => this.displays.of(floorChallenges[challenge].floor).save()),
    });
  }

  private restore(saved: SavedGame) {
    this.isNewGame = false;
    this.clearThings();
    this.practice = { ...saved.practice };
    // The floors below come first, as their bodies can be seen from the mezzanine.
    for (let challenge = 0; challenge <= saved.challenge; challenge++) this.startFloor(challenge, saved.place, saved);
    if (saved.marks) this.marks.restore(saved.marks);
    this.health = saved.health;
    this.weapons.reset(saved.collected, saved.held, saved.energy);
    this.input.yaw = this.camera.rotation.y = saved.yaw;
    this.input.pitch = saved.pitch;
    // A ride begins again with open doors.
    this.phase = saved.phase === 'riding' ? 'cleared' : saved.phase;
    const inCabins = this.standing.filter((m) => m.kind.hasMachete && this.elevator.wayOut(m.place));
    inCabins.forEach((m) => this.arriving.add(m));
    if (inCabins.length) this.elevator.setAllDoors(true);
    else if (this.elevator.contains(this.place)) this.elevator.setDoors(true);
    if (!saved.boss) return;
    const boss = this.buildBoss(saved.boss.assembledAt, saved.boss.damage);
    if (saved.phase === 'bossAssembling') return;
    boss.restore(saved.boss.place, saved.boss.damage);
    if (saved.phase === 'bossFight') return;
    this.openWall(boss);
  }

  /** The boss is dead and has gone through the wall. */
  private openWall(boss: Boss) {
    boss.restore(boss.place, bossHealth);
    this.phase = 'wallOpen';
    this.ending = this.buildEnding(boss);
    this.ending.skipToHole();
  }

  private pause() {
    if (!this.isOpen || this.paused) return;
    // The last message already waits for an answer.
    if (this.dinner === 'over') return;
    this.save();
    this.showMessage({ title: 'Paused', text: controlsHelp, button: 'Resume', canStartOver: true });
  }

  private resume() {
    this.paused = false;
    this.screen.hideMessage();
    this.input.capture();
    this.sounds?.wakeUp();
    if (this.isNewGame) this.announceFloor();
    this.isNewGame = false;
  }

  private showMessage(message: Message) {
    this.paused = true;
    this.input.release();
    this.screen.showMessage(message);
  }

  private clearThings() {
    for (const m of this.mannequins.flat()) this.building.remove(m.figure);
    this.mannequins = [];
    this.arriving.clear();
    this.slowMotion.stop();
    this.boss?.remove();
    this.boss = null;
    this.ending?.remove();
    this.ending = null;
    this.dinner = 'serving';
    if (this.outside) this.outside.streets.visible = this.outside.roof.visible = false;
    this.weapons.group.visible = true;
    this.fire.clear();
    this.marks.clear();
    this.particles.clear();
    this.displays.reset();
    this.pickups.clear();
    this.elevator.restoreDoors();
  }

  private close() {
    this.paused = true;
    this.clearThings();
    this.light.leave();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    mistWindows(this.floors, false);
    this.floors = [];
    this.isOpen = false;
    this.sounds?.close();
    this.sounds = null;
    this.building.remove(this.camera, this.elevator.group, this.particles.group, this.motes.points);
    this.input.release();
    this.screen.open(false);
    rememberOpen(false);
    this.onClose();
  }
}
