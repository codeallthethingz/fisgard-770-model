import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { listings, squareMetres } from './apartments';
import { buildPlates, paintPlate, type ApartmentPlate } from './apartment-plates';
import { floorElevation, groundElevation, outline } from './building-dimensions';
import { buildLevels } from './building';
import { fillHowItWasMade } from './how-it-was-made';
import { PhotoOverlay } from './photo-overlay';
import { buildStreets } from './streets';
import './style.css';

const levelNames: Record<number, string> = { 6: 'Penthouses, upper', 5: 'Roof garden and penthouses', 4: 'Apartments with mezzanines', 3: 'Apartments', 2: 'Apartments and courtyard', 1: 'Shops and lobby' };
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
element('view').append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe6ebef);
scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b0a0, 1.7));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
sun.position.set(-55, 85, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.normalBias = 0.12;
Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, far: 230 });
scene.add(sun);

const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 4;
controls.maxDistance = 260;
controls.zoomToCursor = true;
controls.maxPolarAngle = Math.PI * 0.495;

// The scene's origin is the middle of the building at level 1.
const base = floorElevation[1];
const building = new THREE.Group();
building.position.set(-outline.east / 2, -base, -outline.south / 2);
scene.add(building);
const streets = new THREE.Group();
streets.add(buildStreets());
building.add(streets);
const levels = buildLevels();
const photoOverlay = new PhotoOverlay({ 0: streets, ...levels });
const platesByLevel: Record<number, ApartmentPlate[]> = {};
const plateGroups: Record<number, THREE.Group> = {};
for (const [level, group] of Object.entries(levels)) {
  const { group: plateGroup, plates } = buildPlates(Number(level));
  plateGroup.visible = false;
  group.add(plateGroup);
  plateGroups[Number(level)] = plateGroup;
  platesByLevel[Number(level)] = plates;
  building.add(group);
}

const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
renderer.localClippingEnabled = true;
building.traverse((object) => {
  if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
  object.material.clippingPlanes = [cut];
  object.material.clipShadows = true;
});
const cutSlider = element<HTMLInputElement>('cut-height');
const spreadSlider = element<HTMLInputElement>('floor-spacing');
let shownLevel: number | null = null;
let selected: ApartmentPlate | null = null;
let flight: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;

function applyCut() {
  if (shownLevel === null) {
    cut.constant = 1000;
    return;
  }
  const height = Number(cutSlider.value);
  cut.constant = floorElevation[shownLevel] - base + height;
  element('cut-value').textContent = `${height.toFixed(1)} m`;
}

function applySpacing() {
  const gap = shownLevel === null ? Number(spreadSlider.value) : 0;
  for (const [level, group] of Object.entries(levels)) group.position.y = (Number(level) - 1) * gap;
}

function select(plate: ApartmentPlate | null) {
  if (selected) paintPlate(selected, false);
  selected = plate;
  const panel = element('apartment');
  panel.hidden = !plate;
  if (!plate) return;
  paintPlate(plate, true);
  const { apartment } = plate;
  const listing = listings[apartment.name];
  const metres = squareMetres(apartment);
  element('apartment-name').textContent = apartment.name === 'Penthouse' ? 'Penthouse' : `Unit ${apartment.name}`;
  element('apartment-facts').replaceChildren(...[
    `Level ${apartment.level}, facing ${apartment.faces}`,
    `About ${Math.round(metres)} m² (${Math.round(metres * 10.764)} sq ft) in this model`,
    ...(listing?.squareFeet ? [`${listing.squareFeet.toLocaleString('en-CA')} sq ft in its listing`] : []),
    ...(listing ? [listing.note] : ['Walls and position are estimates']),
  ].map((text) => Object.assign(document.createElement('li'), { textContent: text })));
}

function flyTo(position: THREE.Vector3, target: THREE.Vector3, atOnce = false) {
  if (atOnce) {
    camera.position.copy(position);
    controls.target.copy(target);
    flight = null;
  } else flight = { position, target };
}

function showLevel(level: number | null, atOnce = false) {
  shownLevel = level;
  select(null);
  for (const [key, group] of Object.entries(levels)) {
    group.visible = level === null || Number(key) <= level;
    plateGroups[Number(key)].visible = Number(key) === level;
  }
  element('cut-control').hidden = level === null;
  element('spacing-control').hidden = level !== null;
  element('legend').hidden = level === null || level === 1;
  document.querySelectorAll<HTMLButtonElement>('#levels button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.level === String(level ?? 'all'))));
  if (level !== null) {
    const tallest = floorElevation[level + 1] - floorElevation[level];
    cutSlider.max = String(tallest.toFixed(1));
    cutSlider.value = '1.5';
  }
  applyCut();
  applySpacing();
  // Narrow windows need the camera further back to fit the building's width.
  const distance = Math.max(1, 1.45 / camera.aspect);
  if (level === null) flyTo(new THREE.Vector3(-72, 48, 88).multiplyScalar(distance), new THREE.Vector3(0, 9, 0), atOnce);
  else {
    const height = floorElevation[level] - base;
    flyTo(new THREE.Vector3(-14 * distance, height + 118 * distance, 72 * distance), new THREE.Vector3(0, height, 0), atOnce);
  }
}

function addButtons() {
  const list = element('levels');
  const add = (value: number | null, title: string, detail: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.level = String(value ?? 'all');
    button.append(Object.assign(document.createElement('strong'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: detail }));
    button.addEventListener('click', () => showLevel(value));
    list.append(button);
  };
  add(null, 'Whole building', '');
  for (const level of [6, 5, 4, 3, 2, 1]) add(level, `Level ${level}`, levelNames[level]);
}

const pointerDown = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (event) => {
  flight = null;
  pointerDown.set(event.clientX, event.clientY);
});
renderer.domElement.addEventListener('wheel', () => { flight = null; }, { passive: true });
renderer.domElement.addEventListener('pointerup', (event) => {
  if (shownLevel === null || pointerDown.distanceTo(new THREE.Vector2(event.clientX, event.clientY)) > 5) return;
  const box = renderer.domElement.getBoundingClientRect();
  const pointer = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(pointer, camera);
  const plates = platesByLevel[shownLevel];
  const hit = ray.intersectObjects(plates.flatMap((p) => p.meshes))[0];
  select(hit ? plates.find((p) => p.meshes.includes(hit.object as THREE.Mesh))! : null);
});

function resize() {
  const { clientWidth, clientHeight } = element('view');
  if (!clientWidth) return;
  renderer.setSize(clientWidth, clientHeight);
  camera.aspect = clientWidth / clientHeight;
  // On wide windows the building is centred in the space beside the controls.
  const panel = clientWidth > 640 ? 250 : 0;
  camera.setViewOffset(clientWidth, clientHeight, -panel / 2, 0, clientWidth, clientHeight);
}

function addStreetName(text: string, east: number, south: number, turned: boolean) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 128 });
  const context = canvas.getContext('2d')!;
  context.font = '600 80px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.fillText(text, 512, 64);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(28, 3.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
  label.rotation.set(-Math.PI / 2, 0, turned ? -Math.PI / 2 : 0);
  label.position.set(east, groundElevation(east, south) + 0.6, south);
  building.add(label);
}

addStreetName('Douglas Street', -12, outline.south / 2, true);
addStreetName('Fisgard Street', outline.east / 2, outline.south + 10.5, false);
addStreetName('Herald Street', outline.east / 2, -11.5, false);
addButtons();
cutSlider.addEventListener('input', applyCut);
spreadSlider.addEventListener('input', applySpacing);
const photoButton = element<HTMLButtonElement>('photo-toggle');
const photoSlider = element<HTMLInputElement>('photo-strength');
function applyPhotos() {
  const shown = photoButton.getAttribute('aria-pressed') === 'true';
  element('photo-control').hidden = !shown;
  photoOverlay.setStrength(shown ? Number(photoSlider.value) / 100 : 0);
}
photoButton.addEventListener('click', () => {
  photoButton.setAttribute('aria-pressed', String(photoButton.getAttribute('aria-pressed') !== 'true'));
  applyPhotos();
});
photoSlider.addEventListener('input', applyPhotos);

const howItWasMade = element('how-it-was-made');
fillHowItWasMade(howItWasMade);
function showTab(tab: 'model' | 'how') {
  howItWasMade.hidden = tab === 'model';
  element('model').hidden = tab === 'how';
  element('model-tab').setAttribute('aria-selected', String(tab === 'model'));
  element('how-tab').setAttribute('aria-selected', String(tab === 'how'));
  if (tab === 'model') resize();
}
element('model-tab').addEventListener('click', () => showTab('model'));
element('how-tab').addEventListener('click', () => showTab('how'));
addEventListener('resize', resize);
resize();
showLevel(null, true);

renderer.setAnimationLoop(() => {
  if (element('model').hidden) return;
  if (flight) {
    camera.position.lerp(flight.position, 0.09);
    controls.target.lerp(flight.target, 0.09);
    if (camera.position.distanceTo(flight.position) < 0.1) flight = null;
  }
  controls.update();
  renderer.render(scene, camera);
});
