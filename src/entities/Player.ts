import { Tank } from './Tank';
import { moveCircleWithSlide, clampRotation } from '../core/Collision';
import { vec2, norm, angleOf, angleDiff, clamp } from '../math/Vec2';
import {
  MODERN_ROT_SPEED,
  JOYSTICK_DEADZONE,
  JOYSTICK_MOVE_THRESHOLD,
  JOYSTICK_FULL_SPEED_RADIUS,
  JOYSTICK_ROT_SPEED,
} from '../config';
import type { ControlMode, InputState } from '../types';

/**
 * The human-controlled tank.
 *
 * Classic (Robot Centered): W/S drive, A/D turn, Space shoots.
 * Modern (Field Centered): WASD move in field coordinates, the body always
 * rotates toward the mouse (clamped so it never wedges into a wall),
 * Click/Space shoots.
 * Mobile Joystick: 360° directional stick with inner aim-in-place ring.
 */
export class Player extends Tank {
  isPlayer = true;
  controlMode: ControlMode = 'classic';
  input: InputState = {
    keys: {},
    mouse: { x: 0, y: 0 },
    shoot: false,
    shootHeld: false,
    joystick: { x: 0, y: 0, active: false },
  };

  update(dt: number): void {
    super.update(dt);
    if (!this.alive) return;

    const joy = this.input.joystick;
    if (joy && joy.active) {
      const mag = Math.hypot(joy.x, joy.y);
      if (mag >= JOYSTICK_DEADZONE) {
        const target = angleOf(joy);
        if (Math.abs(angleDiff(this.angle, target)) > 1e-4) {
          this.angle = clampRotation(
            this.pos.x,
            this.pos.y,
            this.len,
            this.wid,
            this.angle,
            target,
            this.board,
            JOYSTICK_ROT_SPEED * dt,
          );
        }
        if (mag >= JOYSTICK_MOVE_THRESHOLD) {
          const throttle = clamp(
            (mag - JOYSTICK_MOVE_THRESHOLD) /
              (JOYSTICK_FULL_SPEED_RADIUS - JOYSTICK_MOVE_THRESHOLD),
            0,
            1,
          );
          const dir = norm(joy);
          const delta = vec2(dir.x * this.speed * throttle * dt, dir.y * this.speed * throttle * dt);
          this.pos = moveCircleWithSlide(this.pos, delta, this.board, this.radius);
        }
      }
    } else if (this.controlMode === 'classic') {
      const fwd = (this.input.keys['KeyW'] ? 1 : 0) - (this.input.keys['KeyS'] ? 1 : 0);
      this.moveForward(dt, fwd);
      const rot = (this.input.keys['KeyA'] ? 1 : 0) - (this.input.keys['KeyD'] ? 1 : 0);
      this.rotate(dt, rot);
    } else {
      // Field-centered movement (screen axes), diagonals normalized.
      const mx = (this.input.keys['KeyD'] ? 1 : 0) - (this.input.keys['KeyA'] ? 1 : 0);
      const my = (this.input.keys['KeyS'] ? 1 : 0) - (this.input.keys['KeyW'] ? 1 : 0);
      if (mx !== 0 || my !== 0) {
        const dir = norm(vec2(mx, my));
        const delta = vec2(dir.x * this.speed * dt, dir.y * this.speed * dt);
        this.pos = moveCircleWithSlide(this.pos, delta, this.board, this.radius);
      }
      // Aim at the mouse, but never rotate into a wall.
      const target = angleOf(vec2(this.input.mouse.x - this.pos.x, this.input.mouse.y - this.pos.y));
      if (Math.abs(angleDiff(this.angle, target)) > 1e-4) {
        this.angle = clampRotation(
          this.pos.x,
          this.pos.y,
          this.len,
          this.wid,
          this.angle,
          target,
          this.board,
          MODERN_ROT_SPEED * dt,
        );
      }
    }

    if (this.input.shoot || this.input.shootHeld) {
      this.shoot();
      this.input.shoot = false;
    }
  }
}
