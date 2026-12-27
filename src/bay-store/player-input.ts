interface Actions { shoot(): void; pressSpace(): void; chooseWeapon(number: number): void; stepWeapon(by: 1 | -1): void; pause(): void }

/** Keyboard and mouse for walking about. When the browser refuses to capture the mouse, dragging turns the view instead. */
export class PlayerInput {
  yaw = 0;
  pitch = 0;
  /** Whether the mouse button is down. */
  triggerHeld = false;
  private held = new Set<string>();
  private active = false;
  private captured = false;

  constructor(private surface: HTMLElement, actions: Actions) {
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
      // Up and down are inverted: pulling the mouse back looks up.
      this.yaw -= event.movementX * 0.0023;
      this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + event.movementY * 0.0023));
    });
    document.addEventListener('pointerlockchange', () => {
      const lost = this.captured && !document.pointerLockElement;
      this.captured = document.pointerLockElement === surface;
      if (lost && this.active) actions.pause();
    });
  }

  capture() {
    this.active = true;
    // Refused when the page is embedded or Escape was pressed a moment ago; dragging works then.
    Promise.resolve(this.surface.requestPointerLock()).catch(() => undefined);
  }

  release() {
    this.active = this.triggerHeld = false;
    this.held.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  movement() {
    const pressed = (...codes: string[]) => Number(codes.some((code) => this.held.has(code)));
    return {
      forward: pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'),
      right: pressed('KeyD') - pressed('KeyA'),
      turn: pressed('ArrowLeft') - pressed('ArrowRight'),
      running: this.held.has('ShiftLeft') || this.held.has('ShiftRight'),
    };
  }
}
