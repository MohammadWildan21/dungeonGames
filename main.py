"""Titik masuk program dan game loop utama Dungeon Escape & Relics."""

from __future__ import annotations

import random

from game_logic import (
    DEFAULT_PLAYER_NAME,
    Player,
    START_ROOM_ID,
    backtrack_room,
    build_default_dungeon,
    check_game_over,
    discard_top_relic,
    find_passage_by_direction,
    move_to_room,
    validate_dungeon,
)
from structures import (
    ActionLog,
    DIR_BARAT,
    DIR_SELATAN,
    DIR_TIMUR,
    DIR_UTARA,
    DungeonGraph,
    HistoryStack,
)
from ui_console import (
    SEPARATOR,
    clear_screen,
    render_game_screen,
    show_end_screen,
    show_hint_screen,
    show_history_screen,
    show_map_table_screen,
    show_note_screen,
    show_relics_screen,
    show_search_screen,
)


def _ask_yes_no(prompt: str) -> bool:
    """Meminta konfirmasi Y atau N dari pengguna hingga valid."""
    while True:
        raw = input(prompt).strip().upper()
        if raw == "":
            print("Masukkan Y atau N.")
            continue
        ch = raw[0]
        if ch == "Y":
            return True
        if ch == "N":
            return False
        print("Masukkan Y atau N.")


def _direction_from_command(cmd: str) -> str | None:
    """Memetakan tombol W/A/S/D ke konstanta arah gerak."""
    if cmd == "W":
        return DIR_UTARA
    if cmd == "A":
        return DIR_BARAT
    if cmd == "S":
        return DIR_SELATAN
    if cmd == "D":
        return DIR_TIMUR
    return None


def _run_single_game() -> bool:
    """Menjalankan satu sesi permainan lengkap dan mengembalikan True jika main ulang."""
    clear_screen()
    print(SEPARATOR)
    print("        DUNGEON ESCAPE & RELICS (CONSOLE EDITION)")
    print(SEPARATOR)
    name_input = input("Nama petualang (kosong = " + DEFAULT_PLAYER_NAME + ") > ")
    seed_input = input("Seed acak (opsional, kosong = acak) > ").strip()

    if seed_input != "":
        try:
            seed_value = int(seed_input)
            random.seed(seed_value)
        except ValueError:
            random.seed()
    else:
        random.seed()

    graph = DungeonGraph()
    build_default_dungeon(graph)
    if not validate_dungeon(graph):
        print("Galat: struktur peta dungeon tidak valid. Program dihentikan.")
        return False

    start_room = graph.find_room(START_ROOM_ID)
    if start_room is None:
        print("Galat: ruangan awal R1 tidak ditemukan. Program dihentikan.")
        return False
    start_room.visited = True
    start_room.cleared = True

    player = Player(name_input)
    history_stack = HistoryStack()
    log = ActionLog()
    log.add("Petualangan dimulai di " + start_room.name + ".")

    while True:
        current_room = graph.find_room(player.current_room_id)
        if current_room is None:
            print("Galat: posisi ruangan pemain tidak valid.")
            return False

        render_game_screen(graph, player, current_room, log)
        raw = input("Pilihan > ")
        cleaned = raw.strip().upper()
        if cleaned == "":
            log.add("Perintah tidak dikenal.")
            continue

        cmd = cleaned[0]
        state_changed = False
        direction = _direction_from_command(cmd)

        if direction is not None:
            passage = find_passage_by_direction(current_room, direction)
            if passage is None:
                log.add("Dinding. Tidak ada jalan ke " + direction + ".")
            else:
                move_to_room(graph, history_stack, player, passage.target_room_id, log)
                state_changed = True
        elif cmd == "B":
            backtrack_room(graph, history_stack, player, log)
            state_changed = True
        elif cmd == "H":
            show_history_screen(history_stack)
        elif cmd == "R":
            show_relics_screen(player)
        elif cmd == "F":
            show_search_screen(graph)
        elif cmd == "N":
            show_note_screen(graph)
        elif cmd == "X":
            discard_top_relic(player, graph, log)
            state_changed = True
        elif cmd == "T":
            show_hint_screen(graph, player)
        elif cmd == "M":
            show_map_table_screen(graph)
        elif cmd == "Q":
            if _ask_yes_no("Yakin ingin keluar dari permainan? (Y/N) > "):
                print("Keluar dari permainan. Sampai jumpa.")
                return False
        else:
            log.add("Perintah tidak dikenal.")

        if state_changed:
            updated_room = graph.find_room(player.current_room_id)
            if updated_room is None:
                print("Galat: ruangan tujuan tidak ditemukan.")
                return False
            status = check_game_over(player, updated_room)
            if status != "LANJUT":
                show_end_screen(status, player, history_stack)
                return _ask_yes_no("Main ulang dari awal? (Y/N) > ")


def main() -> None:
    """Fungsi utama yang mengelola pengulangan permainan dan keluar bersih."""
    try:
        keep_playing = True
        while keep_playing:
            keep_playing = _run_single_game()
    except KeyboardInterrupt:
        print("\nPermainan dihentikan dengan bersih. Sampai jumpa.")
    except EOFError:
        print("\nPermainan dihentikan dengan bersih. Sampai jumpa.")


if __name__ == "__main__":
    main()
