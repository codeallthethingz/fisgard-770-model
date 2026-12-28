import * as THREE from 'three';
import { outline, type Point } from '../../building-dimensions';
import { usesTouch } from '../../screen-kind';
import type { StoreFloor } from '../departments';
import { setShadowSize } from './soft-shadows';
import { buildSky, loadSky, sunDirection } from './sky';
import { surroundings } from './surface-shading';

/** What the game borrows from the store tab and gives back when it closes. */
export interface StageLights { renderer: THREE.WebGLRenderer; scene: THREE.Scene; building: THREE.Group; sun: THREE.DirectionalLight; daylight: THREE.HemisphereLight }
const [indoorSun, outdoorSun] = [{ halfWidth: 24, length: 110 }, { halfWidth: 75, length: 260 }];
const lampsReach = 13;

/** Closing time: a low sun through the windows, lamps under the ceiling, and the flashes of explosions. */
export class GameLight {
  /** What an explosion throws on everything. Its brightness is 0 most of the time. */
  readonly flash = new THREE.PointLight(0xffa050, 0, 26, 1.6);
  /** All the lamps together, for the soft shadows under things. */
  private lamps = new THREE.DirectionalLight(0xfff0de, 0.9);
  private room: THREE.Texture | null = null;
  private outdoors: THREE.Texture | null = null;
  private before: { sunPlace: THREE.Vector3; sunColour: THREE.Color; sun: number; daylight: number; bias: number } | null = null;
  private flashLeft = 0;
  private flashStrength = 0;
  private turn = 0;
  isOutdoors = false;

  constructor(private stage: StageLights) {
    this.lamps.castShadow = true;
    this.lamps.shadow.mapSize.setScalar(usesTouch ? 1024 : 2048);
    this.lamps.shadow.normalBias = 0.06;
  }

  get sun() { return this.stage.sun; }
  /** The north-west and south-east corners of the store in the world. */
  get storeCorners() {
    const { x, z } = this.stage.building.position;
    return new THREE.Vector4(x + outline.west, z + outline.north, x + outline.east, z + outline.south);
  }

  enter() {
    const { sun, daylight, building, scene } = this.stage;
    this.before = { sunPlace: sun.position.clone(), sunColour: sun.color.clone(), sun: sun.intensity, daylight: daylight.intensity, bias: sun.shadow.normalBias };
    sun.color.set(0xffd09a);
    sun.shadow.normalBias = 0.07;
    building.add(this.lamps, this.lamps.target, this.flash);
    scene.add(sun.target);
    sun.shadow.autoUpdate = this.lamps.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = this.lamps.shadow.needsUpdate = true;
    this.room ??= this.pictureOfRoom();
    void loadSky().then(() => { if (this.isOutdoors) this.showOutdoors(); });
  }

  /** Lights one floor. The shadows are sharpest round the player. */
  lightFloor(floor: StoreFloor, ceiling: number, place: Point, ahead: THREE.Vector3) {
    const { sun, daylight, scene, building } = this.stage;
    this.isOutdoors = false;
    sun.intensity = 20;
    daylight.intensity = 0.5;
    scene.environment = this.room;
    scene.environmentIntensity = 0.65;
    const middle = new THREE.Vector3(place[0] + ahead.x * 9, floor.elevation + 1.5, place[1] + ahead.z * 9);
    this.aimSun(middle, indoorSun);
    this.lamps.visible = true;
    const height = ceiling - floor.elevation;
    const step = (2 * lampsReach) / this.lamps.shadow.mapSize.x;
    const snap = (value: number) => Math.round(value / step) * step;
    const [east, south] = [snap(place[0] + ahead.x * 7), snap(place[1] + ahead.z * 7)];
    this.lamps.position.set(east, ceiling - 0.35, south);
    this.lamps.target.position.set(east, floor.elevation, south + 0.01);
    setShadowSize(this.lamps, lampsReach, height + 0.3, 0.42);
    surroundings.firstLamp.value.set(floor.extent.west + 3.7, ceiling - 0.3, 3.4).add(building.position);
    surroundings.lampStrength.value = 2.6;
  }

  /** On the zip line and at the table by the water. */
  lightOutdoors(place: THREE.Vector3) {
    const { sun, daylight } = this.stage;
    if (!this.isOutdoors) this.showOutdoors();
    this.isOutdoors = true;
    this.lamps.visible = false;
    surroundings.lampStrength.value = 0;
    sun.intensity = 5;
    daylight.intensity = 0.25;
    this.aimSun(place, outdoorSun);
  }

  private aimSun(middle: THREE.Vector3, { halfWidth, length }: typeof indoorSun) {
    const { sun, building } = this.stage;
    const target = middle.clone().add(building.position);
    // Moves by whole points of the shadow, so that its edges do not crawl.
    const step = (2 * halfWidth) / sun.shadow.mapSize.x;
    const right = new THREE.Vector3(sunDirection.z, 0, -sunDirection.x).normalize();
    const up = new THREE.Vector3().crossVectors(sunDirection, right);
    for (const axis of [right, up]) target.addScaledVector(axis, Math.round(target.dot(axis) / step) * step - target.dot(axis));
    sun.target.position.copy(target);
    sun.position.copy(target).addScaledVector(sunDirection, length / 2);
    setShadowSize(sun, halfWidth, length, 0.025, !this.isOutdoors);
  }

  private showOutdoors() {
    const { renderer, scene } = this.stage;
    void loadSky().then(() => {
      if (!this.outdoors) {
        const surround = new THREE.Scene();
        surround.add(buildSky(50), new THREE.Mesh(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2).translate(0, -1, 0), new THREE.MeshBasicMaterial({ color: 0x35505c })));
        this.outdoors = this.blurred(surround);
      }
      if (!this.isOutdoors) return;
      scene.environment = this.outdoors;
      scene.environmentIntensity = 0.9;
      renderer.shadowMap.needsUpdate = true;
    });
  }

  private blurred(surround: THREE.Scene) {
    const generator = new THREE.PMREMGenerator(this.stage.renderer);
    const { texture } = generator.fromScene(surround, 0.02, 0.1, 100);
    generator.dispose();
    return texture;
  }

  /** What shiny things mirror indoors: cream walls, rows of lamps and a bright side with windows. */
  private pictureOfRoom() {
    const room = new THREE.Scene();
    const add = (geometry: THREE.BufferGeometry, colour: number, brightness: number, x: number, y: number, z: number, side: THREE.Side = THREE.FrontSide) => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(brightness), side }));
      mesh.position.set(x, y, z);
      room.add(mesh);
    };
    add(new THREE.BoxGeometry(40, 4.6, 40), 0xd8d0c2, 0.55, 0, 0.6, 0, THREE.BackSide);
    add(new THREE.BoxGeometry(39.8, 0.1, 39.8), 0x7a5330, 0.5, 0, -1.6, 0);
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) add(new THREE.SphereGeometry(0.25, 12, 8), 0xfff0d8, 22, i * 7.34 + 2, 2.5, j * 6.74 + 1);
      add(new THREE.BoxGeometry(0.1, 2.4, 4.4), 0xcfe0ee, 3, -19.8, 0.8, i * 6.7);
      add(new THREE.BoxGeometry(4.4, 2.4, 0.1), 0xffd9a0, 4, i * 6.7, 0.8, 19.8);
    }
    return this.blurred(room);
  }

  explode(at: THREE.Vector3, colour: number) {
    this.flash.position.copy(at).add(new THREE.Vector3(0, 0.6, 0));
    this.flash.color.set(colour);
    this.flashStrength = 160;
    this.flashLeft = 0.45;
  }
  /** The flash of a gun. */
  spark(at: THREE.Vector3, colour: number) {
    if (this.flashLeft > 0.1) return;
    this.flash.position.copy(at);
    this.flash.color.set(colour);
    this.flashStrength = 9;
    this.flashLeft = 0.07;
  }

  update(seconds: number) {
    // The two pictures of the shadows take turns, as they do not have to be new each time.
    this.turn = (this.turn + 1) % 4;
    this.sun.shadow.needsUpdate = this.turn === 0 || this.isOutdoors;
    this.lamps.shadow.needsUpdate = this.turn % 2 === 1;
    this.flashLeft = Math.max(0, this.flashLeft - seconds);
    const lasts = this.flashStrength > 20 ? 0.45 : 0.07;
    this.flash.intensity = this.flashStrength * (this.flashLeft / lasts) ** 2;
  }

  /** Gives the store tab its own light back. */
  leave() {
    if (!this.before) return;
    const { sun, daylight, scene, building } = this.stage;
    sun.position.copy(this.before.sunPlace);
    sun.target.position.set(0, 0, 0);
    sun.color.copy(this.before.sunColour);
    [sun.intensity, daylight.intensity, sun.shadow.normalBias] = [this.before.sun, this.before.daylight, this.before.bias];
    setShadowSize(sun, 65, 230, 0.03);
    sun.shadow.autoUpdate = true;
    building.remove(this.lamps, this.lamps.target, this.flash);
    scene.remove(sun.target);
    scene.environment = null;
    surroundings.lampStrength.value = 0;
    this.isOutdoors = false;
  }
}
