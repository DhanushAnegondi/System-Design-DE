"""Check that each source card's quote is on the page it cites. Fetched pages are data only."""

import hashlib
import json
import re
import unicodedata
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path
from typing import Any, cast
from urllib.parse import urlsplit

import yaml

MAX_BYTES = 20_000_000
# host/path prefixes of the allowed sources: .claude/skills/official-docs-only/SKILL.md.
# On GitHub only these files: the skill's Delta protocol and hairline README, and the
# project-owned paths the Kafka, Flink, Airflow, Spark percentile, DynamoDB sink, AWS secrets
# cache, Feast store and DuckDB approx_count_distinct cards cite. Any ref, never issues, pulls or
# wikis.
_FILES = re.compile(
    r"(?:github\.com/(?P<web>[^/]+/[^/]+)/blob|raw\.githubusercontent\.com/(?P<raw>[^/]+/[^/]+))"
    r"/[^/]+/(?P<path>.+)"
)
_ALLOWED = {
    "delta-io/delta": "PROTOCOL.md",
    "lucasmarkes/hairline": "README.md",
    "apache/kafka": "connect/runtime/src/",
    "apache/airflow": "airflow-core/src/airflow/models/",
    "aws/aws-secretsmanager-caching-python": "src/aws_secretsmanager_caching/secret_cache.py",
    "apache/flink-connector-aws": "flink-connector-aws/flink-connector-dynamodb/src/main/",
    "confluentinc/librdkafka": "CONFIGURATION.md",
    "duckdb/duckdb": "extension/core_functions/aggregate/distributive/approx_count.cpp",
    "feast-dev/feast": "sdk/python/feast/infra/",
    "apache/spark": (
        "sql/catalyst/src/main/scala/org/apache/spark/sql/catalyst/expressions/aggregate/"
        "ApproximatePercentile.scala"
    ),
    "apache/flink-connector-kafka": (
        "flink-connector-kafka/src/main/java/org/apache/flink/connector/kafka/sink/KafkaSinkBuilder.java"
    ),
}
OFFICIAL = (
    "kafka.apache.org",
    "avro.apache.org/docs",
    "parquet.apache.org/docs",
    "orc.apache.org",
    "hudi.apache.org/docs",
    "cwiki.apache.org/confluence",
    "spark.apache.org/docs",
    "iceberg.apache.org/docs",
    "iceberg.apache.org/javadoc",
    "iceberg.apache.org/spec",
    "iceberg.apache.org/terms",
    "docs.delta.io",
    "airflow.apache.org/docs",
    "nightlies.apache.org/flink",
    "docs.getdbt.com",
    "postgresql.org/docs",
    "www.postgresql.org/docs",
    "debezium.io/documentation",
    "docs.aws.amazon.com",
    "cloud.google.com/docs",
    "docs.cloud.google.com/bigquery/docs",
    "learn.microsoft.com",
    "docs.snowflake.com",
    "docs.databricks.com",
    "www.databricks.com/blog/what-is-data-vault",
    "automate-dv.readthedocs.io/en/v0.10.1/best_practises/loading",
    "docs.opensearch.org/latest/api-reference/index-apis/force-merge",
    "docs.opensearch.org/latest/tuning-your-cluster/availability-and-recovery/snapshots/snapshot-restore",
    "py.iceberg.apache.org",
    "duckdb.org/docs",
    "docs.feast.dev",
    "clickhouse.com/docs",
    "druid.apache.org/docs",
    "docs.pinot.apache.org",
    "prometheus.io/docs/prometheus",
    "docs.astral.sh/uv",
    "docs.docker.com",
    "nextjs.org/docs",
    "vitest.dev",
    "playwright.dev",
    "tailwindcss.com/docs",
)
MIN_WORDS = 6
MAX_GAP = 1500
SKIPPED = {"script", "style", "noscript", "template"}
# Tags that separate words. Inline tags (code, a, em, span) must not add a space.
_BLOCK_TAGS = (
    "address article aside blockquote br caption dd div dl dt figcaption figure footer h1 h2 h3 "
    "h4 h5 h6 header hr li main nav ol p pre section table tbody td tfoot th thead title tr ul"
)
BLOCKS = set(_BLOCK_TAGS.split())
# Typographic variants, table-cell pipes, and marks that are not words.
PLAIN = str.maketrans(
    {
        "‘": "'",
        "’": "'",
        "“": '"',
        "”": '"',
        "–": "-",
        "—": "-",
        "|": " ",
    }
    | dict.fromkeys("­​﻿¶`", "")
)


class FetchError(Exception):
    """The page could not be read, so nothing is known about its cards."""


@dataclass(frozen=True, slots=True)
class Result:
    card: Path
    status: str  # passed, failed, unchecked, no-quote
    detail: str = ""
    fetched: str = ""  # day the page text was read


def normalise(text: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", text).translate(PLAIN).split())


class _Text(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.skipping = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.skipping += tag in SKIPPED
        if tag in BLOCKS:
            self.parts.append(" ")

    def handle_endtag(self, tag: str) -> None:
        if tag in SKIPPED and self.skipping:
            self.skipping -= 1
        if tag in BLOCKS:
            self.parts.append(" ")

    def handle_data(self, data: str) -> None:
        if not self.skipping:
            self.parts.append(data)


def page_text(raw: str, content_type: str) -> str:
    if "html" in content_type:
        parser = _Text()
        parser.feed(raw)
        parser.close()
        return normalise("".join(parser.parts))
    # Markdown source (raw README): keep link labels, drop bold marks.
    return normalise(re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", raw).replace("**", ""))


def source_url(url: str) -> str:
    """No anchor; the raw file for a GitHub blob, whose HTML has no file text."""
    url = url.partition("#")[0]
    return re.sub(
        r"^https://github\.com/([^/]+/[^/]+)/blob/", r"https://raw.githubusercontent.com/\1/", url
    )


def official(url: str) -> bool:
    """An https address on an allowed host and path, with no user, port or ".." in it."""
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.netloc != parts.hostname or ".." in parts.path:
        return False
    address = parts.netloc + parts.path
    if found := _FILES.fullmatch(address):
        allowed = _ALLOWED.get(found["web"] or found["raw"], "")
        path = found["path"]
        return path == allowed or (allowed.endswith("/") and path.startswith(allowed))
    return any(address == p or address.startswith(p + "/") for p in OFFICIAL)


class _Official(urllib.request.HTTPRedirectHandler):
    def redirect_request(
        self, req: Any, fp: Any, code: Any, msg: Any, headers: Any, newurl: str
    ) -> Any:
        if not official(newurl):
            raise FetchError(f"redirected off the official pages: {newurl}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": "sdde-check-cards"})
    try:
        with urllib.request.build_opener(_Official).open(request, timeout=30) as response:
            content_type = response.headers.get_content_type()
            encoding = response.headers.get("Content-Encoding", "identity")
            charset = response.headers.get_content_charset() or "utf-8"
            body = response.read(MAX_BYTES + 1)
        if encoding != "identity" or not re.search(r"text/|html", content_type):
            raise FetchError(f"unreadable response: {content_type}, {encoding}")
        if len(body) > MAX_BYTES:
            raise FetchError("page too large")
        return page_text(body.decode(charset, errors="replace"), content_type)
    except (OSError, HTTPException, ValueError, LookupError) as exc:
        raise FetchError(str(exc)) from exc


def quote_found(quote: str, text: str, short: bool = False) -> bool:
    """Verbatim and case-sensitive; "..." or "[...]" skips at most MAX_GAP characters, in order.

    Needs MIN_WORDS words unless the card says `short: true` (a table cell, a licence line).
    """
    parts = [p.strip() for p in re.split(r"\[\.\.\.\]|\.\.\.", normalise(quote))]
    parts = [p for p in parts if p]
    if not parts or (not short and sum(len(p.split()) for p in parts) < MIN_WORDS):
        return False
    return re.search(f".{{0,{MAX_GAP}}}?".join(map(re.escape, parts)), text) is not None


def _front_matter(path: Path) -> dict[str, Any]:
    match = re.match(r"---\n(.*?)\n---$", path.read_text(encoding="utf-8"), re.S | re.M)
    document: object = yaml.safe_load(match[1]) if match else None
    if not isinstance(document, dict):
        raise ValueError("no front matter")
    return cast("dict[str, Any]", document)


def _read_page(
    url: str, cache: Path, offline: bool, get: Callable[[str], str], today: str
) -> tuple[str, str]:
    """Page text and the day it was read. Online never falls back to the cache."""
    copy = cache / f"{hashlib.sha256(url.encode()).hexdigest()[:32]}.json"
    if offline:
        try:
            saved = json.loads(copy.read_text(encoding="utf-8"))
            return saved["text"], saved["fetched"]
        except (OSError, ValueError, KeyError) as exc:
            raise FetchError("offline and no usable cached copy") from exc
    text = get(url)
    cache.mkdir(parents=True, exist_ok=True)
    copy.write_text(json.dumps({"url": url, "fetched": today, "text": text}), encoding="utf-8")
    return text, today


def check(
    sources: Path,
    cache: Path,
    offline: bool,
    fetch: Callable[[str], str] = fetch,
    today: str | None = None,
) -> list[Result]:
    today = today or date.today().isoformat()
    pages: dict[str, tuple[str, str] | FetchError] = {}
    results: list[Result] = []
    for path in sorted(sources.rglob("*.md")):
        try:
            card = _front_matter(path)
        except (OSError, ValueError, yaml.YAMLError) as exc:
            results.append(Result(path, "failed", f"bad card: {exc}"))
            continue
        # The site's cards.json schema needs both keys;
        # a missing one renders every cited page as a 500.
        if "url" not in card or "quote" not in card:
            reason = "needs url and quote keys (quote: null when the docs do not say)"
            results.append(Result(path, "failed", reason))
            continue
        quote = card.get("quote")
        # A "the docs do not say" card has no quote and names the page that was checked.
        url = card.get("url") if quote is not None else card.get("checked")
        if not isinstance(url, str) or not url.startswith(("https://", "http://")):
            results.append(Result(path, "failed", "needs a quote with an http url, or 'checked'"))
            continue
        url = source_url(url)
        if not official(url):
            results.append(Result(path, "failed", f"not an official documentation address: {url}"))
            continue
        if url not in pages:
            try:
                pages[url] = _read_page(url, cache, offline, fetch, today)
            except FetchError as exc:
                pages[url] = exc
        page = pages[url]
        if isinstance(page, FetchError):
            results.append(Result(path, "unchecked", str(page)))
        elif quote is None:
            results.append(Result(path, "no-quote", url, page[1]))
        elif quote_found(str(quote), page[0], card.get("short") is True):
            results.append(Result(path, "passed", "", page[1]))
        else:
            detail = f"quote not found, or under {MIN_WORDS} words, on {url}"
            results.append(Result(path, "failed", detail, page[1]))
    return results
