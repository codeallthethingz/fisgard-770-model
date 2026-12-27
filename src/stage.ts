import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { floorElevation, outline } from './building-dimensions';

/** A view that can be turned and zoomed, with daylight. The scene's origin is the middle of the building at level 1. */
export function createStage(container: HTMLElement, panels: { left: number; right: number }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);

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

  const building = new THREE.Group();
  building.position.set(-outline.east / 2, -floorElevation[1], -outline.south / 2);
  scene.add(building);

  let flight: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  const stopFlight = () => { flight = null; };
  renderer.domElement.addEventListener('pointerdown', stopFlight);
  renderer.domElement.addEventListener('wheel', stopFlight, { passive: true });

  return {
    renderer, scene, camera, controls, building, sun,
    flyTo(position: THREE.Vector3, target: THREE.Vector3, atOnce = false) {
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
      camera.aspect = clientWidth / clientHeight;
      // On wide windows the building is centred in the space between the panels.
      const shift = clientWidth > 640 ? (panels.right - panels.left) / 2 : 0;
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
