# Apache Fluss

> Read Apache Fluss tables and publish each row, or each change of a primary-key table, to an Iggy topic as a JSON message, with offsets tracked per bucket.

Rendered page: https://iggy.apache.org/docs/connectors/sources/fluss/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sources/fluss.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The Apache Fluss source reads a table and sends each row of a log table, or each change of a [primary-key table](https://iggy.apache.org/docs/connectors/sources/fluss/#primary-key-tables), to one Iggy stream and topic as a JSON message. It is built on the `fluss-rs` 1.0 client. It tracks one offset per bucket and saves them through the runtime [state storage](https://iggy.apache.org/docs/connectors/runtime/#state-storage), so a restart resumes where the previous run stopped.

This page is a curated subset of the documentation. The canonical reference, with every setting, the full type mapping and all limits, is `sources/fluss_source/README.md` in apache/iggy-connectors.

## Configuration

Build `iggy_connector_fluss_source` from the same release source as the runtime. Add this file to the [local provider](https://iggy.apache.org/docs/connectors/runtime/#local-file-provider):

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
table_type = "log"
starting_offset = "earliest"
poll_interval = "1s"
poll_timeout = "5s"
request_timeout = "30s"
batch_size = 500
include_metadata = false
```

`bootstrap_servers`, `database` and `table` are required. `bootstrap_servers` takes one coordinator address or several separated by commas. The source resolves the names itself each time it connects, each within half of `request_timeout`. The connector produces JSON, so give the `[[streams]]` entry `schema = "json"`. With `raw` the runtime rejects every batch, and the source stops after five of them. The runtime creates a missing stream and topic itself.

`starting_offset` is `earliest`, `latest` or an explicit offset from `0` through `9223372036854775807`, such as `128`. It applies to the first start only, while no offsets are saved. The source does not start with any other value, and only the runtime log gives the reason. `columns` selects the columns written to each message. Without it the source writes every column. For a primary-key table it must name every column of the key. The order of the fields is not kept, since the runtime encodes each JSON object again.

Set `sasl_username` and `sasl_password` together to use SASL/PLAIN. Set a password that looks like a number, a boolean or a bracketed list in the configuration file, since an environment variable turns it into another type, which the source rejects. `fluss-rs` 1.0 has no TLS setting, so both cross the network in clear text. The runtime configuration API returns the plugin configuration with the password in it, so keep that API on a network you trust.

## Primary-key tables

Set `table_type = "primary_key"` to read the changelog of a primary-key table. The source does not start when `table_type` does not match the table. Each change becomes one message, with the same `source`, `op`, `before` and `after` fields as in the [SQL Server source](https://iggy.apache.org/docs/connectors/sources/mssql.md), except that `source` has no `schema`:

```json
{
  "source": { "database": "shop", "table": "orders" },
  "op": "update",
  "before": { "id": 1, "amount": "100.00" },
  "after": { "id": 1, "amount": "150.00" }
}
```

`op` is `insert`, `update` or `delete`. An insert has `before = null` and a delete has `after = null`. Apply both an `insert` and an `update` as an upsert. An `insert` can arrive for a key that the consumer still has, after a redelivery, after Fluss expired the row, or after the source dropped a `delete` that it could not convert. An `update` can arrive for a key that the consumer does not have yet. It has `before = null` when the previous row is not known, which happens in three cases:

- The table has `table.changelog.image = WAL`. Fluss then sends no previous row for any update, and the first write of a key can arrive as an `update` too.
- Reading starts between the two records of an update, for example from such a `starting_offset`.
- The previous row holds a value that cannot be converted.

`delete_fields` and `filter_fields` do not reach the columns inside `before` and `after`, so use `columns` to leave a column out.

Changes of one key are in order only within one partition. Set `partition_id = 0` on the stream, or use a topic with one partition.

The source sends no snapshot of the table. `earliest` is the oldest change that Fluss still holds. Fluss deletes changes after `table.log.ttl`, 7 days by default, so a row that was written before that and did not change since can be missing. Fluss sends no `delete` for a row that it removes after `table.kv.ttl`, which is off by default, so the consumer has to expire such rows itself.

## Polling

`poll_interval` is the delay before each poll, and `poll_timeout` is how long one poll waits on the server for rows. They cannot both be zero. While rows are known to be waiting the next poll starts at once, so a backlog is read without the delay. That is the case after a full `batch_size` read, and after a read that left one of its buckets short of the end offset the cluster reported. The source learns the end offsets once per `request_timeout`, so rows written after that count from the next time on. The delay also never runs past a planned reconnect.

`request_timeout` limits how long the cluster may take to answer. Opening fails after that long without an answer. A poll for rows may take up to `poll_timeout + request_timeout`, since a table without new rows answers only after `poll_timeout`. The timeout error names the settings behind the limit, for example `within 35s (poll_timeout + request_timeout)`. While it reads, the source asks each bucket leader for its end offset, and the coordinator for the table id, once per `request_timeout`. When no answer comes in time, the source reports an error and connects again from the last acknowledged offsets. It also connects again when the check gets only errors back and the address a bootstrap name would get now, its first IPv4 address or else its first IPv6 one, is not the one the client has, as when the coordinator came back elsewhere. The wait before each attempt doubles while the attempts fail, up to `5m`, or `poll_interval` if that is longer. Meanwhile the source keeps reading the buckets that answer, and after an attempt or a check that fails it reads once before it tries again. An attempt itself can hold every bucket for up to twice `request_timeout`. `poll_timeout` and `request_timeout` must not exceed `1day`.

## Delivery behavior

A poll stages the new offsets with its batch. The runtime sends the batch to Iggy and saves the state, and only then the offsets move. When Iggy rejects a batch, the source sends the same rows again. Delivery is at least once: a crash after Iggy accepts a batch and before the state is saved produces the batch again.

Every message carries an `id` built from its bucket and offset, so a consumer can spot a row that arrives twice. The id is unique within one table only, so deduplicate on it only in a topic that one table feeds. Another table, or the same table created again, produces the same ids. Set `include_metadata = true` to add `_fluss_bucket`, `_fluss_offset` and `_fluss_timestamp` to each JSON object. For a primary-key table they go into `source` as `bucket`, `offset` and `timestamp`.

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
| `TIME` | string with up to 3 fractional digits. A column of more than 3 fractional digits that `columns` selects is rejected at startup, also inside an `ARRAY`, `MAP` or `ROW` |
| `BINARY`, `BYTES` | base64 string |
| `ARRAY` | array |
| `MAP` | object with every key as the text of its value, such as `7` or `2024-02-29`, where a repeated key keeps its last value. A column that `columns` selects is rejected at startup when it holds a `MAP` keyed by an `ARRAY`, `MAP` or `ROW`, or by `TIMESTAMP(0)` or `TIMESTAMP_LTZ(0)` |
| `ROW` | object with the field names of the row |

Array elements, map values and row fields follow the same mapping at every depth that `fluss-rs` 1.0 can load. A null `ARRAY`, `MAP` or `ROW` is written as `null`, and an empty array or map as `[]` or `{}`. A `FLOAT` or `DOUBLE` value that is `NaN` or infinite is written as `null`. As a `MAP` key it is written as `NaN`, `Infinity` or `-Infinity`. A row that the mapping cannot convert, such as a date outside the supported range, is skipped and logged at error level with its bucket and offset. In a primary-key table that drops the whole change, except for an update whose previous row alone cannot be converted. After a dropped update or delete the consumer still holds the row from before it.

## Limitations

- A partitioned table is rejected at startup.
- A primary-key table with a `FLOAT`, `DOUBLE` or `TIME(4)` to `TIME(9)` column in its key is rejected at startup. Fluss keeps a separate row for each of `NaN`, `Infinity` and `-Infinity`, which JSON numbers cannot hold, and for each of `0.0` and `-0.0`, which most consumers read as equal. `TIME` is read in milliseconds only.
- Fluss can keep a row for each key value that is longer or finer than its column declares, but its changelog cuts such values. It drops the bytes after the first `n` in a `BINARY(n)` key, the digits below a second in a `TIME(0)`, `TIMESTAMP(0)` or `TIMESTAMP_LTZ(0)` key, and the digits below a microsecond in a `TIMESTAMP` or `TIMESTAMP_LTZ` key of precision 4 to 6. Rows whose keys differ only there arrive with one key. Write only values that fit the declared type of the column.
- A table with a `table.log.format` other than `ARROW` fails at startup, since `fluss-rs` 1.0 cannot scan it.
- Only JSON payloads are produced.
- A column added after startup stays out of the output until the connector restarts.
- `fluss-rs` 1.0 loads a column of up to 122 `ARRAY` or `MAP` levels, or 40 `ROW` levels, where one `ROW` level counts as three of the others. With a deeper column the connector fails at startup, even when `columns` leaves that column out. Such a column added after startup makes every reconnect fail, and the check that runs once per `request_timeout` warns that it could not read the table id and the end offsets. Polls can fail as soon as a row is written with the new column in the schema, and every poll fails after a bucket leader moves or a fetch request fails, while the status stays `running`.
- `fluss-rs` 1.0 turns the seconds of a `TIME(0)`, `TIMESTAMP(0)` or `TIMESTAMP_LTZ(0)` value into milliseconds without an overflow check. A value far outside the range of its type then fails its row, or it is written as another time without an error. As a `MAP` key, such a value can read as another key, also one in range, and one entry replaces the other. A column that `columns` selects is rejected at startup when it holds a `MAP` keyed by `TIMESTAMP(0)` or `TIMESTAMP_LTZ(0)`. A `MAP` keyed by `TIME(0)`, the default `TIME`, is read, since a time of day never reaches the overflow.
- A `MAP` with a null key, which the Fluss Java client can write, fails every poll that reaches it, even when `columns` leaves the column out. `fluss-rs` 1.0 cannot decode the batch that holds it. Such a poll can hold back the rows of the other buckets too. The only way past it is to remove the saved state and start again from a `starting_offset` after that batch, which restarts every bucket. From `latest`, every bucket skips the rows it did not read yet. From an offset, every bucket starts at that same offset, so a bucket can skip rows or send them again.
- Rows that Fluss moved to remote storage on S3 may not arrive. `fluss-rs` 1.0 does not send the session token that the cluster hands out, so a store that checks it, such as MinIO, refuses every read. AWS S3 also requires the token. The client also takes the region only from `AWS_REGION` or the AWS configuration of the host. With any remote storage, a download that fails can keep its bucket, and other buckets that need remote rows, from being read until the source restarts, while the status stays `running`.
- An offset outside the range that a bucket still holds is not reset. A poll fails on the bucket and names it. The source then stops fetching it, reads the other buckets on and logs an error for it once per `request_timeout`. No setting changes a saved offset: remove the saved state and start again from a `starting_offset` that the table holds, which restarts every bucket.
- In a primary-key table a write batch that changes nothing, such as a delete of missing keys, still takes one offset, which `fluss-rs` 1.0 does not report. When a bucket gets only such writes until `table.log.ttl` removes the segment of the saved offset, a restart or a failed poll finds that offset out of range, as above. No change is lost by then.
- A client replaced after a server went silent stays in memory with its connections until the server closes them. `fluss-rs` 1.0 does not cancel its pending requests. While three of them are left, the source does not connect again and checks the client it has instead. Each such check holds every bucket for up to `request_timeout`, or three times that while buckets are set aside, and leaves one or two small requests waiting on each server that does not answer. A check that gets only errors back holds them for up to half of `request_timeout` more. The buckets of a server that stays silent are not read until one of the replaced clients lets go.
- When the source fails to open, only the runtime log gives the reason. The runtime reports a generic initialization error in `last_error`.
- A cluster outage does not show in the connector status. While the servers refuse connections, the client retries inside each poll and returns no rows.
