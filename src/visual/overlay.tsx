import { useEffect, useState } from 'react';
import {
  DungeonGraph,
  GameOutcome,
  HistoryStack,
  PendingEvent,
  Player,
  RoomNode,
  findExitHint,
  searchRoom,
  setRoomNote,
} from '../game/engine';

export type OverlayKind = 'NONE' | 'T' | 'H' | 'R' | 'F' | 'M';

interface HudOverlayProps {
  hp: number;
  maxHp: number;
  torch: number;
  maxTorch: number;
  relicCount: number;
  relicsNeeded: number;
  toastText: string;
  toastVisible: boolean;
  missionBanner: string;
  pendingEvent: PendingEvent;
  onEnemyChoice: (choice: 1 | 2) => void;
  onShrineChoice: (choice: 1 | 2 | 3) => void;
  activeOverlay: OverlayKind;
  onCloseOverlay: () => void;
  graph: DungeonGraph;
  player: Player;
  history: HistoryStack;
  onNoteSaved: () => void;
}

function TypewriterText({ text }: { text: string }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    setShown(0);
    const id = window.setInterval(() => {
      setShown((prev) => {
        if (prev >= text.length) {
          window.clearInterval(id);
          return prev;
        }
        return Math.min(text.length, prev + 2);
      });
    }, 32);
    return () => window.clearInterval(id);
  }, [text]);

  return <span>{text.slice(0, shown)}</span>;
}

export function GameOverlay({
  hp,
  maxHp,
  torch,
  maxTorch,
  relicCount,
  relicsNeeded,
  toastText,
  toastVisible,
  missionBanner,
  pendingEvent,
  onEnemyChoice,
  onShrineChoice,
  activeOverlay,
  onCloseOverlay,
  graph,
  player,
  history,
  onNoteSaved,
}: HudOverlayProps) {
  const [searchKw, setSearchKw] = useState('');
  const [noteRoomId, setNoteRoomId] = useState('R1');
  const [noteText, setNoteText] = useState('');
  const [noteMsg, setNoteMsg] = useState('');

  const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  const torchPct = Math.max(0, Math.min(100, (torch / maxTorch) * 100));

  const missionText =
    relicCount >= relicsNeeded
      ? 'Misi: Temukan Gerbang Keluar'
      : `Misi: Kumpulkan relic (${relicCount}/${relicsNeeded})`;

  const searchedRoom = searchRoom(graph, searchKw);
  const allRooms: RoomNode[] = [];
  let rPtr = graph.traverseRooms();
  while (rPtr !== null) {
    allRooms.push(rPtr);
    rPtr = rPtr.nextRoom;
  }

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const id = noteRoomId.trim().toUpperCase();
    const target = graph.findRoom(id);
    if (!target) {
      setNoteMsg(`Ruangan ${id || '(kosong)'} tidak ditemukan.`);
      return;
    }
    if (!target.visited) {
      setNoteMsg(`Ruangan ${id} belum pernah dikunjungi.`);
      return;
    }
    const before = target.note || '(kosong)';
    setRoomNote(graph, target.roomId, noteText);
    const after = target.note || '(kosong)';
    setNoteMsg(`Catatan ${target.roomId}: ${before} -> ${after}`);
    onNoteSaved();
  };

  return (
    <div className="fixed inset-0 pointer-events-none select-none z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Row: Minimal Corner HUD + Mission Tracker */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: HP, Torch, Relic */}
        <div className="space-y-1.5 font-mono-tabular text-xs text-[#e6dfd3] shrink-0">
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
              <path
                d="M8 14s-5.5-3.5-5.5-7.2A3.3 3.3 0 0 1 8 4.4a3.3 3.3 0 0 1 5.5 2.4C13.5 10.5 8 14 8 14z"
                fill="#991b1b"
                stroke="#e6dfd3"
                strokeWidth="1"
              />
            </svg>
            <div className="w-24 sm:w-28 h-2 bg-[#1a1815] border border-[#3a3630] overflow-hidden">
              <div
                className="h-full bg-[#991b1b] transition-all duration-200"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span data-testid="hud-hp">
              {hp}/{maxHp}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
              <path
                d="M8 1.5c2 2.4 3.2 4.3 2.5 6.3a2.7 2.7 0 0 1-5 0C4.8 5.8 6 3.9 8 1.5z"
                fill="#d97706"
              />
              <rect x="7" y="9.5" width="2" height="5" fill="#e6dfd3" />
            </svg>
            <div className="w-24 sm:w-28 h-2 bg-[#1a1815] border border-[#3a3630] overflow-hidden">
              <div
                className="h-full bg-[#d97706] transition-all duration-200"
                style={{ width: `${torchPct}%` }}
              />
            </div>
            <span data-testid="hud-torch">
              {torch}/{maxTorch}
            </span>
          </div>

          <div className="pl-5 text-[#e6dfd3]/90" data-testid="hud-relic">
            Relic {relicCount}/{relicsNeeded}
          </div>
        </div>

        {/* Top-Right: 1-line Mission Tracker */}
        <div
          className="font-mono-tabular text-xs sm:text-sm text-[#e6dfd3]/90 text-right"
          data-testid="mission-tracker"
        >
          {missionText}
        </div>
      </div>

      {/* Center Brief Mission Complete Banner */}
      {missionBanner !== '' && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 px-5 py-2.5 bg-[#121210]/95 border border-[#d97706] text-[#e6dfd3] font-mono-tabular text-xs sm:text-sm tracking-wide text-center shadow-lg">
          {missionBanner}
        </div>
      )}

      {/* Bottom Area: RPG Event Dialog OR Toast + 1-line Dim Key Hint */}
      <div className="flex flex-col items-center gap-3">
        {pendingEvent.kind === 'ENEMY' && (
          <div
            className="pointer-events-auto max-w-lg w-full bg-[#121210]/95 border border-[#3a3630] p-4 space-y-3 font-mono-tabular text-xs sm:text-sm text-[#e6dfd3]"
            role="dialog"
            aria-label="Pertemuan Musuh"
          >
            <div className="text-[#d97706] font-semibold">
              {pendingEvent.roomName} (Bahaya {pendingEvent.dangerLevel})
            </div>
            <p className="leading-relaxed">
              <TypewriterText
                text={`Sosok penjaga menghadang jalan Anda di ${pendingEvent.roomName}. Apa tindakan Anda?`}
              />
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onEnemyChoice(1)}
                className="px-3.5 py-1.5 bg-[#991b1b] hover:bg-[#b91c1c] text-[#e6dfd3] border border-[#e6dfd3]/20 cursor-pointer"
              >
                [1] Bertarung
              </button>
              <button
                type="button"
                onClick={() => onEnemyChoice(2)}
                className="px-3.5 py-1.5 bg-[#23201c] hover:bg-[#3a3630] text-[#e6dfd3] border border-[#3a3630] cursor-pointer"
              >
                [2] Kabur (HP -5, Torch -1)
              </button>
            </div>
          </div>
        )}

        {pendingEvent.kind === 'SHRINE' && (
          <div
            className="pointer-events-auto max-w-lg w-full bg-[#121210]/95 border border-[#3f6212] p-4 space-y-3 font-mono-tabular text-xs sm:text-sm text-[#e6dfd3]"
            role="dialog"
            aria-label="Kuil Tua"
          >
            <div className="text-[#65a30d] font-semibold">{pendingEvent.roomName}</div>
            <p className="leading-relaxed">
              <TypewriterText text="Altar tua memancarkan cahaya hijau lumut yang tenang. Pilih berkah kuil:" />
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onShrineChoice(1)}
                className="px-3 py-1.5 bg-[#3f6212] hover:bg-[#4d7c0f] text-[#e6dfd3] cursor-pointer"
              >
                [1] Pulihkan HP (+{pendingEvent.hpEffect})
              </button>
              <button
                type="button"
                onClick={() => onShrineChoice(2)}
                className="px-3 py-1.5 bg-[#d97706] hover:bg-[#b45309] text-[#0b0d0a] font-semibold cursor-pointer"
              >
                [2] Isi Torch (+{pendingEvent.torchEffect})
              </button>
              <button
                type="button"
                onClick={() => onShrineChoice(3)}
                className="px-3 py-1.5 bg-[#23201c] hover:bg-[#3a3630] text-[#e6dfd3] border border-[#3a3630] cursor-pointer"
              >
                [3] Lewati
              </button>
            </div>
          </div>
        )}

        {/* Toast Notification (bottom-center, fades cleanly) */}
        <div
          data-testid="game-toast"
          className={`px-4 py-1.5 bg-[#121210]/90 border border-[#3a3630] font-mono-tabular text-xs text-[#e6dfd3] transition-opacity duration-500 ${
            toastVisible && toastText !== '' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {toastText || ' '}
        </div>

        {/* Bottom 1-line dim controls */}
        <div className="font-mono-tabular text-[11px] leading-snug text-[#e6dfd3]/45 text-center">
          WASD gerak | B mundur | T kompas | H riwayat | R relic | F cari | M peta | X buang relic
        </div>
      </div>

      {/* Centered Semi-Transparent Educational Overlays (T, H, R, F, M) */}
      {activeOverlay !== 'NONE' && (
        <div
          className="fixed inset-0 z-30 bg-[#0b0d0a]/75 pointer-events-auto flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-xl w-full bg-[#121210]/95 border border-[#3a3630] p-5 space-y-4 font-mono-tabular text-xs text-[#e6dfd3] max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#3a3630] pb-2.5">
              <span className="text-sm font-semibold text-[#d97706]">
                {activeOverlay === 'T' && 'Kompas Petunjuk Rute (Queue + BFS)'}
                {activeOverlay === 'H' && `Riwayat Langkah (HistoryStack · ${history.size()})`}
                {activeOverlay === 'R' &&
                  `Relic Terkumpul (RelicStack · ${player.relics.size()}/${player.relicsNeeded})`}
                {activeOverlay === 'F' && 'Cari Ruangan & Catatan (Graph)'}
                {activeOverlay === 'M' && 'Tabel Semua Ruangan (DungeonGraph.traverse_rooms)'}
              </span>
              <button
                type="button"
                onClick={onCloseOverlay}
                className="px-2.5 py-1 bg-[#23201c] hover:bg-[#3a3630] border border-[#3a3630] text-[#e6dfd3] cursor-pointer"
              >
                Tutup [Esc]
              </button>
            </div>

            {activeOverlay === 'T' && (
              <pre
                className="whitespace-pre-wrap leading-relaxed text-[#e6dfd3]"
                data-testid="overlay-bfs"
              >
                {findExitHint(graph, player.currentRoomId)}
              </pre>
            )}

            {activeOverlay === 'H' && (
              <div className="space-y-2" data-testid="overlay-history">
                <div className="text-[#e6dfd3]/70">Top -&gt; Bottom:</div>
                <div className="p-3 bg-[#0b0d0a] border border-[#3a3630] break-words">
                  {history.traverse()}
                </div>
              </div>
            )}

            {activeOverlay === 'R' && (
              <div className="space-y-2" data-testid="overlay-relics">
                <div className="text-[#e6dfd3]/70">Terbaru -&gt; Terlama:</div>
                <div className="p-3 bg-[#0b0d0a] border border-[#3a3630] text-[#d97706] break-words">
                  {player.relics.traverse()}
                </div>
              </div>
            )}

            {activeOverlay === 'F' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="overlay-search" className="block text-[#e6dfd3]/80">
                    Cari Ruangan Dikunjungi (ID atau Nama):
                  </label>
                  <input
                    id="overlay-search"
                    type="text"
                    value={searchKw}
                    onChange={(e) => setSearchKw(e.target.value)}
                    placeholder="Contoh: R2 atau Lorong"
                    className="w-full px-3 py-2 bg-[#0b0d0a] border border-[#3a3630] text-[#e6dfd3] focus:outline-none focus:border-[#d97706]"
                  />
                  {searchKw.trim() !== '' && (
                    <div className="p-2.5 bg-[#0b0d0a] border border-[#3a3630]">
                      {searchedRoom ? (
                        <div>
                          {searchedRoom.roomId} - {searchedRoom.name} ({searchedRoom.roomType}) |{' '}
                          {searchedRoom.cleared ? 'Bersih' : 'Aktif'} | Catatan:{' '}
                          {searchedRoom.note || '(kosong)'}
                        </div>
                      ) : (
                        <div className="text-[#e6dfd3]/60">
                          Ruangan tidak ditemukan atau belum dikunjungi.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <form onSubmit={handleSaveNote} className="space-y-2 pt-3 border-t border-[#3a3630]">
                  <div className="text-[#e6dfd3]/80">Catatan Ruangan (maks. 30 karakter):</div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={noteRoomId}
                      onChange={(e) => setNoteRoomId(e.target.value)}
                      placeholder="ID (R1)"
                      aria-label="ID ruangan"
                      className="px-2.5 py-1.5 bg-[#0b0d0a] border border-[#3a3630] text-[#e6dfd3] focus:outline-none focus:border-[#d97706]"
                    />
                    <input
                      type="text"
                      maxLength={30}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Teks catatan"
                      aria-label="Teks catatan"
                      className="col-span-2 px-2.5 py-1.5 bg-[#0b0d0a] border border-[#3a3630] text-[#e6dfd3] focus:outline-none focus:border-[#d97706]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-[#23201c] hover:bg-[#3a3630] border border-[#3a3630] text-[#e6dfd3] cursor-pointer"
                  >
                    Simpan Catatan
                  </button>
                  {noteMsg !== '' && <div className="text-[#65a30d]">{noteMsg}</div>}
                </form>
              </div>
            )}

            {activeOverlay === 'M' && (
              <div className="overflow-x-auto bg-[#0b0d0a] border border-[#3a3630]">
                <table className="w-full text-left">
                  <thead className="border-b border-[#3a3630] text-[#e6dfd3]/70">
                    <tr>
                      <th className="py-1.5 px-2">ID</th>
                      <th className="py-1.5 px-2">Nama</th>
                      <th className="py-1.5 px-2">Tipe</th>
                      <th className="py-1.5 px-2">Status</th>
                      <th className="py-1.5 px-2">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#23201c]">
                    {allRooms.map((r) => (
                      <tr key={r.roomId}>
                        <td className="py-1.5 px-2">{r.roomId}</td>
                        <td className="py-1.5 px-2">{r.visited ? r.name : '???'}</td>
                        <td className="py-1.5 px-2">{r.visited ? r.roomType : '???'}</td>
                        <td className="py-1.5 px-2">
                          {r.visited ? 'dikunjungi' : 'belum'}/{r.cleared ? 'Y' : 'N'}
                        </td>
                        <td className="py-1.5 px-2">{r.visited && r.note ? r.note : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function TitleOverlay({
  nameInput,
  seedInput,
  onNameChange,
  onSeedChange,
  onStart,
}: {
  nameInput: string;
  seedInput: string;
  onNameChange: (v: string) => void;
  onSeedChange: (v: string) => void;
  onStart: () => void;
}) {
  return (
    <main className="fixed inset-0 bg-[#0b0d0a] text-[#e6dfd3] flex flex-col items-center justify-center px-6 py-10">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-4xl font-bold text-[#e6dfd3] tracking-wide text-balance">
            Dungeon Escape &amp; Relics
          </h1>
          <p className="font-mono-tabular text-xs text-[#e6dfd3]/65">
            Masuki hutan dungeon yang gelap, kumpulkan 2 relic, dan temukan Gerbang Keluar.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onStart();
          }}
          className="bg-[#121210] border border-[#3a3630] p-5 space-y-4 text-left font-mono-tabular text-xs"
        >
          <div>
            <label htmlFor="player-name" className="block text-[#e6dfd3]/80 mb-1">
              Nama Petualang (maks. 12 karakter)
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={12}
              value={nameInput}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Pengembara"
              className="w-full px-3 py-2 bg-[#0b0d0a] border border-[#3a3630] text-[#e6dfd3] focus:outline-none focus:border-[#d97706]"
            />
          </div>

          <div>
            <label htmlFor="seed-input" className="block text-[#e6dfd3]/80 mb-1">
              Seed Acak (opsional, mis. 42)
            </label>
            <input
              id="seed-input"
              type="text"
              value={seedInput}
              onChange={(e) => onSeedChange(e.target.value)}
              placeholder="Kosongkan untuk acak"
              className="w-full px-3 py-2 bg-[#0b0d0a] border border-[#3a3630] text-[#e6dfd3] focus:outline-none focus:border-[#d97706]"
            />
          </div>

          <button
            type="submit"
            data-start="true"
            className="w-full py-2.5 px-4 bg-[#d97706] hover:bg-[#b45309] text-[#0b0d0a] font-bold text-sm cursor-pointer"
          >
            Masuk ke Dungeon
          </button>
        </form>

        <p className="font-mono-tabular text-[11px] text-[#e6dfd3]/50">
          WASD gerak | B mundur | T kompas | H riwayat | R relic | F cari | M peta | X buang relic
        </p>
      </div>
    </main>
  );
}

export function EndScreenOverlay({
  outcome,
  player,
  history,
  onRestart,
  onToTitle,
}: {
  outcome: GameOutcome;
  player: Player;
  history: HistoryStack;
  onRestart: () => void;
  onToTitle: () => void;
}) {
  const title =
    outcome === 'MENANG'
      ? 'ANDA BERHASIL KELUAR'
      : outcome === 'KALAH_HP'
      ? 'TEWAS'
      : 'KEGELAPAN TOTAL';

  const titleColor =
    outcome === 'MENANG'
      ? 'text-[#65a30d]'
      : outcome === 'KALAH_HP'
      ? 'text-[#991b1b]'
      : 'text-[#d97706]';

  return (
    <div
      className="fixed inset-0 z-40 bg-[#0b0d0a]/95 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-heading"
    >
      <div className="max-w-md w-full bg-[#121210] border border-[#3a3630] p-6 space-y-5 font-mono-tabular text-xs text-[#e6dfd3]">
        <div className="space-y-1">
          <h2 id="end-heading" className={`font-display text-3xl font-bold ${titleColor}`}>
            {title}
          </h2>
          <p className="text-[#e6dfd3]/75">
            {outcome === 'MENANG'
              ? 'Gerbang Keluar terbuka dengan relic lengkap.'
              : outcome === 'KALAH_HP'
              ? 'Nyawa Anda habis di dalam dungeon.'
              : 'Obor padam dan kegelapan menelan langkah Anda.'}
          </p>
        </div>

        <div className="space-y-2.5 bg-[#0b0d0a] border border-[#3a3630] p-4">
          <div className="flex justify-between">
            <span className="text-[#e6dfd3]/65">Skor Akhir</span>
            <span className="font-bold">{player.score}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#e6dfd3]/65">Total Langkah</span>
            <span className="font-bold">{player.steps}</span>
          </div>
          <div className="pt-2 border-t border-[#23201c]">
            <div className="text-[#e6dfd3]/65 mb-1">
              Relic ({player.relics.size()}/{player.relicsNeeded}):
            </div>
            <div className="text-[#d97706] break-words">{player.relics.traverse()}</div>
          </div>
          <div className="pt-2 border-t border-[#23201c]">
            <div className="text-[#e6dfd3]/65 mb-1">Jalur Riwayat:</div>
            <div className="text-[#e6dfd3] break-words">{history.traverse()}</div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="flex-1 py-2.5 px-4 bg-[#d97706] hover:bg-[#b45309] text-[#0b0d0a] font-bold cursor-pointer"
          >
            Main Ulang
          </button>
          <button
            type="button"
            onClick={onToTitle}
            className="py-2.5 px-4 bg-[#23201c] hover:bg-[#3a3630] border border-[#3a3630] text-[#e6dfd3] cursor-pointer"
          >
            Menu Awal
          </button>
        </div>
      </div>
    </div>
  );
}
