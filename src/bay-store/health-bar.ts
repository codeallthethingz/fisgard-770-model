import * as THREE from 'three';

const material = (color: number) => new THREE.SpriteMaterial({ color, depthWrite: false });
const back = material(0x14181c);
const colours = { high: material(0x4fd64a), middle: material(0xf0b429), low: material(0xe5342a), waiting: material(0x7d868e) };

/** A bar that floats above a figure and always faces the player. */
export class HealthBar {
  readonly group = new THREE.Group();
  private fill = new THREE.Sprite(colours.high);

  constructor(private width: number, private height: number) {
    const frame = new THREE.Sprite(back);
    frame.scale.set(width + 0.04, height + 0.04, 1);
    frame.renderOrder = 5;
    this.fill.renderOrder = 6;
    this.group.add(frame, this.fill);
    this.show(1);
  }

  /** A waiting bar is grey: what it stands for cannot be harmed yet. */
  show(share: number, waiting = false) {
    const left = Math.max(0.001, share);
    this.fill.scale.set(this.width * left, this.height, 1);
    // Keeps the left end in place while the bar gets shorter.
    this.fill.center.set(0.5 / left, 0.5);
    this.fill.material = waiting ? colours.waiting : share > 0.6 ? colours.high : share > 0.3 ? colours.middle : colours.low;
  }
}
