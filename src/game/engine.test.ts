import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ActionLog,
  DIR_TIMUR,
  DIR_UTARA,
  DungeonGraph,
  HistoryStack,
  Player,
  RelicStack,
  SimpleQueue,
  backtrackRoom,
  buildDefaultDungeon,
  checkGameOver,
  createSeededRng,
  discardTopRelic,
  findExitHint,
  findPassageByDirection,
  moveToRoom,
  renderAsciiMinimap,
  resolveEnemyChoice,
  searchRoom,
  setRoomNote,
  validateDungeon,
} from './engine';

test('HistoryStack and RelicStack LIFO operations', () => {
  const hs = new HistoryStack();
  assert.equal(hs.isEmpty(), true);
  assert.equal(hs.pop(), null);
  assert.equal(hs.traverse(), '(kosong)');

  hs.push('R1');
  hs.push('R2');
  assert.equal(hs.size(), 2);
  assert.equal(hs.peek(), 'R2');
  assert.equal(hs.traverse(), 'R2 -> R1');
  assert.equal(hs.pop(), 'R2');
  assert.equal(hs.pop(), 'R1');
  assert.equal(hs.isEmpty(), true);

  const rs = new RelicStack();
  rs.push('Piala Perak');
  rs.push('Mahkota Emas');
  assert.equal(rs.traverse(), 'Mahkota Emas -> Piala Perak');
});

test('SimpleQueue FIFO and ActionLog capacity 4', () => {
  const q = new SimpleQueue();
  assert.equal(q.dequeue(), null);
  q.enqueue('A');
  q.enqueue('B');
  assert.equal(q.dequeue(), 'A');
  assert.equal(q.dequeue(), 'B');
  assert.equal(q.rear, null);
  q.enqueue('C');
  assert.equal(q.size(), 1);
  assert.equal(q.dequeue(), 'C');

  const log = new ActionLog();
  log.add('1');
  log.add('2');
  log.add('3');
  log.add('4');
  log.add('5');
  assert.equal(log.count, 4);
  assert.equal(log.render().includes('> 1'), false);
  assert.equal(log.render().includes('> 5'), true);
});

test('Default dungeon validation and BFS exit hint', () => {
  const g = buildDefaultDungeon(new DungeonGraph());
  assert.equal(validateDungeon(g), true);
  assert.equal(g.roomCount, 12);

  const hint = findExitHint(g, 'R1');
  assert.equal(hint.includes('4'), true);
  assert.equal(hint.includes(DIR_TIMUR), true);
});

test('Movement, enemy flee, discard relic, search/note, and win path', () => {
  const rng = createSeededRng('42');
  const g = buildDefaultDungeon(new DungeonGraph());
  const player = new Player('Raka');
  const hs = new HistoryStack();
  const log = new ActionLog();

  // Invalid direction check at R1
  const r1 = g.findRoom('R1')!;
  assert.equal(findPassageByDirection(r1, DIR_UTARA), null);
  assert.equal(backtrackRoom(g, hs, player, log, rng).status, 'EMPTY');

  // R1 -> R2 -> R4 (Enemy), test flee then re-enter & fight
  moveToRoom(g, hs, player, 'R2', log, rng);
  assert.equal(player.currentRoomId, 'R2');
  assert.equal(player.facing, DIR_TIMUR);

  const r4Step = moveToRoom(g, hs, player, 'R4', log, rng);
  assert.equal(r4Step.pendingEvent.kind, 'ENEMY');
  const r4 = g.findRoom('R4')!;
  const fleeRes = resolveEnemyChoice(r4, player, hs, g, log, 2, rng);
  assert.equal(fleeRes, 'FLED');
  assert.equal(player.currentRoomId, 'R2');
  assert.equal(r4.cleared, false);

  // Fight R4 and collect R6, R8, go to R11
  moveToRoom(g, hs, player, 'R4', log, rng);
  assert.equal(resolveEnemyChoice(r4, player, hs, g, log, 1, rng), 'OK');
  assert.equal(r4.cleared, true);

  moveToRoom(g, hs, player, 'R6', log, rng);
  assert.equal(player.relics.size(), 1);
  assert.equal(discardTopRelic(player, g, log), 'Piala Perak');
  assert.equal(g.findRoom('R6')!.cleared, false);

  // Re-collect R6 via backtrack/forward
  moveToRoom(g, hs, player, 'R8', log, rng);
  moveToRoom(g, hs, player, 'R6', log, rng);
  assert.equal(player.relics.size(), 2);

  moveToRoom(g, hs, player, 'R4', log, rng);
  moveToRoom(g, hs, player, 'R7', log, rng);
  moveToRoom(g, hs, player, 'R11', log, rng);
  assert.equal(checkGameOver(player, g.findRoom('R11')!), 'MENANG');

  assert.notEqual(searchRoom(g, 'R2'), null);
  assert.equal(setRoomNote(g, 'R2', 'Jalur aman'), true);
  assert.equal(renderAsciiMinimap(g, player).includes('[@]'), true);
});
