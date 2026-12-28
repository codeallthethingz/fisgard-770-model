import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { floorElevation, outline } from './building-dimensions';
import { phoneSized, usesTouch } from './screen-kind';

/** A view that can be turned and zoomed, with daylight. The scene's origin is the middle of the building at level 1. */
export function createStage(container: HTMLElement, panels: { left: number; right: number }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe6ebef);
  const daylight = new THREE.HemisphereLight(0xffffff, 0xb8b0a0, 1.7);
  scene.add(daylight);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
  sun.position.set(-55, 85, 60);
  sun.castShadow = true;
  // Phones have less memory for it.
  sun.shadow.mapSize.setScalar(usesTouch ? 2048 : 4096);
  sun.shadow.normalBias = 0.12;
  Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, far: 230 });
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 4;
  controls.maxDistance = 340;
  controls.zoomToCursor = true;
  controls.maxPolarAngle = Math.PI * 0.495;

  const building = new THREE.Group();
  building.position.set(-outline.east / 2, -floorElevation[1], -outline.south / 2);
  scene.add(building);

  let flight: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  const stopFlight = () => { flight = null; };
  renderer.domElement.addEventListener('pointerdown', stopFlight);
  renderer.domElement.addEventListener('wheel', stopFlight, { passive: true });

  // Links hold the camera as a wide window would have it; narrower ones stand further back to see as much.
  const standBack = () => Math.max(1, 1.45 / camera.aspect);

  return {
    /** Where the camera is and what it looks at, or null while it flies. */
    describeCamera(): string | null {
      if (flight) return null;
      const from = camera.position.clone().sub(controls.target).divideScalar(standBack()).add(controls.target);
      return [...from.toArray(), ...controls.target.toArray()].map((v) => String(Math.round(v * 10) / 10)).join(',');
    },
    restoreCamera(text: string | null) {
      const values = (text ?? '').split(',').map(Number);
      if (values.length !== 6 || !values.every((v) => Number.isFinite(v) && Math.abs(v) < 1000)) return;
      controls.target.fromArray(values, 3);
      camera.position.fromArray(values).sub(controls.target).multiplyScalar(standBack()).add(controls.target);
      flight = null;
    },
    renderer, scene, camera, controls, building, sun, daylight,
    flyTo(wanted: THREE.Vector3, target: THREE.Vector3, atOnce = false) {
      // The controls hold the camera within this distance, so a flight further out would never arrive.
      const position = wanted.clone().sub(target).clampLength(0, controls.maxDistance).add(target);
      if (atOnce) {
        camera.position.copy(position);
        controls.target.copy(target);
        flight = null;
      } else flight = { position, target };
    },
    resize() {
      const { clientWidth, clientHeight } = container;
      if (!clientWidth) return;
      renderer.setSize(clientWidth, clientHeight);
      const before = standBack();
      camera.aspect = clientWidth / clientHeight;
      // Keeps as much in view when a phone is turned.
      for (const { place, target } of [{ place: camera.position, target: controls.target }, ...(flight ? [{ place: flight.position, target: flight.target }] : [])]) {
        place.sub(target).multiplyScalar(standBack() / before).clampLength(0, controls.maxDistance).add(target);
      }
      // On wide windows the building is centred in the space between the panels.
      const shift = !phoneSized.matches ? (panels.right - panels.left) / 2 : 0;
      camera.setViewOffset(clientWidth, clientHeight, shift, 0, clientWidth, clientHeight);
    },
    render() {
      if (flight) {
        camera.position.lerp(flight.position, 0.09);
        controls.target.lerp(flight.target, 0.09);
        if (camera.position.distanceTo(flight.position) < 0.1) flight = null;
      }
      controls.update();
      renderer.render(scene, camera);
    },
  };
}
