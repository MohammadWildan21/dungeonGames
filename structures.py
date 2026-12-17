"""Modul struktur data manual (tanpa koleksi built-in) untuk Dungeon Escape & Relics."""

from __future__ import annotations

DIR_UTARA = "UTARA"
DIR_SELATAN = "SELATAN"
DIR_TIMUR = "TIMUR"
DIR_BARAT = "BARAT"

TYPE_ENTRANCE = "ENTRANCE"
TYPE_HALLWAY = "HALLWAY"
TYPE_TRAP = "TRAP"
TYPE_ENEMY = "ENEMY"
TYPE_SHRINE = "SHRINE"
TYPE_RELIC = "RELIC"
TYPE_EXIT = "EXIT"

ACTION_LOG_MAX = 4
MAX_NOTE_LEN = 30


def _is_valid_direction(direction: str) -> bool:
    """Memeriksa apakah arah valid."""
    return (
        direction == DIR_UTARA
        or direction == DIR_SELATAN
        or direction == DIR_TIMUR
        or direction == DIR_BARAT
    )


def opposite_direction(direction: str) -> str:
    """Mengembalikan arah berlawanan untuk passage dua arah."""
    if direction == DIR_UTARA:
        return DIR_SELATAN
    if direction == DIR_SELATAN:
        return DIR_UTARA
    if direction == DIR_TIMUR:
        return DIR_BARAT
    if direction == DIR_BARAT:
        return DIR_TIMUR
    raise ValueError("Arah tidak dikenal: " + direction)


def _is_valid_room_type(room_type: str) -> bool:
    """Memeriksa apakah tipe ruangan valid."""
    return (
        room_type == TYPE_ENTRANCE
        or room_type == TYPE_HALLWAY
        or room_type == TYPE_TRAP
        or room_type == TYPE_ENEMY
        or room_type == TYPE_SHRINE
        or room_type == TYPE_RELIC
        or room_type == TYPE_EXIT
    )


class StackNode:
    """Node untuk struktur data Stack berbasis linked list."""

    def __init__(self, data: str, next_node: StackNode | None = None) -> None:
        """Inisialisasi node stack dengan data dan pointer next."""
        self.data: str = data
        self.next: StackNode | None = next_node


class HistoryStack:
    """Stack LIFO untuk menyimpan riwayat ID ruangan yang ditinggalkan pemain."""

    def __init__(self) -> None:
        """Inisialisasi stack kosong."""
        self.top: StackNode | None = None
        self.count: int = 0

    def push(self, data: str) -> None:
        """Menambahkan elemen ke puncak stack dalam O(1)."""
        node = StackNode(data, self.top)
        self.top = node
        self.count += 1

    def pop(self) -> str | None:
        """Menghapus dan mengembalikan elemen puncak stack, atau None jika kosong."""
        if self.top is None:
            return None
        node = self.top
        self.top = node.next
        self.count -= 1
        return node.data

    def peek(self) -> str | None:
        """Melihat elemen puncak stack tanpa menghapusnya, atau None jika kosong."""
        if self.top is None:
            return None
        return self.top.data

    def is_empty(self) -> bool:
        """Mengembalikan True jika stack kosong."""
        return self.top is None

    def size(self) -> int:
        """Mengembalikan jumlah elemen dalam stack dalam O(1)."""
        return self.count

    def traverse(self) -> str:
        """Menampilkan isi stack dari top ke bottom dengan pemisah panah ASCII."""
        if self.top is None:
            return "(kosong)"
        result = ""
        node = self.top
        while node is not None:
            if result == "":
                result = node.data
            else:
                result = result + " -> " + node.data
            node = node.next
        return result


class RelicStack(HistoryStack):
    """Stack LIFO khusus untuk menyimpan nama relic dari yang terbaru."""

    def __init__(self) -> None:
        """Inisialisasi stack relic kosong."""
        super().__init__()


class QueueNode:
    """Node untuk struktur data Queue berbasis linked list."""

    def __init__(self, data: str, next_node: QueueNode | None = None) -> None:
        """Inisialisasi node queue dengan data dan pointer next."""
        self.data: str = data
        self.next: QueueNode | None = next_node


class SimpleQueue:
    """Queue FIFO berbasis linked list untuk kebutuhan traversal BFS."""

    def __init__(self) -> None:
        """Inisialisasi queue kosong."""
        self.front: QueueNode | None = None
        self.rear: QueueNode | None = None
        self.count: int = 0

    def enqueue(self, data: str) -> None:
        """Menambahkan elemen ke belakang queue dalam O(1)."""
        node = QueueNode(data, None)
        if self.rear is None:
            self.front = node
            self.rear = node
        else:
            self.rear.next = node
            self.rear = node
        self.count += 1

    def dequeue(self) -> str | None:
        """Mengambil elemen terdepan queue dalam O(1), atau None jika kosong."""
        if self.front is None:
            return None
        node = self.front
        self.front = node.next
        if self.front is None:
            self.rear = None
        self.count -= 1
        return node.data

    def is_empty(self) -> bool:
        """Mengembalikan True jika queue kosong."""
        return self.front is None

    def size(self) -> int:
        """Mengembalikan jumlah elemen dalam queue dalam O(1)."""
        return self.count


class LogNode:
    """Node untuk menyimpan satu baris pesan pada ActionLog."""

    def __init__(self, message: str, next_node: LogNode | None = None) -> None:
        """Inisialisasi node log dengan pesan teks."""
        self.message: str = message
        self.next: LogNode | None = next_node


class ActionLog:
    """Linked list berkapasitas tetap (4) untuk mencatat riwayat aksi terbaru."""

    def __init__(self, capacity: int = ACTION_LOG_MAX) -> None:
        """Inisialisasi log aksi kosong dengan batas kapasitas."""
        self.head: LogNode | None = None
        self.tail: LogNode | None = None
        self.count: int = 0
        self.capacity: int = capacity

    def add(self, message: str) -> None:
        """Menambahkan pesan di ujung log dan menghapus yang terlama jika penuh."""
        node = LogNode(message, None)
        if self.tail is None:
            self.head = node
            self.tail = node
        else:
            self.tail.next = node
            self.tail = node
        self.count += 1
        while self.count > self.capacity and self.head is not None:
            self.head = self.head.next
            self.count -= 1
            if self.head is None:
                self.tail = None

    def render(self) -> str:
        """Mengembalikan seluruh baris log berawalan '> ' dipisahkan newline."""
        if self.head is None:
            return ""
        output = ""
        node = self.head
        while node is not None:
            line = "> " + node.message
            if output == "":
                output = line
            else:
                output = output + "\n" + line
            node = node.next
        return output


class PassageNode:
    """Node adjacency list yang merepresentasikan lorong berarah antar ruangan."""

    def __init__(
        self,
        target_room_id: str,
        direction: str,
        torch_cost: int,
        next_node: PassageNode | None = None,
    ) -> None:
        """Inisialisasi node lorong dengan tujuan, arah, dan biaya torch."""
        self.target_room_id: str = target_room_id
        self.direction: str = direction
        self.torch_cost: int = torch_cost
        self.next: PassageNode | None = next_node


class RoomNode:
    """Node graph yang merepresentasikan satu ruangan di dalam dungeon."""

    def __init__(
        self,
        room_id: str,
        name: str,
        room_type: str,
        description: str,
        danger_level: int = 0,
        relic_name: str | None = None,
        hp_effect: int = 0,
        torch_effect: int = 0,
        grid_x: int = 0,
        grid_y: int = 0,
    ) -> None:
        """Inisialisasi data ruangan beserta head adjacency list lorong."""
        self.room_id: str = room_id
        self.name: str = name
        self.room_type: str = room_type
        self.description: str = description
        self.visited: bool = False
        self.cleared: bool = False
        self.danger_level: int = danger_level
        self.relic_name: str | None = relic_name
        self.hp_effect: int = hp_effect
        self.torch_effect: int = torch_effect
        self.note: str = ""
        self.grid_x: int = grid_x
        self.grid_y: int = grid_y
        self.adj_head: PassageNode | None = None
        self.next_room: RoomNode | None = None


class VisitNode:
    """Node linked list penanda kunjungan dan pelacakan parent pada BFS."""

    def __init__(
        self,
        room_id: str,
        dist: int,
        parent_id: str | None,
        next_node: VisitNode | None = None,
    ) -> None:
        """Inisialisasi node kunjungan BFS dengan jarak dan parent_id."""
        self.room_id: str = room_id
        self.dist: int = dist
        self.parent_id: str | None = parent_id
        self.next: VisitNode | None = next_node


class DungeonGraph:
    """Graph berarah/dua-arah berbasis adjacency linked list untuk peta dungeon."""

    def __init__(self) -> None:
        """Inisialisasi graph dungeon kosong."""
        self.head: RoomNode | None = None
        self.room_count: int = 0

    def add_room(
        self,
        room_id: str,
        name: str,
        room_type: str,
        description: str,
        danger_level: int = 0,
        relic_name: str | None = None,
        hp_effect: int = 0,
        torch_effect: int = 0,
        grid_x: int = 0,
        grid_y: int = 0,
    ) -> RoomNode:
        """Menambahkan ruangan baru ke graph; menolak room_id duplikat."""
        if not _is_valid_room_type(room_type):
            raise ValueError("Tipe ruangan tidak valid: " + room_type)
        if self.find_room(room_id) is not None:
            raise ValueError("room_id duplikat: " + room_id)
        new_room = RoomNode(
            room_id=room_id,
            name=name,
            room_type=room_type,
            description=description,
            danger_level=danger_level,
            relic_name=relic_name,
            hp_effect=hp_effect,
            torch_effect=torch_effect,
            grid_x=grid_x,
            grid_y=grid_y,
        )
        if self.head is None:
            self.head = new_room
        else:
            curr = self.head
            while curr.next_room is not None:
                curr = curr.next_room
            curr.next_room = new_room
        self.room_count += 1
        return new_room

    def _has_direction(self, room: RoomNode, direction: str) -> bool:
        """Memeriksa apakah ruangan sudah memiliki lorong pada arah tertentu."""
        p = room.adj_head
        while p is not None:
            if p.direction == direction:
                return True
            p = p.next
        return False

    def _append_passage(
        self, room: RoomNode, target_room_id: str, direction: str, cost: int
    ) -> None:
        """Menambahkan PassageNode ke akhir adjacency list ruangan."""
        node = PassageNode(target_room_id, direction, cost, None)
        if room.adj_head is None:
            room.adj_head = node
        else:
            curr = room.adj_head
            while curr.next is not None:
                curr = curr.next
            curr.next = node

    def add_passage(
        self,
        from_id: str,
        to_id: str,
        direction: str,
        cost: int,
        bidirectional: bool = True,
    ) -> None:
        """Menambahkan lorong antar ruangan setelah memvalidasi kedua sisi."""
        if not _is_valid_direction(direction):
            raise ValueError("Arah tidak valid: " + direction)
        from_room = self.find_room(from_id)
        to_room = self.find_room(to_id)
        if from_room is None or to_room is None:
            raise ValueError("Ruangan asal atau tujuan tidak ditemukan.")
        if self._has_direction(from_room, direction):
            raise ValueError("Arah " + direction + " sudah dipakai di " + from_id)
        rev_dir = opposite_direction(direction)
        if bidirectional and self._has_direction(to_room, rev_dir):
            raise ValueError("Arah kebalikan " + rev_dir + " sudah dipakai di " + to_id)

        self._append_passage(from_room, to_id, direction, cost)
        if bidirectional:
            self._append_passage(to_room, from_id, rev_dir, cost)

    def find_room(self, room_id: str) -> RoomNode | None:
        """Mencari ruangan berdasarkan room_id di linked list graph."""
        curr = self.head
        while curr is not None:
            if curr.room_id == room_id:
                return curr
            curr = curr.next_room
        return None

    def get_passages(self, room_id: str) -> PassageNode | None:
        """Mengembalikan head adjacency list lorong dari room_id, atau None."""
        room = self.find_room(room_id)
        if room is None:
            return None
        return room.adj_head

    def traverse_rooms(self) -> RoomNode | None:
        """Mengembalikan node kepala linked list ruangan untuk diiterasi."""
        return self.head

    def update_note(self, room_id: str, text: str) -> bool:
        """Memperbarui catatan ruangan (maksimal 30 karakter)."""
        room = self.find_room(room_id)
        if room is None:
            return False
        room.note = text[:MAX_NOTE_LEN]
        return True
