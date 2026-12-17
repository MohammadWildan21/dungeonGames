import { DIR_TIMUR, Direction, RoomNode } from '../game/engine';

export const ROOM_SPACING = 300;
export const WALK_DURATION_SEC = 0.72;
export const FLEE_DURATION_SEC = 0.36;
export const WALL_SHAKE_SEC = 0.28;
export const DAMAGE_FLASH_SEC = 0.35;
export const SCREEN_SHAKE_SEC = 0.28;

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  kind: 'dust' | 'firefly';
}

export interface PendingArrival {
  toastText: string;
  missionBanner: string;
  hpDelta: number;
  openEnemy: { roomId: string; roomName: string; dangerLevel: number } | null;
  openShrine: {
    roomId: string;
    roomName: string;
    hpEffect: number;
    torchEffect: number;
  } | null;
  checkEnd: boolean;
}

export interface AnimatorState {
  avatarX: number;
  avatarY: number;
  facing: Direction;
  moving: boolean;
  moveFromX: number;
  moveFromY: number;
  moveToX: number;
  moveToY: number;
  moveElapsed: number;
  moveDuration: number;
  onArrive: (() => void) | null;
  wallShakeTime: number;
  screenShakeTime: number;
  screenShakeMag: number;
  damageFlashTime: number;
  walkCycle: number;
  idleTime: number;
  camX: number;
  camY: number;
  torchFlicker: number;
  darknessFade: number;
  fadingToDark: boolean;
  particles: AmbientParticle[];
}

export function roomWorldX(room: RoomNode): number {
  return room.gridX * ROOM_SPACING;
}

export function roomWorldY(room: RoomNode): number {
  return room.gridY * ROOM_SPACING;
}

function createInitialParticles(): AmbientParticle[] {
  const list: AmbientParticle[] = [];
  for (let i = 0; i < 36; i += 1) {
    const angle = (i * 137.5 * Math.PI) / 180;
    const dist = 40 + ((i * 53) % 260);
    list.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      vx: ((i % 5) - 2) * 3.5,
      vy: -4 - (i % 4) * 2.5,
      phase: i * 0.7,
      size: i % 3 === 0 ? 2 : 1.5,
      kind: i % 4 === 0 ? 'firefly' : 'dust',
    });
  }
  return list;
}

export function createAnimatorState(startRoom: RoomNode): AnimatorState {
  const sx = roomWorldX(startRoom);
  const sy = roomWorldY(startRoom);
  return {
    avatarX: sx,
    avatarY: sy,
    facing: DIR_TIMUR,
    moving: false,
    moveFromX: sx,
    moveFromY: sy,
    moveToX: sx,
    moveToY: sy,
    moveElapsed: 0,
    moveDuration: WALK_DURATION_SEC,
    onArrive: null,
    wallShakeTime: 0,
    screenShakeTime: 0,
    screenShakeMag: 0,
    damageFlashTime: 0,
    walkCycle: 0,
    idleTime: 0,
    camX: sx,
    camY: sy,
    torchFlicker: 1,
    darknessFade: 0,
    fadingToDark: false,
    particles: createInitialParticles(),
  };
}

export function startWalkAnimation(
  anim: AnimatorState,
  targetRoom: RoomNode,
  facing: Direction,
  durationSec: number,
  onArrive: () => void
): void {
  anim.moveFromX = anim.avatarX;
  anim.moveFromY = anim.avatarY;
  anim.moveToX = roomWorldX(targetRoom);
  anim.moveToY = roomWorldY(targetRoom);
  anim.moveElapsed = 0;
  anim.moveDuration = durationSec;
  anim.facing = facing;
  anim.moving = true;
  anim.onArrive = onArrive;
}

export function triggerWallBump(anim: AnimatorState, facing: Direction): void {
  anim.facing = facing;
  anim.wallShakeTime = WALL_SHAKE_SEC;
}

export function triggerDamageEffect(anim: AnimatorState): void {
  anim.screenShakeTime = SCREEN_SHAKE_SEC;
  anim.screenShakeMag = 7;
  anim.damageFlashTime = DAMAGE_FLASH_SEC;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function stepAnimator(anim: AnimatorState, rawDt: number): void {
  const dt = Math.min(rawDt, 0.05);
  anim.idleTime += dt;

  // Gentle organic torch flicker
  anim.torchFlicker =
    1 +
    Math.sin(anim.idleTime * 9.5) * 0.03 +
    Math.sin(anim.idleTime * 23.0) * 0.018;

  if (anim.wallShakeTime > 0) {
    anim.wallShakeTime = Math.max(0, anim.wallShakeTime - dt);
  }
  if (anim.screenShakeTime > 0) {
    anim.screenShakeTime = Math.max(0, anim.screenShakeTime - dt);
  }
  if (anim.damageFlashTime > 0) {
    anim.damageFlashTime = Math.max(0, anim.damageFlashTime - dt);
  }
  if (anim.fadingToDark && anim.darknessFade < 1) {
    anim.darknessFade = Math.min(1, anim.darknessFade + dt * 0.85);
  }

  if (anim.moving) {
    anim.moveElapsed += dt;
    const progress = Math.min(1, anim.moveElapsed / anim.moveDuration);
    const eased = easeInOutQuad(progress);
    anim.avatarX = anim.moveFromX + (anim.moveToX - anim.moveFromX) * eased;
    anim.avatarY = anim.moveFromY + (anim.moveToY - anim.moveFromY) * eased;
    anim.walkCycle += dt * (anim.moveDuration <= 0.45 ? 16 : 10);

    if (progress >= 1) {
      anim.avatarX = anim.moveToX;
      anim.avatarY = anim.moveToY;
      anim.moving = false;
      const cb = anim.onArrive;
      anim.onArrive = null;
      if (cb) cb();
    }
  }

  // Smooth camera lerp following avatar
  const camLerp = 1 - Math.exp(-8.5 * dt);
  anim.camX += (anim.avatarX - anim.camX) * camLerp;
  anim.camY += (anim.avatarY - anim.camY) * camLerp;

  // Lightweight ambient particles around camera
  for (let i = 0; i < anim.particles.length; i += 1) {
    const p = anim.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.phase += dt * 2.2;
    const dx = p.x - anim.camX;
    const dy = p.y - anim.camY;
    if (Math.abs(dx) > 460 || Math.abs(dy) > 340) {
      const resetAngle = (i * 97 + anim.idleTime * 19) % (Math.PI * 2);
      p.x = anim.camX + Math.cos(resetAngle) * 320;
      p.y = anim.camY + Math.sin(resetAngle) * 240;
    }
  }
}
