---
id: spark--approxquantile-rank-bound
tool: spark
claim: "DataFrame.approxQuantile documents its error as a bound on rank and implements a Greenwald-Khanna variant."
url: https://spark.apache.org/docs/4.3.0/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.approxQuantile.html
version: "4.3.0"
fetched: 2026-12-15
quote: "floor((p - err) * N) <= rank(x) <= ceil((p + err) * N). This method implements a variation of the Greenwald-Khanna algorithm"
answers: []
---
