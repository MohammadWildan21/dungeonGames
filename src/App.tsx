import { useCallback, useEffect, useRef, useState } from 'react';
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
  TYPE_TRAP,
  backtrackRoom,
  buildDefaultDungeon,
  checkGameOver,
  createSeededRng,
  discardTopRelic,
  findPassageByDirection,
  findPassageTo,
  moveToRoom,
  resolveEnemyChoice,
  resolveShrineChoice,
  validateDungeon,
} from './game/engine';
import {
  AnimatorState,
  FLEE_DURATION_SEC,
  WALK_DURATION_SEC,
  createAnimatorState,
  startWalkAnimation,
  stepAnimator,
  triggerDamageEffect,
  triggerWallBump,
} from './visual/animator';
import { renderDungeonScene } from './visual/renderer';
import {
  EndScreenOverlay,
  GameOverlay,
  OverlayKind,
  TitleOverlay,
} from './visual/overlay';

type AppPhase = 'title' | 'playing' | 'gameover';

interface RuntimeSession {
  graph: DungeonGraph;
  player: Player;
  history: HistoryStack;
  log: ActionLog;
  rng: () => number;
  anim: AnimatorState;
  displayHp: number;
  displayTorch: number;
  displayRelicCount: number;
  pendingEvent: PendingEvent;
  outcome: GameOutcome;
}

function createRuntimeSession(playerName: string, seedInput: string): RuntimeSession {
  const graph = buildDefaultDungeon(new DungeonGraph());
  validateDungeon(graph);
  const player = new Player(playerName);
  const history = new HistoryStack();
  const log = new ActionLog();
  log.add('Petualangan dimulai di Gerbang Masuk.');
  const startRoom = graph.findRoom(player.currentRoomId)!;
  return {
    graph,
    player,
    history,
    log,
    rng: createSeededRng(seedInput),
    anim: createAnimatorState(startRoom),
    displayHp: player.hp,
    displayTorch: player.torch,
    displayRelicCount: player.relics.size(),
    pendingEvent: { kind: 'NONE' },
    outcome: 'LANJUT',
  };
}

function extractLastLogMessage(log: ActionLog): string {
  const rendered = log.render();
  if (rendered === '') return '';
  const lines = rendered.split('\n');
  const last = lines[lines.length - 1] ?? '';
  return last.startsWith('> ') ? last.slice(2) : last;
}

export default function App() {
  const [phase, setPhase] = useState<AppPhase>('title');
  const [nameInput, setNameInput] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [activeOverlay, setActiveOverlay] = useState<OverlayKind>('NONE');
  const [toastText, setToastText] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [missionBanner, setMissionBanner] = useState('');
  const [, setUiTick] = useState(0);

  const sessionRef = useRef<RuntimeSession>(createRuntimeSession('', ''));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const endTimerRef = useRef<number | null>(null);
  const autostartRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    setToastVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2600);
  }, []);

  const showMissionBanner = useCallback((msg: string) => {
    setMissionBanner(msg);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setMissionBanner('');
    }, 3600);
  }, []);

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  const finishIfGameOver = useCallback((s: RuntimeSession) => {
    const room = s.graph.findRoom(s.player.currentRoomId);
    if (!room) return;
    const outcome = checkGameOver(s.player, room);
    s.outcome = outcome;
    if (outcome !== 'LANJUT') {
      s.pendingEvent = { kind: 'NONE' };
      if (outcome === 'KALAH_TORCH') {
        s.anim.fadingToDark = true;
        if (endTimerRef.current !== null) window.clearTimeout(endTimerRef.current);
        endTimerRef.current = window.setTimeout(() => {
          setPhase('gameover');
        }, 900);
      } else {
        if (endTimerRef.current !== null) window.clearTimeout(endTimerRef.current);
        endTimerRef.current = window.setTimeout(() => {
          setPhase('gameover');
        }, 450);
      }
    }
    setUiTick((t) => t + 1);
  }, []);

  const startNewGame = useCallback(
    (overrideName?: string, overrideSeed?: string) => {
      if (endTimerRef.current !== null) window.clearTimeout(endTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      const next = createRuntimeSession(
        overrideName ?? nameInput,
        overrideSeed ?? seedInput
      );
      sessionRef.current = next;
      setActiveOverlay('NONE');
      setMissionBanner('');
      setPhase('playing');
      showToast('Anda memasuki Gerbang Masuk.');
      setUiTick((t) => t + 1);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [nameInput, seedInput, showToast]
  );

  useEffect(() => {
    if (autostartRef.current) return;
    autostartRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startNewGame('Pengembara', '42');
    }
  }, [startNewGame]);

  // Mount canvas animation loop & resize observer while playing
  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const pixelScale = window.innerWidth >= 1024 ? 1.5 : 1;
      canvas.width = Math.max(320, Math.round(window.innerWidth / pixelScale));
      canvas.height = Math.max(240, Math.round(window.innerHeight / pixelScale));
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      const elapsedMs = now - lastTime;
      if (elapsedMs < 24) return;
      lastTime = now;
      const dt = elapsedMs / 1000;
      const s = sessionRef.current;
      stepAnimator(s.anim, dt);
      renderDungeonScene(canvas, s.graph, s.player, s.anim, s.displayTorch);
    };
    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [phase]);

  const handleMoveDirection = useCallback(
    (direction: Direction) => {
      const s = sessionRef.current;
      if (
        phase !== 'playing' ||
        activeOverlay !== 'NONE' ||
        s.pendingEvent.kind !== 'NONE' ||
        s.anim.moving ||
        s.outcome !== 'LANJUT'
      ) {
        return;
      }

      const currentRoom = s.graph.findRoom(s.player.currentRoomId);
      if (!currentRoom) return;
      const passage = findPassageByDirection(currentRoom, direction);
      if (!passage) {
        triggerWallBump(s.anim, direction);
        showToast('Dinding.');
        return;
      }

      const prevHp = s.player.hp;
      const prevRelics = s.player.relics.size();
      const targetRoom = s.graph.findRoom(passage.targetRoomId);
      if (!targetRoom) return;

      const wasCleared = targetRoom.cleared;
      const res = moveToRoom(
        s.graph,
        s.history,
        s.player,
        targetRoom.roomId,
        s.log,
        s.rng
      );
      s.displayTorch = s.player.torch;
      setUiTick((t) => t + 1);

      startWalkAnimation(s.anim, targetRoom, direction, WALK_DURATION_SEC, () => {
        s.displayHp = s.player.hp;
        s.displayRelicCount = s.player.relics.size();
        s.pendingEvent = res.pendingEvent;

        if (s.player.hp < prevHp) {
          triggerDamageEffect(s.anim);
        }

        if (s.player.relics.size() > prevRelics) {
          const topRelic = s.player.relics.peek() ?? 'Relic';
          showToast(
            `Relic diperoleh: ${topRelic} (${s.player.relics.size()}/${s.player.relicsNeeded}).`
          );
          if (prevRelics < s.player.relicsNeeded && s.player.relics.size() >= s.player.relicsNeeded) {
            showMissionBanner(
              `MISI SELESAI: ${s.player.relicsNeeded} relic terkumpul. Temukan Gerbang Keluar.`
            );
          }
        } else if (res.status === 'LOCKED') {
          showToast(
            `Gerbang terkunci. Relic: ${s.player.relics.size()}/${s.player.relicsNeeded}.`
          );
        } else if (!wasCleared && targetRoom.roomType === TYPE_TRAP) {
          showToast(extractLastLogMessage(s.log));
        } else if (res.pendingEvent.kind === 'NONE') {
          showToast(`Anda memasuki ${targetRoom.name}.`);
        } else {
          setToastVisible(false);
        }

        finishIfGameOver(s);
      });
    },
    [phase, activeOverlay, showToast, showMissionBanner, finishIfGameOver]
  );

  const handleBacktrack = useCallback(() => {
    const s = sessionRef.current;
    if (
      phase !== 'playing' ||
      activeOverlay !== 'NONE' ||
      s.pendingEvent.kind !== 'NONE' ||
      s.anim.moving ||
      s.outcome !== 'LANJUT'
    ) {
      return;
    }

    const fromRoom = s.graph.findRoom(s.player.currentRoomId);
    const prevHp = s.player.hp;
    const prevRelics = s.player.relics.size();
    const res = backtrackRoom(s.graph, s.history, s.player, s.log, s.rng);
    if (res.status === 'EMPTY' || res.status === 'INVALID') {
      showToast(extractLastLogMessage(s.log));
      return;
    }

    const destRoom = s.graph.findRoom(s.player.currentRoomId);
    if (!destRoom) return;
    const pBack = fromRoom ? findPassageTo(fromRoom, destRoom.roomId) : null;
    const walkDir = pBack ? pBack.direction : s.anim.facing;

    s.displayTorch = s.player.torch;
    setUiTick((t) => t + 1);

    startWalkAnimation(s.anim, destRoom, walkDir, WALK_DURATION_SEC, () => {
      s.displayHp = s.player.hp;
      s.displayRelicCount = s.player.relics.size();
      s.pendingEvent = res.pendingEvent;

      if (s.player.hp < prevHp) {
        triggerDamageEffect(s.anim);
      }
      if (s.player.relics.size() > prevRelics) {
        const topRelic = s.player.relics.peek() ?? 'Relic';
        showToast(
          `Relic diperoleh: ${topRelic} (${s.player.relics.size()}/${s.player.relicsNeeded}).`
        );
        if (prevRelics < s.player.relicsNeeded && s.player.relics.size() >= s.player.relicsNeeded) {
          showMissionBanner(
            `MISI SELESAI: ${s.player.relicsNeeded} relic terkumpul. Temukan Gerbang Keluar.`
          );
        }
      } else if (res.pendingEvent.kind === 'NONE') {
        showToast(`Mundur ke ${destRoom.name}.`);
      }

      finishIfGameOver(s);
    });
  }, [phase, activeOverlay, showToast, showMissionBanner, finishIfGameOver]);

  const handleDiscardRelic = useCallback(() => {
    const s = sessionRef.current;
    if (
      phase !== 'playing' ||
      activeOverlay !== 'NONE' ||
      s.pendingEvent.kind !== 'NONE' ||
      s.anim.moving ||
      s.outcome !== 'LANJUT'
    ) {
      return;
    }
    discardTopRelic(s.player, s.graph, s.log);
    s.displayRelicCount = s.player.relics.size();
    showToast(extractLastLogMessage(s.log));
    finishIfGameOver(s);
  }, [phase, activeOverlay, showToast, finishIfGameOver]);

  const handleEnemyChoice = useCallback(
    (choice: 1 | 2) => {
      const s = sessionRef.current;
      if (s.pendingEvent.kind !== 'ENEMY' || s.anim.moving) return;
      const enemyRoom = s.graph.findRoom(s.pendingEvent.roomId);
      if (!enemyRoom) return;

      const prevHp = s.player.hp;
      const result = resolveEnemyChoice(
        enemyRoom,
        s.player,
        s.history,
        s.graph,
        s.log,
        choice,
        s.rng
      );
      s.pendingEvent = { kind: 'NONE' };

      if (result === 'FLED') {
        const destRoom = s.graph.findRoom(s.player.currentRoomId);
        s.displayTorch = s.player.torch;
        s.displayHp = s.player.hp;
        triggerDamageEffect(s.anim);
        setUiTick((t) => t + 1);
        if (destRoom) {
          const pBack = findPassageTo(enemyRoom, destRoom.roomId);
          startWalkAnimation(
            s.anim,
            destRoom,
            pBack ? pBack.direction : s.anim.facing,
            FLEE_DURATION_SEC,
            () => {
              showToast(extractLastLogMessage(s.log));
              finishIfGameOver(s);
            }
          );
          return;
        }
      }

      s.displayHp = s.player.hp;
      s.displayTorch = s.player.torch;
      if (s.player.hp < prevHp) {
        triggerDamageEffect(s.anim);
      }
      showToast(extractLastLogMessage(s.log));
      finishIfGameOver(s);
    },
    [showToast, finishIfGameOver]
  );

  const handleShrineChoice = useCallback(
    (choice: 1 | 2 | 3) => {
      const s = sessionRef.current;
      if (s.pendingEvent.kind !== 'SHRINE' || s.anim.moving) return;
      const shrineRoom = s.graph.findRoom(s.pendingEvent.roomId);
      if (!shrineRoom) return;

      resolveShrineChoice(shrineRoom, s.player, s.log, choice);
      s.pendingEvent = { kind: 'NONE' };
      s.displayHp = s.player.hp;
      s.displayTorch = s.player.torch;
      showToast(extractLastLogMessage(s.log));
      finishIfGameOver(s);
    },
    [showToast, finishIfGameOver]
  );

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

      if (phase !== 'playing') return;

      if (e.key === 'Escape' && activeOverlay !== 'NONE') {
        e.preventDefault();
        setActiveOverlay('NONE');
        return;
      }

      if (isTyping) return;

      const s = sessionRef.current;
      if (s.anim.moving || s.outcome !== 'LANJUT') return;

      const key = e.key.toUpperCase();
      if (s.pendingEvent.kind === 'ENEMY') {
        if (key === '1') {
          e.preventDefault();
          handleEnemyChoice(1);
        } else if (key === '2') {
          e.preventDefault();
          handleEnemyChoice(2);
        }
        return;
      }

      if (s.pendingEvent.kind === 'SHRINE') {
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

      if (key === 'T') {
        e.preventDefault();
        setActiveOverlay((cur) => (cur === 'T' ? 'NONE' : 'T'));
        return;
      }
      if (key === 'H') {
        e.preventDefault();
        setActiveOverlay((cur) => (cur === 'H' ? 'NONE' : 'H'));
        return;
      }
      if (key === 'R') {
        e.preventDefault();
        setActiveOverlay((cur) => (cur === 'R' ? 'NONE' : 'R'));
        return;
      }
      if (key === 'F' || key === 'N') {
        e.preventDefault();
        setActiveOverlay((cur) => (cur === 'F' ? 'NONE' : 'F'));
        return;
      }
      if (key === 'M') {
        e.preventDefault();
        setActiveOverlay((cur) => (cur === 'M' ? 'NONE' : 'M'));
        return;
      }

      if (activeOverlay !== 'NONE') return;

      if (key === 'W' || e.key === 'ArrowUp') {
        e.preventDefault();
        handleMoveDirection(DIR_UTARA);
      } else if (key === 'A' || e.key === 'ArrowLeft') {
        e.preventDefault();
        handleMoveDirection(DIR_BARAT);
      } else if (key === 'S' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleMoveDirection(DIR_SELATAN);
      } else if (key === 'D' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleMoveDirection(DIR_TIMUR);
      } else if (key === 'B') {
        e.preventDefault();
        handleBacktrack();
      } else if (key === 'X') {
        e.preventDefault();
        handleDiscardRelic();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    activeOverlay,
    startNewGame,
    handleMoveDirection,
    handleBacktrack,
    handleDiscardRelic,
    handleEnemyChoice,
    handleShrineChoice,
  ]);

  const s = sessionRef.current;

  if (phase === 'title') {
    return (
      <TitleOverlay
        nameInput={nameInput}
        seedInput={seedInput}
        onNameChange={setNameInput}
        onSeedChange={setSeedInput}
        onStart={() => startNewGame()}
      />
    );
  }

  return (
    <div className="fixed inset-0 bg-[#0b0d0a] overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block w-full h-full [image-rendering:pixelated]"
        aria-label="Dunia Dungeon Escape and Relics"
      />

      <GameOverlay
        hp={s.displayHp}
        maxHp={s.player.maxHp}
        torch={s.displayTorch}
        maxTorch={s.player.maxTorch}
        relicCount={s.displayRelicCount}
        relicsNeeded={s.player.relicsNeeded}
        toastText={toastText}
        toastVisible={toastVisible}
        missionBanner={missionBanner}
        pendingEvent={s.pendingEvent}
        onEnemyChoice={handleEnemyChoice}
        onShrineChoice={handleShrineChoice}
        activeOverlay={activeOverlay}
        onCloseOverlay={() => setActiveOverlay('NONE')}
        graph={s.graph}
        player={s.player}
        history={s.history}
        onNoteSaved={() => setUiTick((t) => t + 1)}
      />

      {phase === 'gameover' && (
        <EndScreenOverlay
          outcome={s.outcome}
          player={s.player}
          history={s.history}
          onRestart={() => startNewGame()}
          onToTitle={() => setPhase('title')}
        />
      )}
    </div>
  );
}
