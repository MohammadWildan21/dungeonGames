export const DIR_UTARA = 'UTARA' as const;
export const DIR_SELATAN = 'SELATAN' as const;
export const DIR_TIMUR = 'TIMUR' as const;
export const DIR_BARAT = 'BARAT' as const;

export type Direction =
  | typeof DIR_UTARA
  | typeof DIR_SELATAN
  | typeof DIR_TIMUR
  | typeof DIR_BARAT;

export const TYPE_ENTRANCE = 'ENTRANCE' as const;
export const TYPE_HALLWAY = 'HALLWAY' as const;
export const TYPE_TRAP = 'TRAP' as const;
export const TYPE_ENEMY = 'ENEMY' as const;
export const TYPE_SHRINE = 'SHRINE' as const;
export const TYPE_RELIC = 'RELIC' as const;
export const TYPE_EXIT = 'EXIT' as const;

export type RoomType =
  | typeof TYPE_ENTRANCE
  | typeof TYPE_HALLWAY
  | typeof TYPE_TRAP
  | typeof TYPE_ENEMY
  | typeof TYPE_SHRINE
  | typeof TYPE_RELIC
  | typeof TYPE_EXIT;

export const ACTION_LOG_MAX = 4;
export const MAX_NOTE_LEN = 30;
export const DEFAULT_PLAYER_NAME = 'Pengembara';
export const MAX_PLAYER_NAME_LEN = 12;
export const DEFAULT_HP = 100;
export const DEFAULT_TORCH = 20;
export const RELICS_NEEDED = 2;
export const START_ROOM_ID = 'R1';

export const TRAP_CHANCE = 0.6;
export const ENEMY_DMG_MIN = 3;
export const ENEMY_DMG_MAX = 6;
export const ENEMY_REWARD_TORCH = 2;
export const ENEMY_SCORE_MULT = 10;
export const FLEE_HP_COST = 5;
export const FLEE_TORCH_COST = 1;
export const BACKTRACK_TORCH_COST = 1;
export const RELIC_SCORE = 25;

export type GameOutcome = 'LANJUT' | 'MENANG' | 'KALAH_HP' | 'KALAH_TORCH';

export type PendingEvent =
  | { kind: 'NONE' }
  | { kind: 'ENEMY'; roomId: string; roomName: string; dangerLevel: number }
  | {
      kind: 'SHRINE';
      roomId: string;
      roomName: string;
      hpEffect: number;
      torchEffect: number;
    };

export function oppositeDirection(direction: Direction): Direction {
  if (direction === DIR_UTARA) return DIR_SELATAN;
  if (direction === DIR_SELATAN) return DIR_UTARA;
  if (direction === DIR_TIMUR) return DIR_BARAT;
  return DIR_TIMUR;
}

export class StackNode {
  data: string;
  next: StackNode | null;
  constructor(data: string, next: StackNode | null = null) {
    this.data = data;
    this.next = next;
  }
}

export class HistoryStack {
  top: StackNode | null = null;
  count = 0;

  push(data: string): void {
    const node = new StackNode(data, this.top);
    this.top = node;
    this.count += 1;
  }

  pop(): string | null {
    if (this.top === null) return null;
    const node = this.top;
    this.top = node.next;
    this.count -= 1;
    return node.data;
  }

  peek(): string | null {
    return this.top ? this.top.data : null;
  }

  isEmpty(): boolean {
    return this.top === null;
  }

  size(): number {
    return this.count;
  }

  traverse(): string {
    if (this.top === null) return '(kosong)';
    let result = '';
    let node: StackNode | null = this.top;
    while (node !== null) {
      result = result === '' ? node.data : `${result} -> ${node.data}`;
      node = node.next;
    }
    return result;
  }
}

export class RelicStack extends HistoryStack {}

export class QueueNode {
  data: string;
  next: QueueNode | null;
  constructor(data: string, next: QueueNode | null = null) {
    this.data = data;
    this.next = next;
  }
}

export class SimpleQueue {
  front: QueueNode | null = null;
  rear: QueueNode | null = null;
  count = 0;

  enqueue(data: string): void {
    const node = new QueueNode(data, null);
    if (this.rear === null) {
      this.front = node;
      this.rear = node;
    } else {
      this.rear.next = node;
      this.rear = node;
    }
    this.count += 1;
  }

  dequeue(): string | null {
    if (this.front === null) return null;
    const node = this.front;
    this.front = node.next;
    if (this.front === null) {
      this.rear = null;
    }
    this.count -= 1;
    return node.data;
  }

  isEmpty(): boolean {
    return this.front === null;
  }

  size(): number {
    return this.count;
  }
}

export class LogNode {
  message: string;
  next: LogNode | null;
  constructor(message: string, next: LogNode | null = null) {
    this.message = message;
    this.next = next;
  }
}

export class ActionLog {
  head: LogNode | null = null;
  tail: LogNode | null = null;
  count = 0;
  capacity: number;

  constructor(capacity = ACTION_LOG_MAX) {
    this.capacity = capacity;
  }

  add(message: string): void {
    const node = new LogNode(message, null);
    if (this.tail === null) {
      this.head = node;
      this.tail = node;
    } else {
      this.tail.next = node;
      this.tail = node;
    }
    this.count += 1;
    while (this.count > this.capacity && this.head !== null) {
      this.head = this.head.next;
      this.count -= 1;
      if (this.head === null) {
        this.tail = null;
      }
    }
  }

  render(): string {
    if (this.head === null) return '';
    let out = '';
    let node: LogNode | null = this.head;
    while (node !== null) {
      const line = `> ${node.message}`;
      out = out === '' ? line : `${out}\n${line}`;
      node = node.next;
    }
    return out;
  }
}

export class PassageNode {
  targetRoomId: string;
  direction: Direction;
  torchCost: number;
  next: PassageNode | null;
  constructor(
    targetRoomId: string,
    direction: Direction,
    torchCost: number,
    next: PassageNode | null = null
  ) {
    this.targetRoomId = targetRoomId;
    this.direction = direction;
    this.torchCost = torchCost;
    this.next = next;
  }
}

export class RoomNode {
  roomId: string;
  name: string;
  roomType: RoomType;
  description: string;
  visited = false;
  cleared = false;
  dangerLevel: number;
  relicName: string | null;
  hpEffect: number;
  torchEffect: number;
  note = '';
  gridX: number;
  gridY: number;
  adjHead: PassageNode | null = null;
  nextRoom: RoomNode | null = null;

  constructor(params: {
    roomId: string;
    name: string;
    roomType: RoomType;
    description: string;
    dangerLevel?: number;
    relicName?: string | null;
    hpEffect?: number;
    torchEffect?: number;
    gridX?: number;
    gridY?: number;
  }) {
    this.roomId = params.roomId;
    this.name = params.name;
    this.roomType = params.roomType;
    this.description = params.description;
    this.dangerLevel = params.dangerLevel ?? 0;
    this.relicName = params.relicName ?? null;
    this.hpEffect = params.hpEffect ?? 0;
    this.torchEffect = params.torchEffect ?? 0;
    this.gridX = params.gridX ?? 0;
    this.gridY = params.gridY ?? 0;
  }
}

export class VisitNode {
  roomId: string;
  dist: number;
  parentId: string | null;
  next: VisitNode | null;
  constructor(
    roomId: string,
    dist: number,
    parentId: string | null,
    next: VisitNode | null = null
  ) {
    this.roomId = roomId;
    this.dist = dist;
    this.parentId = parentId;
    this.next = next;
  }
}

export class DungeonGraph {
  head: RoomNode | null = null;
  roomCount = 0;

  addRoom(params: {
    roomId: string;
    name: string;
    roomType: RoomType;
    description: string;
    dangerLevel?: number;
    relicName?: string | null;
    hpEffect?: number;
    torchEffect?: number;
    gridX?: number;
    gridY?: number;
  }): RoomNode {
    if (this.findRoom(params.roomId) !== null) {
      throw new Error(`room_id duplikat: ${params.roomId}`);
    }
    const newRoom = new RoomNode(params);
    if (this.head === null) {
      this.head = newRoom;
    } else {
      let curr = this.head;
      while (curr.nextRoom !== null) {
        curr = curr.nextRoom;
      }
      curr.nextRoom = newRoom;
    }
    this.roomCount += 1;
    return newRoom;
  }

  private hasDirection(room: RoomNode, direction: Direction): boolean {
    let p = room.adjHead;
    while (p !== null) {
      if (p.direction === direction) return true;
      p = p.next;
    }
    return false;
  }

  private appendPassage(
    room: RoomNode,
    targetRoomId: string,
    direction: Direction,
    cost: number
  ): void {
    const node = new PassageNode(targetRoomId, direction, cost, null);
    if (room.adjHead === null) {
      room.adjHead = node;
    } else {
      let curr = room.adjHead;
      while (curr.next !== null) {
        curr = curr.next;
      }
      curr.next = node;
    }
  }

  addPassage(
    fromId: string,
    toId: string,
    direction: Direction,
    cost: number,
    bidirectional = true
  ): void {
    const fromRoom = this.findRoom(fromId);
    const toRoom = this.findRoom(toId);
    if (fromRoom === null || toRoom === null) {
      throw new Error('Ruangan asal atau tujuan tidak ditemukan.');
    }
    if (this.hasDirection(fromRoom, direction)) {
      throw new Error(`Arah ${direction} sudah dipakai di ${fromId}`);
    }
    const revDir = oppositeDirection(direction);
    if (bidirectional && this.hasDirection(toRoom, revDir)) {
      throw new Error(`Arah kebalikan ${revDir} sudah dipakai di ${toId}`);
    }
    this.appendPassage(fromRoom, toId, direction, cost);
    if (bidirectional) {
      this.appendPassage(toRoom, fromId, revDir, cost);
    }
  }

  findRoom(roomId: string): RoomNode | null {
    let curr = this.head;
    while (curr !== null) {
      if (curr.roomId === roomId) return curr;
      curr = curr.nextRoom;
    }
    return null;
  }

  getPassages(roomId: string): PassageNode | null {
    const room = this.findRoom(roomId);
    return room ? room.adjHead : null;
  }

  traverseRooms(): RoomNode | null {
    return this.head;
  }

  updateNote(roomId: string, text: string): boolean {
    const room = this.findRoom(roomId);
    if (room === null) return false;
    room.note = text.slice(0, MAX_NOTE_LEN);
    return true;
  }
}

export class Player {
  name: string;
  avatar = '@';
  facing: Direction = DIR_TIMUR;
  hp = DEFAULT_HP;
  maxHp = DEFAULT_HP;
  torch = DEFAULT_TORCH;
  maxTorch = DEFAULT_TORCH;
  relicsNeeded = RELICS_NEEDED;
  currentRoomId = START_ROOM_ID;
  score = 0;
  steps = 0;
  relics = new RelicStack();

  constructor(name = DEFAULT_PLAYER_NAME) {
    const cleaned = name.trim();
    this.name = (cleaned === '' ? DEFAULT_PLAYER_NAME : cleaned).slice(
      0,
      MAX_PLAYER_NAME_LEN
    );
  }
}

export function clamp(val: number, low: number, high: number): number {
  if (val < low) return low;
  if (val > high) return high;
  return val;
}

export function createSeededRng(seedInput?: string): () => number {
  const trimmed = (seedInput ?? '').trim();
  let state = 0;
  if (trimmed !== '' && /^-?\d+$/.test(trimmed)) {
    state = Number.parseInt(trimmed, 10) >>> 0;
  } else {
    state = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDefaultDungeon(graph: DungeonGraph): DungeonGraph {
  const r1 = graph.addRoom({
    roomId: 'R1',
    name: 'Gerbang Masuk',
    roomType: TYPE_ENTRANCE,
    description: 'Gerbang batu tua menjadi titik awal perjalanan di dalam dungeon.',
    gridX: 0,
    gridY: 1,
  });
  r1.visited = true;
  r1.cleared = true;

  graph.addRoom({
    roomId: 'R2',
    name: 'Lorong Utama',
    roomType: TYPE_HALLWAY,
    description: 'Koridor bercabang dengan bekas langkah petualang terdahulu.',
    gridX: 1,
    gridY: 1,
  });
  graph.addRoom({
    roomId: 'R3',
    name: 'Ruang Jebakan',
    roomType: TYPE_TRAP,
    description: 'Lantai berubin retak dengan celah panah tersembunyi di dinding.',
    dangerLevel: 2,
    hpEffect: 15,
    gridX: 1,
    gridY: 0,
  });
  graph.addRoom({
    roomId: 'R4',
    name: 'Barak Penjaga',
    roomType: TYPE_ENEMY,
    description: 'Pos jaga gelap tempat makhluk penjaga berpatroli.',
    dangerLevel: 2,
    gridX: 2,
    gridY: 1,
  });
  graph.addRoom({
    roomId: 'R5',
    name: 'Kuil Tua',
    roomType: TYPE_SHRINE,
    description: 'Altar batu bercahaya redup yang memancarkan ketenangan.',
    hpEffect: 20,
    torchEffect: 5,
    gridX: 1,
    gridY: 2,
  });
  graph.addRoom({
    roomId: 'R6',
    name: 'Ruang Relic Perak',
    roomType: TYPE_RELIC,
    description: 'Ruangan berdebu dengan tumpuan marmer yang berkilau perak.',
    relicName: 'Piala Perak',
    gridX: 2,
    gridY: 0,
  });
  graph.addRoom({
    roomId: 'R7',
    name: 'Persimpangan Gelap',
    roomType: TYPE_HALLWAY,
    description: 'Persimpangan dingin yang mengarah ke beberapa ruang terdalam.',
    gridX: 3,
    gridY: 1,
  });
  graph.addRoom({
    roomId: 'R8',
    name: 'Ruang Relic Emas',
    roomType: TYPE_RELIC,
    description: 'Kubah kuno tempat mahkota keemasan tersimpan di atas altar.',
    relicName: 'Mahkota Emas',
    gridX: 3,
    gridY: 0,
  });
  graph.addRoom({
    roomId: 'R9',
    name: 'Gua Penjaga',
    roomType: TYPE_ENEMY,
    description: 'Gua lembap yang dijaga monster buas bertubuh besar.',
    dangerLevel: 3,
    gridX: 3,
    gridY: 2,
  });
  graph.addRoom({
    roomId: 'R10',
    name: 'Ruang Relic Giok',
    roomType: TYPE_RELIC,
    description: 'Relung batu hijau tempat artefak giok kuno diletakkan.',
    relicName: 'Cakram Giok',
    gridX: 2,
    gridY: 2,
  });
  graph.addRoom({
    roomId: 'R11',
    name: 'Gerbang Keluar',
    roomType: TYPE_EXIT,
    description: 'Pintu raksasa bertatahkan simbol relic menuju dunia luar.',
    gridX: 4,
    gridY: 1,
  });
  graph.addRoom({
    roomId: 'R12',
    name: 'Lorong Buntu',
    roomType: TYPE_HALLWAY,
    description: 'Ujung lorong sempit yang tertutup runtuhan batu besar.',
    gridX: 0,
    gridY: 2,
  });

  graph.addPassage('R1', 'R2', DIR_TIMUR, 1, true);
  graph.addPassage('R2', 'R3', DIR_UTARA, 2, true);
  graph.addPassage('R2', 'R4', DIR_TIMUR, 1, true);
  graph.addPassage('R2', 'R5', DIR_SELATAN, 2, true);
  graph.addPassage('R3', 'R6', DIR_TIMUR, 2, true);
  graph.addPassage('R4', 'R6', DIR_UTARA, 2, true);
  graph.addPassage('R4', 'R7', DIR_TIMUR, 1, true);
  graph.addPassage('R6', 'R8', DIR_TIMUR, 2, true);
  graph.addPassage('R7', 'R8', DIR_UTARA, 2, true);
  graph.addPassage('R7', 'R9', DIR_SELATAN, 2, true);
  graph.addPassage('R7', 'R11', DIR_TIMUR, 2, true);
  graph.addPassage('R5', 'R10', DIR_TIMUR, 3, true);
  graph.addPassage('R9', 'R10', DIR_BARAT, 2, true);
  graph.addPassage('R5', 'R12', DIR_BARAT, 1, true);
  return graph;
}

function visitContains(visitHead: VisitNode | null, roomId: string): boolean {
  let curr = visitHead;
  while (curr !== null) {
    if (curr.roomId === roomId) return true;
    curr = curr.next;
  }
  return false;
}

function visitFind(visitHead: VisitNode | null, roomId: string): VisitNode | null {
  let curr = visitHead;
  while (curr !== null) {
    if (curr.roomId === roomId) return curr;
    curr = curr.next;
  }
  return null;
}

export function validateDungeon(graph: DungeonGraph): boolean {
  if (graph.roomCount === 0) return false;
  if (graph.findRoom(START_ROOM_ID) === null) return false;

  let room = graph.traverseRooms();
  while (room !== null) {
    let p1 = room.adjHead;
    while (p1 !== null) {
      let p2 = p1.next;
      while (p2 !== null) {
        if (p1.direction === p2.direction) return false;
        p2 = p2.next;
      }
      const target = graph.findRoom(p1.targetRoomId);
      if (target === null) return false;
      const revDir = oppositeDirection(p1.direction);
      let tp = target.adjHead;
      let foundRev = false;
      while (tp !== null) {
        if (tp.targetRoomId === room.roomId && tp.direction === revDir) {
          foundRev = true;
          break;
        }
        tp = tp.next;
      }
      if (!foundRev) return false;
      p1 = p1.next;
    }
    room = room.nextRoom;
  }

  let visitHead: VisitNode | null = new VisitNode(START_ROOM_ID, 0, null, null);
  let visitedCount = 1;
  const q = new SimpleQueue();
  q.enqueue(START_ROOM_ID);

  while (!q.isEmpty()) {
    const currId = q.dequeue();
    if (currId === null) break;
    const currRoom = graph.findRoom(currId);
    if (currRoom === null) continue;
    let p = currRoom.adjHead;
    while (p !== null) {
      if (!visitContains(visitHead, p.targetRoomId)) {
        visitHead = new VisitNode(p.targetRoomId, 0, currId, visitHead);
        visitedCount += 1;
        q.enqueue(p.targetRoomId);
      }
      p = p.next;
    }
  }
  return visitedCount === graph.roomCount;
}

export function findPassageTo(room: RoomNode, targetRoomId: string): PassageNode | null {
  let p = room.adjHead;
  while (p !== null) {
    if (p.targetRoomId === targetRoomId) return p;
    p = p.next;
  }
  return null;
}

export function findPassageByDirection(
  room: RoomNode,
  direction: Direction
): PassageNode | null {
  let p = room.adjHead;
  while (p !== null) {
    if (p.direction === direction) return p;
    p = p.next;
  }
  return null;
}

export function checkGameOver(player: Player, room: RoomNode): GameOutcome {
  if (player.hp <= 0) return 'KALAH_HP';
  if (player.torch <= 0) return 'KALAH_TORCH';
  if (room.roomType === TYPE_EXIT && player.relics.size() >= player.relicsNeeded) {
    return 'MENANG';
  }
  return 'LANJUT';
}

export interface StepResult {
  status: string;
  pendingEvent: PendingEvent;
}

export function resolveRoomAutoEvent(
  room: RoomNode,
  player: Player,
  log: ActionLog,
  rng: () => number
): StepResult {
  if (room.roomType === TYPE_ENTRANCE || room.roomType === TYPE_HALLWAY) {
    room.cleared = true;
    return { status: 'OK', pendingEvent: { kind: 'NONE' } };
  }

  if (room.roomType === TYPE_TRAP) {
    if (rng() < TRAP_CHANCE) {
      player.hp = clamp(player.hp - room.hpEffect, 0, player.maxHp);
      log.add(`Jebakan aktif. HP -${room.hpEffect}.`);
    } else {
      log.add('Anda lolos dari jebakan.');
    }
    room.cleared = true;
    return { status: 'OK', pendingEvent: { kind: 'NONE' } };
  }

  if (room.roomType === TYPE_ENEMY) {
    return {
      status: 'PENDING',
      pendingEvent: {
        kind: 'ENEMY',
        roomId: room.roomId,
        roomName: room.name,
        dangerLevel: room.dangerLevel,
      },
    };
  }

  if (room.roomType === TYPE_SHRINE) {
    return {
      status: 'PENDING',
      pendingEvent: {
        kind: 'SHRINE',
        roomId: room.roomId,
        roomName: room.name,
        hpEffect: room.hpEffect,
        torchEffect: room.torchEffect,
      },
    };
  }

  if (room.roomType === TYPE_RELIC) {
    const relic = room.relicName ?? 'Relic Kuno';
    player.relics.push(relic);
    player.score += RELIC_SCORE;
    room.cleared = true;
    log.add(`Relic ditemukan: ${relic}! Skor +${RELIC_SCORE}.`);
    return { status: 'OK', pendingEvent: { kind: 'NONE' } };
  }

  if (room.roomType === TYPE_EXIT) {
    if (player.relics.size() >= player.relicsNeeded) {
      room.cleared = true;
      log.add('Gerbang terbuka.');
      return { status: 'OK', pendingEvent: { kind: 'NONE' } };
    }
    log.add(`Gerbang terkunci. Relic: ${player.relics.size()}/${player.relicsNeeded}.`);
    return { status: 'LOCKED', pendingEvent: { kind: 'NONE' } };
  }

  return { status: 'OK', pendingEvent: { kind: 'NONE' } };
}

export function resolveEnemyChoice(
  room: RoomNode,
  player: Player,
  historyStack: HistoryStack,
  graph: DungeonGraph,
  log: ActionLog,
  choice: 1 | 2,
  rng: () => number
): string {
  if (choice === 2) {
    if (historyStack.isEmpty()) {
      log.add('Tidak ada jalan kabur.');
    } else {
      const prevId = historyStack.pop();
      player.hp = clamp(player.hp - FLEE_HP_COST, 0, player.maxHp);
      player.torch = clamp(player.torch - FLEE_TORCH_COST, 0, player.maxTorch);
      if (prevId !== null) {
        player.currentRoomId = prevId;
      }
      player.steps += 1;
      let destLabel = prevId ?? 'ruangan sebelumnya';
      if (prevId !== null) {
        const prevRoom = graph.findRoom(prevId);
        if (prevRoom !== null) destLabel = prevRoom.name;
      }
      log.add(
        `${player.name} kabur ke ${destLabel}. HP -${FLEE_HP_COST}, Torch -${FLEE_TORCH_COST}.`
      );
      return 'FLED';
    }
  }

  const roll = ENEMY_DMG_MIN + Math.floor(rng() * (ENEMY_DMG_MAX - ENEMY_DMG_MIN + 1));
  const dmg = room.dangerLevel * roll;
  player.hp = clamp(player.hp - dmg, 0, player.maxHp);
  if (player.hp <= 0) {
    log.add(`Musuh menyerang telak! HP -${dmg}.`);
    return 'DEFEATED';
  }
  const gainedScore = ENEMY_SCORE_MULT * room.dangerLevel;
  player.score += gainedScore;
  player.torch = clamp(player.torch + ENEMY_REWARD_TORCH, 0, player.maxTorch);
  room.cleared = true;
  log.add(
    `Menang melawan musuh! HP -${dmg}, Skor +${gainedScore}, Torch +${ENEMY_REWARD_TORCH}.`
  );
  return 'OK';
}

export function resolveShrineChoice(
  room: RoomNode,
  player: Player,
  log: ActionLog,
  choice: 1 | 2 | 3
): string {
  if (choice === 1) {
    const oldHp = player.hp;
    player.hp = clamp(player.hp + room.hpEffect, 0, player.maxHp);
    const healed = player.hp - oldHp;
    room.cleared = true;
    log.add(`Doa di kuil memulihkan HP +${healed}.`);
    return 'OK';
  }
  if (choice === 2) {
    const oldTorch = player.torch;
    player.torch = clamp(player.torch + room.torchEffect, 0, player.maxTorch);
    const added = player.torch - oldTorch;
    room.cleared = true;
    log.add(`Obor diisi di kuil. Torch +${added}.`);
    return 'OK';
  }
  log.add('Anda melewati kuil untuk sementara.');
  return 'SKIPPED';
}

export function moveToRoom(
  graph: DungeonGraph,
  historyStack: HistoryStack,
  player: Player,
  targetRoomId: string,
  log: ActionLog,
  rng: () => number
): StepResult {
  const currentRoom = graph.findRoom(player.currentRoomId);
  if (currentRoom === null) {
    log.add('Galat: ruangan saat ini tidak ditemukan.');
    return { status: 'INVALID', pendingEvent: { kind: 'NONE' } };
  }
  const passage = findPassageTo(currentRoom, targetRoomId);
  const targetRoom = graph.findRoom(targetRoomId);
  if (passage === null || targetRoom === null) {
    log.add('Tidak ada lorong langsung menuju ruangan tersebut.');
    return { status: 'INVALID', pendingEvent: { kind: 'NONE' } };
  }

  player.torch = clamp(player.torch - passage.torchCost, 0, player.maxTorch);
  historyStack.push(currentRoom.roomId);
  player.currentRoomId = targetRoom.roomId;
  player.facing = passage.direction;
  player.steps += 1;
  targetRoom.visited = true;

  log.add(
    `${player.name} berjalan ke ${passage.direction} menuju ${targetRoom.name}. Torch -${passage.torchCost}.`
  );

  if (player.torch <= 0) {
    return { status: 'DARK', pendingEvent: { kind: 'NONE' } };
  }

  if (!targetRoom.cleared) {
    return resolveRoomAutoEvent(targetRoom, player, log, rng);
  }
  return { status: 'OK', pendingEvent: { kind: 'NONE' } };
}

export function backtrackRoom(
  graph: DungeonGraph,
  historyStack: HistoryStack,
  player: Player,
  log: ActionLog,
  rng: () => number
): StepResult {
  if (historyStack.isEmpty()) {
    log.add('Tidak ada riwayat untuk mundur.');
    return { status: 'EMPTY', pendingEvent: { kind: 'NONE' } };
  }
  const prevId = historyStack.pop();
  if (prevId === null) {
    log.add('Tidak ada riwayat untuk mundur.');
    return { status: 'EMPTY', pendingEvent: { kind: 'NONE' } };
  }
  const prevRoom = graph.findRoom(prevId);
  if (prevRoom === null) {
    log.add('Galat: ruangan riwayat tidak ditemukan.');
    return { status: 'INVALID', pendingEvent: { kind: 'NONE' } };
  }

  player.currentRoomId = prevRoom.roomId;
  player.torch = clamp(player.torch - BACKTRACK_TORCH_COST, 0, player.maxTorch);
  player.steps += 1;
  log.add(`${player.name} mundur ke ${prevRoom.name}. Torch -${BACKTRACK_TORCH_COST}.`);

  if (player.torch <= 0) {
    return { status: 'DARK', pendingEvent: { kind: 'NONE' } };
  }

  if (!prevRoom.cleared) {
    return resolveRoomAutoEvent(prevRoom, player, log, rng);
  }
  return { status: 'OK', pendingEvent: { kind: 'NONE' } };
}

function firstStepDirection(
  graph: DungeonGraph,
  visitHead: VisitNode | null,
  startRoomId: string,
  targetVisit: VisitNode
): string {
  let curr: VisitNode | null = targetVisit;
  while (curr !== null && curr.parentId !== null && curr.parentId !== startRoomId) {
    curr = visitFind(visitHead, curr.parentId);
  }
  if (curr === null) return '-';
  const startRoom = graph.findRoom(startRoomId);
  if (startRoom === null) return '-';
  const passage = findPassageTo(startRoom, curr.roomId);
  return passage ? passage.direction : '-';
}

export function findExitHint(graph: DungeonGraph, startRoomId: string): string {
  const startRoom = graph.findRoom(startRoomId);
  if (startRoom === null) return 'Ruangan awal tidak ditemukan.';
  if (startRoom.roomType === TYPE_EXIT) return 'Anda sudah di Gerbang Keluar.';

  let visitHead: VisitNode | null = new VisitNode(startRoomId, 0, null, null);
  const q = new SimpleQueue();
  q.enqueue(startRoomId);

  let exitVisit: VisitNode | null = null;
  let relicVisit: VisitNode | null = null;

  while (!q.isEmpty()) {
    const currId = q.dequeue();
    if (currId === null) break;
    const currVisit = visitFind(visitHead, currId);
    const currRoom = graph.findRoom(currId);
    if (currVisit === null || currRoom === null) continue;

    let p = currRoom.adjHead;
    while (p !== null) {
      if (!visitContains(visitHead, p.targetRoomId)) {
        const nextDist = currVisit.dist + 1;
        const newVisit = new VisitNode(p.targetRoomId, nextDist, currId, visitHead);
        visitHead = newVisit;
        q.enqueue(p.targetRoomId);

        const targetRoom = graph.findRoom(p.targetRoomId);
        if (targetRoom !== null && nextDist >= 1) {
          if (exitVisit === null && targetRoom.roomType === TYPE_EXIT) {
            exitVisit = newVisit;
          }
          if (
            relicVisit === null &&
            targetRoom.roomType === TYPE_RELIC &&
            !targetRoom.cleared
          ) {
            relicVisit = newVisit;
          }
        }
      }
      p = p.next;
    }
  }

  const exitText = exitVisit
    ? `Jarak ke EXIT: ${exitVisit.dist} ruangan (arah awal: ${firstStepDirection(
        graph,
        visitHead,
        startRoomId,
        exitVisit
      )}).`
    : 'Jarak ke EXIT: tidak terjangkau.';

  let relicText = 'Status relic: semua relic sudah diambil.';
  if (relicVisit !== null) {
    const rRoom = graph.findRoom(relicVisit.roomId);
    const rLabel = rRoom ? rRoom.name : relicVisit.roomId;
    relicText = `Jarak ke relic terdekat (${rLabel}): ${relicVisit.dist} ruangan (arah awal: ${firstStepDirection(
      graph,
      visitHead,
      startRoomId,
      relicVisit
    )}).`;
  }

  let nearest: VisitNode | null = null;
  if (relicVisit !== null && exitVisit !== null) {
    nearest = relicVisit.dist <= exitVisit.dist ? relicVisit : exitVisit;
  } else if (relicVisit !== null) {
    nearest = relicVisit;
  } else if (exitVisit !== null) {
    nearest = exitVisit;
  }

  const hintText = nearest
    ? `Langkah pertama menuju target terdekat: ${firstStepDirection(
        graph,
        visitHead,
        startRoomId,
        nearest
      )}.`
    : 'Tidak ada target yang dapat dijangkau.';

  return `${exitText}\n${relicText}\n${hintText}`;
}

export function searchRoom(graph: DungeonGraph, keyword: string): RoomNode | null {
  const kw = keyword.trim().toLowerCase();
  if (kw === '') return null;
  let nameMatch: RoomNode | null = null;
  let curr = graph.traverseRooms();
  while (curr !== null) {
    if (curr.visited) {
      if (curr.roomId.toLowerCase() === kw) return curr;
      if (nameMatch === null && curr.name.toLowerCase().includes(kw)) {
        nameMatch = curr;
      }
    }
    curr = curr.nextRoom;
  }
  return nameMatch;
}

export function setRoomNote(graph: DungeonGraph, roomId: string, text: string): boolean {
  const room = graph.findRoom(roomId);
  if (room === null || !room.visited) return false;
  return graph.updateNote(roomId, text.trim());
}

export function discardTopRelic(
  player: Player,
  graph: DungeonGraph,
  log: ActionLog
): string {
  const removed = player.relics.pop();
  if (removed === null) {
    log.add('Tidak ada relic untuk dibuang.');
    return 'EMPTY';
  }
  const oldScore = player.score;
  player.score = player.score - RELIC_SCORE;
  if (player.score < 0) player.score = 0;

  let curr = graph.traverseRooms();
  while (curr !== null) {
    if (curr.relicName === removed) {
      curr.cleared = false;
      break;
    }
    curr = curr.nextRoom;
  }

  log.add(`Relic teratas dibuang: ${removed}. Skor: ${oldScore} -> ${player.score}.`);
  return removed;
}

export function roomAt(graph: DungeonGraph, x: number, y: number): RoomNode | null {
  let curr = graph.traverseRooms();
  while (curr !== null) {
    if (curr.gridX === x && curr.gridY === y) return curr;
    curr = curr.nextRoom;
  }
  return null;
}

export function isRoomVisible(
  graph: DungeonGraph,
  room: RoomNode,
  currentId: string
): boolean {
  if (room.roomId === currentId || room.visited) return true;
  let p = room.adjHead;
  while (p !== null) {
    const neighbor = graph.findRoom(p.targetRoomId);
    if (neighbor !== null && neighbor.visited) return true;
    p = p.next;
  }
  return false;
}

export function renderAsciiMinimap(graph: DungeonGraph, player: Player): string {
  const head = graph.traverseRooms();
  if (head === null) return '(peta kosong)';
  let minX = head.gridX;
  let maxX = head.gridX;
  let minY = head.gridY;
  let maxY = head.gridY;
  let curr = head.nextRoom;
  while (curr !== null) {
    if (curr.gridX < minX) minX = curr.gridX;
    if (curr.gridX > maxX) maxX = curr.gridX;
    if (curr.gridY < minY) minY = curr.gridY;
    if (curr.gridY > maxY) maxY = curr.gridY;
    curr = curr.nextRoom;
  }

  let output = '';
  for (let y = minY; y <= maxY; y += 1) {
    let rowStr = '';
    let connStr = '';
    for (let x = minX; x <= maxX; x += 1) {
      const room = roomAt(graph, x, y);
      if (room !== null && isRoomVisible(graph, room, player.currentRoomId)) {
        const sym =
          room.roomId === player.currentRoomId
            ? '[@]'
            : room.roomType === TYPE_EXIT
            ? '[E]'
            : room.visited
            ? '[R]'
            : '[?]';
        const east = roomAt(graph, x + 1, y);
        const eastLink =
          east !== null &&
          isRoomVisible(graph, east, player.currentRoomId) &&
          findPassageTo(room, east.roomId)?.direction === DIR_TIMUR;
        rowStr += sym + (eastLink ? '---' : '   ');

        const south = roomAt(graph, x, y + 1);
        const southLink =
          south !== null &&
          isRoomVisible(graph, south, player.currentRoomId) &&
          findPassageTo(room, south.roomId)?.direction === DIR_SELATAN;
        connStr += southLink ? ' |    ' : '      ';
      } else {
        rowStr += '      ';
        connStr += '      ';
      }
    }
    const cleanRow = rowStr.replace(/\s+$/, '');
    output = output === '' ? cleanRow : `${output}\n${cleanRow}`;
    if (y < maxY && connStr.trim() !== '') {
      output = `${output}\n${connStr.replace(/\s+$/, '')}`;
    }
  }
  return output;
}
