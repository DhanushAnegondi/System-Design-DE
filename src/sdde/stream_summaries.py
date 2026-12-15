"""Insert-only frequency summaries and a compact, buffered t-digest."""

from __future__ import annotations

from collections import Counter
from hashlib import blake2b
from heapq import heapify, heappush, heapreplace, nlargest
from math import asin, ceil, e, isfinite, log, pi


# code: start
class CountMin:
    """One deterministic hash per row. Only positive unit updates."""

    def __init__(self, width: int, depth: int, seed: int, *, conservative: bool = False):
        if width < 1 or depth < 1:
            raise ValueError("width and depth must be positive")
        self.width = width
        self.depth = depth
        self.seed = seed
        self.conservative = conservative
        self.rows = [[0] * width for _ in range(depth)]
        self._salts = [(seed + r).to_bytes(8, "little") for r in range(depth)]

    @classmethod
    def sized(cls, epsilon: float, delta: float, seed: int, *, conservative: bool = False):
        if not (0 < epsilon < 1 and 0 < delta < 1):
            raise ValueError("epsilon and delta must be between zero and one")
        return cls(ceil(e / epsilon), ceil(-log(delta)), seed, conservative=conservative)

    def columns(self, key: str) -> list[int]:
        value = key.encode()
        return [
            int.from_bytes(blake2b(value, key=salt, digest_size=8).digest(), "little") % self.width
            for salt in self._salts
        ]

    def add(self, key: str) -> int:
        columns = self.columns(key)
        new_minimum = 1 + min(row[col] for row, col in zip(self.rows, columns, strict=True))
        for row, col in zip(self.rows, columns, strict=True):
            if self.conservative:
                row[col] = max(row[col], new_minimum)
            else:
                row[col] += 1
        return new_minimum

    def estimate(self, key: str) -> int:
        return min(row[col] for row, col in zip(self.rows, self.columns(key), strict=True))

    def merge(self, other: CountMin) -> CountMin:
        if (self.width, self.depth, self.seed, self.conservative) != (
            other.width,
            other.depth,
            other.seed,
            other.conservative,
        ):
            raise ValueError("sketch settings differ")
        merged = CountMin(self.width, self.depth, self.seed, conservative=self.conservative)
        merged.rows = [
            [a + b for a, b in zip(left, right, strict=True)]
            for left, right in zip(self.rows, other.rows, strict=True)
        ]
        return merged


class SketchTopK:
    """A bounded heap of keys and their sketch scores as of their last update."""

    def __init__(self, sketch: CountMin, k: int):
        if k < 1:
            raise ValueError("k must be positive")
        self.sketch = sketch
        self.k = k
        self.heap: list[tuple[int, str]] = []

    def add(self, key: str) -> None:
        entry = (self.sketch.add(key), key)
        for i, (_, tracked_key) in enumerate(self.heap):
            if tracked_key == key:
                self.heap[i] = entry
                heapify(self.heap)
                return
        if len(self.heap) < self.k:
            heappush(self.heap, entry)
        elif entry > self.heap[0]:
            heapreplace(self.heap, entry)

    def top(self) -> list[tuple[int, str]]:
        # A collision can change a score even when the key itself never reappears.
        return sorted(((self.sketch.estimate(key), key) for _, key in self.heap), reverse=True)


class SpaceSaving:
    def __init__(self, capacity: int):
        if capacity < 1:
            raise ValueError("capacity must be positive")
        self.capacity = capacity
        self.counters: dict[str, tuple[int, int]] = {}

    def add(self, key: str) -> None:
        if key in self.counters:
            count, error = self.counters[key]
            self.counters[key] = (count + 1, error)
        elif len(self.counters) < self.capacity:
            self.counters[key] = (1, 0)
        else:
            victim = min(self.counters, key=lambda item: self.counters[item])
            count, _ = self.counters.pop(victim)
            self.counters[key] = (count + 1, count)


class MisraGries:
    """With m slots, each residual count is low by at most decrements."""

    def __init__(self, capacity: int):
        if capacity < 1:
            raise ValueError("capacity must be positive")
        self.capacity = capacity
        self.counters: Counter[str] = Counter()
        self.decrements = 0

    def add(self, key: str) -> None:
        if key in self.counters or len(self.counters) < self.capacity:
            self.counters[key] += 1
        else:
            self.counters = Counter(
                {item: count - 1 for item, count in self.counters.items() if count > 1}
            )
            self.decrements += 1

    def merge(self, other: MisraGries) -> MisraGries:
        if self.capacity != other.capacity:
            raise ValueError("summary capacities differ")
        merged = MisraGries(self.capacity)
        combined = self.counters + other.counters
        merged.decrements = self.decrements + other.decrements
        if len(combined) > self.capacity:
            cutoff = nlargest(self.capacity + 1, combined.values())[-1]
            combined = Counter(
                {key: count - cutoff for key, count in combined.items() if count > cutoff}
            )
            merged.decrements += cutoff
        merged.counters = combined
        return merged


class TDigest:
    """Buffered merging digest with the arcsine scale (K1)."""

    def __init__(self, compression: int):
        if compression < 2:
            raise ValueError("compression must be at least two")
        self.compression = compression
        self.weight = 0
        self.minimum = float("inf")
        self.maximum = float("-inf")
        self._centroids: list[tuple[float, int]] = []
        self._pending: list[tuple[float, int]] = []

    def add(self, value: float) -> None:
        if not isfinite(value):
            raise ValueError("sample must be finite")
        self._pending.append((value, 1))
        self.weight += 1
        self.minimum = min(self.minimum, value)
        self.maximum = max(self.maximum, value)
        if len(self._pending) >= 4 * self.compression:
            self._flush()

    def _scale(self, rank: int) -> float:
        return self.compression / (2 * pi) * asin(2 * rank / self.weight - 1)

    def _flush(self) -> None:
        if not self._pending:
            return
        points = sorted(self._centroids + self._pending)
        self._pending.clear()
        mean, weight = points[0]
        before = 0
        centroids: list[tuple[float, int]] = []
        for value, count in points[1:]:
            joined = weight + count
            if self._scale(before + joined) - self._scale(before) <= 1:
                mean += (value - mean) * (count / joined)
                weight = joined
            else:
                centroids.append((mean, weight))
                before += weight
                mean, weight = value, count
        self._centroids = [*centroids, (mean, weight)]

    def centroids(self) -> list[tuple[float, int]]:
        self._flush()
        return self._centroids.copy()

    def merge(self, other: TDigest) -> TDigest:
        if self.compression != other.compression:
            raise ValueError("digest compressions differ")
        merged = TDigest(self.compression)
        merged.weight = self.weight + other.weight
        merged.minimum = min(self.minimum, other.minimum)
        merged.maximum = max(self.maximum, other.maximum)
        merged._pending = self.centroids() + other.centroids()
        merged._flush()
        return merged

    def quantile(self, q: float) -> float:
        if not 0 <= q <= 1 or not self.weight:
            raise ValueError("quantile requires q in [0, 1] and a nonempty digest")
        # Interpolate between centroid mid-ranks, anchored at the observed extremes.
        target = q * self.weight
        before = left_rank = 0.0
        left_mean = self.minimum
        for mean, weight in [*self.centroids(), (self.maximum, 0)]:
            rank = before + weight / 2
            if target <= rank:
                return left_mean + (mean - left_mean) * (target - left_rank) / (rank - left_rank)
            before += weight
            left_rank, left_mean = rank, mean
        return self.maximum


# code: end
