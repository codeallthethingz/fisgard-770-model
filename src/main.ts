import * as THREE from 'three';
import { listings, squareMetres } from './apartments';
import { buildPlates, paintPlate, type ApartmentPlate } from './apartment-plates';
import { floorElevation, groundElevation, outline } from './building-dimensions';
import { buildLevels } from './building';
import { fillHowItWasMade } from './how-it-was-made';
import { PhotoOverlay, photosOfToday } from './photo-overlay';
import { createStage } from './stage';
import { buildStreets } from './streets';
import { keepAddressCurrent, numberIn, readAddress, type ViewState } from './view-link';
import { whileLoading } from './painted';
import { loadGoods, type GoodsModels } from './bay-store/goods/goods-models';
import { createStoreView } from './bay-store/store-view';

const levelNames: Record<number, string> = { 6: 'Penthouses, upper', 5: 'Roof garden and penthouses', 4: 'Apartments with mezzanines', 3: 'Apartments', 2: 'Apartments and courtyard', 1: 'Shops and lobby' };
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stage = createStage(element('view'), { left: 250, right: 0 });
const { renderer, camera, building, flyTo, resize } = stage;
const base = floorElevation[1];
const streets = new THREE.Group();
streets.add(buildStreets());
building.add(streets);
const levels = buildLevels();
const photoOverlay = new PhotoOverlay({ 0: streets, ...levels }, photosOfToday);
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
  pointerDown.set(event.clientX, event.clientY);
});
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
type Tab = 'model' | 'store' | 'how';
const tabPanels: Record<Tab, HTMLElement> = { model: element('model'), store: element('bay-store'), how: howItWasMade };
let shownTab: Tab = 'model';
let storeView: ReturnType<typeof createStoreView> | null = null;
let goods: GoodsModels | null = null;
async function openTab(tab: Tab) {
  if (tab === 'store') goods ??= await loadGoods();
  showTab(tab);
}
function showTab(tab: Tab) {
  for (const [name, panel] of Object.entries(tabPanels)) {
    panel.hidden = name !== tab;
    element(`${name}-tab`).setAttribute('aria-selected', String(name === tab));
  }
  // Built on first use, so the page opens as fast as before. The panel has its size by now, which the camera needs.
  if (tab === 'store') storeView ??= createStoreView(startTab === 'store' ? address : readAddress(''), goods!);
  shownTab = tab;
  resizeShown();
  drawShown();
}
function resizeShown() {
  if (shownTab === 'model') resize();
  if (shownTab === 'store') storeView?.resize();
}
for (const tab of ['model', 'store', 'how'] as const) element(`${tab}-tab`).addEventListener('click', () => {
  if (tab === 'store' && !storeView) void whileLoading(() => openTab(tab));
  else showTab(tab);
});
addEventListener('resize', resizeShown);

function describeModel(): ViewState {
  const photos = photoButton.getAttribute('aria-pressed') === 'true';
  return {
    level: shownLevel === null ? null : String(shownLevel),
    unit: selected && selected.apartment.name,
    cut: shownLevel === null || cutSlider.value === '1.5' ? null : cutSlider.value,
    spacing: shownLevel !== null || spreadSlider.value === '0' ? null : spreadSlider.value,
    photos: photos ? photoSlider.value : null,
    camera: stage.describeCamera(),
  };
}

function restoreModel(address: URLSearchParams) {
  resize();
  showLevel(numberIn(address, 'level', 1, 6), true);
  stage.restoreCamera(address.get('camera'));
  const setSlider = (slider: HTMLInputElement, name: string) => {
    const value = numberIn(address, name, Number(slider.min), Number(slider.max));
    if (value !== null) slider.value = String(value);
    return value !== null;
  };
  setSlider(cutSlider, 'cut');
  setSlider(spreadSlider, 'spacing');
  photoButton.setAttribute('aria-pressed', String(setSlider(photoSlider, 'photos')));
  applyCut();
  applySpacing();
  applyPhotos();
  if (shownLevel !== null) select(platesByLevel[shownLevel].find((plate) => plate.apartment.name === address.get('unit')) ?? null);
}

const address = readAddress();
const startTab: Tab = address.get('tab') === 'store' ? 'store' : address.get('tab') === 'how' ? 'how' : 'model';

function drawShown() {
  if (shownTab === 'model') stage.render();
  if (shownTab === 'store') storeView?.render();
}

/** Puts the tab and view of the address on the screen. */
export async function openPage() {
  restoreModel(startTab === 'model' ? address : readAddress(''));
  await openTab(startTab);
  keepAddressCurrent(() => {
    if (shownTab === 'how') return { tab: 'how' };
    return shownTab === 'store' ? { tab: 'store', ...storeView!.describe() } : describeModel();
  });
  renderer.setAnimationLoop(drawShown);
}
