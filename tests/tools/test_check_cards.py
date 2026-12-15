"""scripts/check_cards.py. No network: pages come from the cache folder or a fake fetcher."""

import subprocess
import sys
import urllib.request
from pathlib import Path

import pytest

from sdde import cards

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "check_cards.py"
URL = "https://kafka.apache.org/page"

PAGE = """<html><head><style>p { color: red }</style><script>var hidden = "script only";</script>
</head><body><h2>Commits<a href="#c">&para;</a></h2>
<p>The  swap is <em>atomic</em> and uses <code>check-and-put</code>.
Readers aren&rsquo;t blocked.</p><p>Second paragraph &amp; more.</p>
<table><tr><td>commit.retries</td><td>4</td><td>Times to retry</td></tr>
<tr><td>commit.wait</td><td>100</td><td>Wait in ms</td></tr></table></body></html>"""


def card(folder: Path, name: str, quote: str, url: str = URL, extra: str = "") -> None:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.md").write_text(
        f"---\nid: {name}\nurl: {url}\nquote: {quote}\nshort: true\n{extra}---\n", encoding="utf-8"
    )


def fetch_page(url: str) -> str:
    return cards.page_text(PAGE, "text/html")


def down(url: str) -> str:
    raise cards.FetchError("HTTP 503")


@pytest.mark.parametrize(
    ("quote", "status"),
    [
        ("The swap is atomic and uses check-and-put.", "passed"),  # tags and double space
        ("Readers aren't blocked.", "passed"),  # curly apostrophe on the page
        ("Second paragraph & more.", "passed"),
        ("Commits", "passed"),  # heading anchor mark is not text
        ("The swap is atomic [...] Readers aren't blocked.", "passed"),
        ("commit.retries | 4 | Times to retry", "passed"),
        ("commit.retries | 100 | Times to retry", "failed"),
        ("Readers aren't blocked. ... The swap is atomic", "failed"),  # wrong order
        ("The swap is not atomic", "failed"),
        ("the swap is atomic", "failed"),  # verbatim means case too
        ("script only", "failed"),
        ("color: red", "failed"),
        ("...", "failed"),  # nothing to match is not a match
    ],
)
def test_quote_matching(tmp_path: Path, quote: str, status: str) -> None:
    card(tmp_path / "t", "c", f'"{quote}"')
    [result] = cards.check(tmp_path, tmp_path / "cache", offline=False, fetch=fetch_page)
    assert result.status == status, result.detail


def test_unfetchable_page_is_unchecked_even_with_a_cached_copy(tmp_path: Path) -> None:
    card(tmp_path / "t", "c", "Commits")
    cache = tmp_path / "cache"
    cards.check(tmp_path, cache, offline=False, fetch=fetch_page, today="2026-01-02")
    [online] = cards.check(tmp_path, cache, offline=False, fetch=down)
    assert (online.status, online.detail) == ("unchecked", "HTTP 503")
    [offline] = cards.check(tmp_path, cache, offline=True, fetch=down)
    assert (offline.status, offline.fetched) == ("passed", "2026-01-02")


def test_one_fetch_per_page(tmp_path: Path) -> None:
    card(tmp_path / "t", "a", "Commits", URL + "#one")
    card(tmp_path / "t", "b", "Commits", URL + "#two")
    seen: list[str] = []

    def fetch(url: str) -> str:
        seen.append(url)
        return fetch_page(url)

    cards.check(tmp_path, tmp_path / "cache", offline=False, fetch=fetch)
    assert seen == [URL]


def test_card_without_a_quote(tmp_path: Path) -> None:
    card(tmp_path / "t", "silent", "null", extra=f"checked: {URL}\n")
    card(tmp_path / "t", "broken", "null")
    (tmp_path / "t" / "junk.md").write_text("no front matter\n", encoding="utf-8")
    card(tmp_path / "t", "local", "x", "file:///etc/passwd")
    results = cards.check(tmp_path, tmp_path / "cache", offline=False, fetch=fetch_page)
    assert {r.card.stem: r.status for r in results} == {
        "silent": "no-quote",
        "broken": "failed",
        "junk": "failed",
        "local": "failed",
    }


def test_a_card_missing_url_or_quote_key_fails(tmp_path: Path) -> None:
    # The site schema needs both keys:
    # a "checked" card without them broke every cited page (batch 26).
    folder = tmp_path / "t"
    folder.mkdir()
    (folder / "no-url.md").write_text(
        f"---\nid: a\nquote: null\nchecked: {URL}\n---\n", encoding="utf-8"
    )
    (folder / "no-quote.md").write_text(
        f"---\nid: b\nurl: {URL}\nchecked: {URL}\n---\n", encoding="utf-8"
    )
    results = cards.check(tmp_path, tmp_path / "cache", offline=False, fetch=fetch_page)
    assert {r.card.stem: r.status for r in results} == {"no-url": "failed", "no-quote": "failed"}


def test_plain_markdown_page() -> None:
    text = cards.page_text("| `a` | [b](http://x) **c** |\n", "text/plain; charset=utf-8")
    assert text == "a b c"


def test_github_blob_is_fetched_raw() -> None:
    assert (
        cards.source_url("https://github.com/o/r/blob/v1/README.md#x")
        == "https://raw.githubusercontent.com/o/r/v1/README.md"
    )


def run(*args: str | Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(SCRIPT), *map(str, args)],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


def test_offline_run_reports_the_cache_date_and_exit_codes(tmp_path: Path) -> None:
    sources, cache = tmp_path / "sources", tmp_path / "cache"
    card(sources / "t", "good", "Commits")
    cards.check(sources, cache, offline=False, fetch=fetch_page, today="2026-01-02")
    args = ("--offline", "--sources", sources, "--cache", cache)
    result = run(*args)
    assert result.returncode == 0, result.stderr
    assert "passed t/good.md (page read 2026-01-02)" in result.stdout
    card(sources / "t", "uncached", "Commits", "https://kafka.apache.org/other")
    result = run(*args)
    assert result.returncode == 3
    assert "unchecked t/uncached.md" in result.stdout
    card(sources / "t", "bad", "Nothing like this")
    result = run(*args)
    assert result.returncode == 1
    assert "failed t/bad.md" in result.stdout
    assert "1 passed, 1 failed, 1 unchecked, 0 no-quote" in result.stdout


def test_no_cards_is_a_usage_error(tmp_path: Path) -> None:
    result = run("--offline", "--sources", tmp_path / "nowhere")
    assert result.returncode == 2
    assert "no cards" in result.stderr


@pytest.mark.parametrize(
    "quote,found",
    [
        ("alpha beta gamma delta epsilon zeta", True),
        ("alpha beta gamma delta epsilon", False),  # five words
        ("alpha beta gamma ... eta theta iota", True),
        ("alpha beta gamma ... omega psi chi", False),  # 2,000 characters apart
    ],
)
def test_a_weak_quote_is_not_found(quote: str, found: bool) -> None:
    text = "alpha beta gamma delta epsilon zeta eta theta iota " + "x " * 1000 + "omega psi chi"
    assert cards.quote_found(quote, text) is found


def test_a_short_quote_is_allowed_only_when_the_card_says_so(tmp_path: Path) -> None:
    quote = '"Second paragraph & more."'
    card(tmp_path / "t", "flagged", quote)
    plain = f"---\nid: plain\nurl: {URL}\nquote: {quote}\n---\n"
    (tmp_path / "t" / "plain.md").write_text(plain, encoding="utf-8")
    results = cards.check(tmp_path, tmp_path / "cache", offline=False, fetch=fetch_page)
    assert [r.status for r in results] == ["passed", "failed"]


@pytest.mark.parametrize(
    "url",
    [
        "https://example.invalid/article",
        "http://kafka.apache.org/documentation",
        "https://kafka.apache.org.example.invalid/documentation",
        "https://kafka.apache.org@example.invalid/documentation",
        "https://github.com/someone/fork/blob/main/PROTOCOL.md",
        "https://www.postgresql.org/about/",
        "https://www.postgresql.org/docs/../about/",
        "https://iceberg.apache.org/specious",
        "https://github.com/delta-io/delta/issues/1",
        "https://github.com/delta-io/delta/blob/master/README.md",
        "https://github.com/apache/kafka/pull/1",
        "https://github.com/lucasmarkes/hairline/issues/1",
        "https://github.com/confluentinc/librdkafka/wiki",
    ],
)
def test_an_unofficial_address_fails_and_is_never_read(tmp_path: Path, url: str) -> None:
    card(tmp_path / "t", "c", '"The swap is atomic"', url=url)
    read: list[str] = []

    def get(asked: str) -> str:
        read.append(asked)
        return fetch_page(asked)

    [result] = cards.check(tmp_path, tmp_path / "cache", offline=False, fetch=get)
    assert (result.status, read) == ("failed", []), result.detail
    assert "official" in result.detail


SPARK_PERCENTILE = (
    "sql/catalyst/src/main/scala/org/apache/spark/sql/catalyst/expressions/aggregate/"
    "ApproximatePercentile.scala"
)


@pytest.mark.parametrize(
    "url",
    [
        "https://iceberg.apache.org/spec/#snapshots",
        "https://www.postgresql.org/docs/current/mvcc.html",
        "https://github.com/delta-io/delta/blob/master/PROTOCOL.md",
        "https://docs.delta.io/",
        "https://docs.cloud.google.com/bigquery/docs/sketches",
        "https://docs.feast.dev/getting-started/concepts/point-in-time-joins",
        "https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree",
        "https://druid.apache.org/docs/latest/ingestion/rollup",
        "https://docs.pinot.apache.org/basics/indexing/star-tree-index",
        "https://github.com/lucasmarkes/hairline/blob/v0.5.1/README.md",
        "https://github.com/confluentinc/librdkafka/blob/v2.16.0/CONFIGURATION.md",
        "https://github.com/apache/kafka/blob/4.4.0/connect/runtime/src/main/java/A.java",
        "https://github.com/feast-dev/feast/blob/v0.69.0/sdk/python/feast/infra/online_stores/redis.py",
        "https://clickhouse.com/docs/reference/functions/aggregate-functions/topK",
        "https://druid.apache.org/docs/latest/querying/topnquery/",
        "https://prometheus.io/docs/prometheus/latest/querying/functions/",
        f"https://github.com/apache/spark/blob/v4.3.0/{SPARK_PERCENTILE}",
    ],
)
def test_an_official_address_is_read(tmp_path: Path, url: str) -> None:
    card(tmp_path / "t", "c", '"The swap is atomic"', url=url)
    [result] = cards.check(tmp_path, tmp_path / "cache", offline=False, fetch=fetch_page)
    assert result.status == "passed", result.detail


def test_a_redirect_off_the_official_pages_is_not_followed() -> None:
    request = urllib.request.Request("https://kafka.apache.org/intro")
    step = cards._Official().redirect_request  # pyright: ignore[reportPrivateUsage]
    with pytest.raises(cards.FetchError):
        step(request, None, 302, "Found", {}, "https://example.invalid/article")  # type: ignore[arg-type]
    followed = step(request, None, 302, "Found", {}, "https://kafka.apache.org/intro/")  # type: ignore[arg-type]
    assert followed is not None and followed.full_url == "https://kafka.apache.org/intro/"
