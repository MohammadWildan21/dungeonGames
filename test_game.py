"""Pengujian otomatis berbasis assert untuk seluruh struktur data dan mekanik game."""

from __future__ import annotations

import random

from game_logic import (
    Player,
    backtrack_room,
    build_default_dungeon,
    check_game_over,
    discard_top_relic,
    find_exit_hint,
    find_passage_by_direction,
    move_to_room,
    resolve_room_event,
    search_room,
    set_room_note,
    validate_dungeon,
)
from structures import (
    ActionLog,
    DIR_TIMUR,
    DIR_UTARA,
    DungeonGraph,
    HistoryStack,
    RelicStack,
    SimpleQueue,
    TYPE_ENEMY,
    TYPE_ENTRANCE,
    TYPE_EXIT,
    TYPE_TRAP,
)


def _fake_ask_fight(prompt: str, max_option: int) -> int:
    """Fungsi input palsu untuk memilih bertarung (opsi 1)."""
    return 1


def _fake_ask_flee(prompt: str, max_option: int) -> int:
    """Fungsi input palsu untuk memilih kabur (opsi 2)."""
    return 2


def test_stacks() -> None:
    """Menguji HistoryStack dan RelicStack pada kondisi kosong dan terisi."""
    hs = HistoryStack()
    assert hs.is_empty() is True
    assert hs.size() == 0
    assert hs.pop() is None
    assert hs.peek() is None
    assert hs.traverse() == "(kosong)"

    hs.push("R1")
    hs.push("R2")
    hs.push("R4")
    assert hs.is_empty() is False
    assert hs.size() == 3
    assert hs.peek() == "R4"
    assert hs.traverse() == "R4 -> R2 -> R1"
    assert hs.pop() == "R4"
    assert hs.size() == 2
    assert hs.pop() == "R2"
    assert hs.pop() == "R1"
    assert hs.pop() is None
    assert hs.is_empty() is True

    rs = RelicStack()
    assert rs.traverse() == "(kosong)"
    rs.push("Piala Perak")
    rs.push("Mahkota Emas")
    assert rs.size() == 2
    assert rs.traverse() == "Mahkota Emas -> Piala Perak"
    assert rs.pop() == "Mahkota Emas"
    assert rs.size() == 1


def test_queue_and_action_log() -> None:
    """Menguji SimpleQueue FIFO, reset rear saat kosong, dan kapasitas ActionLog."""
    q = SimpleQueue()
    assert q.is_empty() is True
    assert q.dequeue() is None
    q.enqueue("A")
    q.enqueue("B")
    assert q.size() == 2
    assert q.dequeue() == "A"
    assert q.dequeue() == "B"
    assert q.is_empty() is True
    assert q.rear is None
    assert q.dequeue() is None

    q.enqueue("C")
    assert q.size() == 1
    assert q.front is not None and q.front.data == "C"
    assert q.rear is not None and q.rear.data == "C"
    assert q.dequeue() == "C"
    assert q.rear is None

    log = ActionLog()
    assert log.render() == ""
    log.add("Satu")
    log.add("Dua")
    log.add("Tiga")
    log.add("Empat")
    log.add("Lima")
    assert log.count == 4
    rendered = log.render()
    assert "> Satu" not in rendered
    assert "> Dua" in rendered
    assert "> Lima" in rendered


def test_graph_validation_and_integrity() -> None:
    """Menguji penolakan room duplikat, arah ganda tanpa setengah jadi, dan validasi default."""
    g = DungeonGraph()
    g.add_room("A", "Ruang A", TYPE_ENTRANCE, "Awal")
    raised_dup = False
    try:
        g.add_room("A", "Ruang A2", TYPE_ENTRANCE, "Duplikat")
    except ValueError:
        raised_dup = True
    assert raised_dup is True

    g.add_room("B", "Ruang B", TYPE_EXIT, "Keluar")
    g.add_room("C", "Ruang C", TYPE_TRAP, "Jebakan")
    g.add_passage("A", "B", DIR_TIMUR, 1, True)
    assert g.find_room("B") is not None
    assert find_passage_by_direction(g.find_room("B"), "BARAT") is not None

    raised_dir = False
    try:
        g.add_passage("A", "C", DIR_TIMUR, 2, True)
    except ValueError:
        raised_dir = True
    assert raised_dir is True
    assert g.find_room("C").adj_head is None

    raised_rev_dir = False
    try:
        g.add_passage("C", "B", DIR_TIMUR, 2, True)
    except ValueError:
        raised_rev_dir = True
    assert raised_rev_dir is True
    assert g.find_room("C").adj_head is None

    default_g = DungeonGraph()
    build_default_dungeon(default_g)
    assert validate_dungeon(default_g) is True
    assert default_g.room_count == 12


def test_movement_and_backtrack() -> None:
    """Menguji gerak valid/invalid, dinding W di R1, dan backtrack aman pada stack kosong."""
    g = DungeonGraph()
    build_default_dungeon(g)
    player = Player("Raka")
    hs = HistoryStack()
    log = ActionLog()

    assert backtrack_room(g, hs, player, log) == "EMPTY"
    assert player.torch == 20
    assert player.steps == 0

    r1 = g.find_room("R1")
    assert r1 is not None
    assert find_passage_by_direction(r1, DIR_UTARA) is None

    res_bad = move_to_room(g, hs, player, "R11", log)
    assert res_bad == "INVALID"
    assert player.current_room_id == "R1"
    assert player.torch == 20
    assert player.steps == 0
    assert hs.is_empty() is True

    p_east = find_passage_by_direction(r1, DIR_TIMUR)
    assert p_east is not None
    res_ok = move_to_room(g, hs, player, p_east.target_room_id, log)
    assert res_ok == "OK"
    assert player.current_room_id == "R2"
    assert player.facing == DIR_TIMUR
    assert player.torch == 19
    assert player.steps == 1
    assert hs.peek() == "R1"

    assert backtrack_room(g, hs, player, log) == "OK"
    assert player.current_room_id == "R1"
    assert player.torch == 18
    assert hs.is_empty() is True


def test_bfs_hint_from_r1() -> None:
    """Menguji find_exit_hint dari R1 menghasilkan jarak EXIT 4 dan langkah awal TIMUR."""
    g = DungeonGraph()
    build_default_dungeon(g)
    hint = find_exit_hint(g, "R1")
    assert "4" in hint
    assert "TIMUR" in hint


def test_flee_from_enemy() -> None:
    """Menguji mekanik kabur dari ENEMY tanpa men-clear ruangan musuh."""
    g = DungeonGraph()
    build_default_dungeon(g)
    player = Player("Raka")
    hs = HistoryStack()
    log = ActionLog()

    move_to_room(g, hs, player, "R2", log)
    r4 = g.find_room("R4")
    assert r4 is not None and r4.room_type == TYPE_ENEMY
    hs.push("R2")
    player.current_room_id = "R4"
    hp_before = player.hp
    torch_before = player.torch

    res = resolve_room_event(r4, player, log, hs, g, ask=_fake_ask_flee)
    assert res == "FLED"
    assert player.current_room_id == "R2"
    assert player.hp == hp_before - 5
    assert player.torch == torch_before - 1
    assert r4.cleared is False


def test_discard_relic_and_search_note() -> None:
    """Menguji pembuangan relic membuka ulang ruangannya serta search dan note."""
    g = DungeonGraph()
    build_default_dungeon(g)
    player = Player("Raka")
    hs = HistoryStack()
    log = ActionLog()

    assert discard_top_relic(player, g, log) == "EMPTY"
    assert player.score == 0

    move_to_room(g, hs, player, "R2", log)
    move_to_room(g, hs, player, "R3", log)
    move_to_room(g, hs, player, "R6", log)
    r6 = g.find_room("R6")
    assert r6 is not None and r6.cleared is True
    assert player.relics.size() == 1
    assert player.score == 25

    removed = discard_top_relic(player, g, log)
    assert removed == "Piala Perak"
    assert player.score == 0
    assert player.relics.size() == 0
    assert r6.cleared is False

    player.score = 10
    r8 = g.find_room("R8")
    assert r8 is not None
    player.relics.push("Mahkota Emas")
    r8.cleared = True
    discard_top_relic(player, g, log)
    assert player.score == 0

    assert search_room(g, "r2") is not None
    assert search_room(g, "R11") is None
    assert set_room_note(g, "R2", "Jalan aman menuju timur") is True
    assert g.find_room("R2").note == "Jalan aman menuju timur"
    assert set_room_note(g, "R11", "Tidak boleh") is False


def test_win_and_loss_scenarios() -> None:
    """Menguji skenario MENANG, EXIT terkunci, KALAH_TORCH, dan KALAH_HP."""
    random.seed(42)
    g = DungeonGraph()
    build_default_dungeon(g)
    player = Player("Pemenang")
    hs = HistoryStack()
    log = ActionLog()

    move_to_room(g, hs, player, "R2", log)
    r4 = g.find_room("R4")
    assert r4 is not None
    player.torch -= 1
    hs.push("R2")
    player.current_room_id = "R4"
    player.steps += 1
    r4.visited = True
    res_r4 = resolve_room_event(r4, player, log, hs, g, ask=_fake_ask_fight)
    assert res_r4 == "OK"
    assert r4.cleared is True

    move_to_room(g, hs, player, "R6", log)
    move_to_room(g, hs, player, "R8", log)
    move_to_room(g, hs, player, "R7", log)
    move_to_room(g, hs, player, "R11", log)
    r11 = g.find_room("R11")
    assert r11 is not None
    assert player.relics.size() == 2
    assert check_game_over(player, r11) == "MENANG"

    # Uji EXIT terkunci dengan relic kurang
    g_lock = DungeonGraph()
    build_default_dungeon(g_lock)
    p_lock = Player("Terkunci")
    hs_lock = HistoryStack()
    log_lock = ActionLog()
    move_to_room(g_lock, hs_lock, p_lock, "R2", log_lock)
    p_lock.current_room_id = "R4"
    r4_lock = g_lock.find_room("R4")
    r4_lock.cleared = True
    move_to_room(g_lock, hs_lock, p_lock, "R7", log_lock)
    res_exit = move_to_room(g_lock, hs_lock, p_lock, "R11", log_lock)
    r11_lock = g_lock.find_room("R11")
    assert res_exit == "LOCKED"
    assert r11_lock.cleared is False
    assert check_game_over(p_lock, r11_lock) == "LANJUT"
    assert backtrack_room(g_lock, hs_lock, p_lock, log_lock) == "OK"
    assert p_lock.current_room_id == "R7"

    # Uji KALAH_TORCH dengan bolak-balik sampai torch habis
    g_dark = DungeonGraph()
    build_default_dungeon(g_dark)
    p_dark = Player("Gelap")
    hs_dark = HistoryStack()
    log_dark = ActionLog()
    while p_dark.torch > 0:
        move_to_room(g_dark, hs_dark, p_dark, "R2", log_dark)
        if p_dark.torch <= 0:
            break
        backtrack_room(g_dark, hs_dark, p_dark, log_dark)
    curr_dark = g_dark.find_room(p_dark.current_room_id)
    assert curr_dark is not None
    assert check_game_over(p_dark, curr_dark) == "KALAH_TORCH"

    # Uji KALAH_HP dengan HP kecil masuk TRAP (seed memicu trap)
    random.seed(1)
    g_hp = DungeonGraph()
    build_default_dungeon(g_hp)
    p_hp = Player("Rapuh")
    hs_hp = HistoryStack()
    log_hp = ActionLog()
    p_hp.hp = 10
    move_to_room(g_hp, hs_hp, p_hp, "R2", log_hp)
    move_to_room(g_hp, hs_hp, p_hp, "R3", log_hp)
    r3_hp = g_hp.find_room("R3")
    assert r3_hp is not None
    assert check_game_over(p_hp, r3_hp) == "KALAH_HP"


def run_all_tests() -> None:
    """Menjalankan seluruh fungsi pengujian dan mencetak konfirmasi kelulusan."""
    test_stacks()
    test_queue_and_action_log()
    test_graph_validation_and_integrity()
    test_movement_and_backtrack()
    test_bfs_hint_from_r1()
    test_flee_from_enemy()
    test_discard_relic_and_search_note()
    test_win_and_loss_scenarios()
    print("SEMUA TES LULUS")


if __name__ == "__main__":
    run_all_tests()
