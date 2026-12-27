interface Actions { shoot(): void; digit(n: number): void; pause(): void }

/** Keyboard and mouse for walking about. When the browser refuses to capture the mouse, dragging turns the view instead. */
export class PlayerInput {
  yaw = 0;
  pitch = 0;
  private held = new Set<string>();
  private active = false;
  private captured = false;

  constructor(private surface: HTMLElement, actions: Actions) {
    addEventListener('keydown', (event) => {
      if (!this.active) return;
      if (event.code === 'Escape') return actions.pause();
      if (/^Digit[1-9]$/.test(event.code)) actions.digit(Number(event.code.slice(5)));
      if (event.code === 'Space') event.preventDefault();
      if (event.code === 'Space' && !event.repeat) actions.shoot();
      this.held.add(event.code);
    });
    addEventListener('keyup', (event) => this.held.delete(event.code));
    addEventListener('blur', () => { if (this.active) actions.pause(); });
    surface.addEventListener('mousedown', () => { if (this.active) actions.shoot(); });
    addEventListener('mousemove', (event) => {
      if (!this.active || !(this.captured || event.buttons)) return;
      this.yaw -= event.movementX * 0.0023;
      this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - event.movementY * 0.0023));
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
    this.active = false;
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
