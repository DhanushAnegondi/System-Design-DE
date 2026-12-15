---
id: feast--redis-skips-older-write
tool: feast
claim: "Feast 0.69's Redis online store skips a write whose event timestamp is older than or equal to the stored one, unless skip_dedup is set (default False)."
url: https://github.com/feast-dev/feast/blob/v0.69.0/sdk/python/feast/infra/online_stores/redis.py
version: "0.69.0"
fetched: 2026-12-15
quote: "# Skip only if older OR exact same instant"
answers: []
---
