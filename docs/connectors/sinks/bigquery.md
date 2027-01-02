# BigQuery

> Write Iggy messages to an existing BigQuery table through the Storage Write API.

Rendered page: https://iggy.apache.org/docs/connectors/sinks/bigquery/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sinks/bigquery.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The BigQuery sink writes Arrow record batches through the Storage Write API `_default` stream. The target table must already exist. Startup reads its schema and rejects unsupported column types before consuming messages.

## Configuration

Build `iggy_connector_bigquery_sink` with the same release source as the runtime. Add this connector file to the [local provider](https://iggy.apache.org/docs/connectors/runtime/#local-file-provider), then set your project, dataset and table:

```toml
type = "sink"
key = "bigquery"
enabled = true
version = 0
name = "BigQuery sink"
path = "target/release/libiggy_connector_bigquery_sink"
verbose = false

[[streams]]
stream = "example_stream"
topics = ["example_topic"]
schema = "json"
batch_length = 1000
consumer_group = "bigquery_sink_connector"

[plugin_config]
project_id = "my-project"
dataset = "iggy"
table = "events"

mode = "mapped"


include_metadata = true
include_headers = false

missing_value = "default"

max_request_bytes = 8388608
max_retries = 3
retry_delay = "1s"
max_retry_delay = "30s"
timeout = "30s"
verbose_logging = false
```

With metadata enabled, the table needs `iggy_stream` and `iggy_topic` as STRING, `iggy_partition_id` and `iggy_offset` as INT64, `iggy_timestamp` as TIMESTAMP and `iggy_id` as STRING. `include_headers=true` also needs `iggy_headers` as JSON or STRING.

## Credentials

Set either `credentials_path` or `credentials_json`, never both. Without either, the connector uses Application Default Credentials. The identity needs table schema read and row append permissions, `bigquery.tables.get` and `bigquery.tables.updateData`.

The optional `emulator_endpoint` and `emulator_grpc_endpoint` must be supplied together. They disable credentials and use plaintext connections. Use them only for local test services.

## Row mapping

In `mapped` mode, each payload must be a JSON object. Top-level fields map to table columns by name. Unknown fields are ignored. Required columns without defaults must have non-null values. Missing or null repeated columns become empty arrays.

In `raw` mode, `payload_column` defaults to `payload`. A JSON column requires valid JSON. Text that repeats a key in an object is rewritten to keep only the last value, as `mapped` mode does, because BigQuery would keep the first. The rewrite also writes each number again, so `1.10` becomes `1.1` and a decimal with more digits than a 64-bit float holds is rounded. A STRING column requires text or UTF-8 bytes. A BYTES column accepts raw bytes from any payload type. Other required columns must have defaults.

NUMERIC and BIGNUMERIC values must fit the declared precision and scale without rounding. Strings preserve decimal precision when JSON floating-point values cannot. INTERVAL and RANGE columns are unsupported.

## Batching and failures

`max_request_bytes` defaults to 8 MiB and is clamped from 64 KiB through 9 MiB. The sink splits batches to stay below the API request limit. `max_retries` defaults to three total attempts, including the first. Retry delay starts at one second and is capped at 30 seconds. Each request and startup operation has a 30-second default timeout.

During startup, a `Retry-After` header in whole seconds on a retried `tables.get` response can lengthen the delay, up to `max_retry_delay`. The startup `timeout` still bounds the whole open. When the requested delay, cut to `max_retry_delay`, cannot end before that deadline and attempts remain, the sink fails to open at once with the HTTP error. When `timeout` expires while waiting out a retry, the error ends with `Last failure: ...` naming the failure being retried; the recorded failure is cleared when the next attempt starts, so a request that hangs reports only the timeout. Write stream setup failures use the `write stream setup` label, not `AppendRows`. When `timeout` expires inside the Google client's own retries, `Unavailable` and `Unknown` write stream setup failures report only the timeout; if the client runs out of retries first, the sink gets the error and reports it as the last failure if `open()` later times out while waiting to retry. With the defaults both limits are 30 seconds, so a `Retry-After` of about 30 seconds or more fails the open on the first throttled answer. To wait through it, give `timeout` one `max_retry_delay` of headroom for each throttled retry you expect, plus the time the requests and the write stream setup take. `timeout` is also the deadline for each request, including `AppendRows`, so raising it also delays the detection of a stalled write. The runtime opens connectors one after another, so while this sink waits in `open()`, the connectors after it wait too, for up to `timeout`.

A row that cannot be encoded or accepted is logged and dropped while other rows can proceed. Transient request failures retry with jittered exponential backoff. The `_default` stream does not provide exactly-once append semantics. A lost response can lead to duplicate rows.

The runtime commits offsets on read and does not replay a failed sink callback. A successful processed count does not prove that every row reached BigQuery. Preserve Iggy metadata when downstream deduplication or reconciliation is required. See the [source reference](https://github.com/apache/iggy/blob/server-0.10.0/core/connectors/sinks/bigquery_sink/README.md) for type mappings and row-error handling.
