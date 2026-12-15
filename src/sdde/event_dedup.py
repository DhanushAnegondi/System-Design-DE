"""Exact processing-time TTL and a Bloom membership filter for 128-bit IDs."""

from collections import deque
from hashlib import blake2b
from math import ceil, log


class ExactWindow:
    def __init__(self, seconds: int) -> None:
        self.seconds = seconds
        self.keys: set[int] = set()
        self.expiries: deque[tuple[int, int]] = deque()
        self.peak_keys = 0

    # code: start
    def accept(self, now: int, event_id: int) -> bool:
        while self.expiries and self.expiries[0][0] <= now:
            _, expired_id = self.expiries.popleft()
            self.keys.remove(expired_id)
        if event_id in self.keys:
            return False
        self.keys.add(event_id)
        self.expiries.append((now + self.seconds, event_id))
        self.peak_keys = max(self.peak_keys, len(self.keys))
        return True

    # code: end


def bloom_shape(capacity: int, target: float) -> tuple[int, int]:
    bits = ceil(-capacity * log(target) / log(2) ** 2)
    return bits, max(1, round(bits / capacity * log(2)))


class BloomFilter:
    def __init__(self, capacity: int, target: float) -> None:
        self.bits, self.hashes = bloom_shape(capacity, target)
        self.payload = bytearray((self.bits + 7) // 8)

    def positions(self, event_id: int) -> list[int]:
        digest = blake2b(event_id.to_bytes(16, "big"), digest_size=16).digest()
        start = int.from_bytes(digest[:8], "big")
        stride = int.from_bytes(digest[8:], "big")
        return [(start + i * stride) % self.bits for i in range(self.hashes)]

    def might_contain(self, event_id: int) -> bool:
        return all(self.payload[bit >> 3] & (1 << (bit & 7)) for bit in self.positions(event_id))

    def accept(self, event_id: int) -> bool:
        positions = self.positions(event_id)
        if all(self.payload[bit >> 3] & (1 << (bit & 7)) for bit in positions):
            return False
        for bit in positions:
            self.payload[bit >> 3] |= 1 << (bit & 7)
        return True
