"""F6: feature stores and point-in-time correctness.

A feature row is one version of one card's feature: the card, the event time it describes, the time
it was written to the online store (its created time) and its value. The offline store keeps every
version; the online store keeps the newest one per card.

The printed part is the feature and the serving path: the 10-minute count, the online store's write
rule and its read rule with a TTL. Below it, the two scores the page compares: the area under the
ROC curve, and a "flag at or above k" rule.
The training joins themselves run in DuckDB (sql/patterns/f6/cards.sql).
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta


@dataclass(frozen=True)
class Row:
    card_id: str
    event_ts: datetime
    created_ts: datetime
    value: int


# code: start
def window_counts(times: Sequence[datetime], window: timedelta) -> list[int]:
    """For each of one card's transactions, in time order: its transactions in (t - window, t]."""
    counts: list[int] = []
    start = 0
    for i, t in enumerate(times):
        while times[start] <= t - window:
            start += 1
        counts.append(i - start + 1)
    return counts


@dataclass
class OnlineStore:
    """One row per card: the newest version by event time, never an older one."""

    ttl: timedelta
    rows: dict[str, Row] = field(default_factory=dict[str, Row])

    def write(self, row: Row) -> bool:
        held = self.rows.get(row.card_id)
        if held is not None and held.event_ts >= row.event_ts:
            return False  # a replay or a backfill must not move a card back in time
        self.rows[row.card_id] = row
        return True

    def read(self, card_id: str, at: datetime) -> int:
        """What a model gets at `at`: 0 when there is no row or the row is older than the TTL."""
        row = self.rows.get(card_id)
        if row is None or at - row.event_ts > self.ttl:
            return 0
        return row.value


# code: end


def auc(scores: Sequence[float], labels: Sequence[bool]) -> float:
    """Chance that a random fraud scores above a random good payment; a tie counts half."""
    pos = sorted(s for s, y in zip(scores, labels, strict=True) if y)
    neg = sorted(s for s, y in zip(scores, labels, strict=True) if not y)
    wins, below = 0.0, 0
    for s in pos:
        while below < len(neg) and neg[below] < s:
            below += 1
        ties = 0
        while below + ties < len(neg) and neg[below + ties] == s:
            ties += 1
        wins += below + ties / 2
    return wins / (len(pos) * len(neg))


def flag_rule(scores: Sequence[int], labels: Sequence[bool]) -> dict[str, float]:
    """The threshold k for "flag when the score is at least k" with the best F1 on these rows."""
    best: dict[str, float] = {}
    for k in sorted(set(scores)):
        flagged = [y for s, y in zip(scores, labels, strict=True) if s >= k]
        hits = sum(flagged)
        precision, recall = hits / len(flagged), hits / sum(labels)
        f1 = 2 * precision * recall / (precision + recall) if hits else 0.0
        if not best or f1 > best["f1"]:
            best = {"k": k, "precision": precision, "recall": recall, "f1": f1}
    return best


def score(scores: Sequence[int], labels: Sequence[bool], k: int) -> dict[str, float]:
    """Precision and recall of "flag when the score is at least k"."""
    flagged = [y for s, y in zip(scores, labels, strict=True) if s >= k]
    hits = sum(flagged)
    return {
        "k": k,
        "flagged": len(flagged),
        "precision": hits / len(flagged) if flagged else 0.0,
        "recall": hits / sum(labels),
    }
