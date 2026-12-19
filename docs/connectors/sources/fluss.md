# Apache Fluss

> Read Apache Fluss log tables and publish each row to an Iggy topic as a JSON message, with offsets tracked per bucket.

Rendered page: https://iggy.apache.org/docs/connectors/sources/fluss/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sources/fluss.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The Apache Fluss source reads a log table and sends each row to one Iggy stream and topic as a JSON message. It is built on the `fluss-rs` 1.0 client. It tracks one offset per bucket and saves them through the runtime [state storage](https://iggy.apache.org/docs/connectors/runtime#state-storage), so a restart resumes where the previous run stopped.

This page is a curated subset of the documentation. The canonical reference, with every setting, the full type mapping and all limits, is `sources/fluss_source/README.md` in apache/iggy-connectors.

## Configuration

Build `iggy_connector_fluss_source` from the same release source as the runtime. Add this file to the [local provider](https://iggy.apache.org/docs/connectors/runtime#local-file-provider):

```toml
type = "source"
key = "fluss"
enabled = true
version = 0
name = "Apache Fluss source"
path = "libiggy_connector_fluss_source"

[[streams]]
stream = "fluss_events"
topic = "events"
schema = "json"
batch_length = 100

[plugin_config]
bootstrap_servers = "localhost:9123"
database = "mydb"
table = "events"
starting_offset = "earliest"
poll_interval = "1s"
poll_timeout = "5s"
request_timeout = "30s"
batch_size = 500
include_metadata = false
```

`bootstrap_servers`, `database` and `table` are required. `bootstrap_servers` takes one coordinator address or several separated by commas. The source resolves the names itself each time it connects, each within half of `request_timeout`. The connector produces JSON, so give the `[[streams]]` entry `schema = "json"`. With `raw` the runtime rejects every batch, and the source stops after five of them. The runtime creates a missing stream and topic itself.

`starting_offset` is `earliest`, `latest` or an explicit offset such as `128`. It applies to the first start only, while no offsets are saved. `columns` selects the columns written to each message. Without it the source writes every column. The order of the fields is not kept, since the runtime encodes each JSON object again.

Set `sasl_username` and `sasl_password` together to use SASL/PLAIN. Set a password that looks like a number, a boolean or a bracketed list in the configuration file, since an environment variable turns it into another type, which the source rejects. `fluss-rs` 1.0 has no TLS setting, so both cross the network in clear text. The runtime configuration API returns the plugin configuration with the password in it, so keep that API on a network you trust.

## Polling

`poll_interval` is the delay before each poll, and `poll_timeout` is how long one poll waits on the server for rows. They cannot both be zero. While rows are known to be waiting the next poll starts at once, so a backlog is read without the delay. That is the case after a full `batch_size` read, and after a read that left one of its buckets short of the end offset the cluster reported. The source learns the end offsets once per `request_timeout`, so rows written after that count from the next time on. The delay also never runs past a planned reconnect.

`request_timeout` limits how long the cluster may take to answer. Opening fails after that long without an answer. While it reads, the source asks each bucket leader for its end offset, and the coordinator for the table id, once per `request_timeout`. When no answer comes in time, the source reports an error and connects again from the last acknowledged offsets. It also connects again when the check gets only errors back and the address a bootstrap name would get now, its first IPv4 address or else its first IPv6 one, is not the one the client has, as when the coordinator came back elsewhere. The wait before each attempt doubles while the attempts fail, up to `5m`, or `poll_interval` if that is longer. Meanwhile the source keeps reading the buckets that answer, and after an attempt or a check that fails it reads once before it tries again. An attempt itself can hold every bucket for up to twice `request_timeout`. `poll_timeout` and `request_timeout` must not exceed `1day`.

## Delivery behavior

A poll stages the new offsets with its batch. The runtime sends the batch to Iggy and saves the state, and only then the offsets move. When Iggy rejects a batch, the source sends the same rows again. Delivery is at least once: a crash after Iggy accepts a batch and before the state is saved produces the batch again.

Every message carries an `id` built from its bucket and offset, so a consumer can spot a row that arrives twice. The id is unique within one table only, so deduplicate on it only in a topic that one table feeds. Another table, or the same table created again, produces the same ids. Set `include_metadata = true` to add `_fluss_bucket`, `_fluss_offset` and `_fluss_timestamp` to each JSON object.

Do not set `exactly_once` for this source. After a restart the first poll can return other rows than the batch that was in flight. A batch with another row count can land twice, and on a table with several buckets one with the same count passes as a duplicate, so its rows are dropped while the offsets move past them.

The saved state names the table it was read from, with its id and creation time. The source refuses to open over a state of another table, of a table that was dropped and created again under the same name, or of a table of that name on another cluster, until that state is removed. A table created again while the source reads is noticed at the next check, once per `request_timeout`, or at the next reconnect, and polls fail from then on while the status stays `running`.

## Type mapping

| Apache Fluss type | JSON |
| ----------------- | ---- |
| `BOOLEAN` | boolean |
| `TINYINT`, `SMALLINT`, `INT`, `FLOAT`, `DOUBLE` | number |
| `BIGINT` | number, which loses precision beyond 2^53 in a consumer that reads JSON numbers as doubles |
| `CHAR`, `STRING` | string |
| `DECIMAL` | string in plain notation |
| `DATE`, `TIMESTAMP`, `TIMESTAMP_LTZ` | string with every fractional digit the column holds |
| `TIME` | string with up to 3 fractional digits. A column of more than 3 fractional digits that `columns` selects is rejected at startup |
| `BINARY`, `BYTES` | base64 string |
| `ARRAY`, `MAP`, `ROW` | not supported |

A `NaN` or infinite `FLOAT` or `DOUBLE` is written as `null`. A row that the mapping cannot convert, such as a date outside the supported range, is skipped and logged at error level with its bucket and offset.

## Limitations

- Only log tables are read. A primary-key table or a partitioned table is rejected at startup.
- Only JSON payloads are produced.
- A column of type `ARRAY`, `MAP` or `ROW` that `columns` selects is rejected at startup.
- A column added after startup stays out of the output until the connector restarts.
- An offset outside the range that a bucket still holds is not reset. A poll fails on the bucket and names it. The source then stops fetching it, reads the other buckets on and logs an error for it once per `request_timeout`. No setting changes a saved offset: remove the saved state and start again from a `starting_offset` that the table holds, which restarts every bucket.
- A client replaced after a server went silent stays in memory with its connections until the server closes them. `fluss-rs` 1.0 does not cancel its pending requests. While three of them are left, the source does not connect again and checks the client it has instead. Each such check holds every bucket for up to `request_timeout`, or three times that while buckets are set aside, and leaves one or two small requests waiting on each server that does not answer. A check that gets only errors back holds them for up to half of `request_timeout` more. The buckets of a server that stays silent are not read until one of the replaced clients lets go.
- A cluster outage does not show in the connector status. While the servers refuse connections, the client retries inside each poll and returns no rows.
