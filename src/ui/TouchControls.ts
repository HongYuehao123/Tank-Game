import { JOYSTICK_DEADZONE, JOYSTICK_MOVE_THRESHOLD } from '../config';
import type { InputState } from '../types';

const COOLDOWN_RADIUS = 43;
const COOLDOWN_CIRCUMFERENCE = 2 * Math.PI * COOLDOWN_RADIUS;

/**
 * Multi-touch mobile gamepad:
 * - Left zone: 360° virtual joystick with an inner aim-in-place ring.
 * - Right zone: circular fire button with cooldown progress ring.
 */
export class TouchControls {
  private leftContainer: HTMLElement;
  private rightContainer: HTMLElement;
  private getInput: () => InputState;

  private padEl: HTMLElement;
  private baseEl: HTMLElement;
  private dirEl: HTMLElement;
  private knobEl: HTMLElement;
  private labelEl: HTMLElement;
  private fireBtn: HTMLButtonElement;
  private cooldownRing: SVGCircleElement;

  private stickPointerId: number | null = null;
  private firePointerId: number | null = null;
  private disabled = false;
  private lastCooldownRatio = -1;

  constructor(
    leftContainer: HTMLElement,
    rightContainer: HTMLElement,
    getInput: () => InputState,
  ) {
    this.leftContainer = leftContainer;
    this.rightContainer = rightContainer;
    this.getInput = getInput;

    this.leftContainer.setAttribute('aria-hidden', 'true');
    this.rightContainer.setAttribute('aria-hidden', 'true');

    this.leftContainer.innerHTML = `
      <div class="joystick-pad" aria-label="Movement and aim joystick">
        <div class="joystick-base">
          <span class="joystick-tick joystick-tick-n" aria-hidden="true"></span>
          <span class="joystick-tick joystick-tick-e" aria-hidden="true"></span>
          <span class="joystick-tick joystick-tick-s" aria-hidden="true"></span>
          <span class="joystick-tick joystick-tick-w" aria-hidden="true"></span>
          <div class="joystick-aim-ring" aria-hidden="true"></div>
          <div class="joystick-dir" aria-hidden="true"></div>
          <div class="joystick-knob" aria-hidden="true"></div>
        </div>
        <span class="joystick-label">AIM · MOVE</span>
      </div>
    `;

    this.rightContainer.innerHTML = `
      <button type="button" class="fire-btn" id="touch-fire" aria-label="Fire">
        <svg class="fire-cooldown-svg" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
          <circle
            class="fire-cooldown-ring"
            cx="48"
            cy="48"
            r="${COOLDOWN_RADIUS}"
            fill="none"
            stroke-width="4"
            stroke-dasharray="${COOLDOWN_CIRCUMFERENCE.toFixed(2)}"
            stroke-dashoffset="${COOLDOWN_CIRCUMFERENCE.toFixed(2)}"
            transform="rotate(-90 48 48)"
          />
        </svg>
        <svg class="fire-crosshair" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        </svg>
        <span class="fire-btn-label">FIRE</span>
      </button>
    `;

    this.padEl = this.leftContainer.querySelector('.joystick-pad')!;
    this.baseEl = this.leftContainer.querySelector('.joystick-base')!;
    this.dirEl = this.leftContainer.querySelector('.joystick-dir')!;
    this.knobEl = this.leftContainer.querySelector('.joystick-knob')!;
    this.labelEl = this.leftContainer.querySelector('.joystick-label')!;
    this.fireBtn = this.rightContainer.querySelector('#touch-fire')!;
    this.cooldownRing = this.rightContainer.querySelector('.fire-cooldown-ring')!;

    this.wireJoystick();
    this.wireFireButton();

    const preventContext = (e: Event) => e.preventDefault();
    this.leftContainer.addEventListener('contextmenu', preventContext);
    this.rightContainer.addEventListener('contextmenu', preventContext);

    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.reset();
    });
  }

  private wireJoystick(): void {
    const onDown = (e: PointerEvent) => {
      if (this.disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.stickPointerId !== null) return;
      e.preventDefault();
      this.stickPointerId = e.pointerId;
      try {
        this.padEl.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore pointer capture failures in synthetic event environments.
      }
      this.updateStickFromPoint(e.clientX, e.clientY);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.preventDefault();
      this.updateStickFromPoint(e.clientX, e.clientY);
    };

    const onEnd = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointerId) return;
      this.releaseStick();
    };

    this.padEl.addEventListener('pointerdown', onDown);
    this.padEl.addEventListener('pointermove', onMove);
    this.padEl.addEventListener('pointerup', onEnd);
    this.padEl.addEventListener('pointercancel', onEnd);
    this.padEl.addEventListener('lostpointercapture', onEnd);
  }

  private wireFireButton(): void {
    const onDown = (e: PointerEvent) => {
      if (this.disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this.firePointerId = e.pointerId;
      try {
        this.fireBtn.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore pointer capture failures in synthetic event environments.
      }
      const input = this.getInput();
      input.shoot = true;
      input.shootHeld = true;
      this.fireBtn.classList.add('pressed');
      try {
        navigator.vibrate?.(10);
      } catch {
        // Vibration is optional and unsupported on many browsers.
      }
    };

    const onEnd = (e: PointerEvent) => {
      if (e.pointerId !== this.firePointerId) return;
      this.releaseFire();
    };

    this.fireBtn.addEventListener('pointerdown', onDown);
    this.fireBtn.addEventListener('pointerup', onEnd);
    this.fireBtn.addEventListener('pointercancel', onEnd);
    this.fireBtn.addEventListener('lostpointercapture', onEnd);
  }

  private updateStickFromPoint(clientX: number, clientY: number): void {
    const rect = this.baseEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = Math.max(1, rect.width * 0.44);

    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const nx = dist > 0 ? (dx / dist) * (clamped / maxRadius) : 0;
    const ny = dist > 0 ? (dy / dist) * (clamped / maxRadius) : 0;
    const mag = Math.hypot(nx, ny);

    const input = this.getInput();
    input.joystick = { x: nx, y: ny, active: true };

    const px = nx * maxRadius;
    const py = ny * maxRadius;
    this.knobEl.style.transform = `translate(-50%, -50%) translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;

    const isAiming = mag >= JOYSTICK_DEADZONE && mag < JOYSTICK_MOVE_THRESHOLD;
    const isDriving = mag >= JOYSTICK_MOVE_THRESHOLD;
    this.baseEl.classList.add('is-active');
    this.baseEl.classList.toggle('is-aiming', isAiming);
    this.baseEl.classList.toggle('is-driving', isDriving);

    if (mag >= JOYSTICK_DEADZONE) {
      const deg = (Math.atan2(ny, nx) * 180) / Math.PI;
      this.dirEl.style.transform = `translateY(-50%) rotate(${deg.toFixed(1)}deg)`;
      this.dirEl.classList.add('visible');
    } else {
      this.dirEl.classList.remove('visible');
    }

    this.labelEl.textContent = isDriving ? 'MOVE' : isAiming ? 'AIM' : 'AIM · MOVE';
    this.labelEl.classList.toggle('is-active', isAiming || isDriving);
  }

  private releaseStick(): void {
    this.stickPointerId = null;
    const input = this.getInput();
    input.joystick = { x: 0, y: 0, active: false };
    this.knobEl.style.transform = 'translate(-50%, -50%)';
    this.dirEl.classList.remove('visible');
    this.baseEl.classList.remove('is-active', 'is-aiming', 'is-driving');
    this.labelEl.textContent = 'AIM · MOVE';
    this.labelEl.classList.remove('is-active');
  }

  private releaseFire(): void {
    this.firePointerId = null;
    const input = this.getInput();
    input.shootHeld = false;
    this.fireBtn.classList.remove('pressed');
  }

  show(): void {
    this.leftContainer.classList.remove('hidden');
    this.rightContainer.classList.remove('hidden');
    this.leftContainer.setAttribute('aria-hidden', 'false');
    this.rightContainer.setAttribute('aria-hidden', 'false');
  }

  hide(): void {
    this.reset();
    this.leftContainer.classList.add('hidden');
    this.rightContainer.classList.add('hidden');
    this.leftContainer.setAttribute('aria-hidden', 'true');
    this.rightContainer.setAttribute('aria-hidden', 'true');
  }

  setDisabled(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) this.reset();
    this.leftContainer.classList.toggle('is-disabled', disabled);
    this.rightContainer.classList.toggle('is-disabled', disabled);
    this.fireBtn.disabled = disabled;
  }

  setCooldown(ratio: number): void {
    const clamped = Math.max(0, Math.min(1, ratio));
    if (Math.abs(clamped - this.lastCooldownRatio) < 0.005) return;
    this.lastCooldownRatio = clamped;
    const offset = COOLDOWN_CIRCUMFERENCE * (1 - clamped);
    this.cooldownRing.setAttribute('stroke-dashoffset', offset.toFixed(2));
    this.fireBtn.classList.toggle('is-cooling', clamped > 0.01);
  }

  reset(): void {
    this.releaseStick();
    this.releaseFire();
  }
}
