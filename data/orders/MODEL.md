# Orders domain model

A small online shop selling to business customers. Design source: `docs/plan/04-data-and-engines.md` sections 1 and 2.
All names are fictional.

## Four-step record

1. Business process: a customer places an order and the order moves through payment, shipping, refund or cancellation.
2. Grain: see the table below, one sentence per table.
3. Dimensions: customer, product, time of placement.
4. Facts: `quantity` (additive), `amount` (additive, USD), `unit_price` (non-additive).

`orders` is an accumulating record held as current state. History lives in `order_changes`.

## Entities and grain

| Entity | Grain | Key | Rows |
|---|---|---|---|
| `customers` | One row per customer. | `customer_id` | 40 |
| `products` | One row per SKU. | `sku` | 24 |
| `orders` | One row per order, current state. | `order_id` | 300 |
| `order_changes` | One row per state change of an order. | `(order_id, seq)` | generator output |
| `db.orders` | One row per order, latest state as of the last load. | `order_id` | target, built by capture |
| `load_audit` | One row per load run; a rerun is a new row. | `(load_id, run_no)` | 6, built by capture |

## Columns

Column order below is the CSV column order.

### customers

| Column | Type | Rule |
|---|---|---|
| `customer_id` | text | `cus_` plus 3 digits |
| `handle` | text | fictional company handle, lower case with hyphens, unique |
| `contact_name` | text | seeded fictional name list across four regions |
| `region` | text | `na`, `eu`, `apac`, `latam`; all four occur |
| `created_at` | timestamptz | not after the customer's first `placed_at` |

### products

| Column | Type | Rule |
|---|---|---|
| `sku` | text | `SKU-` plus 4 digits |
| `name` | text | fictional product name |
| `category` | text | `office`, `packaging`, `electronics`, `cleaning`, `furniture` |
| `unit_price` | numeric(10,2) | 9.50 to 480.00, USD |

### orders

| Column | Postgres type | Rule |
|---|---|---|
| `order_id` | text | `ord_4801` to `ord_5100`; ids carry no time ordering |
| `customer_id` | text | resolves to `customers` |
| `sku` | text | resolves to `products` |
| `quantity` | integer | 1 to 6 |
| `unit_price` | numeric(10,2) | copied from the product |
| `amount` | numeric(10,2) | `quantity * unit_price` |
| `currency` | char(3) | `USD` |
| `status` | text | `placed`, `paid`, `shipped`, `refunded`, `cancelled` |
| `placed_at` | timestamptz | 2026-11-23T00:00:00Z to 2026-11-24T23:59:59Z |
| `updated_at` | timestamptz | `changed_at` of the last change; never before `placed_at` |

The target `db.orders` adds `_load_id` (string) and `_extracted_at` (timestamptz).
Postgres type behavior is cited from `content/sources/postgres/`; Iceberg type mapping waits for the Iceberg cards.

### order_changes

| Column | Type | Rule |
|---|---|---|
| `order_id` | text | resolves to `orders` |
| `seq` | integer | 1, 2, 3 per order without gaps; seq 1 is `placed` at `placed_at` |
| `status` | text | same set as `orders.status` |
| `changed_at` | timestamptz | strictly later than the previous seq of the order |
| `applied_after_load` | text | empty, or the load after which the capture script applies the change (DQ-2 only) |

## Lifecycle

| From | To | Delay | Share |
|---|---|---|---|
| placed | cancelled | up to 60 min | 5% of placed orders |
| placed | paid | 2 to 30 min | the rest |
| paid | shipped | 1 to 8 h | 85% of paid |
| paid | refunded | 2 to 20 h | 6% of paid |
| paid | (stays paid) | - | the rest |

`shipped` and `refunded` are exclusive and final in slice 1. Changes may run past 2026-11-24 for late orders;
`orders.csv` holds the state after all changes.

Planting constraints (see `DEFECTS.md`): random orders placed on 2026-11-23 are never cancelled, and no random
change falls in 2026-11-24T00:50:00Z up to 01:00:00Z.

## Files and format

`data/orders/generated/{customers,products,orders,order_changes}.csv`: UTF-8 without BOM, LF, header row, timestamps
`YYYY-MM-DDTHH:MM:SSZ`, money as strings with two decimals. `order_changes.csv` is sorted by `(order_id, seq)`; the
other files by their key. `manifest.json` is `{"files": {"<name>.csv": "<sha256 hex>"}}`.

## Generator interface

- Module `sdde.data.orders`; names in `sdde.data.names`; entry `scripts/generate_orders.py`.
- `python scripts/generate_orders.py [--assumptions PATH] [--out DIR]`. Defaults:
  `data/orders/assumptions.yaml` and `data/orders/generated`, resolved from the repo root, not the working directory.
- `make data CASE=orders [OUT=DIR]`.
- Reads `seed` from the assumptions file. Same seed, same bytes. Another seed changes all four CSV files; the planted
  rows in `DEFECTS.md` do not change.
- Exit 0 on success. Exit 2 for a missing or invalid assumptions file (bad YAML, no `generator.seed`, seed not an
  integer; an empty file or a non-mapping has no seed, a boolean is not an integer) or a bad argument. Exit 1 when the output directory cannot be written. Errors go to stderr, name the
  path, show no traceback, and write no file (no CSV, no manifest).
- `make data` without `CASE`, or with an unknown case, exits non-zero.
