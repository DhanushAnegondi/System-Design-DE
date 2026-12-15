# C1b claim sheet: Kafka keys and partition count

Promise (curriculum): size partitions and spot a hot key.
Slug `kafka-partition-sizing`, family streaming, type concept. Evidence: docs only, nothing is run.
Example: our bike-share sends ride events (unlocked, locked, paid) to one topic. Assumed: peak 10,000 events a second,
500 bytes each, one consumer processes 1,000 events a second including its database write.
Kafka docs 4.4. Status: planned. Cards are files under `content/sources/<tool>/<slug>.md`.

What the page adds to built pages: `kafka-partitions-offsets-groups` teaches placement, offsets, groups, commits and
"consumers = rate / per-consumer rate"; `skew-and-late-data-detection` and `ordered-delivery` touch hot keys and
order. This page chooses the key, sizes for catching up as well as keeping up, names the cost of too many partitions,
finds a hot key, and outlines what a change of key or count on a live topic has to cover (not a tested runbook).

Words used the same way everywhere: **topic** (a named stream), **partition** (one ordered log inside it), **key** (the
value that picks the partition), **consumer group** (programs that share a topic's partitions), **lag** (events written
and not yet committed as read), **hot partition** (one that gets far more than the others), **hot key** (one key value
behind it), **catch-up** (working off a backlog while new events keep arriving).

## Paid standard

- PQ-1 Decision: key by ride id, by station id, no key, split a key; add partitions in place or move to a new topic;
  consumer group or share group (claims 3-7, 24-28).
- PQ-2 Failure: a hot station key; partitions added while producers run (order and silent loss) (14-23).
- PQ-3 Scale: catch-up arithmetic and partition replicas per broker (9-13).
- PQ-4 Specifics: `auto.offset.reset` latest by default, `by_duration`, `metadata.max.age.ms` 300000 ms, MSK
  recommended partitions per broker (13, 21, 22).
- PQ-5 Interview: follow-ups below.
- PQ-6 Example: 10,000 events a second, 1,000 per consumer, station `S1` with 30%.
- PQ-7 No errors: resends and reprocessing after a crash (25), two writers of one ride (sequence number given inside the
  ride's transaction, one publisher; board), a crash during a change (recorded phase, 23), empty partitions (23) and a
  quiet topic (17). The change is an outline with no guarantee. Basis: cards and our design, not run.
- PQ-8 Easy to follow: problem first, one control for the key choice, the change outline in one `Reveal`. Basis: our
  page plan.
- PQ-9 Self-contained: every practice question states its rates, counts, settings and what the events mean. Basis: the
  Practice section.
- PQ-10 Simulation: the key control shows how load spreads, which is useful; the change outline and hashing are not
  simulated. Basis: our judgement.

## Claims

| # | The page states | Basis |
|---|---|---|
| 1 | Events with the same key go to the same partition, and a partition is read in the order written. This assumes the same partitioner and an unchanged partition count. | `kafka--same-key-same-partition`, `kafka--adding-partitions-remaps-keys`, `kafka--custom-partitioner` |
| 2 | In a consumer group each partition has exactly one consumer at a time, so the partition count limits how many of its consumers can work. | `kafka--consumer-group-one-consumer-per-partition`, `kafka--partition-count-consumer-parallelism` |
| 3 | Choose as the key the smallest thing whose order matters. Our ride events need order per ride, so the key is the ride id. Station id would be right only if something needs order across all events of a station. | our rule; `kafka--semantic-partitioning-by-key` |
| 4 | With no key (and no chosen partition) the default producer fills one sticky partition and then moves on; events of one ride can then be in different partitions. | `kafka--producer-default-partitioner`; consequence ours |
| 5 | `partitioner.ignore.keys=true` stops keys choosing partitions even when the events have keys. | `kafka--partitioner-ignore-keys` |
| 6 | Different producer clients must use compatible key serialization and partitioning, or one key can go to two partitions. Check their documented settings before mixing them. | our advice; `kafka--same-key-same-partition` |
| 7 | A key spreads load only as evenly as its values are used: with few values, or one busy value, adding partitions does not spread that value. | `kafka--same-key-same-partition`; consequence ours |
| 8 | Keeping up: at 10,000 events a second and 1,000 per consumer you need at least 10 partitions, if load is even. | arithmetic `10,000 / 1,000`; `kafka--consumer-group-one-consumer-per-partition` |
| 9 | Catching up: after a one-hour consumer outage at peak the backlog is 36 million events. With 10 consumers there is no spare rate and the backlog never shrinks; 12 give 2,000 a second spare and need 5 hours; 24 give 14,000 and need about 43 minutes. We pick 24. Assumed: arrival stays at peak, even spread, the database also keeps up. | arithmetic: `10,000 x 3,600`; `36,000,000 / 2,000 = 18,000 s`; `36,000,000 / 14,000 = 2,571 s` |
| 10 | The producing side here is 5 MB a second (before copies and compression); in this example the consumer rate is what sets the count. Size for the slowest consumer group, and keep the catch-up inside the topic's retention. | arithmetic `10,000 x 500 B`; `kafka--retention-is-a-read-deadline`; rule ours |
| 11 | Each partition must fit on one server, so a topic's load spreads over at most as many servers as it has partitions, not counting copies. | `kafka--partition-fits-one-server` |
| 12 | Partitions cost something. Each needs at least 2 memory map areas per broker that holds it; Kafka's docs warn that 50,000 on one broker would likely crash it on a default Linux limit. | `kafka--partitions-map-areas-limit` |
| 13 | Amazon MSK recommends (does not enforce) 1,000 partitions, counting copies, per `kafka.m5.large` broker; its maximum is 1,500, above which an overloaded cluster cannot have its configuration updated or move to a smaller broker size. 200 topics of 24 partitions and 3 copies are 14,400, so 15 such brokers by that recommendation alone. | `aws--msk-partitions-per-broker`, `aws--msk-partitions-over-maximum`; arithmetic `200 x 24 x 3 / 1,000 = 14.4` |
| 14 | Hot key: station `S1` sends 30% and the key is station id. Its partition gets 3,000 events a second plus its even share of the other 7,000, about 292, in total about 3,292. | arithmetic `0.3 x 10,000`; `7,000 / 24`; even share of the rest is assumed |
| 15 | Its one consumer does 1,000 a second, so its lag grows about 2,292 a second, 8.25 million in an hour, while other partitions stay near zero. More consumers do not help. | arithmetic `3,292 - 1,000`, `x 3,600`; `kafka--consumer-group-one-consumer-per-partition` |
| 16 | Spot it per partition, not per topic: the group tool shows lag for each partition; brokers expose a log end offset and a size for each partition. Read the end offset twice and divide the difference by the seconds: the approximate offset advance per partition, not an exact count of events (transaction markers take offsets, and aborted or later removed records can widen the gap). Use application counts when the exact number matters. | `kafka--consumer-groups-tool-shows-lag`, `kafka--metric-log-end-offset-per-partition`, `kafka--metric-log-size-per-partition`, `kafka--markers-take-offsets`; method and aborted or removed records ours |
| 17 | Our alert: any partition whose offset advance is over twice the middle one and above a minimum rate you choose, so a quiet topic does not alert. Then count keys in a sample of that partition: it may be one hot key or several busy ones that hashed together. | our design |
| 18 | Kafka cannot reduce a topic's partition count. | `kafka--cannot-reduce-partitions` |
| 19 | Adding partitions can send a key to a different partition; old records are not moved. So an old and a new event of one ride can be read in either order. | `kafka--adding-partitions-remaps-keys`; consequence ours |
| 20 | New partitions are not visible at once: until clients refresh their metadata, they can disagree about the count. | `kafka--new-partitions-not-immediately-visible` |
| 21 | With `auto.offset.reset` at its default, `latest`, a consumer can silently miss events written to a new partition before it discovers it. | `kafka--auto-offset-reset-default-latest`, `kafka--latest-reset-loses-new-partition-records` |
| 22 | Kafka recommends `by_duration` instead of `latest` for such consumers. With the classic group protocol the duration must exceed the real metadata refresh (`metadata.max.age.ms`, client default 300000 ms) plus rebalance delay. `by_duration:PT6M` is only an example, not a bound: a restart, an outage or a slow rebalance can take longer. In a planned change, also set and check each new partition's starting offset while producers and the group's consumers are stopped. | `kafka--reset-by-duration-when-partitions-grow`, `kafka--by-duration-exceeds-metadata-age`; "not a bound" and last sentence ours |
| 23 | When per-key order matters, adding partitions is a migration, not one command. This outline lists what your own plan must prove; it is our design, not a Kafka procedure, not run, and not a guarantee. (a) Stop every producer of the topic and keep them stopped, holding new events upstream; settle every unfinished or unknown send without letting a ride's later event overtake an earlier one; record the phase of the change where a restarted producer must read it. (b) Record each partition's end offset; every group must have processed and committed up to it. (c) Stop every consumer of those groups and check that no group has a member left, since Kafka changes a group's offsets only while its consumers are stopped (an empty partition counts once its committed or deliberately set next offset equals the end). (d) Add the partitions, then set and check a starting offset on every new partition for every group before any write, and restart the consumers. (e) Resume with one publisher sending each ride's events in order. After a crash, keep producers stopped and continue from the recorded phase. | our design; `kafka--adding-partitions-remaps-keys`, `kafka--consumer-commit-order-semantics`, `kafka--reset-offsets-inactive` |
| 24 | Changing the key (station id to ride id) follows the same outline with a new topic: create it, stop the producers, drain the old topic, stop the groups' consumers, set and check every group's start at the beginning of every new partition (`earliest` covers only a group with no saved offset; the default is `latest`), then start the consumers and the producers with the new key. | our design; `kafka--auto-offset-reset-default-latest`, `kafka--reset-offsets-inactive` |
| 25 | What the outline does not settle: a producer you did not know about, or a delayed copy of one (a stored flag does not stop a process already past its check, and an end offset that stays still is not a fence); how to fence is yours to prove. Commit after the work. A crash means events are processed again, and a resend can arrive twice, so save a seen event id together with its effect. Replaying old partitions needs each ride's order kept across old and new. Our events carry the ride's whole state and a per-ride sequence number, so applying only a higher number is enough for the serving database. It is not enough for events that are changes (such as "add 5"): there, wait for or recover a missing number before applying later ones. | our reasoning; `kafka--consumer-commit-before-process`, `kafka--producer-app-resends-not-deduplicated` |
| 26 | If order is not needed within a hot key (counting events per station), split the key into `S1-0` to `S1-n` and add the parts up later. If order is needed per station, splitting loses it: keep one key and make that path faster. | our design; `kafka--same-key-same-partition` |
| 27 | A share group can have more consumers than partitions, at the expense of record ordering. Use it for independent tasks, not for our per-ride order. | `kafka--share-group-exceeds-partitions`, `kafka--share-group-gives-up-order` |
| 28 | Our decision rule: same key and more capacity, with a pause acceptable, points to adding partitions; a different key needs a new topic. Either one is a migration to plan and rehearse. Enough partitions at the start avoids adding them later. | our design |

## Cards (new, files already written; fetched 2026-11-28)

kafka: `partition-count-consumer-parallelism`, `partition-fits-one-server`, `cannot-reduce-partitions`,
`new-partitions-not-immediately-visible`, `reset-by-duration-when-partitions-grow`,
`auto-offset-reset-default-latest`, `latest-reset-loses-new-partition-records`, `by-duration-exceeds-metadata-age`,
`semantic-partitioning-by-key`, `share-group-exceeds-partitions`, `share-group-gives-up-order`,
`metric-log-end-offset-per-partition`, `metric-log-size-per-partition`, `partitions-map-areas-limit`.
aws: `msk-partitions-per-broker`.

## Page plan

1. `need` The problem: one station's events pile up while the other consumers sit idle (14, 15 in plain words).
2. `walk` Choose a key. Segmented control: ride id, station id, no key; bars of events a second per partition, computed
   from the assumptions (ride id: 416.7 each; station id: 3,292 and 291.7), labelled "estimate". No hashing is drawn.
3. `flow` Key rules (1-7).
4. `size` Keep up, catch up, and what each partition costs (8-13).
5. `checks` Find the hot key (16, 17).
6. `prod` Board, then senior layer: what changing count or key must cover (18-25), split or share group (26-28), follow-ups.
7. `practice`, `sources`.

Behind `Reveal`: claims 12, 13, and one reveal holding 23, 24, 25 (say "outline, our design" outside it). Print no code card; setting
names appear inline.

## Production board (our design; flow only)

| From to | Writer | Writes |
|---|---|---|
| Rider app to ride API | app | ride actions |
| Ride API to operational database | ride API, one transaction | ride state and an outbox row per event, with the ride's next sequence number |
| Operational database to ride events topic | one publisher job reads the outbox in sequence order and produces | events keyed by ride id: event id, sequence number, whole ride state |
| Topic to ride-state consumers | consumers read | events |
| Ride-state consumers to serving database | consumers | newest state per ride, only if the sequence number is higher |
| Serving database to ride-status API | API reads | ride state |
| Ride-status API to operations web app | API | state and "read up to" |
| Topic metrics to alerting | monitoring job reads lag and end offsets per partition | alert on a hot or lagging partition |

The outbox also holds events while producers are paused. Small team: a managed queue or the database alone until one
consumer cannot keep up.

## Follow-ups (strong and weak)

- "How many partitions?" Strong: from the slowest consumer's measured rate, the catch-up time you promise and the
  broker budget; state the assumptions. Weak: "A multiple of the broker count" with no rate.
- "Lag on one partition only." Strong: compare per-partition rates, find the key; consumers will not fix it. Weak: "Add
  consumers."
- "Can we just add partitions?" Strong: not as one command: keys can move, order across the change can break, and
  `latest` can skip records; plan the pause, the drain and new partitions' start offsets, and say what you have not
  proved. Weak: "Yes, Kafka rebalances."
- "Why not 1,000 partitions to be safe?" Strong: each copy costs broker resources and the count cannot be lowered. Weak:
  "Partitions are free."

## Practice (20 minutes)

1. Peak is 6,000 events a second, evenly spread over keys. One consumer handles 500 a second. Consumers are down for
   30 minutes while events keep arriving at 6,000 a second. With 18 consumers and 18 partitions, how long to catch up?
   Answer: backlog 6,000 x 1,800 = 10,800,000. Spare 18 x 500 - 6,000 = 3,000 a second. 3,600 s, one hour. With 12
   there is no spare and it never catches up.
2. A topic has 12 partitions. 40% of 6,000 events a second carry one key; the other 3,600 spread evenly over all 12. A
   consumer handles 1,500 a second and each partition has its own consumer. What happens?
   Answer: the hot partition gets 2,400 + 300 = 2,700, so its lag grows by 1,200 a second. The others get 300 each.
   Doubling partitions leaves 2,400 + 150 = 2,550: still growing.
3. Each event of an order is a change (item added, item removed), so they must be applied in order. A producer keys by
   order id. You add partitions while it keeps sending, and one consumer group reads with `auto.offset.reset=latest`.
   Name two problems and what your plan must cover.
   Answer: a later event of an order can land in another partition and be read before an earlier one; events in a new
   partition can be skipped before the group discovers it. An outline, not a tested runbook: stop every producer and
   hold new events, settle unfinished sends, wait until the group has processed and committed to the recorded ends, stop its
   consumers, add partitions, set and check the group's start on each new one, restart the consumers, then resume. `by_duration` is Kafka's recommended
   replacement for `latest`, but a fixed duration is not a bound.
4. A topic has 30 partitions. A consumer group has 40 members, all subscribed to only this topic. How many can be
   assigned work? What if order did not matter?
   Answer: at most 30; at least 10 are idle. A share group could use all 40 but gives up ordering.

## Capture plan

Docs only, flow not run. Hand checks: claims 8, 9 (never, 18,000 s, 2,571 s), 10 (5 MB), 13 (14,400, 15), 14, 15
(3,292, 2,292, 8,250,000), practice 1 (3,600 s), 2 (2,700, 1,200, 2,550).

## Deep dive (10 links at most)

1. https://kafka.apache.org/44/operations/basic-kafka-operations/
2. https://kafka.apache.org/44/configuration/consumer-configs/
3. https://kafka.apache.org/44/configuration/producer-configs/
4. https://kafka.apache.org/44/operations/monitoring/
5. https://kafka.apache.org/44/operations/hardware-and-os/
6. https://kafka.apache.org/44/design/design/
7. https://docs.aws.amazon.com/msk/latest/developerguide/bestpractices.html

## Open

- The change outline (23-25) is our design from the cards, not a documented Kafka procedure and not run. It names no
  fencing mechanism and no command that sets start offsets, and the page must not call it safe.
  Kafka Streams state and transactional producers need their own migration; say so in one line.
- No card states from which version share groups are production-ready; say "check your cluster supports them".
