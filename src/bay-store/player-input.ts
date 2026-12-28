import { usesTouch } from '../screen-kind';
import { TouchControls } from './touch-controls';

interface Actions { shoot(): void; pressSpace(): void; chooseWeapon(number: number): void; stepWeapon(by: 1 | -1): void; pause(): void }

/** Keyboard and mouse, or fingers, for walking about. When the browser refuses to capture the mouse, dragging turns the view instead. */
export class PlayerInput {
  yaw = 0;
  pitch = 0;
  /** Whether the mouse button or the fire button is down. */
  triggerHeld = false;
  private held = new Set<string>();
  private active = false;
  private captured = false;
  private touch: TouchControls;
  private lastLook = 0;

  constructor(private surface: HTMLElement, actions: Actions) {
    this.touch = new TouchControls({
      ...actions,
      // Only the mouse is inverted: a finger that moves up looks up.
      look: (right, down) => this.look(right * 0.006, -down * 0.006),
      pressFire: () => {
        this.triggerHeld = true;
        actions.shoot();
      },
      releaseFire: () => { this.triggerHeld = false; },
    });
    document.addEventListener('visibilitychange', () => { if (this.active && document.hidden) actions.pause(); });
    addEventListener('keydown', (event) => {
      if (!this.active) return;
      if (event.code === 'Escape') return actions.pause();
      if (event.code === 'Space') event.preventDefault();
      if (event.code === 'Space' && !event.repeat) actions.pressSpace();
      const number = /^(?:Digit|Numpad)([1-6])$/.exec(event.code)?.[1];
      if (number) actions.chooseWeapon(Number(number));
      this.held.add(event.code);
    });
    addEventListener('keyup', (event) => this.held.delete(event.code));
    addEventListener('blur', () => { if (this.active) actions.pause(); });
    surface.addEventListener('mousedown', () => {
      if (!this.active) return;
      this.triggerHeld = true;
      actions.shoot();
    });
    addEventListener('mouseup', () => { this.triggerHeld = false; });
    let lastStep = 0;
    addEventListener('wheel', (event) => {
      // A trackpad sends many small turns for one swipe.
      if (!this.active || !event.deltaY || event.timeStamp - lastStep < 180) return;
      lastStep = event.timeStamp;
      actions.stepWeapon(event.deltaY > 0 ? 1 : -1);
    });
    addEventListener('mousemove', (event) => {
      if (!this.active || !(this.captured || event.buttons)) return;
      this.look(event.movementX * 0.0023, event.movementY * 0.0023);
    });
    document.addEventListener('pointerlockchange', () => {
      const lost = this.captured && !document.pointerLockElement;
      this.captured = document.pointerLockElement === surface;
      if (lost && this.active) actions.pause();
    });
  }

  /** Whether the player is turning the view, or did a moment ago. */
  get isLooking() { return performance.now() - this.lastLook < 250; }

  /** `up` is above 0 to look up. The mouse is inverted: pulling it back looks up. */
  private look(right: number, up: number) {
    this.lastLook = performance.now();
    this.yaw -= right;
    this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + up));
  }

  capture() {
    this.active = true;
    if (usesTouch) return this.touch.show(true);
    // Refused when the page is embedded or Escape was pressed a moment ago; dragging works then.
    Promise.resolve(this.surface.requestPointerLock()).catch(() => undefined);
  }

  release() {
    this.active = this.triggerHeld = false;
    this.held.clear();
    this.touch.show(false);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  movement() {
    const { walking } = this.touch;
    const pressed = (...codes: string[]) => Number(codes.some((code) => this.held.has(code)));
    return {
      forward: pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') + walking.forward,
      right: pressed('KeyD') - pressed('KeyA') + walking.right,
      turn: pressed('ArrowLeft') - pressed('ArrowRight'),
      running: this.held.has('ShiftLeft') || this.held.has('ShiftRight') || walking.running,
    };
  }
}
