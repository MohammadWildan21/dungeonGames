import {
  DIR_BARAT,
  DIR_SELATAN,
  DIR_TIMUR,
  DIR_UTARA,
  DungeonGraph,
  Player,
  RoomNode,
  TYPE_ENEMY,
  TYPE_ENTRANCE,
  TYPE_EXIT,
  TYPE_HALLWAY,
  TYPE_RELIC,
  TYPE_SHRINE,
  TYPE_TRAP,
} from '../game/engine';
import {
  AnimatorState,
  DAMAGE_FLASH_SEC,
  ROOM_SPACING,
  SCREEN_SHAKE_SEC,
  roomWorldX,
  roomWorldY,
} from './animator';

const PALETTE = {
  bgDark: '#0b0d0a',
  bgMid: '#121210',
  stoneDark: '#23201c',
  stone: '#3a3630',
  stoneLight: '#524c43',
  dirt: '#26211a',
  bone: '#e6dfd3',
  torch: '#d97706',
  torchBright: '#f59e0b',
  torchCore: '#fef3c7',
  crimson: '#991b1b',
  moss: '#3f6212',
  mossBright: '#65a30d',
};

function hash2d(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawCorridorPath(
  ctx: CanvasRenderingContext2D,
  r1: RoomNode,
  r2: RoomNode
): void {
  const x1 = roomWorldX(r1);
  const y1 = roomWorldY(r1);
  const x2 = roomWorldX(r2);
  const y2 = roomWorldY(r2);
  const horiz = Math.abs(x2 - x1) > Math.abs(y2 - y1);
  const steps = 14;
  const seed = (r1.gridX * 31 + r1.gridY * 17 + r2.gridX * 13 + r2.gridY * 7) | 0;

  // Draw irregular stone border and mossy dirt floor along corridor
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const bx = x1 + (x2 - x1) * t;
    const by = y1 + (y2 - y1) * t;
    const wave = Math.sin(t * Math.PI) * ((hash2d(seed, i) - 0.5) * 18);
    const px = horiz ? bx : bx + wave;
    const py = horiz ? by + wave : by;
    const halfW = 28 + (hash2d(i, seed) * 10 - 5);

    // Outer rough stone edges
    ctx.fillStyle = PALETTE.stoneDark;
    ctx.beginPath();
    ctx.arc(px, py, halfW + 10, 0, Math.PI * 2);
    ctx.fill();

    // Inner stone/dirt path
    ctx.fillStyle = PALETTE.dirt;
    ctx.beginPath();
    ctx.arc(px, py, halfW, 0, Math.PI * 2);
    ctx.fill();

    // Stepping stone slabs deterministically placed
    if (i % 2 === 1) {
      const sx = px + (hash2d(i + 5, seed) - 0.5) * 14;
      const sy = py + (hash2d(seed, i + 9) - 0.5) * 14;
      pxRect(ctx, sx - 9, sy - 6, 18, 12, PALETTE.stone);
      pxRect(ctx, sx - 7, sy - 5, 14, 3, PALETTE.stoneLight);
    }
  }
}

function drawCorridorStub(
  ctx: CanvasRenderingContext2D,
  fromRoom: RoomNode,
  toRoom: RoomNode
): void {
  const x1 = roomWorldX(fromRoom);
  const y1 = roomWorldY(fromRoom);
  const x2 = roomWorldX(toRoom);
  const y2 = roomWorldY(toRoom);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const stubSteps = 5;
  const seed = (fromRoom.gridX * 37 + fromRoom.gridY * 19 + toRoom.gridX * 11) | 0;

  for (let i = 2; i <= stubSteps + 1; i += 1) {
    const tDist = i * 22;
    const px = x1 + ux * tDist;
    const py = y1 + uy * tDist;
    const halfW = 26 - (i - 2) * 2;
    const stepShade = i - 2;
    ctx.fillStyle = stepShade >= 3 ? '#13120f' : PALETTE.stoneDark;
    ctx.beginPath();
    ctx.arc(px, py, halfW + 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = stepShade >= 4 ? '#151411' : stepShade >= 2 ? '#1d1a15' : PALETTE.dirt;
    ctx.beginPath();
    ctx.arc(px, py, halfW, 0, Math.PI * 2);
    ctx.fill();

    if (i % 2 === 0 && stepShade < 4) {
      const sx = px + (hash2d(i + 3, seed) - 0.5) * 10;
      const sy = py + (hash2d(seed, i + 7) - 0.5) * 10;
      pxRect(ctx, sx - 8, sy - 5, 16, 10, stepShade >= 2 ? PALETTE.stoneDark : PALETTE.stone);
      if (stepShade < 2) {
        pxRect(ctx, sx - 6, sy - 4, 12, 2, PALETTE.stoneLight);
      }
    }
  }
}

function isAngleNearPassage(
  graph: DungeonGraph,
  room: RoomNode,
  angle: number
): boolean {
  let p = graph.getPassages(room.roomId);
  while (p !== null) {
    const target = graph.findRoom(p.targetRoomId);
    if (target !== null) {
      const pa = Math.atan2(
        roomWorldY(target) - roomWorldY(room),
        roomWorldX(target) - roomWorldX(room)
      );
      let diff = Math.abs(angle - pa);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 0.52) return true;
    }
    p = p.next;
  }
  return false;
}

function drawRoomClearing(
  ctx: CanvasRenderingContext2D,
  graph: DungeonGraph,
  room: RoomNode
): void {
  const cx = roomWorldX(room);
  const cy = roomWorldY(room);
  const seed = room.gridX * 73 + room.gridY * 139;

  // Outer irregular rocky rim
  ctx.fillStyle = PALETTE.stoneDark;
  ctx.beginPath();
  const points = 12;
  for (let i = 0; i < points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const rad = 92 + (hash2d(seed + i, i * 3) - 0.5) * 20;
    const vx = cx + Math.cos(a) * rad;
    const vy = cy + Math.sin(a) * (rad * 0.85);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();

  // Floor clearing
  ctx.fillStyle = PALETTE.dirt;
  ctx.beginPath();
  for (let i = 0; i < points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const rad = 76 + (hash2d(i * 5, seed + i) - 0.5) * 14;
    const vx = cx + Math.cos(a) * rad;
    const vy = cy + Math.sin(a) * (rad * 0.85);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();

  // Procedural cracked stone tiles & moss tufts on floor
  for (let k = 0; k < 10; k += 1) {
    const a = hash2d(seed, k * 11) * Math.PI * 2;
    const d = 18 + hash2d(k * 7, seed) * 46;
    const tx = cx + Math.cos(a) * d;
    const ty = cy + Math.sin(a) * d * 0.8;
    const w = 12 + (k % 3) * 4;
    const h = 9 + (k % 2) * 3;
    pxRect(ctx, tx - w / 2, ty - h / 2, w, h, PALETTE.stone);
    if (k % 3 === 0) {
      pxRect(ctx, tx - 4, ty - 2, 6, 4, PALETTE.moss);
    }
  }

  // Deterministic surrounding forest-dungeon props (roots, dead trees, boulders, bushes), avoiding corridor mouths
  for (let d = 0; d < 10; d += 1) {
    const a = (d / 10) * Math.PI * 2 + (hash2d(seed, d + 40) - 0.5) * 0.25;
    if (isAngleNearPassage(graph, room, a)) continue;
    const dist = 104 + hash2d(d + 20, seed) * 26;
    const dx = cx + Math.cos(a) * dist;
    const dy = cy + Math.sin(a) * dist * 0.88;
    const kind = d % 4;
    if (kind === 0) {
      // Dead gnarled tree trunk & branches
      pxRect(ctx, dx - 4, dy - 16, 8, 22, '#2a221b');
      pxRect(ctx, dx - 12, dy - 14, 10, 3, '#2a221b');
      pxRect(ctx, dx + 2, dy - 18, 9, 3, '#2a221b');
      pxRect(ctx, dx - 7, dy + 4, 14, 4, PALETTE.moss);
    } else if (kind === 1) {
      // Mossy rock cluster
      pxRect(ctx, dx - 10, dy - 6, 20, 14, PALETTE.stone);
      pxRect(ctx, dx - 7, dy - 8, 12, 5, PALETTE.stoneLight);
      pxRect(ctx, dx - 8, dy + 2, 9, 4, PALETTE.moss);
    } else if (kind === 2) {
      // Dark bush
      pxRect(ctx, dx - 11, dy - 7, 22, 12, '#1f330b');
      pxRect(ctx, dx - 7, dy - 11, 14, 8, PALETTE.moss);
    } else {
      // Twisted root
      pxRect(ctx, dx - 12, dy - 2, 24, 4, '#2d241c');
      pxRect(ctx, dx - 4, dy + 2, 12, 3, '#231b15');
    }
  }
}

function drawRoomProps(
  ctx: CanvasRenderingContext2D,
  room: RoomNode,
  player: Player,
  time: number
): void {
  const cx = roomWorldX(room);
  const cy = roomWorldY(room);

  if (room.roomType === TYPE_ENTRANCE) {
    // Stone archway
    pxRect(ctx, cx - 34, cy - 52, 12, 32, PALETTE.stoneLight);
    pxRect(ctx, cx + 22, cy - 52, 12, 32, PALETTE.stoneLight);
    pxRect(ctx, cx - 38, cy - 60, 76, 12, PALETTE.stone);
    pxRect(ctx, cx - 22, cy - 56, 44, 6, PALETTE.moss);
    return;
  }

  if (room.roomType === TYPE_HALLWAY) {
    // Extinguished iron sconce
    pxRect(ctx, cx - 26, cy - 38, 6, 18, PALETTE.stoneLight);
    pxRect(ctx, cx - 29, cy - 42, 12, 6, PALETTE.stone);
    return;
  }

  if (room.roomType === TYPE_TRAP) {
    // Pressure plate and spikes
    pxRect(ctx, cx - 20, cy - 14, 40, 28, PALETTE.stone);
    pxRect(ctx, cx - 16, cy - 10, 32, 20, PALETTE.stoneDark);
    const spikeColor = room.cleared ? PALETTE.stoneLight : PALETTE.bone;
    for (let sx = -12; sx <= 12; sx += 12) {
      for (let sy = -6; sy <= 6; sy += 12) {
        pxRect(ctx, cx + sx - 2, cy + sy - 5, 4, 8, spikeColor);
        pxRect(ctx, cx + sx - 1, cy + sy - 7, 2, 3, PALETTE.crimson);
      }
    }
    return;
  }

  if (room.roomType === TYPE_ENEMY) {
    if (room.cleared) return;
    // Shadowy creature silhouette with bobbing motion
    const bob = Math.sin(time * 4.5) * 2;
    const ex = cx + 22;
    const ey = cy - 18 + bob;
    pxRect(ctx, ex - 14, ey + 14, 28, 6, 'rgba(0,0,0,0.45)');
    pxRect(ctx, ex - 12, ey - 10, 24, 24, '#181412');
    pxRect(ctx, ex - 15, ey - 16, 6, 8, '#29221e');
    pxRect(ctx, ex + 9, ey - 16, 6, 8, '#29221e');
    pxRect(ctx, ex - 16, ey - 4, 32, 12, '#221b18');
    // Dull crimson eyes
    pxRect(ctx, ex - 7, ey - 5, 4, 3, PALETTE.crimson);
    pxRect(ctx, ex + 3, ey - 5, 4, 3, PALETTE.crimson);
    return;
  }

  if (room.roomType === TYPE_SHRINE) {
    // Altar with soft moss-green glow
    const pulse = 0.55 + Math.sin(time * 2.8) * 0.2;
    if (!room.cleared) {
      ctx.fillStyle = `rgba(101, 163, 13, ${pulse * 0.28})`;
      ctx.beginPath();
      ctx.arc(cx, cy - 26, 36, 0, Math.PI * 2);
      ctx.fill();
    }
    pxRect(ctx, cx - 22, cy - 34, 44, 14, PALETTE.stoneLight);
    pxRect(ctx, cx - 16, cy - 20, 32, 12, PALETTE.stone);
    pxRect(
      ctx,
      cx - 8,
      cy - 40,
      16,
      6,
      room.cleared ? PALETTE.stone : PALETTE.mossBright
    );
    return;
  }

  if (room.roomType === TYPE_RELIC) {
    // Stone pedestal positioned slightly right of room center so avatar does not occlude it
    const px = cx + 24;
    const py = cy - 12;
    pxRect(ctx, px - 12, py - 18, 24, 16, PALETTE.stoneLight);
    pxRect(ctx, px - 16, py - 4, 32, 7, PALETTE.stone);
    if (!room.cleared) {
      const shimmer = 0.65 + Math.sin(time * 4) * 0.25;
      ctx.fillStyle = `rgba(217, 119, 6, ${shimmer * 0.35})`;
      ctx.beginPath();
      ctx.arc(px, py - 26, 24, 0, Math.PI * 2);
      ctx.fill();
      pxRect(ctx, px - 6, py - 32, 12, 12, PALETTE.torchBright);
      pxRect(ctx, px - 3, py - 29, 6, 7, PALETTE.torchCore);
    }
    return;
  }

  if (room.roomType === TYPE_EXIT) {
    const unlocked = player.relics.size() >= player.relicsNeeded;
    // Heavy iron dungeon gate
    pxRect(ctx, cx - 32, cy - 60, 64, 54, PALETTE.stone);
    pxRect(ctx, cx - 24, cy - 52, 48, 46, unlocked ? '#1c1917' : '#262320');
    if (unlocked) {
      // Warm shaft of escape light
      ctx.fillStyle = 'rgba(230, 223, 211, 0.32)';
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 52);
      ctx.lineTo(cx + 10, cy - 52);
      ctx.lineTo(cx + 26, cy + 16);
      ctx.lineTo(cx - 26, cy + 16);
      ctx.closePath();
      ctx.fill();
      pxRect(ctx, cx - 8, cy - 50, 16, 44, PALETTE.bone);
    } else {
      // Iron bars + chains + padlock
      for (let bx = -18; bx <= 18; bx += 9) {
        pxRect(ctx, cx + bx - 1, cy - 52, 3, 46, '#44403c');
      }
      pxRect(ctx, cx - 24, cy - 30, 48, 4, '#57534e');
      pxRect(ctx, cx - 6, cy - 33, 12, 12, PALETTE.torch);
      pxRect(ctx, cx - 2, cy - 29, 4, 4, PALETTE.bgDark);
    }
  }
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  anim: AnimatorState,
  player: Player
): void {
  const shakeOffset =
    anim.wallShakeTime > 0 ? Math.sin(anim.wallShakeTime * 48) * 5 : 0;
  const bob = anim.moving
    ? Math.abs(Math.sin(anim.walkCycle)) * -4
    : Math.sin(anim.idleTime * 2.5) * 1.1;

  const ax = anim.avatarX + shakeOffset;
  const ay = anim.avatarY + bob;
  const stepFrame = Math.floor(anim.walkCycle / Math.PI) % 2;
  const stride = anim.moving ? (stepFrame === 0 ? 3 : -3) : 0;

  // Ground shadow under feet
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.ellipse(anim.avatarX + shakeOffset, anim.avatarY + 13, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boots / legs (animated stride)
  pxRect(ctx, ax - 7, ay + 6 + (stride > 0 ? -2 : 0), 5, 7, '#1c1917');
  pxRect(ctx, ax + 2, ay + 6 + (stride < 0 ? -2 : 0), 5, 7, '#1c1917');

  // Tunic / Cloak body
  pxRect(ctx, ax - 9, ay - 6, 18, 13, '#292524');
  pxRect(ctx, ax - 6, ay - 5, 12, 11, PALETTE.moss);
  pxRect(ctx, ax - 9, ay + 3, 18, 3, PALETTE.stoneLight);

  // Hooded Head
  pxRect(ctx, ax - 8, ay - 20, 16, 15, '#1f2937');
  pxRect(ctx, ax - 6, ay - 22, 12, 4, '#334155');

  if (anim.facing === DIR_UTARA) {
    // Back of hood facing north
    pxRect(ctx, ax - 6, ay - 18, 12, 12, '#1e293b');
  } else if (anim.facing === DIR_SELATAN) {
    // Face + eyes facing south
    pxRect(ctx, ax - 5, ay - 15, 10, 8, PALETTE.bone);
    pxRect(ctx, ax - 4, ay - 12, 2, 2, '#1c1917');
    pxRect(ctx, ax + 2, ay - 12, 2, 2, '#1c1917');
  } else if (anim.facing === DIR_BARAT) {
    // Profile facing left
    pxRect(ctx, ax - 6, ay - 15, 7, 8, PALETTE.bone);
    pxRect(ctx, ax - 5, ay - 12, 2, 2, '#1c1917');
  } else {
    // Profile facing right
    pxRect(ctx, ax - 1, ay - 15, 7, 8, PALETTE.bone);
    pxRect(ctx, ax + 3, ay - 12, 2, 2, '#1c1917');
  }

  // Torch held in hand oriented by facing
  if (player.torch > 0) {
    let tx = ax + 11;
    let ty = ay - 4;
    if (anim.facing === DIR_BARAT) {
      tx = ax - 13;
    } else if (anim.facing === DIR_UTARA) {
      tx = ax + 10;
      ty = ay - 8;
    }
    pxRect(ctx, tx - 1, ty, 3, 10, '#78350f');
    const flickerH = Math.round(3 + anim.torchFlicker * 3);
    pxRect(ctx, tx - 3, ty - flickerH, 7, flickerH, PALETTE.torch);
    pxRect(ctx, tx - 1, ty - flickerH + 1, 3, Math.max(2, flickerH - 2), PALETTE.torchCore);
  }
}

function drawSurroundingEnvironment(
  ctx: CanvasRenderingContext2D,
  camX: number,
  camY: number,
  width: number,
  height: number
): void {
  // Deterministic moss/stone speckles across dark floor outside rooms
  const cell = 120;
  const startCol = Math.floor((camX - width / 2) / cell) - 1;
  const endCol = Math.ceil((camX + width / 2) / cell) + 1;
  const startRow = Math.floor((camY - height / 2) / cell) - 1;
  const endRow = Math.ceil((camY + height / 2) / cell) + 1;

  for (let row = startRow; row <= endRow; row += 1) {
    for (let col = startCol; col <= endCol; col += 1) {
      const h = hash2d(col, row);
      const px = col * cell + h * 90;
      const py = row * cell + hash2d(row, col) * 90;
      if (h > 0.65) {
        pxRect(ctx, px, py, 6, 4, '#1b2412');
      } else if (h < 0.25) {
        pxRect(ctx, px, py, 5, 5, '#191714');
      }
    }
  }
}

export function renderDungeonScene(
  canvas: HTMLCanvasElement,
  graph: DungeonGraph,
  player: Player,
  anim: AnimatorState,
  displayTorch: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;
  ctx.imageSmoothingEnabled = false;

  // Base very dark forest-dungeon canvas
  ctx.fillStyle = PALETTE.bgDark;
  ctx.fillRect(0, 0, width, height);

  const shakeX =
    anim.screenShakeTime > 0
      ? (Math.sin(anim.screenShakeTime * 60) *
          anim.screenShakeMag *
          (anim.screenShakeTime / SCREEN_SHAKE_SEC))
      : 0;
  const shakeY =
    anim.screenShakeTime > 0
      ? (Math.cos(anim.screenShakeTime * 52) *
          anim.screenShakeMag *
          (anim.screenShakeTime / SCREEN_SHAKE_SEC))
      : 0;

  const offsetX = Math.round(width / 2 - anim.camX + shakeX);
  const offsetY = Math.round(height / 2 - anim.camY + shakeY);

  ctx.save();
  ctx.translate(offsetX, offsetY);

  drawSurroundingEnvironment(ctx, anim.camX, anim.camY, width, height);

  // 1. Draw corridors between visited rooms, plus open stubs toward unvisited neighbors
  let r = graph.traverseRooms();
  while (r !== null) {
    if (r.visited) {
      let p = graph.getPassages(r.roomId);
      while (p !== null) {
        const target = graph.findRoom(p.targetRoomId);
        if (target !== null) {
          if (target.visited && r.roomId < target.roomId) {
            drawCorridorPath(ctx, r, target);
          } else if (!target.visited) {
            drawCorridorStub(ctx, r, target);
          }
        }
        p = p.next;
      }
    }
    r = r.nextRoom;
  }

  // 2. Draw visited room clearings & props
  r = graph.traverseRooms();
  while (r !== null) {
    if (r.visited) {
      drawRoomClearing(ctx, graph, r);
      drawRoomProps(ctx, r, player, anim.idleTime);
    }
    r = r.nextRoom;
  }

  // 3. Draw ambient dust & subtle fireflies
  for (let i = 0; i < anim.particles.length; i += 1) {
    const pt = anim.particles[i];
    const alpha = 0.25 + Math.sin(pt.phase) * 0.2;
    ctx.fillStyle =
      pt.kind === 'firefly'
        ? `rgba(101, 163, 13, ${Math.max(0.08, alpha)})`
        : `rgba(230, 223, 211, ${Math.max(0.05, alpha * 0.5)})`;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }

  // 4. Draw pixel-art avatar
  drawAvatar(ctx, anim, player);

  ctx.restore();

  // 5. Dynamic Torch Darkness & Fog-of-War Mask
  const avatarScreenX = anim.avatarX + offsetX;
  const avatarScreenY = anim.avatarY + offsetY - 8;

  const torchRatio = Math.max(0, Math.min(1, displayTorch / player.maxTorch));
  const lowTorchPenalty = displayTorch < 5 ? Math.sin(anim.idleTime * 19) * 10 : 0;
  const baseRadius =
    displayTorch <= 0
      ? Math.max(0, 65 * (1 - anim.darknessFade))
      : 82 + torchRatio * 230 + lowTorchPenalty;
  const lightRadius = Math.max(0, baseRadius * anim.torchFlicker);
  const shroudAlpha = displayTorch <= 0 ? 0.85 + anim.darknessFade * 0.15 : 0.84;

  if (lightRadius > 2) {
    const grad = ctx.createRadialGradient(
      avatarScreenX,
      avatarScreenY,
      lightRadius * 0.14,
      avatarScreenX,
      avatarScreenY,
      lightRadius
    );
    if (displayTorch > 0) {
      grad.addColorStop(0, 'rgba(217, 119, 6, 0.12)');
      grad.addColorStop(0.32, 'rgba(217, 119, 6, 0.03)');
    } else {
      grad.addColorStop(0, 'rgba(8, 10, 8, 0)');
    }
    grad.addColorStop(0.6, `rgba(8, 10, 8, ${(shroudAlpha * 0.25).toFixed(3)})`);
    grad.addColorStop(1, `rgba(8, 10, 8, ${shroudAlpha.toFixed(3)})`);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = `rgba(8, 10, 8, ${shroudAlpha.toFixed(3)})`;
  }
  ctx.fillRect(0, 0, width, height);

  // Brief thin red damage flash on HP loss
  if (anim.damageFlashTime > 0) {
    const flashAlpha = (anim.damageFlashTime / DAMAGE_FLASH_SEC) * 0.28;
    ctx.strokeStyle = `rgba(153, 27, 27, ${flashAlpha * 2.2})`;
    ctx.lineWidth = 24;
    ctx.strokeRect(0, 0, width, height);
    ctx.fillStyle = `rgba(153, 27, 27, ${flashAlpha * 0.4})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Silence unused constant lint if ROOM_SPACING is imported for world ref
  void ROOM_SPACING;
}
