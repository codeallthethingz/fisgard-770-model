import * as THREE from 'three';
import { apartmentsOn, type Apartment, type Outlook } from './apartments';
import { floorElevation } from './building-dimensions';

const plateColour: Record<Outlook, number> = { street: 0xe9c46a, courtyard: 0x7fb77e, corner: 0xe08e5b, penthouse: 0x8fa8d6 };
const selectedColour = 0xd1344b;

export interface ApartmentPlate { apartment: Apartment; meshes: THREE.Mesh[] }

/** Coloured, clickable floors with a number above each. */
export function buildPlates(level: number): { group: THREE.Group; plates: ApartmentPlate[] } {
  const group = new THREE.Group();
  const plates = apartmentsOn(level).map((apartment): ApartmentPlate => {
    const meshes = apartment.parts.map((r) => {
      const geometry = new THREE.PlaneGeometry(r.east - r.west - 0.2, r.south - r.north - 0.2).rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: plateColour[apartment.outlook], roughness: 1 }));
      mesh.position.set((r.west + r.east) / 2, floorElevation[level] + 0.03, (r.north + r.south) / 2);
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    });
    const label = buildLabel(apartment.name);
    label.position.copy(meshes[0].position).setY(floorElevation[level] + 0.9);
    group.add(label);
    return { apartment, meshes };
  });
  return { group, plates };
}

export function paintPlate(plate: ApartmentPlate, selected: boolean) {
  for (const mesh of plate.meshes) (mesh.material as THREE.MeshStandardMaterial).color.set(selected ? selectedColour : plateColour[plate.apartment.outlook]);
}

function buildLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.font = '600 84px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineWidth = 16;
  context.strokeStyle = 'rgba(255,255,255,0.9)';
  context.strokeText(text, 256, 64);
  context.fillStyle = '#1d2329';
  context.fillText(text, 256, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.scale.set(6.4, 1.6, 1);
  sprite.renderOrder = 10;
  return sprite;
}
