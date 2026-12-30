export interface InputState {
  moveX: number;
  moveZ: number;
  lookX: number;
  lookY: number;
  sprint: boolean;
  aim: boolean;
  fireHeld: boolean;
  firePressed: boolean;
  interactPressed: boolean;
  reloadPressed: boolean;
  flashlightPressed: boolean;
  inventoryPressed: boolean;
  pausePressed: boolean;
  debugPressed: boolean;
  slotPressed: 0 | 1 | 2 | 3;
}

export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseButtons = new Set<number>();
  private mouseDownPressed = new Set<number>();
  private lookDX = 0;
  private lookDY = 0;
  private canvas: HTMLCanvasElement;
  public pointerLocked = false;
  public sensitivity = 1.0;
  public invertY = false;

  // Touch inputs injected by TouchControls
  public touchMoveX = 0;
  public touchMoveZ = 0;
  public touchLookX = 0;
  public touchLookY = 0;
  public touchAim = false;
  public touchFire = false;
  public touchSprint = false;
  private touchQueue = new Set<string>();

  // Gamepad previous buttons for edge detection
  private prevPadButtons: boolean[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public requestPointerLock(): void {
    try {
      if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
        this.canvas.requestPointerLock();
      }
    } catch {
      // Ignore on unsupported devices
    }
  }

  public releasePointerLock(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  public queueTouchAction(action: 'interact' | 'reload' | 'flashlight' | 'inventory' | 'pause' | 'fire'): void {
    this.touchQueue.add(action);
  }

  public addTouchLook(dx: number, dy: number): void {
    this.touchLookX += dx;
    this.touchLookY += dy;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3'].includes(code)) {
      e.preventDefault();
    }
    if (!this.keys.has(code)) {
      this.justPressed.add(code);
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.lookDX += e.movementX;
    this.lookDY += e.movementY;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.mouseButtons.has(e.button)) {
      this.mouseDownPressed.add(e.button);
    }
    this.mouseButtons.add(e.button);
  };

  private onMouseUp = (e: MouseEvent): void => {
    this.mouseButtons.delete(e.button);
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.pointerLocked) e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  public poll(dt: number): InputState {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    moveX += this.touchMoveX;
    moveZ += this.touchMoveZ;

    let sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
    let aim = this.mouseButtons.has(2) || this.touchAim;
    let fireHeld = this.mouseButtons.has(0) || this.touchFire;
    let firePressed = this.mouseDownPressed.has(0) || this.touchQueue.has('fire');

    let interactPressed = this.justPressed.has('KeyE') || this.justPressed.has('KeyF') || this.touchQueue.has('interact');
    let reloadPressed = this.justPressed.has('KeyR') || this.touchQueue.has('reload');
    let flashlightPressed = this.justPressed.has('KeyQ') || this.justPressed.has('KeyL') || this.touchQueue.has('flashlight');
    let inventoryPressed = this.justPressed.has('Tab') || this.justPressed.has('KeyM') || this.touchQueue.has('inventory');
    let pausePressed = this.justPressed.has('Escape') || this.justPressed.has('KeyP') || this.touchQueue.has('pause');
    const debugPressed = this.justPressed.has('F3');

    let slotPressed: 0 | 1 | 2 | 3 = 0;
    if (this.justPressed.has('Digit1')) slotPressed = 1;
    else if (this.justPressed.has('Digit2')) slotPressed = 2;
    else if (this.justPressed.has('Digit3')) slotPressed = 3;

    const sens = 0.0024 * this.sensitivity;
    let lookX = this.lookDX * sens + this.touchLookX * sens * 1.65;
    let lookY = this.lookDY * sens + this.touchLookY * sens * 1.65;

    // Gamepad API polling
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && pads[0] ? pads[0] : null;
    if (pad) {
      const dead = 0.16;
      const lx = Math.abs(pad.axes[0] || 0) > dead ? pad.axes[0] : 0;
      const ly = Math.abs(pad.axes[1] || 0) > dead ? pad.axes[1] : 0;
      const rx = Math.abs(pad.axes[2] || 0) > dead ? pad.axes[2] : 0;
      const ry = Math.abs(pad.axes[3] || 0) > dead ? pad.axes[3] : 0;

      moveX += lx;
      moveZ += ly;
      lookX += rx * 2.6 * this.sensitivity * dt;
      lookY += ry * 2.0 * this.sensitivity * dt;

      const btn = (i: number) => !!pad.buttons[i]?.pressed;
      const btnEdge = (i: number) => btn(i) && !this.prevPadButtons[i];

      if (btn(6)) aim = true; // L2
      if (btn(7)) fireHeld = true; // R2
      if (btnEdge(7)) firePressed = true;
      if (btnEdge(0)) interactPressed = true; // A / Cross
      if (btnEdge(2)) reloadPressed = true; // X / Square
      if (btnEdge(3)) flashlightPressed = true; // Y / Triangle
      if (btn(1)) sprint = true; // B / Circle
      if (btnEdge(9)) pausePressed = true; // Start
      if (btnEdge(8)) inventoryPressed = true; // Select

      this.prevPadButtons = pad.buttons.map((b) => b.pressed);
    }

    if (this.invertY) lookY = -lookY;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    this.lookDX = 0;
    this.lookDY = 0;
    this.touchLookX = 0;
    this.touchLookY = 0;
    this.justPressed.clear();
    this.mouseDownPressed.clear();
    this.touchQueue.clear();

    return {
      moveX,
      moveZ,
      lookX,
      lookY,
      sprint,
      aim,
      fireHeld,
      firePressed,
      interactPressed,
      reloadPressed,
      flashlightPressed,
      inventoryPressed,
      pausePressed,
      debugPressed,
      slotPressed
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }
}
