"""Logika permainan, pembuatan dungeon, pergerakan, event, dan BFS kompas."""

from __future__ import annotations

import random
from typing import Callable

from structures import (
    ActionLog,
    DIR_BARAT,
    DIR_SELATAN,
    DIR_TIMUR,
    DIR_UTARA,
    DungeonGraph,
    HistoryStack,
    PassageNode,
    RelicStack,
    RoomNode,
    SimpleQueue,
    TYPE_ENEMY,
    TYPE_ENTRANCE,
    TYPE_EXIT,
    TYPE_HALLWAY,
    TYPE_RELIC,
    TYPE_SHRINE,
    TYPE_TRAP,
    VisitNode,
    opposite_direction,
)

DEFAULT_PLAYER_NAME = "Pengembara"
MAX_PLAYER_NAME_LEN = 12
PLAYER_AVATAR = "@"
DEFAULT_HP = 100
DEFAULT_TORCH = 20
RELICS_NEEDED = 2
START_ROOM_ID = "R1"

TRAP_CHANCE = 0.6
ENEMY_DMG_MIN = 3
ENEMY_DMG_MAX = 6
ENEMY_REWARD_TORCH = 2
ENEMY_SCORE_MULT = 10
FLEE_HP_COST = 5
FLEE_TORCH_COST = 1
BACKTRACK_TORCH_COST = 1
RELIC_SCORE = 25


class Player:
    """Menyimpan state pemain termasuk posisi, HP, torch, skor, dan relic."""

    def __init__(self, name: str = DEFAULT_PLAYER_NAME) -> None:
        """Inisialisasi pemain dengan nama maksimal 12 karakter dan nilai awal."""
        cleaned = name.strip()
        if cleaned == "":
            cleaned = DEFAULT_PLAYER_NAME
        self.name: str = cleaned[:MAX_PLAYER_NAME_LEN]
        self.avatar: str = PLAYER_AVATAR
        self.facing: str = DIR_TIMUR
        self.hp: int = DEFAULT_HP
        self.max_hp: int = DEFAULT_HP
        self.torch: int = DEFAULT_TORCH
        self.max_torch: int = DEFAULT_TORCH
        self.relics_needed: int = RELICS_NEEDED
        self.current_room_id: str = START_ROOM_ID
        self.score: int = 0
        self.steps: int = 0
        self.relics: RelicStack = RelicStack()


def _clamp(value: int, low: int, high: int) -> int:
    """Membatasi nilai skalar di antara batas bawah dan atas."""
    if value < low:
        return low
    if value > high:
        return high
    return value


def build_default_dungeon(graph: DungeonGraph) -> DungeonGraph:
    """Membangun peta dungeon default dengan 12 ruangan dan 14 lorong dua arah."""
    r1 = graph.add_room(
        "R1",
        "Gerbang Masuk",
        TYPE_ENTRANCE,
        "Gerbang batu tua menjadi titik awal perjalanan di dalam dungeon.",
        grid_x=0,
        grid_y=1,
    )
    r1.visited = True
    r1.cleared = True

    graph.add_room(
        "R2",
        "Lorong Utama",
        TYPE_HALLWAY,
        "Koridor bercabang dengan bekas langkah petualang terdahulu.",
        grid_x=1,
        grid_y=1,
    )
    graph.add_room(
        "R3",
        "Ruang Jebakan",
        TYPE_TRAP,
        "Lantai berubin retak dengan celah panah tersembunyi di dinding.",
        danger_level=2,
        hp_effect=15,
        grid_x=1,
        grid_y=0,
    )
    graph.add_room(
        "R4",
        "Barak Penjaga",
        TYPE_ENEMY,
        "Pos jaga gelap tempat makhluk penjaga berpatroli.",
        danger_level=2,
        grid_x=2,
        grid_y=1,
    )
    graph.add_room(
        "R5",
        "Kuil Tua",
        TYPE_SHRINE,
        "Altar batu bercahaya redup yang memancarkan ketenangan.",
        hp_effect=20,
        torch_effect=5,
        grid_x=1,
        grid_y=2,
    )
    graph.add_room(
        "R6",
        "Ruang Relic Perak",
        TYPE_RELIC,
        "Ruangan berdebu dengan tumpuan marmer yang berkilau perak.",
        relic_name="Piala Perak",
        grid_x=2,
        grid_y=0,
    )
    graph.add_room(
        "R7",
        "Persimpangan Gelap",
        TYPE_HALLWAY,
        "Persimpangan dingin yang mengarah ke beberapa ruang terdalam.",
        grid_x=3,
        grid_y=1,
    )
    graph.add_room(
        "R8",
        "Ruang Relic Emas",
        TYPE_RELIC,
        "Kubah kuno tempat mahkota keemasan tersimpan di atas altar.",
        relic_name="Mahkota Emas",
        grid_x=3,
        grid_y=0,
    )
    graph.add_room(
        "R9",
        "Gua Penjaga",
        TYPE_ENEMY,
        "Gua lembap yang dijaga monster buas bertubuh besar.",
        danger_level=3,
        grid_x=3,
        grid_y=2,
    )
    graph.add_room(
        "R10",
        "Ruang Relic Giok",
        TYPE_RELIC,
        "Relung batu hijau tempat artefak giok kuno diletakkan.",
        relic_name="Cakram Giok",
        grid_x=2,
        grid_y=2,
    )
    graph.add_room(
        "R11",
        "Gerbang Keluar",
        TYPE_EXIT,
        "Pintu raksasa bertatahkan simbol relic menuju dunia luar.",
        grid_x=4,
        grid_y=1,
    )
    graph.add_room(
        "R12",
        "Lorong Buntu",
        TYPE_HALLWAY,
        "Ujung lorong sempit yang tertutup runtuhan batu besar.",
        grid_x=0,
        grid_y=2,
    )

    graph.add_passage("R1", "R2", DIR_TIMUR, 1, True)
    graph.add_passage("R2", "R3", DIR_UTARA, 2, True)
    graph.add_passage("R2", "R4", DIR_TIMUR, 1, True)
    graph.add_passage("R2", "R5", DIR_SELATAN, 2, True)
    graph.add_passage("R3", "R6", DIR_TIMUR, 2, True)
    graph.add_passage("R4", "R6", DIR_UTARA, 2, True)
    graph.add_passage("R4", "R7", DIR_TIMUR, 1, True)
    graph.add_passage("R6", "R8", DIR_TIMUR, 2, True)
    graph.add_passage("R7", "R8", DIR_UTARA, 2, True)
    graph.add_passage("R7", "R9", DIR_SELATAN, 2, True)
    graph.add_passage("R7", "R11", DIR_TIMUR, 2, True)
    graph.add_passage("R5", "R10", DIR_TIMUR, 3, True)
    graph.add_passage("R9", "R10", DIR_BARAT, 2, True)
    graph.add_passage("R5", "R12", DIR_BARAT, 1, True)
    return graph


def _visit_contains(visit_head: VisitNode | None, room_id: str) -> bool:
    """Memeriksa apakah room_id sudah ada di linked list VisitNode."""
    curr = visit_head
    while curr is not None:
        if curr.room_id == room_id:
            return True
        curr = curr.next
    return False


def _visit_find(visit_head: VisitNode | None, room_id: str) -> VisitNode | None:
    """Mencari VisitNode berdasarkan room_id di linked list BFS."""
    curr = visit_head
    while curr is not None:
        if curr.room_id == room_id:
            return curr
        curr = curr.next
    return None


def validate_dungeon(graph: DungeonGraph) -> bool:
    """Memvalidasi integritas graph: arah unik, passage simetris, dan keterjangkauan dari R1."""
    if graph.room_count == 0:
        return False
    start_room = graph.find_room(START_ROOM_ID)
    if start_room is None:
        return False

    room = graph.traverse_rooms()
    while room is not None:
        p1 = room.adj_head
        while p1 is not None:
            p2 = p1.next
            while p2 is not None:
                if p1.direction == p2.direction:
                    return False
                p2 = p2.next
            target = graph.find_room(p1.target_room_id)
            if target is None:
                return False
            rev_dir = opposite_direction(p1.direction)
            tp = target.adj_head
            found_rev = False
            while tp is not None:
                if tp.target_room_id == room.room_id and tp.direction == rev_dir:
                    found_rev = True
                    break
                tp = tp.next
            if not found_rev:
                return False
            p1 = p1.next
        room = room.next_room

    visit_head = VisitNode(START_ROOM_ID, 0, None, None)
    visited_count = 1
    queue = SimpleQueue()
    queue.enqueue(START_ROOM_ID)

    while not queue.is_empty():
        curr_id = queue.dequeue()
        if curr_id is None:
            break
        curr_room = graph.find_room(curr_id)
        if curr_room is None:
            continue
        p = curr_room.adj_head
        while p is not None:
            if not _visit_contains(visit_head, p.target_room_id):
                new_node = VisitNode(p.target_room_id, 0, curr_id, visit_head)
                visit_head = new_node
                visited_count += 1
                queue.enqueue(p.target_room_id)
            p = p.next

    return visited_count == graph.room_count


def _find_passage_to(room: RoomNode, target_room_id: str) -> PassageNode | None:
    """Mencari PassageNode dari room menuju target_room_id."""
    p = room.adj_head
    while p is not None:
        if p.target_room_id == target_room_id:
            return p
        p = p.next
    return None


def find_passage_by_direction(room: RoomNode, direction: str) -> PassageNode | None:
    """Mencari PassageNode pada room berdasarkan arah gerak."""
    p = room.adj_head
    while p is not None:
        if p.direction == direction:
            return p
        p = p.next
    return None


def ask_choice(prompt: str, max_option: int) -> int:
    """Meminta input pilihan angka 1..max_option dengan validasi dan penanganan EOF."""
    while True:
        try:
            raw = input(prompt)
        except EOFError:
            return max_option
        cleaned = raw.strip()
        try:
            val = int(cleaned)
        except ValueError:
            print("Masukkan angka 1 sampai " + str(max_option) + ".")
            continue
        if 1 <= val <= max_option:
            return val
        print("Pilihan harus di antara 1 sampai " + str(max_option) + ".")


def resolve_room_event(
    room: RoomNode,
    player: Player,
    log: ActionLog,
    history_stack: HistoryStack | None = None,
    graph: DungeonGraph | None = None,
    ask: Callable | None = None,
) -> str:
    """Menjalankan event ruangan sesuai tipe ruangan dan mengembalikan status hasil."""
    if ask is None:
        ask = ask_choice

    if room.room_type == TYPE_ENTRANCE or room.room_type == TYPE_HALLWAY:
        room.cleared = True
        return "OK"

    if room.room_type == TYPE_TRAP:
        if random.random() < TRAP_CHANCE:
            player.hp = _clamp(player.hp - room.hp_effect, 0, player.max_hp)
            log.add("Jebakan aktif. HP -" + str(room.hp_effect) + ".")
        else:
            log.add("Anda lolos dari jebakan.")
        room.cleared = True
        return "OK"

    if room.room_type == TYPE_ENEMY:
        print(
            "\n[PERTEMPURAN] Musuh menghadang di "
            + room.name
            + " (Level Bahaya: "
            + str(room.danger_level)
            + ")!"
        )
        choice = ask("1) Bertarung  2) Kabur\nPilih aksi > ", 2)
        if choice == 2:
            if history_stack is None or history_stack.is_empty():
                log.add("Tidak ada jalan kabur.")
            else:
                prev_id = history_stack.pop()
                player.hp = _clamp(player.hp - FLEE_HP_COST, 0, player.max_hp)
                player.torch = _clamp(player.torch - FLEE_TORCH_COST, 0, player.max_torch)
                if prev_id is not None:
                    player.current_room_id = prev_id
                player.steps += 1
                dest_label = prev_id if prev_id is not None else "ruangan sebelumnya"
                if graph is not None and prev_id is not None:
                    prev_room = graph.find_room(prev_id)
                    if prev_room is not None:
                        dest_label = prev_room.name
                log.add(
                    player.name
                    + " kabur ke "
                    + dest_label
                    + ". HP -"
                    + str(FLEE_HP_COST)
                    + ", Torch -"
                    + str(FLEE_TORCH_COST)
                    + "."
                )
                return "FLED"

        dmg = room.danger_level * random.randint(ENEMY_DMG_MIN, ENEMY_DMG_MAX)
        player.hp = _clamp(player.hp - dmg, 0, player.max_hp)
        if player.hp <= 0:
            log.add("Musuh menyerang telak! HP -" + str(dmg) + ".")
            return "DEFEATED"
        gained_score = ENEMY_SCORE_MULT * room.danger_level
        player.score += gained_score
        player.torch = _clamp(player.torch + ENEMY_REWARD_TORCH, 0, player.max_torch)
        room.cleared = True
        log.add(
            "Menang melawan musuh! HP -"
            + str(dmg)
            + ", Skor +"
            + str(gained_score)
            + ", Torch +"
            + str(ENEMY_REWARD_TORCH)
            + "."
        )
        return "OK"

    if room.room_type == TYPE_SHRINE:
        print("\n[KUIL] " + room.name + " memancarkan cahaya tenang.")
        choice = ask(
            "1) Pulihkan HP (+"
            + str(room.hp_effect)
            + ")  2) Isi Torch (+"
            + str(room.torch_effect)
            + ")  3) Lewati\nPilih aksi > ",
            3,
        )
        if choice == 1:
            old_hp = player.hp
            player.hp = _clamp(player.hp + room.hp_effect, 0, player.max_hp)
            healed = player.hp - old_hp
            room.cleared = True
            log.add("Doa di kuil memulihkan HP +" + str(healed) + ".")
            return "OK"
        if choice == 2:
            old_torch = player.torch
            player.torch = _clamp(player.torch + room.torch_effect, 0, player.max_torch)
            added = player.torch - old_torch
            room.cleared = True
            log.add("Obor diisi di kuil. Torch +" + str(added) + ".")
            return "OK"
        log.add("Anda melewati kuil untuk sementara.")
        return "SKIPPED"

    if room.room_type == TYPE_RELIC:
        relic = room.relic_name if room.relic_name is not None else "Relic Kuno"
        player.relics.push(relic)
        player.score += RELIC_SCORE
        room.cleared = True
        log.add("Relic ditemukan: " + relic + "! Skor +" + str(RELIC_SCORE) + ".")
        return "OK"

    if room.room_type == TYPE_EXIT:
        if player.relics.size() >= player.relics_needed:
            room.cleared = True
            log.add("Gerbang terbuka.")
            return "OK"
        log.add(
            "Gerbang terkunci. Relic: "
            + str(player.relics.size())
            + "/"
            + str(player.relics_needed)
            + "."
        )
        return "LOCKED"

    return "OK"


def move_to_room(
    graph: DungeonGraph,
    history_stack: HistoryStack,
    player: Player,
    target_room_id: str,
    log: ActionLog,
) -> str:
    """Memindahkan pemain ke ruangan bertetangga, mengurangi torch, dan memicu event."""
    current_room = graph.find_room(player.current_room_id)
    if current_room is None:
        log.add("Galat: ruangan saat ini tidak ditemukan.")
        return "INVALID"

    passage = _find_passage_to(current_room, target_room_id)
    target_room = graph.find_room(target_room_id)
    if passage is None or target_room is None:
        log.add("Tidak ada lorong langsung menuju ruangan tersebut.")
        return "INVALID"

    player.torch = _clamp(player.torch - passage.torch_cost, 0, player.max_torch)
    history_stack.push(current_room.room_id)
    player.current_room_id = target_room.room_id
    player.facing = passage.direction
    player.steps += 1
    target_room.visited = True

    log.add(
        player.name
        + " berjalan ke "
        + passage.direction
        + " menuju "
        + target_room.name
        + ". Torch -"
        + str(passage.torch_cost)
        + "."
    )

    if player.torch <= 0:
        return "DARK"

    if not target_room.cleared:
        return resolve_room_event(target_room, player, log, history_stack, graph)
    return "OK"


def backtrack_room(
    graph: DungeonGraph,
    history_stack: HistoryStack,
    player: Player,
    log: ActionLog,
) -> str:
    """Mengembalikan pemain satu langkah ke ruangan sebelumnya menggunakan HistoryStack."""
    if history_stack.is_empty():
        log.add("Tidak ada riwayat untuk mundur.")
        return "EMPTY"

    prev_id = history_stack.pop()
    if prev_id is None:
        log.add("Tidak ada riwayat untuk mundur.")
        return "EMPTY"

    prev_room = graph.find_room(prev_id)
    if prev_room is None:
        log.add("Galat: ruangan riwayat tidak ditemukan.")
        return "INVALID"

    player.current_room_id = prev_room.room_id
    player.torch = _clamp(player.torch - BACKTRACK_TORCH_COST, 0, player.max_torch)
    player.steps += 1
    log.add(
        player.name
        + " mundur ke "
        + prev_room.name
        + ". Torch -"
        + str(BACKTRACK_TORCH_COST)
        + "."
    )

    if player.torch <= 0:
        return "DARK"

    if not prev_room.cleared:
        return resolve_room_event(prev_room, player, log, history_stack, graph)
    return "OK"


def _first_step_direction(
    graph: DungeonGraph,
    visit_head: VisitNode | None,
    start_room_id: str,
    target_visit: VisitNode,
) -> str:
    """Menelusuri parent_id mundur untuk menemukan arah langkah pertama dari start."""
    curr: VisitNode | None = target_visit
    while curr is not None and curr.parent_id is not None and curr.parent_id != start_room_id:
        curr = _visit_find(visit_head, curr.parent_id)
    if curr is None:
        return "-"
    start_room = graph.find_room(start_room_id)
    if start_room is None:
        return "-"
    passage = _find_passage_to(start_room, curr.room_id)
    if passage is None:
        return "-"
    return passage.direction


def find_exit_hint(graph: DungeonGraph, start_room_id: str) -> str:
    """Mencari jarak dan arah awal ke EXIT serta relic terdekat via BFS manual."""
    start_room = graph.find_room(start_room_id)
    if start_room is None:
        return "Ruangan awal tidak ditemukan."
    if start_room.room_type == TYPE_EXIT:
        return "Anda sudah di Gerbang Keluar."

    visit_head: VisitNode | None = VisitNode(start_room_id, 0, None, None)
    queue = SimpleQueue()
    queue.enqueue(start_room_id)

    exit_visit: VisitNode | None = None
    relic_visit: VisitNode | None = None

    while not queue.is_empty():
        curr_id = queue.dequeue()
        if curr_id is None:
            break
        curr_visit = _visit_find(visit_head, curr_id)
        curr_room = graph.find_room(curr_id)
        if curr_visit is None or curr_room is None:
            continue

        p = curr_room.adj_head
        while p is not None:
            if not _visit_contains(visit_head, p.target_room_id):
                next_dist = curr_visit.dist + 1
                new_visit = VisitNode(p.target_room_id, next_dist, curr_id, visit_head)
                visit_head = new_visit
                queue.enqueue(p.target_room_id)

                target_room = graph.find_room(p.target_room_id)
                if target_room is not None and next_dist >= 1:
                    if exit_visit is None and target_room.room_type == TYPE_EXIT:
                        exit_visit = new_visit
                    if (
                        relic_visit is None
                        and target_room.room_type == TYPE_RELIC
                        and not target_room.cleared
                    ):
                        relic_visit = new_visit
            p = p.next

    if exit_visit is not None:
        exit_dir = _first_step_direction(graph, visit_head, start_room_id, exit_visit)
        exit_text = (
            "Jarak ke EXIT: "
            + str(exit_visit.dist)
            + " ruangan (arah awal: "
            + exit_dir
            + ")."
        )
    else:
        exit_text = "Jarak ke EXIT: tidak terjangkau."

    if relic_visit is not None:
        relic_dir = _first_step_direction(graph, visit_head, start_room_id, relic_visit)
        relic_room = graph.find_room(relic_visit.room_id)
        relic_label = relic_room.name if relic_room is not None else relic_visit.room_id
        relic_text = (
            "Jarak ke relic terdekat ("
            + relic_label
            + "): "
            + str(relic_visit.dist)
            + " ruangan (arah awal: "
            + relic_dir
            + ")."
        )
    else:
        relic_text = "Status relic: semua relic sudah diambil."

    nearest_visit: VisitNode | None = None
    if relic_visit is not None and exit_visit is not None:
        if relic_visit.dist <= exit_visit.dist:
            nearest_visit = relic_visit
        else:
            nearest_visit = exit_visit
    elif relic_visit is not None:
        nearest_visit = relic_visit
    elif exit_visit is not None:
        nearest_visit = exit_visit

    if nearest_visit is not None:
        first_dir = _first_step_direction(graph, visit_head, start_room_id, nearest_visit)
        hint_text = "Langkah pertama menuju target terdekat: " + first_dir + "."
    else:
        hint_text = "Tidak ada target yang dapat dijangkau."

    return exit_text + "\n" + relic_text + "\n" + hint_text


def search_room(graph: DungeonGraph, keyword: str) -> RoomNode | None:
    """Mencari ruangan yang sudah dikunjungi berdasarkan room_id tepat atau substring nama."""
    kw = keyword.strip().lower()
    if kw == "":
        return None
    name_match: RoomNode | None = None
    curr = graph.traverse_rooms()
    while curr is not None:
        if curr.visited:
            if curr.room_id.lower() == kw:
                return curr
            if name_match is None and kw in curr.name.lower():
                name_match = curr
        curr = curr.next_room
    return name_match


def set_room_note(graph: DungeonGraph, room_id: str, text: str) -> bool:
    """Pembungkus DungeonGraph.update_note untuk ruangan yang sudah dikunjungi."""
    room = graph.find_room(room_id)
    if room is None or not room.visited:
        return False
    return graph.update_note(room_id, text.strip())


def discard_top_relic(player: Player, graph: DungeonGraph, log: ActionLog) -> str:
    """Membuang relic teratas dari RelicStack, mengurangi skor, dan membuka ulang ruangannya."""
    removed = player.relics.pop()
    if removed is None:
        log.add("Tidak ada relic untuk dibuang.")
        return "EMPTY"

    old_score = player.score
    player.score = player.score - RELIC_SCORE
    if player.score < 0:
        player.score = 0

    curr = graph.traverse_rooms()
    while curr is not None:
        if curr.relic_name == removed:
            curr.cleared = False
            break
        curr = curr.next_room

    log.add(
        "Relic teratas dibuang: "
        + removed
        + ". Skor: "
        + str(old_score)
        + " -> "
        + str(player.score)
        + "."
    )
    return removed


def check_game_over(player: Player, room: RoomNode) -> str:
    """Mengevaluasi kondisi menang/kalah dengan urutan prioritas tetap."""
    if player.hp <= 0:
        return "KALAH_HP"
    if player.torch <= 0:
        return "KALAH_TORCH"
    if room.room_type == TYPE_EXIT and player.relics.size() >= player.relics_needed:
        return "MENANG"
    return "LANJUT"
