# Dungeon Escape & Relics

Game turn-based dungeon crawler berbasis console (CLI) dalam bahasa Python yang dibuat untuk Tugas Besar Struktur Data bertema **"Replikasi Mekanik Game"**. Pemain mengendalikan avatar `@` untuk menjelajahi peta dungeon bercabang, mengumpulkan minimal 2 relic, bertahan dari jebakan dan musuh dengan menjaga HP dan Torch, lalu membuka Gerbang Keluar (`EXIT`).

Seluruh struktur data inti (Stack, Queue, Linked List, dan Graph Adjacency Linked List) diimplementasikan secara manual menggunakan class Node dan pointer objek tanpa memanfaatkan struktur koleksi built-in (`list`, `dict`, `set`, `collections`, `queue`, dan sejenisnya).

---

## Mekanik Game yang Direplikasi

| No | Mekanik Game | Game Inspirasi | Struktur Data / Algoritma | Peran dalam Kode |
|---|---|---|---|---|
| 1 | Navigasi peta ruangan bercabang | Pixel Dungeon | Graph (Adjacency Linked List) | `DungeonGraph`, `RoomNode`, `PassageNode` pada `structures.py` |
| 2 | Mundur langkah (Retreat / Backtrack) | Dungeon Crawler Klasik | Stack (LIFO Linked List) | `HistoryStack` pada `structures.py` dan `backtrack_room` pada `game_logic.py` |
| 3 | Koleksi dan pembuangan relic teratas | Slay the Spire | Stack (LIFO Linked List) | `RelicStack` pada `structures.py` dan `discard_top_relic` pada `game_logic.py` |
| 4 | Kompas petunjuk rute terdekat | Rogue / Dungeon Compass | Queue (FIFO) + BFS | `SimpleQueue`, `VisitNode`, dan `find_exit_hint` pada `game_logic.py` |

---

## Fitur Utama

1. **Eksplorasi Berbasis Turn & Fog of War**: Mini-map ASCII dirender langsung melalui penelusuran linked list tanpa array 2D, hanya menampilkan ruangan yang sudah dikunjungi dan tetangga langsungnya.
2. **Event Ruangan Deterministik**: Mendukung tipe ruangan `ENTRANCE`, `HALLWAY`, `TRAP`, `ENEMY` (bertarung atau kabur), `SHRINE` (pulihkan HP atau isi Torch), `RELIC`, dan `EXIT`.
3. **Operasi Manipulasi Data Lengkap**:
   - **Insert**: `push` langkah/relic, `enqueue` BFS, `add_room`, `add_passage`, `ActionLog.add`.
   - **Delete**: `pop` pada `HistoryStack` saat backtrack/kabur, `pop` pada `RelicStack` saat membuang relic teratas (membuka kembali ruangan relic asal), `dequeue` pada `SimpleQueue`, penghapusan node terlama di `ActionLog`.
   - **Search**: `find_room`, `search_room` (pencarian ID tepat atau substring nama pada ruangan dikunjungi), `find_exit_hint` (BFS jarak terpendek).
   - **Update**: `set_room_note` / `DungeonGraph.update_note` (catatan ruangan maksimal 30 karakter).
   - **Traversal**: `traverse()` pada Stack, `traverse_rooms()` pada Graph, `ActionLog.render()`, serta tabel peta semua ruangan `[M]`.
4. **Validasi Peta Otomatis**: `validate_dungeon` memastikan tidak ada arah ganda, seluruh lorong dua arah simetris, dan seluruh 12 ruangan terjangkau dari `R1`.

---

## Tabel Struktur Data

| ADT / Struktur | File | Fungsi / Modul Pemakai | Justifikasi Pemilihan | Kompleksitas |
|---|---|---|---|---|
| `HistoryStack` (`StackNode`) | `structures.py` | `move_to_room`, `backtrack_room`, `resolve_room_event` (kabur), `show_history_screen` | Prinsip LIFO cocok untuk fitur mundur karena ruangan yang paling terakhir ditinggalkan harus menjadi tujuan pertama saat retreat. | `push`, `pop`, `peek`, `size`: O(1); `traverse`: O(n) |
| `RelicStack` (`StackNode`) | `structures.py` | `resolve_room_event` (RELIC), `discard_top_relic`, `show_relics_screen`, `check_game_over` | Menyimpan koleksi relic berurutan dari yang terbaru diperoleh dan membatasi pembuangan hanya pada relic teratas (LIFO). | `push`, `pop`, `peek`, `size`: O(1); `traverse`: O(n) |
| `SimpleQueue` (`QueueNode`) | `structures.py` | `validate_dungeon`, `find_exit_hint` | Prinsip FIFO menjamin eksplorasi lapis demi lapis pada BFS sehingga target pertama yang ditemukan memiliki jarak ruangan minimum. | `enqueue`, `dequeue`, `is_empty`, `size`: O(1) |
| `ActionLog` (`LogNode`) | `structures.py` | `move_to_room`, `backtrack_room`, `resolve_room_event`, `discard_top_relic`, `render_game_screen` | Linked list berkapasitas tetap (4 baris) efisien untuk antrean log terbaru dengan penghapusan elemen terlama di `head`. | `add`: O(1); `render`: O(1) (maks 4 node) |
| `DungeonGraph` (`RoomNode`, `PassageNode`) | `structures.py` | `build_default_dungeon`, `validate_dungeon`, `move_to_room`, `render_minimap`, `search_room`, `set_room_note` | Adjacency linked list hemat memori untuk graph dungeon yang jarang (sparse) karena setiap ruangan hanya menyimpan pointer lorong yang benar-benar ada. | `add_room`: O(V); `find_room`: O(V); `add_passage`: O(V + deg) |
| `VisitNode` | `structures.py` | `validate_dungeon`, `find_exit_hint` | Linked list penanda kunjungan dan `parent_id` sementara selama BFS tanpa menggunakan `set` atau `dict` built-in. | Cek/cari kunjungan: O(V); rekonstruksi parent: O(V) |

---

## Kontrol Permainan

- **Gerak**:
  - `W` : Jalan ke Utara
  - `A` : Jalan ke Barat
  - `S` : Jalan ke Selatan
  - `D` : Jalan ke Timur
- **Aksi**:
  - `B` : Backtrack (mundur satu langkah memakai `HistoryStack`, Torch -1)
  - `H` : Lihat Riwayat Langkah (`HistoryStack.traverse()`)
  - `R` : Lihat Relic Terkumpul (`RelicStack.traverse()`)
  - `F` : Cari Ruangan yang sudah dikunjungi
  - `N` : Tambah/ubah/hapus Catatan Ruangan (maks 30 karakter)
  - `X` : Buang Relic Teratas (skor -25, ruangan relic terbuka lagi)
  - `T` : Petunjuk Rute / Kompas BFS (gratis tanpa Torch)
  - `M` : Tabel Peta Semua Ruangan
  - `Q` : Keluar permainan (dengan konfirmasi `Y/N`)

---

## Cara Menjalankan

Pastikan Python 3.10 atau lebih baru terpasang.

1. Menjalankan game utama:
   ```bash
   python main.py
   ```
2. Menjalankan seluruh pengujian otomatis:
   ```bash
   python test_game.py
   ```

---

## Aturan Menang / Kalah dan Urutan Evaluasi

Fungsi `check_game_over(player, room)` dipanggil setelah setiap aksi pengubah state (gerak, backtrack, buang relic) sebelum prompt berikutnya, dengan urutan evaluasi tetap:

1. **`KALAH_HP`**: Jika `player.hp <= 0` -> Pemain tewas di dalam dungeon.
2. **`KALAH_TORCH`**: Jika `player.torch <= 0` -> Kegelapan total (tetap berlaku kalah meskipun torch habis tepat saat tiba di ruangan `EXIT`).
3. **`MENANG`**: Jika `room.room_type == "EXIT"` dan `player.relics.size() >= player.relics_needed` (2 relic) -> Gerbang terbuka dan pemain berhasil keluar.
4. **`LANJUT`**: Selain kondisi di atas, permainan terus berlanjut.

---

## Contoh Skenario Permainan

### Contoh Skenario Menang (Seed `42`)
Urutan input baris demi baris:
```text
Raka
42
D
D
1
W
D
S
D
N
```
Penjelasan alur:
- Nama `Raka`, seed `42`.
- `D`: `R1 -> R2` (Torch 19).
- `D`: `R2 -> R4` (Torch 18), bertemu musuh di Barak Penjaga, pilih `1` (Bertarung). Menang dengan HP 94, Skor 20, Torch +2 menjadi 20.
- `W`: `R4 -> R6` (Torch 18), mengambil relic `Piala Perak` (Relic 1/2, Skor 45).
- `D`: `R6 -> R8` (Torch 16), mengambil relic `Mahkota Emas` (Relic 2/2, Skor 70).
- `S`: `R8 -> R7` (Torch 14).
- `D`: `R7 -> R11` (Torch 12), tiba di `Gerbang Keluar (EXIT)` dengan 2/2 relic -> **MENANG**.
- `N`: Tidak main ulang.

### Contoh Skenario Kalah (Kehabisan Torch)
Urutan input baris demi baris:
```text
Sari
7
D
A
D
A
D
A
D
A
D
A
D
A
D
A
D
A
D
A
D
A
N
```
Penjelasan alur:
- Pemain `Sari` berjalan bolak-balik antara `R1` dan `R2` (masing-masing butuh 1 torch) sebanyak 20 kali hingga `torch == 0` -> **`KALAH_TORCH`** (Kegelapan total).

---

## Batasan dan Asumsi

1. Aplikasi murni berbasis terminal teks ASCII (tanpa warna ANSI atau emoji) agar kompatibel dengan Windows CMD dan terminal standar.
2. Seluruh struktur data inti dibangun manual dengan linked list tanpa `list`, `dict`, `set`, `collections`, atau `queue`.
3. Peta default bersifat tetap (`12` ruangan, `14` lorong dua arah) dengan syarat menang minimal `2` dari `3` relic yang tersedia.
4. Jumlah maksimum karakter nama pemain adalah 12 karakter (default `Pengembara`), dan catatan ruangan maksimal 30 karakter.

---

## Anggota Kelompok

| No | Nama Lengkap | NIM |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
