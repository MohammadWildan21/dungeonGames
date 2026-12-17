"""Antarmuka konsol berbasis teks ASCII untuk Dungeon Escape & Relics."""

from __future__ import annotations

import os

from game_logic import (
    Player,
    find_exit_hint,
    find_passage_by_direction,
    search_room,
    set_room_note,
)
from structures import (
    ActionLog,
    DIR_BARAT,
    DIR_SELATAN,
    DIR_TIMUR,
    DIR_UTARA,
    DungeonGraph,
    HistoryStack,
    RoomNode,
    TYPE_EXIT,
)

SEPARATOR = "=" * 60


def clear_screen() -> None:
    """Membersihkan layar terminal secara lintas platform."""
    os.system("cls" if os.name == "nt" else "clear")


def wait_enter() -> None:
    """Menunggu pengguna menekan Enter sebelum kembali ke layar utama."""
    try:
        input("\nTekan Enter untuk kembali...")
    except EOFError:
        return


def room_at(graph: DungeonGraph, x: int, y: int) -> RoomNode | None:
    """Mencari ruangan pada koordinat (x, y) dengan menelusuri linked list graph."""
    curr = graph.traverse_rooms()
    while curr is not None:
        if curr.grid_x == x and curr.grid_y == y:
            return curr
        curr = curr.next_room
    return None


def _has_visited_neighbor(graph: DungeonGraph, room: RoomNode) -> bool:
    """Memeriksa apakah ruangan bertetangga langsung dengan ruangan yang sudah visited."""
    p = room.adj_head
    while p is not None:
        neighbor = graph.find_room(p.target_room_id)
        if neighbor is not None and neighbor.visited:
            return True
        p = p.next
    return False


def _is_room_visible(graph: DungeonGraph, room: RoomNode, current_id: str) -> bool:
    """Menentukan apakah ruangan terlihat pada mini-map (fog of war)."""
    if room.room_id == current_id or room.visited:
        return True
    return _has_visited_neighbor(graph, room)


def _room_symbol(room: RoomNode, current_id: str) -> str:
    """Mengembalikan simbol 3 karakter ruangan sesuai prioritas tampilan."""
    if room.room_id == current_id:
        return "[@]"
    if room.room_type == TYPE_EXIT:
        return "[E]"
    if room.visited:
        return "[R]"
    return "[?]"


def _has_passage_to_dir(room: RoomNode, direction: str, target_id: str) -> bool:
    """Memeriksa apakah ruangan memiliki passage ke target_id pada arah tertentu."""
    p = room.adj_head
    while p is not None:
        if p.direction == direction and p.target_room_id == target_id:
            return True
        p = p.next
    return False


def render_minimap(graph: DungeonGraph, player: Player) -> str:
    """Merender mini-map ASCII tanpa array 2D melalui penelusuran linked list."""
    head = graph.traverse_rooms()
    if head is None:
        return "(peta kosong)"

    min_x = head.grid_x
    max_x = head.grid_x
    min_y = head.grid_y
    max_y = head.grid_y

    curr = head.next_room
    while curr is not None:
        if curr.grid_x < min_x:
            min_x = curr.grid_x
        if curr.grid_x > max_x:
            max_x = curr.grid_x
        if curr.grid_y < min_y:
            min_y = curr.grid_y
        if curr.grid_y > max_y:
            max_y = curr.grid_y
        curr = curr.next_room

    output = ""
    y = min_y
    while y <= max_y:
        row_str = ""
        conn_str = ""
        x = min_x
        while x <= max_x:
            room = room_at(graph, x, y)
            if room is not None and _is_room_visible(graph, room, player.current_room_id):
                sym = _room_symbol(room, player.current_room_id)
                east = room_at(graph, x + 1, y)
                if (
                    east is not None
                    and _is_room_visible(graph, east, player.current_room_id)
                    and _has_passage_to_dir(room, DIR_TIMUR, east.room_id)
                ):
                    horiz = "---"
                else:
                    horiz = "   "
                row_str = row_str + sym + horiz

                south = room_at(graph, x, y + 1)
                if (
                    south is not None
                    and _is_room_visible(graph, south, player.current_room_id)
                    and _has_passage_to_dir(room, DIR_SELATAN, south.room_id)
                ):
                    conn_str = conn_str + " |    "
                else:
                    conn_str = conn_str + "      "
            else:
                row_str = row_str + "      "
                conn_str = conn_str + "      "
            x += 1

        row_clean = row_str.rstrip()
        if output == "":
            output = row_clean
        else:
            output = output + "\n" + row_clean

        if y < max_y and conn_str.strip() != "":
            output = output + "\n" + conn_str.rstrip()
        y += 1

    return output


def _format_dir_label(room: RoomNode, key: str, direction: str, label: str) -> str:
    """Memformat label tombol gerak beserta biaya torch jika ada passage."""
    passage = find_passage_by_direction(room, direction)
    if passage is None:
        return "[" + key + "] -"
    return "[" + key + "] " + label + " (torch -" + str(passage.torch_cost) + ")"


def render_game_screen(
    graph: DungeonGraph,
    player: Player,
    room: RoomNode,
    log: ActionLog,
) -> None:
    """Menampilkan seluruh tampilan giliran: header, info ruangan, mini-map, log, kontrol."""
    clear_screen()
    print(SEPARATOR)
    print(
        "[HP: "
        + str(player.hp)
        + "/"
        + str(player.max_hp)
        + "] [TORCH: "
        + str(player.torch)
        + "/"
        + str(player.max_torch)
        + "] [RELIC: "
        + str(player.relics.size())
        + "/"
        + str(player.relics_needed)
        + "] [LOKASI: "
        + room.name
        + "]"
    )
    print(
        "Avatar: "
        + player.avatar
        + " "
        + player.name
        + " | Hadap: "
        + player.facing
        + " | Skor: "
        + str(player.score)
        + " | Langkah: "
        + str(player.steps)
    )
    print(SEPARATOR)

    print("Ruangan : " + room.name + " (" + room.room_id + ")")
    print("Info    : " + room.description)
    if room.note != "":
        print("Catatan : " + room.note)
    print(SEPARATOR)

    print("PETA DUNGEON (Legenda: [@]=Anda, [R]=Dikunjungi, [E]=Exit, [?]=Belum)")
    print(render_minimap(graph, player))
    print(SEPARATOR)

    print("LOG AKSI:")
    rendered_log = log.render()
    if rendered_log == "":
        print("> (belum ada aksi)")
    else:
        print(rendered_log)
    print(SEPARATOR)

    w_str = _format_dir_label(room, "W", DIR_UTARA, "Utara")
    a_str = _format_dir_label(room, "A", DIR_BARAT, "Barat")
    s_str = _format_dir_label(room, "S", DIR_SELATAN, "Selatan")
    d_str = _format_dir_label(room, "D", DIR_TIMUR, "Timur")
    print("GERAK : " + w_str + "  " + a_str + "  " + s_str + "  " + d_str)
    print("AKSI  : [B] Backtrack   [H] Riwayat Langkah   [R] Relic Terkumpul")
    print("        [F] Cari Ruangan  [N] Catatan Ruangan  [X] Buang Relic Teratas")
    print("        [T] Petunjuk Rute [M] Peta Semua Ruangan  [Q] Keluar")
    print(SEPARATOR)


def show_history_screen(history_stack: HistoryStack) -> None:
    """Menampilkan isi HistoryStack dari ruangan terbaru ke terlama."""
    clear_screen()
    print(SEPARATOR)
    print("RIWAYAT LANGKAH (HistoryStack)")
    print(SEPARATOR)
    print("Jalur mundur (top -> bottom):")
    print(history_stack.traverse())
    print("Total riwayat tersimpan: " + str(history_stack.size()))
    print(SEPARATOR)
    wait_enter()


def show_relics_screen(player: Player) -> None:
    """Menampilkan isi RelicStack dan jumlah relic yang terkumpul."""
    clear_screen()
    print(SEPARATOR)
    print("RELIC TERKUMPUL (RelicStack)")
    print(SEPARATOR)
    print("Daftar relic (terbaru -> terlama):")
    print(player.relics.traverse())
    print(
        "Jumlah relic: "
        + str(player.relics.size())
        + " / "
        + str(player.relics_needed)
        + " (syarat keluar)"
    )
    print(SEPARATOR)
    wait_enter()


def show_hint_screen(graph: DungeonGraph, player: Player) -> None:
    """Menampilkan hasil kompas BFS dari ruangan saat ini."""
    clear_screen()
    print(SEPARATOR)
    print("KOMPAS PETUNJUK RUTE (BFS)")
    print(SEPARATOR)
    print(find_exit_hint(graph, player.current_room_id))
    print(SEPARATOR)
    wait_enter()


def show_search_screen(graph: DungeonGraph) -> None:
    """Menampilkan antarmuka pencarian ruangan yang sudah dikunjungi."""
    clear_screen()
    print(SEPARATOR)
    print("CARI RUANGAN (Hanya Ruangan Dikunjungi)")
    print(SEPARATOR)
    try:
        keyword = input("Masukkan ID (mis. R2) atau kata kunci nama > ")
    except EOFError:
        return
    found = search_room(graph, keyword)
    if found is None:
        print("Ruangan tidak ditemukan atau belum pernah dikunjungi.")
    else:
        status_clear = "Sudah bersih" if found.cleared else "Belum bersih"
        catatan = found.note if found.note != "" else "(tidak ada)"
        print("ID       : " + found.room_id)
        print("Nama     : " + found.name)
        print("Tipe     : " + found.room_type)
        print("Status   : " + status_clear)
        print("Catatan  : " + catatan)
        print("Deskripsi: " + found.description)
    print(SEPARATOR)
    wait_enter()


def show_note_screen(graph: DungeonGraph) -> None:
    """Menampilkan antarmuka pembaruan catatan ruangan yang sudah dikunjungi."""
    clear_screen()
    print(SEPARATOR)
    print("CATATAN RUANGAN (Maksimal 30 Karakter)")
    print(SEPARATOR)
    try:
        room_id_raw = input("Masukkan ID ruangan (mis. R1) > ")
    except EOFError:
        return
    room_id = room_id_raw.strip().upper()
    room = graph.find_room(room_id)
    if room is None:
        print("Ruangan dengan ID '" + room_id + "' tidak ditemukan.")
        print(SEPARATOR)
        wait_enter()
        return
    if not room.visited:
        print("Ruangan " + room_id + " belum pernah dikunjungi.")
        print(SEPARATOR)
        wait_enter()
        return

    before_note = room.note if room.note != "" else "(kosong)"
    print("Ruangan         : " + room.name + " (" + room.room_id + ")")
    print("Catatan sebelum : " + before_note)
    try:
        new_text = input("Catatan baru (kosong = hapus) > ")
    except EOFError:
        return
    set_room_note(graph, room.room_id, new_text)
    after_note = room.note if room.note != "" else "(kosong)"
    print("Catatan sesudah : " + after_note)
    print(SEPARATOR)
    wait_enter()


def _pad_right(text: str, width: int) -> str:
    """Menambahkan spasi kanan agar kolom tabel rata kiri."""
    if len(text) >= width:
        return text[:width]
    return text + (" " * (width - len(text)))


def show_map_table_screen(graph: DungeonGraph) -> None:
    """Menampilkan tabel seluruh ruangan dungeon dengan fog of war untuk belum dikunjungi."""
    clear_screen()
    print(SEPARATOR)
    print("PETA SEMUA RUANGAN")
    print(SEPARATOR)
    header = (
        _pad_right("ID", 5)
        + _pad_right("Nama", 20)
        + _pad_right("Tipe", 10)
        + _pad_right("Status", 16)
        + "Catatan"
    )
    print(header)
    print("-" * 60)

    curr = graph.traverse_rooms()
    while curr is not None:
        if curr.visited:
            name_col = curr.name
            type_col = curr.room_type
            visit_str = "dikunjungi"
            clear_str = "Y" if curr.cleared else "N"
            status_col = visit_str + "/" + clear_str
            note_col = curr.note if curr.note != "" else "-"
        else:
            name_col = "???"
            type_col = "???"
            status_col = "belum/N"
            note_col = "-"

        row = (
            _pad_right(curr.room_id, 5)
            + _pad_right(name_col, 20)
            + _pad_right(type_col, 10)
            + _pad_right(status_col, 16)
            + note_col
        )
        print(row)
        curr = curr.next_room

    print(SEPARATOR)
    wait_enter()


def show_end_screen(
    status: str,
    player: Player,
    history_stack: HistoryStack,
) -> None:
    """Menampilkan layar akhir permainan beserta skor, relic, dan jalur riwayat."""
    clear_screen()
    print(SEPARATOR)
    if status == "MENANG":
        print("SELAMAT! ANDA BERHASIL KELUAR DARI DUNGEON!")
        print("Penyebab : Gerbang Keluar terbuka dengan relic lengkap.")
    elif status == "KALAH_HP":
        print("PERMAINAN BERAKHIR - KALAH")
        print("Penyebab : HP habis (tewas di dalam dungeon).")
    elif status == "KALAH_TORCH":
        print("PERMAINAN BERAKHIR - KALAH")
        print("Penyebab : Torch habis (terjebak dalam kegelapan total).")
    else:
        print("PERMAINAN BERAKHIR")
    print(SEPARATOR)
    print("Pemain        : " + player.avatar + " " + player.name)
    print("Skor Akhir    : " + str(player.score))
    print("Total Langkah : " + str(player.steps))
    print(
        "Relic ("
        + str(player.relics.size())
        + "/"
        + str(player.relics_needed)
        + ")   : "
        + player.relics.traverse()
    )
    print("Jalur Riwayat : " + history_stack.traverse())
    print(SEPARATOR)
