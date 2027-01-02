# SQLite Sink

> Store Iggy messages in a local SQLite database.

Rendered page: https://iggy.apache.org/docs/connectors/sinks/sqlite/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sinks/sqlite.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The SQLite sink inserts Iggy messages into a local database file. Use it for local analytics, debugging, or a queryable copy of messages on an edge host. A sink instance writes all of its configured subscriptions to one target table. Keep the stream, topic, partition, and offset columns enabled when you need to distinguish where rows came from.

On the first run, the sink can create its table in a new or existing database. On later runs, it reopens the table and continues inserting rows. Keep the database on persistent storage. In WAL mode, persist the directory containing the database and its `-wal` file. Committed changes can still be in the WAL when a container is replaced. Separate connector hosts using their own local files produce separate archives.

On Unix, sink instances that share a database within one process must use the same loaded plugin binary. Separate copies of bundled SQLite track file locks independently and can corrupt the shared database.

This sink stores message payloads and selected Iggy metadata. Use SQL views for derived columns and a separate ingestion or migration workflow for application tables. At-most-once delivery makes this sink unsuitable as the sole copy of a stream or for workloads that require lossless delivery or replay deduplication.

## Configuration

Follow the [sink configuration guide](https://iggy.apache.org/docs/connectors/sinks/sink/#configuration) to set up the runtime and connect it to Iggy. Run the build from the root of an `apache/iggy-connectors` checkout that includes the SQLite sink.

```bash
cargo build --release -p iggy-connectors -p iggy_connector_sqlite_sink
```

Save the example below in the runtime's connector configuration directory. The repository copy is at `runtime/example_config/connectors/sqlite_sink.toml`. Adjust the stream and topic to match your Iggy instance.

```toml
type = "sink"
key = "sqlite"
enabled = true
version = 0
name = "SQLite sink"
path = "target/release/libiggy_connector_sqlite_sink"

[[streams]]
stream = "user_events"
topics = ["events"]
schema = "json"
consumer_group = "sqlite_sink"

[plugin_config]
database_path = "events.db"
target_table = "iggy_messages"
auto_create_db = true
auto_create_table = true
payload_format = "json"
journal_mode = "wal"
```

The example assumes you start the runtime from the repository root. Relative database paths resolve from the runtime's working directory. Give the runtime write access to the database and the directory that holds it.

Before polling Iggy, the sink commits a write of the existing SQLite `user_version` to verify that the journal and commit work. This preserves the version, schema, and rows. If the startup write fails, for example because the database is locked past `busy_timeout`, the sink fails to open.

### Plugin options

| Option | Type | Default | Description |
| ------ | ---- | ------- | ----------- |
| `database_path` | string | required | Path to a persistent SQLite file. Empty paths, `:memory:`, and `file:` URIs are rejected. |
| `target_table` | string | required | One nonempty table identifier in the main database. Dots, quotes, and spaces are part of the name. NUL characters are rejected. |
| `auto_create_db` | bool | `false` | Create the database file if it is missing. Requires `auto_create_table = true`. |
| `auto_create_table` | bool | `false` | Create the table if it is missing. |
| `journal_mode` | string | current database mode | Set `delete` or `wal`. A new database starts in `delete` mode. See [Journal mode, durability, and throughput](https://iggy.apache.org/docs/connectors/sinks/sqlite/#journal-mode-durability-and-throughput). |
| `synchronous` | string | `full`, SQLite's default | Set `normal`, `full`, or `extra`. See [Journal mode, durability, and throughput](https://iggy.apache.org/docs/connectors/sinks/sqlite/#journal-mode-durability-and-throughput). |
| `busy_timeout` | duration string | `"5s"` | SQLite wait per locking event. SQLite counts it in whole milliseconds, so the sink rounds smaller units down. The maximum is 2,147,483,647 milliseconds. `"0ms"` disables waiting. |
| `include_metadata` | bool | `true` | Write the message offset, timestamp, stream, topic, and partition. |
| `include_checksum` | bool | `true` | Write the checksum as a signed 64-bit integer with the same bits as the original checksum. |
| `include_origin_timestamp` | bool | `true` | Write the original message timestamp. |
| `payload_format` | string | `"blob"` | Store bytes as `blob`, validated UTF-8 as `text`, or validated JSON as `json`. |
| `batch_size` | positive integer | `100` | Maximum messages per SQLite transaction. See [Journal mode, durability, and throughput](https://iggy.apache.org/docs/connectors/sinks/sqlite/#journal-mode-durability-and-throughput). |
| `verbose_logging` | bool | `false` | Log the per-call write count at info level instead of debug. |
| `sql_logging` | bool | `false` | Log SQL at info level. A successful chunk logs `BEGIN`, the schema version check, one `INSERT` per row sent to SQLite, and `COMMIT`. INSERT traces show placeholders for bound values. Enable this only while debugging. |

The example enables file and table creation, selects JSON output, and uses WAL mode. With both creation flags omitted, the database and table must already exist. With only `auto_create_table = true`, the database file must exist and the sink can create the table within it.

Unknown plugin options fail configuration parsing. Use the lowercase values shown in the table.

### Journal mode, durability, and throughput

Set `journal_mode = "wal"` when other processes read the database while the sink writes. In a rollback-journal mode such as `delete`, `COMMIT` waits until no other connection is reading. A reader that stays open longer than `busy_timeout` makes the sink roll back the chunk, and its messages are lost.
In WAL mode, readers and the sink's writes don't block each other. WAL requires every process that opens the database to run on the same host, so it does not work on a network filesystem. SQLite keeps `-wal` and `-shm` files next to the database, and the database stays in WAL mode until its journal mode is changed.

`synchronous` decides what a power loss or an operating system crash can undo. A crash of the runtime alone never loses a committed chunk.

| `synchronous` | `journal_mode = "wal"` | `journal_mode = "delete"` |
| ------------- | ---------------------- | ------------------------- |
| `normal` | The last committed chunks can roll back. | A chunk committed just before the power loss can roll back, and on older filesystems the database has a small chance of corruption. |
| `full` | Committed chunks persist. | A chunk committed just before the power loss can roll back. |
| `extra` | Same as `full`. | Committed chunks persist. |

On macOS, the sink leaves `fullfsync` disabled. An ordinary `fsync` can leave writes in the drive cache, so power loss can discard recently committed chunks even with `synchronous = "full"` or `"extra"`.

Each chunk is one transaction, and with `full`, each commit waits for the disk. For higher throughput, raise `batch_size` so that each commit carries more messages, or use `wal` with `synchronous = "normal"` and accept the loss shown above. A larger chunk also loses more messages when its transaction rolls back.

## Stored rows

With every metadata flag enabled and `payload_format = "json"`, the sink creates this table:

```sql
CREATE TABLE iggy_messages (
    id TEXT NOT NULL,
    iggy_offset INTEGER,
    iggy_timestamp INTEGER,
    iggy_stream TEXT,
    iggy_topic TEXT,
    iggy_partition_id INTEGER,
    iggy_checksum INTEGER,
    iggy_origin_timestamp INTEGER,
    payload TEXT NOT NULL
);
```

The `id` column stores the full 128-bit message ID as decimal `TEXT`. The `payload` column is `BLOB` with `payload_format = "blob"` and `TEXT` with `text` or `json`.

Message headers are not stored.

The stream's `schema` controls how the runtime decodes messages. The plugin's `payload_format` controls how SQLite stores the decoded payload. Set `schema = "raw"` and `payload_format = "blob"` to preserve the original bytes when no transform changes them. With `schema = "json"`, the runtime decodes the document and the sink serializes it again, so formatting such as whitespace can change.

With `schema = "raw"` and `payload_format = "json"`, the sink can store valid JSON nested more than 1,000 levels deep. SQLite JSON functions such as `json_extract()` reject input above that limit.

Each metadata flag controls these nullable columns. A disabled flag leaves its columns out of a table that the sink creates.

| Columns | SQLite type | Controlled by |
| ------- | ----------- | ------------- |
| `iggy_offset`, `iggy_timestamp`, `iggy_partition_id` | `INTEGER` | `include_metadata` |
| `iggy_stream`, `iggy_topic` | `TEXT` | `include_metadata` |
| `iggy_checksum` | `INTEGER` | `include_checksum` |
| `iggy_origin_timestamp` | `INTEGER` | `include_origin_timestamp` |

Both timestamp columns store microseconds since the Unix epoch. The sink uses each message's offset and rejects offsets or timestamps outside SQLite's signed integer range.

### Reopening or provisioning a table

You can let the sink create the target or provision an ordinary table with the same columns yourself. The sink checks the names, declared types, and writability of the columns it writes at startup and after a schema change. Names are case-insensitive. Declared types must be exactly `INTEGER`, `TEXT`, or `BLOB`, in any letter case. SQLite accepts synonyms such as `BIGINT` or `VARCHAR`, but the sink rejects them.

You can add indexes and your own columns, for example `imported_at TEXT DEFAULT CURRENT_TIMESTAMP` or a generated column. A custom column declared `NOT NULL` must have a default other than literal `NULL` unless it is a generated column. SQLite evaluates defaults, constraints, and generated expressions when it writes each row.

The sink appends rows to the generated table. In a custom table, `UNIQUE ON CONFLICT REPLACE` can delete an existing row when an insert conflicts with its unique key.

If you disable metadata after creating the table, earlier rows keep their values and new rows get `NULL` in those columns. To allow omission, the metadata columns must have the types listed above, be writable and nullable, and have no explicit default or primary key. If you enable metadata for which the table has no columns, startup fails. Choose a new target table or migrate the existing table before restarting. The same applies when switching between `BLOB` and `TEXT` payload storage.

## Batches and delivery

The stream's `batch_length` limits an Iggy poll. The plugin's `batch_size` limits the number of messages in one SQLite transaction.

The sink logs message-level failures with their stream, topic, partition, and offset. Messages that fail payload or metadata validation are skipped before SQLite sees them. If an `INSERT` reports a constraint violation or an oversized value and the transaction remains open, the sink continues with the next row. A custom trigger that raises `FAIL` can leave changes from the failed statement in the transaction.
If a conflict clause or trigger rolls back the transaction, the whole chunk fails. A deferred foreign key violation can cause `COMMIT` to fail. The sink rolls back the entire chunk in that case.

Other write errors fail the current chunk. This covers a locked, full, read-only or failing database, and a table whose schema no longer matches. The sink attempts later chunks and rolls back any leftover transaction before starting a new one. If that rollback fails, the next chunk fails too.
The sink logs each failed chunk with its stream, topic, partition, and first and last offset. It reports the last error after processing the call. Successful chunks stay committed. The runtime's processed-message counter excludes all rows from a call that reports an error, including rows from chunks that committed.

SQLite applies `busy_timeout` to each lock it waits for, including at startup. In a rollback-journal mode, a chunk can wait at `BEGIN` and again at `COMMIT`. All topics and partitions of a sink share one connection, so a chunk can also wait for the chunks of other topics. When a wait runs out, the chunk fails. The sink adds no retry of its own. A later chunk or call can write once the lock is released.

The sink uses Iggy's at-most-once delivery mode and does not support at-least-once delivery. A connector configuration with `guarantee = "at_least_once"` in its `[delivery]` table fails at startup. The runtime stores the consumer offset when it reads the messages. Failed writes are not retried and can leave gaps in the table's `iggy_offset` values. The generated table allows repeated IDs, so replaying messages can insert duplicate rows.
