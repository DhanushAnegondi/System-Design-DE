"""P32: HyperLogLog distinct counts.

A plain implementation of Flajolet et al. (2007) with a 64-bit hash.

Registers m = 2**p. The first p bits of the hash choose the register; the rank of the remaining
64 - p bits is the position of their first 1-bit (one more than the number of leading zeros). Each
register keeps its largest rank. The estimate is the bias-corrected harmonic mean
alpha_m * m**2 / sum(2**-M[j]), replaced by linear counting m * ln(m / V) when it is at most 2.5 * m
and V registers are still 0. A 64-bit hash makes the paper's large-range correction unnecessary
(Heule, Nunkesser and Hall, 2013, section 5.1). The empirical bias tables and the sparse form of
HyperLogLog++ are not implemented here.
"""

import hashlib
import math
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Any

BITS = 64


# code: start
def hash64(value: str) -> int:
    """The first 8 bytes of SHA-256, read as one unsigned 64-bit number."""
    return int.from_bytes(hashlib.sha256(value.encode()).digest()[:8], "big")


def place(h: int, p: int) -> tuple[int, int]:
    """The register (first p bits) and the rank (position of the first 1-bit in the rest)."""
    rest = BITS - p
    register = h >> rest
    tail = h & ((1 << rest) - 1)
    rank = rest - tail.bit_length() + 1  # all zeros gives rest + 1
    return register, rank


def alpha(m: int) -> float:
    """The bias constant of the paper's Figure 3."""
    return {16: 0.673, 32: 0.697, 64: 0.709}.get(m, 0.7213 / (1 + 1.079 / m))


def estimate(registers: list[int]) -> dict[str, Any]:
    m = len(registers)
    raw = alpha(m) * m * m / sum(2.0**-r for r in registers)
    empty = registers.count(0)
    if raw <= 2.5 * m and empty > 0:  # small range: count the empty registers instead
        return {
            "raw": raw,
            "empty": empty,
            "used": "linear counting",
            "estimate": m * math.log(m / empty),
        }
    return {"raw": raw, "empty": empty, "used": "harmonic mean", "estimate": raw}


def merge(a: list[int], b: list[int]) -> list[int]:
    """The union of two sketches of the same p: the larger rank in each register."""
    if len(a) != len(b):
        raise ValueError("sketches of different sizes do not merge")
    return [max(x, y) for x, y in zip(a, b, strict=True)]


# code: end


@dataclass
class Sketch:
    p: int
    registers: list[int] = field(default_factory=list[int])

    def __post_init__(self) -> None:
        if not 4 <= self.p <= 18:
            raise ValueError(f"p {self.p} is outside 4 to 18")
        if not self.registers:
            self.registers = [0] * (1 << self.p)

    def add(self, value: str) -> dict[str, Any]:
        """Adds one value and says what it did to its register."""
        h = hash64(value)
        register, rank = place(h, self.p)
        before = self.registers[register]
        self.registers[register] = max(before, rank)
        return {
            "value": value,
            "hash": f"{h:064b}",
            "register": register,
            "rank": rank,
            "before": before,
        }

    def update(self, values: Iterable[str]) -> "Sketch":
        for v in values:
            register, rank = place(hash64(v), self.p)
            if rank > self.registers[register]:
                self.registers[register] = rank
        return self

    def estimate(self) -> dict[str, Any]:
        return estimate(self.registers)

    def union(self, other: "Sketch") -> "Sketch":
        if other.p != self.p:
            raise ValueError("sketches of different p do not merge")
        return Sketch(self.p, merge(self.registers, other.registers))

    def pairs(self) -> list[tuple[int, int]]:
        """The non-empty registers as (register, rank) rows: what a table of sketches stores."""
        return [(i, r) for i, r in enumerate(self.registers) if r]


def standard_error(m: int) -> float:
    """The paper's typical relative error, 1.04 / sqrt(m)."""
    return 1.04 / math.sqrt(m)
