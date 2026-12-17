# Rencana Commit Log Bertahap - Dungeon Escape & Relics

Dokumen ini berisi rencana 10 commit bertahap untuk pengembangan proyek Tugas Besar Struktur Data **"Dungeon Escape & Relics"**.

---

## Commit 1 - Inisialisasi struktur repositori dan konstanta dasar
- **Pesan Commit**: `chore: inisialisasi struktur repositori dan konstanta modul`
- **Isi Commit**:
  - Membuat kerangka berkas proyek (`structures.py`, `game_logic.py`, `ui_console.py`, `main.py`, `test_game.py`, `README.md`).
  - Mendefinisikan konstanta arah (`DIR_UTARA`, `DIR_SELATAN`, `DIR_TIMUR`, `DIR_BARAT`), tipe ruangan (`ENTRANCE`, `HALLWAY`, `TRAP`, `ENEMY`, `SHRINE`, `RELIC`, `EXIT`), serta fungsi pembantu `opposite_direction` di `structures.py`.

## Commit 2 - Implementasi ADT Stack (`HistoryStack` dan `RelicStack`)
- **Pesan Commit**: `feat(structures): implementasi StackNode, HistoryStack, dan RelicStack`
- **Isi Commit**:
  - Menambahkan `StackNode` berbasis pointer objek.
  - Mengimplementasikan `HistoryStack` (`push`, `pop`, `peek`, `is_empty`, `size` O(1) via `count`, dan `traverse` dari top ke bottom).
  - Mengimplementasikan `RelicStack` sebagai kelas turunan untuk koleksi relic LIFO.

## Commit 3 - Implementasi ADT Queue dan `ActionLog`
- **Pesan Commit**: `feat(structures): implementasi QueueNode, SimpleQueue, LogNode, dan ActionLog`
- **Isi Commit**:
  - Menambahkan `QueueNode` dan `SimpleQueue` dengan operasi `enqueue`, `dequeue` (mereset `rear = None` saat kosong), `is_empty`, dan `size`.
  - Menambahkan `LogNode` dan `ActionLog` berkapasitas maksimal 4 pesan dengan `add` dan `render` berawalan `> `.

## Commit 4 - Implementasi ADT Graph Adjacency Linked List
- **Pesan Commit**: `feat(structures): implementasi PassageNode, RoomNode, DungeonGraph, dan VisitNode`
- **Isi Commit**:
  - Mengimplementasikan `DungeonGraph` (`add_room` menolak ID duplikat, `add_passage` validasi dua sisi sebelum mutasi, `find_room`, `get_passages`, `traverse_rooms`, `update_note`).
  - Menambahkan `VisitNode` sebagai struktur penanda kunjungan BFS tanpa `set`/`dict`.

## Commit 5 - Pembangunan peta default dan validasi integritas dungeon
- **Pesan Commit**: `feat(logic): tambah build_default_dungeon dan validate_dungeon`
- **Isi Commit**:
  - Menambahkan kelas `Player` beserta atribut state pemain.
  - Mengimplementasikan `build_default_dungeon` dengan 12 ruangan (`R1`..`R12`) dan 14 lorong dua arah sesuai koordinat `(x, y)`.
  - Mengimplementasikan `validate_dungeon` untuk mengecek arah unik, kesimetrisan lorong, dan keterjangkauan seluruh ruangan dari `R1` menggunakan BFS manual.

## Commit 6 - Implementasi mekanik pergerakan dan backtrack
- **Pesan Commit**: `feat(logic): implementasi move_to_room dan backtrack_room`
- **Isi Commit**:
  - Mengimplementasikan `move_to_room` dengan validasi lorong sebelum mutasi state, pengurangan torch, `HistoryStack.push`, update `facing`, dan penanganan `torch <= 0`.
  - Mengimplementasikan `backtrack_room` menggunakan `HistoryStack.pop` tanpa push ulang dan aman saat stack kosong.

## Commit 7 - Implementasi resolver event ruangan dan kondisi akhir
- **Pesan Commit**: `feat(logic): implementasi resolve_room_event, ask_choice, dan check_game_over`
- **Isi Commit**:
  - Menambahkan `ask_choice` dengan validasi rentang angka dan penanganan `EOFError`.
  - Mengimplementasikan seluruh perilaku event (`ENTRANCE`, `HALLWAY`, `TRAP`, `ENEMY` termasuk mekanik kabur, `SHRINE`, `RELIC`, `EXIT`) dengan parameter `ask` yang dapat diinjeksi untuk pengujian.
  - Mengimplementasikan `check_game_over` sesuai urutan prioritas `KALAH_HP`, `KALAH_TORCH`, `MENANG`, `LANJUT`.

## Commit 8 - Implementasi kompas BFS dan operasi pencarian/catatan/buang relic
- **Pesan Commit**: `feat(logic): tambah find_exit_hint, search_room, set_room_note, dan discard_top_relic`
- **Isi Commit**:
  - Mengimplementasikan `find_exit_hint` menggunakan `SimpleQueue` dan `VisitNode` baru tiap pemanggilan beserta pelacakan `parent_id` untuk arah langkah pertama.
  - Menambahkan `search_room` (hanya ruangan visited), `set_room_note`, dan `discard_top_relic` (mengurangi skor tanpa negatif serta membuka ulang ruangan relic).

## Commit 9 - Implementasi antarmuka konsol ASCII dan mini-map tanpa array 2D
- **Pesan Commit**: `feat(ui): implementasi ui_console dengan header, mini-map, log, dan layar tambahan`
- **Isi Commit**:
  - Mengimplementasikan `render_minimap` dan `room_at` dengan fog of war melalui penelusuran linked list.
  - Mengimplementasikan `render_game_screen` selebar 60 kolom ASCII serta layar `[H]`, `[R]`, `[F]`, `[N]`, `[T]`, `[M]`, dan `show_end_screen`.

## Commit 10 - Integrasi game loop, pengujian otomatis, dan dokumentasi
- **Pesan Commit**: `test,docs: tambah main.py, test_game.py, README.md, dan COMMIT_LOG.md`
- **Isi Commit**:
  - Menyelesaikan game loop interaktif di `main.py` termasuk input nama/seed, konfirmasi keluar, main ulang dengan objek baru, dan penanganan bersih `KeyboardInterrupt`/`EOFError`.
  - Menulis pengujian otomatis berbasis `assert` di `test_game.py` untuk seluruh ADT, validasi, gerak, kabur, buang relic, BFS, menang, dan kalah.
  - Melengkapi dokumentasi proyek di `README.md` dan rencana commit di `COMMIT_LOG.md`.
