// Input is deliberately decoupled from game state: it produces a
// normalized input state plus semantic actions ('start' | 'jump' |
// 'shoot' | 'pause' | 'mute'). Game.handleAction() decides what an
// action means in the current state. That keeps the same bindings
// reusable for 2P (a second Input instance with a different scheme)
// and network play (serialize {left, right, jump, shoot} per tick).
//
// One Input instance is bound to exactly ONE control scheme:
//
//   new Input({ left: 'arrowleft', right: 'arrowright',
//               jump: 'arrowup', shoot: 'x' })   // P1 (default)
//
//   new Input({ left: 'a', right: 'd',
//               jump: 'w', shoot: 'k' })          // P2
//
// Scheme keys are matched case-insensitively (e.key.toLowerCase()).
// Movement/jump/shoot only ever respond to the configured keys —
// e.g. P1's 'a'/'d' do not move and P2's 'k' does not shoot for P1.
// The only globals, dispatched by every instance, are Enter
// ('start'), Space ('jump'), P ('pause') and M ('mute'); callers
// wiring two instances should route those globals through a single
// instance (see main.js) so they are not toggled twice.

const DEFAULT_SCHEME = {
  left: 'arrowleft', right: 'arrowright', jump: 'arrowup', shoot: 'x',
};

export class Input {
  constructor(scheme = {}) {
    const merged = { ...DEFAULT_SCHEME, ...(scheme || {}) };
    this.scheme = {
      left: String(merged.left).toLowerCase(),
      right: String(merged.right).toLowerCase(),
      jump: String(merged.jump).toLowerCase(),
      shoot: String(merged.shoot).toLowerCase(),
    };
    this.keys = new Set();
    this.touch = { left: false, right: false };
    this._jumpPressed = false; // rising-edge flag, consumed by game
    this.onAction = null;      // (action: string) => void
    this._boundKeyDown = (e) => this._handleKeyDown(e);
    this._boundKeyUp = (e) => this.keys.delete(e.key.toLowerCase());
    this._boundBlur = () => this.clear();
  }

  get left()  { return this.keys.has(this.scheme.left) || this.touch.left; }
  get right() { return this.keys.has(this.scheme.right) || this.touch.right; }
  get jumpHeld() { return this.keys.has(this.scheme.jump); }
  get moveDir() { return (this.left ? -1 : 0) + (this.right ? 1 : 0); }

  // Returns true exactly once per jump-key press.
  consumeJumpEdge() {
    const pressed = this._jumpPressed;
    this._jumpPressed = false;
    return pressed;
  }

  attach(target) {
    target.addEventListener('keydown', this._boundKeyDown);
    target.addEventListener('keyup', this._boundKeyUp);
    target.addEventListener('blur', this._boundBlur);
  }

  detach(target) {
    target.removeEventListener('keydown', this._boundKeyDown);
    target.removeEventListener('keyup', this._boundKeyUp);
    target.removeEventListener('blur', this._boundBlur);
  }

  clear() {
    this.keys.clear();
    this.touch.left = false;
    this.touch.right = false;
    this._jumpPressed = false;
  }

  // Hold-to-move touch buttons (pointer events, not clicks).
  bindHold(element, prop) {
    const on = (e) => { e.preventDefault(); this.touch[prop] = true; };
    const off = (e) => { e.preventDefault(); this.touch[prop] = false; };
    element.addEventListener('pointerdown', on);
    element.addEventListener('pointerup', off);
    element.addEventListener('pointerleave', off);
    element.addEventListener('pointercancel', off);
  }

  _handleKeyDown(e) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    const wasJumpHeld = this.jumpHeld;
    this.keys.add(key);
    if (key === this.scheme.jump && !wasJumpHeld) this._jumpPressed = true;

    // Globals (every instance).
    if (e.key === 'Enter') { this.onAction?.('start'); return; }
    if (e.key === ' ') { this.onAction?.('jump'); return; } // start/jump depending on state
    if (key === 'p') { this.onAction?.('pause'); return; }
    if (key === 'm') { this.onAction?.('mute'); return; }
    // Shoot: the configured key only (no aliases).
    if (key === this.scheme.shoot) this.onAction?.('shoot');
  }
}
