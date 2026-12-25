export type GameMode = 'pve' | 'ffa' | 'first-to-x';
export type ControlMode = 'classic' | 'modern';
export type Phase = 'idle' | 'playing' | 'paused' | 'over';

export interface JoystickInput {
  /** Normalized stick offset on screen axes (+x right, +y down), magnitude in [0, 1]. */
  x: number;
  y: number;
  /** True while the virtual joystick is actively being held. */
  active: boolean;
}

export interface InputState {
  keys: Record<string, boolean>;
  mouse: { x: number; y: number };
  /** Edge-latched: set on press, consumed by the player's update. */
  shoot: boolean;
  /** Level-triggered fire button hold (mobile touch button). */
  shootHeld?: boolean;
  /** Virtual joystick state for mobile touch control. */
  joystick?: JoystickInput;
}

export interface MatchConfig {
  mode: GameMode;
  /** PvE: number of AI opponents. FFA: total number of AI tanks. */
  aiCount: number;
  controlMode: ControlMode;
  width: number;
  height: number;
  fair: boolean;
  /** Movement speed multiplier for all tanks: 1 | 4/3 | 5/3 | 2. */
  speedMultiplier: number;
  /** First-to-x only: first-to-N wins the series (ignored in other modes). */
  targetScore?: number;
}
