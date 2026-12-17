import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Flame,
  Heart,
  History,
  Map as MapIcon,
  RotateCcw,
  ScrollText,
  Search,
  Sparkles,
  Swords,
  Trash2,
} from 'lucide-react';
import { AnimeAvatar } from './components/AnimeAvatar';
import {
  ActionLog,
  DIR_BARAT,
  DIR_SELATAN,
  DIR_TIMUR,
  DIR_UTARA,
  Direction,
  DungeonGraph,
  GameOutcome,
  HistoryStack,
  PendingEvent,
  Player,
  RoomNode,
  TYPE_ENEMY,
  TYPE_EXIT,
  TYPE_RELIC,
  TYPE_SHRINE,
  TYPE_TRAP,
  backtrackRoom,
  buildDefaultDungeon,
  checkGameOver,
  createSeededRng,
  discardTopRelic,
  findExitHint,
  findPassageByDirection,
  findPassageTo,
  isRoomVisible,
  moveToRoom,
  renderAsciiMinimap,
  resolveEnemyChoice,
  resolveShrineChoice,
  roomAt,
  searchRoom,
  setRoomNote,
  validateDungeon,
} from './game/engine';

type AppPhase = 'title' | 'playing' | 'gameover';
type InspectorTab = 'history' | 'relics' | 'hint' | 'search' | 'table';

interface GameSession {
  graph: DungeonGraph;
  player: Player;
  history: HistoryStack;
  log: ActionLog;
  rng: () => number;
  pendingEvent: PendingEvent;
  outcome: GameOutcome;
  asciiMode: boolean;
}

function createFreshSession(playerName: string, seedInput: string): GameSession {
  const graph = buildDefaultDungeon(new DungeonGraph());
  validateDungeon(graph);
  const player = new Player(playerName);
  const history = new HistoryStack();
  const log = new ActionLog();
  log.add('Petualangan dimulai di Gerbang Masuk.');
  return {
    graph,
    player,
    history,
    log,
    rng: createSeededRng(seedInput),
    pendingEvent: { kind: 'NONE' },
    outcome: 'LANJUT',
    asciiMode: false,
  };
}

export default function App() {
  const [phase, setPhase] = useState<AppPhase>('title');
  const [nameInput, setNameInput] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [session, setSession] = useState<GameSession>(() =>
    createFreshSession('', '')
  );
  const [, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<InspectorTab>('hint');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [noteRoomId, setNoteRoomId] = useState('R1');
  const [noteText, setNoteText] = useState('');
  const [noteFeedback, setNoteFeedback] = useState('');
  const autostartDoneRef = useRef(false);

  const syncBodyState = (nextPhase: AppPhase) => {
    document.body.dataset.state = nextPhase === 'title' ? 'title' : nextPhase === 'playing' ? 'playing' : 'gameover';
  };

  useEffect(() => {
    syncBodyState(phase);
  }, [phase]);

  const startNewGame = useCallback(
    (overrideName?: string, overrideSeed?: string) => {
      const next = createFreshSession(
        overrideName ?? nameInput,
        overrideSeed ?? seedInput
      );
      setSession(next);
      setActiveTab('hint');
      setNoteRoomId('R1');
      setNoteText('');
      setNoteFeedback('');
      setSearchKeyword('');
      setPhase('playing');
      setTick((t) => t + 1);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [nameInput, seedInput]
  );

  useEffect(() => {
    if (autostartDoneRef.current) return;
    autostartDoneRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startNewGame('Pengembara', '42');
    }
  }, [startNewGame]);

  const evaluateOutcome = useCallback((s: GameSession) => {
    const room = s.graph.findRoom(s.player.currentRoomId);
    if (!room) return;
    const outcome = checkGameOver(s.player, room);
    s.outcome = outcome;
    if (outcome !== 'LANJUT') {
      s.pendingEvent = { kind: 'NONE' };
      setPhase('gameover');
    }
    setTick((t) => t + 1);
  }, []);

  const handleMove = useCallback(
    (direction: Direction) => {
      if (phase !== 'playing' || session.pendingEvent.kind !== 'NONE') return;
      const currentRoom = session.graph.findRoom(session.player.currentRoomId);
      if (!currentRoom) return;
      const passage = findPassageByDirection(currentRoom, direction);
      if (!passage) {
        session.log.add(`Dinding. Tidak ada jalan ke ${direction}.`);
        setTick((t) => t + 1);
        return;
      }
      const res = moveToRoom(
        session.graph,
        session.history,
        session.player,
        passage.targetRoomId,
        session.log,
        session.rng
      );
      session.pendingEvent = res.pendingEvent;
      evaluateOutcome(session);
    },
    [phase, session, evaluateOutcome]
  );

  const handleBacktrack = useCallback(() => {
    if (phase !== 'playing' || session.pendingEvent.kind !== 'NONE') return;
    const res = backtrackRoom(
      session.graph,
      session.history,
      session.player,
      session.log,
      session.rng
    );
    session.pendingEvent = res.pendingEvent;
    evaluateOutcome(session);
  }, [phase, session, evaluateOutcome]);

  const handleDiscardRelic = useCallback(() => {
    if (phase !== 'playing' || session.pendingEvent.kind !== 'NONE') return;
    discardTopRelic(session.player, session.graph, session.log);
    evaluateOutcome(session);
  }, [phase, session, evaluateOutcome]);

  const handleEnemyChoice = useCallback(
    (choice: 1 | 2) => {
      if (session.pendingEvent.kind !== 'ENEMY') return;
      const room = session.graph.findRoom(session.pendingEvent.roomId);
      if (!room) return;
      resolveEnemyChoice(
        room,
        session.player,
        session.history,
        session.graph,
        session.log,
        choice,
        session.rng
      );
      session.pendingEvent = { kind: 'NONE' };
      evaluateOutcome(session);
    },
    [session, evaluateOutcome]
  );

  const handleShrineChoice = useCallback(
    (choice: 1 | 2 | 3) => {
      if (session.pendingEvent.kind !== 'SHRINE') return;
      const room = session.graph.findRoom(session.pendingEvent.roomId);
      if (!room) return;
      resolveShrineChoice(room, session.player, session.log, choice);
      session.pendingEvent = { kind: 'NONE' };
      evaluateOutcome(session);
    },
    [session, evaluateOutcome]
  );

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = noteRoomId.trim().toUpperCase();
    const target = session.graph.findRoom(cleanedId);
    if (!target) {
      setNoteFeedback(`Ruangan ${cleanedId || '(kosong)'} tidak ditemukan.`);
      return;
    }
    if (!target.visited) {
      setNoteFeedback(`Ruangan ${cleanedId} belum pernah dikunjungi.`);
      return;
    }
    const before = target.note || '(kosong)';
    setRoomNote(session.graph, target.roomId, noteText);
    const after = target.note || '(kosong)';
    setNoteFeedback(`Catatan ${target.roomId}: ${before} -> ${after}`);
    setTick((t) => t + 1);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (phase === 'title') {
        if (!isTyping && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          startNewGame();
        }
        return;
      }

      if (phase !== 'playing' || isTyping) return;

      const key = e.key.toUpperCase();
      if (session.pendingEvent.kind === 'ENEMY') {
        if (key === '1') {
          e.preventDefault();
          handleEnemyChoice(1);
        } else if (key === '2') {
          e.preventDefault();
          handleEnemyChoice(2);
        }
        return;
      }

      if (session.pendingEvent.kind === 'SHRINE') {
        if (key === '1') {
          e.preventDefault();
          handleShrineChoice(1);
        } else if (key === '2') {
          e.preventDefault();
          handleShrineChoice(2);
        } else if (key === '3') {
          e.preventDefault();
          handleShrineChoice(3);
        }
        return;
      }

      if (key === 'W' || e.key === 'ArrowUp') {
        e.preventDefault();
        handleMove(DIR_UTARA);
      } else if (key === 'A' || e.key === 'ArrowLeft') {
        e.preventDefault();
        handleMove(DIR_BARAT);
      } else if (key === 'S' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleMove(DIR_SELATAN);
      } else if (key === 'D' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleMove(DIR_TIMUR);
      } else if (key === 'B') {
        e.preventDefault();
        handleBacktrack();
      } else if (key === 'X') {
        e.preventDefault();
        handleDiscardRelic();
      } else if (key === 'H') {
        setActiveTab('history');
      } else if (key === 'R') {
        setActiveTab('relics');
      } else if (key === 'T') {
        setActiveTab('hint');
      } else if (key === 'F' || key === 'N') {
        setActiveTab('search');
      } else if (key === 'M') {
        setActiveTab('table');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    session,
    startNewGame,
    handleMove,
    handleBacktrack,
    handleDiscardRelic,
    handleEnemyChoice,
    handleShrineChoice,
  ]);

  const currentRoom = session.graph.findRoom(session.player.currentRoomId);
  const hintText = findExitHint(session.graph, session.player.currentRoomId);
  const searchedRoom = searchRoom(session.graph, searchKeyword);
  const logLines = session.log.render().split('\n').filter(Boolean);

  // Collect all rooms via linked-list traversal for the table view
  const allRooms: RoomNode[] = [];
  let ptr = session.graph.traverseRooms();
  while (ptr !== null) {
    allRooms.push(ptr);
    ptr = ptr.nextRoom;
  }

  if (phase === 'title') {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden">
        <div className="max-w-xl w-full flex flex-col items-center text-center gap-7">
          <div className="flex flex-col items-center gap-3">
            <AnimeAvatar size="xl" name={nameInput.trim() || 'Pengembara'} />
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 text-balance">
              Dungeon Escape &amp; Relics
            </h1>
            <p className="text-slate-400 text-base max-w-md mx-auto leading-relaxed">
              Jelajahi labirin 12 ruangan, kumpulkan 2 relic kuno, jaga nyala obor, dan temukan Gerbang Keluar.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              startNewGame();
            }}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 text-left"
          >
            <div>
              <label
                htmlFor="player-name"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Nama Petualang (maks. 12 karakter)
              </label>
              <input
                id="player-name"
                type="text"
                maxLength={12}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Pengembara"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="seed-input"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Seed Acak (opsional, mis. 42)
              </label>
              <input
                id="seed-input"
                type="text"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                placeholder="Kosongkan untuk acak"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <button
              type="submit"
              data-start="true"
              className="w-full py-3 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Mulai Petualangan
            </button>
          </form>

          <p className="text-xs text-slate-400 font-mono-tabular">
            WASD Gerak · B Backtrack · T Kompas BFS · X Buang Relic · F/N Cari &amp; Catatan
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Compact Perimeter HUD Strip */}
      <header className="border-b border-slate-800 bg-slate-900/95 px-4 sm:px-6 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <AnimeAvatar size="sm" name={session.player.name} />
            <span className="font-display text-lg font-bold text-amber-400 whitespace-nowrap shrink-0">
              Dungeon Escape &amp; Relics
            </span>
            <span className="text-xs text-slate-400 font-mono-tabular truncate">
              {session.player.avatar} {session.player.name} · Hadap {session.player.facing}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono-tabular text-sm">
            <div className="flex items-center gap-1.5">
              <Heart className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-400 text-xs">HP</span>
              <span className="font-bold text-slate-100" data-testid="hud-hp">
                {session.player.hp}/{session.player.maxHp}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-400 text-xs">TORCH</span>
              <span className="font-bold text-slate-100" data-testid="hud-torch">
                {session.player.torch}/{session.player.maxTorch}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-400 text-xs">RELIC</span>
              <span className="font-bold text-slate-100" data-testid="hud-relic">
                {session.player.relics.size()}/{session.player.relicsNeeded}
              </span>
            </div>

            <div className="text-xs text-slate-300">
              Skor <strong className="text-slate-100">{session.player.score}</strong> · Langkah{' '}
              <strong className="text-slate-100">{session.player.steps}</strong>
            </div>

            <button
              type="button"
              onClick={() => startNewGame()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Ulang
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-Column Playfield */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column: Dungeon Map + Current Room + Action Log */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          {/* Interactive Map Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Peta Eksplorasi Dungeon
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  @ Lokasi Anda · R Dikunjungi · E Gerbang Keluar · ? Terdeteksi
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  session.asciiMode = !session.asciiMode;
                  setTick((t) => t + 1);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {session.asciiMode ? 'Tampilan Grid' : 'Tampilan ASCII'}
              </button>
            </div>

            {session.asciiMode ? (
              <pre className="bg-slate-950 border border-slate-800 rounded-lg p-4 font-mono-tabular text-sm leading-relaxed text-amber-300 overflow-x-auto">
                {renderAsciiMinimap(session.graph, session.player)}
              </pre>
            ) : (
              <div
                className="bg-slate-950 border border-slate-800 rounded-lg p-4 overflow-x-auto"
                data-testid="dungeon-grid"
              >
                <div className="grid grid-cols-5 gap-3 min-w-[440px]">
                  {[0, 1, 2].map((y) =>
                    [0, 1, 2, 3, 4].map((x) => {
                      const r = roomAt(session.graph, x, y);
                      if (!r || !isRoomVisible(session.graph, r, session.player.currentRoomId)) {
                        return (
                          <div
                            key={`${x}-${y}`}
                            className="h-20 rounded-lg bg-slate-950/40"
                            aria-hidden="true"
                          />
                        );
                      }
                      const isCurrent = r.roomId === session.player.currentRoomId;
                      const adjacentPassage = currentRoom
                        ? findPassageTo(currentRoom, r.roomId)
                        : null;
                      const canClickMove =
                        adjacentPassage !== null &&
                        session.pendingEvent.kind === 'NONE' &&
                        phase === 'playing';
                      const eastRoom = roomAt(session.graph, x + 1, y);
                      const hasEast =
                        eastRoom !== null &&
                        isRoomVisible(session.graph, eastRoom, session.player.currentRoomId) &&
                        findPassageTo(r, eastRoom.roomId)?.direction === DIR_TIMUR;
                      const southRoom = roomAt(session.graph, x, y + 1);
                      const hasSouth =
                        southRoom !== null &&
                        isRoomVisible(session.graph, southRoom, session.player.currentRoomId) &&
                        findPassageTo(r, southRoom.roomId)?.direction === DIR_SELATAN;

                      const badgeChar = isCurrent
                        ? '@'
                        : r.roomType === TYPE_EXIT
                        ? 'E'
                        : r.visited
                        ? 'R'
                        : '?';

                      return (
                        <div key={r.roomId} className="relative">
                          <button
                            type="button"
                            disabled={!canClickMove}
                            onClick={() => {
                              if (adjacentPassage) handleMove(adjacentPassage.direction);
                            }}
                            aria-label={`Ruangan ${r.roomId} ${r.visited ? r.name : 'Belum diketahui'}`}
                            className={`w-full h-20 rounded-lg border p-2 flex flex-col justify-between text-left transition-colors ${
                              isCurrent
                                ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                                : r.roomType === TYPE_EXIT
                                ? 'bg-emerald-950/50 border-emerald-600/70 text-emerald-200'
                                : r.visited
                                ? 'bg-slate-900 border-slate-700 text-slate-200'
                                : 'bg-slate-900/50 border-slate-800 text-slate-400'
                            } ${
                              canClickMove
                                ? 'hover:border-amber-300 cursor-pointer'
                                : 'cursor-default'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full font-mono-tabular text-xs">
                              {isCurrent ? (
                                <span className="inline-flex items-center gap-1.5 font-bold">
                                  <AnimeAvatar size="xs" name={session.player.name} />
                                  <span>[@]</span>
                                </span>
                              ) : (
                                <span className="font-bold">[{badgeChar}]</span>
                              )}
                              <span className="text-slate-400">
                                {r.visited ? r.roomId : '??'}
                              </span>
                            </div>
                            <span className="text-[11px] leading-tight font-medium truncate w-full">
                              {isCurrent || r.visited
                                ? r.name
                                : r.roomType === TYPE_EXIT
                                ? 'Gerbang Keluar'
                                : 'Belum dijelajah'}
                            </span>
                          </button>

                          {hasEast && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1/2 -right-3 w-3 h-0.5 bg-slate-600 -translate-y-1/2"
                            />
                          )}
                          {hasSouth && (
                            <span
                              aria-hidden="true"
                              className="absolute left-1/2 -bottom-3 w-0.5 h-3 bg-slate-600 -translate-x-1/2"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Current Room & Active Event Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            {currentRoom && (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    className="font-display text-xl font-bold text-slate-50"
                    data-testid="current-room-title"
                  >
                    {currentRoom.name} ({currentRoom.roomId})
                  </h2>
                  <span className="font-mono-tabular text-xs text-slate-400">
                    {currentRoom.roomType} · {currentRoom.cleared ? 'Aman' : 'Aktif'}
                  </span>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {currentRoom.description}
                </p>
                {currentRoom.note !== '' && (
                  <p className="text-xs text-amber-300 font-mono-tabular">
                    Catatan: {currentRoom.note}
                  </p>
                )}
              </>
            )}

            {session.pendingEvent.kind === 'ENEMY' && (
              <div className="mt-3 p-4 rounded-lg bg-rose-950/40 border border-rose-700/70 space-y-3">
                <div className="flex items-center gap-2 text-rose-200 font-semibold text-sm">
                  <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Musuh menghadang di {session.pendingEvent.roomName} (Level Bahaya{' '}
                    {session.pendingEvent.dangerLevel})
                  </span>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleEnemyChoice(1)}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    [1] Bertarung
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEnemyChoice(2)}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    [2] Kabur (HP -5, Torch -1)
                  </button>
                </div>
              </div>
            )}

            {session.pendingEvent.kind === 'SHRINE' && (
              <div className="mt-3 p-4 rounded-lg bg-emerald-950/40 border border-emerald-700/70 space-y-3">
                <p className="text-emerald-200 font-semibold text-sm">
                  {session.pendingEvent.roomName} memancarkan cahaya pemulihan.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleShrineChoice(1)}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    [1] Pulihkan HP (+{session.pendingEvent.hpEffect})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShrineChoice(2)}
                    className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    [2] Isi Torch (+{session.pendingEvent.torchEffect})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShrineChoice(3)}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    [3] Lewati
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Log (max 4 entries) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex-1">
            <h3 className="text-xs font-semibold text-slate-400 mb-2.5">
              Log Aksi Terbaru (maks. 4 baris)
            </h3>
            <div
              className="font-mono-tabular text-xs space-y-1.5 text-slate-200"
              data-testid="action-log"
            >
              {logLines.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Column: Controls + Data Structure Inspector */}
        <aside className="lg:col-span-5 flex flex-col gap-4">
          {/* Directional & Core Action Controls */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-100">Kontrol Navigasi &amp; Aksi</h2>

            <div className="grid grid-cols-3 gap-2 font-mono-tabular text-xs">
              <div aria-hidden="true" />
              {(() => {
                const p = currentRoom
                  ? findPassageByDirection(currentRoom, DIR_UTARA)
                  : null;
                const enabled = p !== null && session.pendingEvent.kind === 'NONE';
                return (
                  <button
                    type="button"
                    disabled={!enabled}
                    onClick={() => handleMove(DIR_UTARA)}
                    className={`px-2.5 py-2.5 rounded-lg border text-center transition-colors whitespace-nowrap ${
                      enabled
                        ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100 cursor-pointer'
                        : 'bg-slate-950 border-slate-800/80 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    [W] {p ? `Utara (-${p.torchCost})` : '-'}
                  </button>
                );
              })()}
              <div aria-hidden="true" />

              {(
                [
                  { key: 'A', dir: DIR_BARAT, label: 'Barat' },
                  { key: 'S', dir: DIR_SELATAN, label: 'Selatan' },
                  { key: 'D', dir: DIR_TIMUR, label: 'Timur' },
                ] as const
              ).map((item) => {
                const p = currentRoom
                  ? findPassageByDirection(currentRoom, item.dir)
                  : null;
                const enabled = p !== null && session.pendingEvent.kind === 'NONE';
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!enabled}
                    onClick={() => handleMove(item.dir)}
                    className={`px-2.5 py-2.5 rounded-lg border text-center transition-colors whitespace-nowrap ${
                      enabled
                        ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100 cursor-pointer'
                        : 'bg-slate-950 border-slate-800/80 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    [{item.key}] {p ? `${item.label} (-${p.torchCost})` : '-'}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={session.pendingEvent.kind !== 'NONE'}
                onClick={handleBacktrack}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                [B] Backtrack
              </button>

              <button
                type="button"
                disabled={session.pendingEvent.kind !== 'NONE'}
                onClick={handleDiscardRelic}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                [X] Buang Relic
              </button>
            </div>
          </div>

          {/* Data Structure Inspector Tabs */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex-1 flex flex-col gap-4">
            <div className="flex flex-wrap gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
              {(
                [
                  { id: 'hint', label: 'Kompas [T]', icon: Compass },
                  { id: 'history', label: 'Riwayat [H]', icon: History },
                  { id: 'relics', label: 'Relic [R]', icon: Sparkles },
                  { id: 'search', label: 'Cari/Note [F/N]', icon: Search },
                  { id: 'table', label: 'Tabel [M]', icon: MapIcon },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-800 text-amber-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {activeTab === 'hint' && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-300">
                  Kompas Rute Terdekat (Queue + BFS)
                </h3>
                <pre
                  className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 font-mono-tabular text-xs text-emerald-300 whitespace-pre-wrap leading-relaxed"
                  data-testid="bfs-hint-output"
                >
                  {hintText}
                </pre>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-300">
                  HistoryStack (Top -&gt; Bottom · Total: {session.history.size()})
                </h3>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 font-mono-tabular text-xs text-slate-200 leading-relaxed break-words">
                  {session.history.traverse()}
                </div>
              </div>
            )}

            {activeTab === 'relics' && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-300">
                  RelicStack (Terbaru -&gt; Terlama · {session.player.relics.size()}/
                  {session.player.relicsNeeded})
                </h3>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 font-mono-tabular text-xs text-amber-200 leading-relaxed break-words">
                  {session.player.relics.traverse()}
                </div>
              </div>
            )}

            {activeTab === 'search' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label
                    htmlFor="search-room-input"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Cari Ruangan Dikunjungi (ID atau Nama)
                  </label>
                  <input
                    id="search-room-input"
                    type="text"
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                    placeholder="Contoh: R2 atau Lorong"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  {searchKeyword.trim() !== '' && (
                    <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs font-mono-tabular space-y-1">
                      {searchedRoom ? (
                        <>
                          <div className="text-amber-300 font-semibold">
                            {searchedRoom.roomId} · {searchedRoom.name} ({searchedRoom.roomType})
                          </div>
                          <div className="text-slate-300">
                            Status: {searchedRoom.cleared ? 'Sudah bersih' : 'Belum bersih'} · Catatan:{' '}
                            {searchedRoom.note || '(kosong)'}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-400">
                          Ruangan tidak ditemukan atau belum dikunjungi.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <form onSubmit={handleSaveNote} className="space-y-2 pt-3 border-t border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Catatan Ruangan (maks. 30 karakter)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={noteRoomId}
                      onChange={(e) => setNoteRoomId(e.target.value)}
                      placeholder="ID (R1)"
                      aria-label="ID ruangan untuk catatan"
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <input
                      type="text"
                      maxLength={30}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Tulis catatan (kosong = hapus)"
                      aria-label="Teks catatan ruangan"
                      className="col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Simpan Catatan
                  </button>
                  {noteFeedback !== '' && (
                    <p className="text-xs font-mono-tabular text-emerald-300">{noteFeedback}</p>
                  )}
                </form>
              </div>
            )}

            {activeTab === 'table' && (
              <div className="overflow-x-auto bg-slate-950 border border-slate-800 rounded-lg">
                <table className="w-full text-left font-mono-tabular text-xs">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2 px-2.5">ID</th>
                      <th className="py-2 px-2.5">Nama</th>
                      <th className="py-2 px-2.5">Tipe</th>
                      <th className="py-2 px-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {allRooms.map((r) => (
                      <tr key={r.roomId} className="text-slate-200">
                        <td className="py-1.5 px-2.5 font-semibold">{r.roomId}</td>
                        <td className="py-1.5 px-2.5">{r.visited ? r.name : '???'}</td>
                        <td className="py-1.5 px-2.5">{r.visited ? r.roomType : '???'}</td>
                        <td className="py-1.5 px-2.5 text-slate-400">
                          {r.visited ? 'dikunjungi' : 'belum'}/{r.cleared ? 'Y' : 'N'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Focused Victory / Game Over Modal */}
      {phase === 'gameover' && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gameover-heading"
        >
          <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-xl p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <AnimeAvatar size="md" name={session.player.name} />
              <div className="space-y-1">
                <h2
                  id="gameover-heading"
                  className={`font-display text-2xl font-bold text-balance ${
                    session.outcome === 'MENANG' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {session.outcome === 'MENANG'
                    ? 'Berhasil Keluar dari Dungeon'
                    : 'Permainan Berakhir - Kalah'}
                </h2>
                <p className="text-sm text-slate-300">
                  {session.outcome === 'MENANG'
                    ? 'Gerbang Keluar terbuka dengan relic lengkap.'
                    : session.outcome === 'KALAH_HP'
                    ? 'HP habis (tewas di dalam dungeon).'
                    : 'Torch habis (terjebak dalam kegelapan total).'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono-tabular text-xs bg-slate-950 border border-slate-800 rounded-lg p-4">
              <div>
                <div className="text-slate-400">Skor Akhir</div>
                <div className="text-lg font-bold text-slate-100">{session.player.score}</div>
              </div>
              <div>
                <div className="text-slate-400">Total Langkah</div>
                <div className="text-lg font-bold text-slate-100">{session.player.steps}</div>
              </div>
              <div className="col-span-2 pt-2 border-t border-slate-800">
                <div className="text-slate-400 mb-0.5">
                  Relic ({session.player.relics.size()}/{session.player.relicsNeeded})
                </div>
                <div className="text-amber-300">{session.player.relics.traverse()}</div>
              </div>
              <div className="col-span-2 pt-2 border-t border-slate-800">
                <div className="text-slate-400 mb-0.5">Jalur Riwayat</div>
                <div className="text-slate-200 break-words">{session.history.traverse()}</div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                data-start="true"
                onClick={() => startNewGame()}
                className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Main Lagi
              </button>
              <button
                type="button"
                onClick={() => setPhase('title')}
                className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Menu Awal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
