"""M5 fixed input: the 300-row fixture (used for sizes only) and the scale estimate."""

from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "modeling" / "shapes"
LAYOUTS = {
    "star": ("fct_invoice", "dim_account", "dim_plan"),
    "snowflake": ("fct_invoice", "dim_account_snow", "dim_country", "dim_plan"),
    "obt": ("obt_invoice",),
}
COUNTRIES = (("DE", "EMEA"), ("FR", "EMEA"), ("US", "AMER"))
PLANS = (("team", "monthly"), ("annual", "annual"), ("business", "quarterly"))


def rows_300() -> dict[str, list[dict[str, Any]]]:
    """300 invoices, 20 accounts, 3 countries, 3 plans, by a fixed rule."""
    return {
        "src_country": [{"country": c, "region": r} for c, r in COUNTRIES],
        "src_plan": [{"plan": p, "billing_period": b} for p, b in PLANS],
        "src_account": [
            {
                "account_key": k,
                "account_id": f"A{k}",
                "country": COUNTRIES[(k - 1) % 3][0],
                "seats": k % 10 + 1,
                "is_current": True,
            }
            for k in range(1, 21)
        ],
        "src_invoice": [
            {
                "invoice_id": f"i{n}",
                "account_key": (n - 1) % 20 + 1,
                "plan": PLANS[(n - 1) % 3][0],
                "euros": 10 * ((n - 1) % 9 + 1),
            }
            for n in range(1, 301)
        ],
    }


def estimate() -> dict[str, int]:
    """Assumed: 100,000,000 invoices, 1,000,000 accounts, 100 attribute bytes, one country 5%."""
    invoices, accounts, bytes_each = 100_000_000, 1_000_000, 100
    return {
        "attribute_bytes_one_big_table": bytes_each * invoices,
        "attribute_bytes_dimension": bytes_each * accounts,
        "rows_rewritten_star": accounts * 5 // 100,
        "rows_rewritten_one_big_table": invoices * 5 // 100,
    }
