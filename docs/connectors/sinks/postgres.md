# Postgres Sink

> Store messages from Iggy topics in a PostgreSQL table, with optional table creation and configurable payload storage.

Rendered page: https://iggy.apache.org/docs/connectors/sinks/postgres/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sinks/postgres.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The PostgreSQL sink stores Iggy messages in an envelope table or writes JSON fields to typed PostgreSQL columns. It supports upserts and applies changes from a PostgreSQL publication with at-least-once delivery.

This page is a curated subset of the documentation. The connector README includes additional SQL query examples. [PostgreSQL sink README](https://github.com/apache/iggy-connectors/tree/master/sinks/postgres_sink)

## Features

- Insert or upsert typed rows, including pgvector columns.
- Apply ordered pgoutput CDC events and commit their replay checkpoint with the row changes.
- Use at-least-once delivery with ignore, upsert or CDC writes.
- **Automatic Table Creation**: Optionally create the target table on startup
- **Batch Processing**: Insert messages in configurable batches for performance
- **Metadata Storage**: Store Iggy message metadata (offset, timestamp, topic, etc.)
- **Configurable Payload Storage**: Store the payload as raw bytes, native JSONB, or text
- **Automatic Retries**: Transient database errors are retried with a configurable delay
- **Connection Pooling**: Efficient database connection management

## Configuration

Use the broker credentials and runtime setup from the [sink guide](https://iggy.apache.org/docs/connectors/sinks/sink/#configuration). Build the plugin from the connectors repository root.

```bash
cargo build --release -p iggy_connector_postgres_sink
```

For a local PostgreSQL instance matching the example credentials:

```bash
docker run -d --name iggy-postgres -p 127.0.0.1:5432:5432 -e POSTGRES_USER=iggy -e POSTGRES_PASSWORD=iggy -e POSTGRES_DB=iggy postgres:15-alpine
docker exec iggy-postgres pg_isready -U iggy -d iggy
```

Wait for the readiness command to report accepting connections. Save this connector file in the runtime's connector directory. Replace the URI for your deployment. Startup opens the SQLx pool and runs `SELECT 1`. It creates the table only when requested.

```toml
type = "sink"
key = "postgres"
enabled = true
version = 1
name = "Postgres Sink"
path = "target/release/libiggy_connector_postgres_sink"

[[streams]]
stream = "user_events"
topics = ["events"]
schema = "json"
batch_length = 100
max_wait = "1s"
min_count = 1
consumer_group = "postgres-sink"

[plugin_config]
connection_string = "postgresql://iggy:iggy@localhost:5432/iggy"
target_table = "iggy_messages"
auto_create_table = true
batch_size = 100
payload_format = "bytea"
```

Create the Iggy resources and send a message:

```bash
./target/release/iggy --username iggy --password iggy stream create user_events
./target/release/iggy --username iggy --password iggy topic create user_events events 1 none 1d
./target/release/iggy --username iggy --password iggy message send --partition-id 0 user_events events '{"user_id":"42","status":"active"}'
```

### Plugin config options

| Option | Type | Default | Description |
| ------ | ---- | ------- | ----------- |
| `connection_string` | string | required | PostgreSQL connection string |
| `target_table` | string | required | One table identifier, quoted as a whole. `schema.table` names a literal table containing a dot |
| `target_schema` | string | search path | Destination schema. Set this separately from the table name |
| `write_mode` | string | `insert` | `insert`, `ignore`, `upsert`, or `cdc` |
| `columns` | string array | `[]` | Destination columns to populate from JSON. An empty list selects the Iggy message table. A nonempty list disables payload_format and the include_* options |
| `key_columns` | string array | `[]` | Conflict or CDC identity columns for an application table |
| `source_table` | string | `target_table` | Expected bare table name in a CDC envelope |
| `source_schema` | string | unset | Require this `schema_name` in CDC envelopes |
| `checkpoint_table` | string | unset | Required CDC checkpoint table in `target_schema` |
| `batch_size` | u32 | `100` | Maximum messages per insert statement. `0` behaves as `1` |
| `max_connections` | u32 | `10` | Max database connections |
| `auto_create_table` | bool | `false` | Run `CREATE TABLE IF NOT EXISTS`. Existing tables are not migrated |
| `include_metadata` | bool | `true` | Envelope table only. Include offset, timestamp, stream, topic and partition columns |
| `include_checksum` | bool | `true` | Envelope table only. Include message checksum |
| `include_origin_timestamp` | bool | `true` | Envelope table only. Include original message timestamp |
| `payload_format` | string | `"bytea"` | Envelope table only. Payload column type: `bytea`, `json` (alias `jsonb`), or `text` |
| `verbose_logging` | bool | `false` | Log at info level instead of debug |
| `max_retries` | u32 | `3` | Total attempts per transiently failing insert, including the first. `0` and `1` both allow one attempt |
| `retry_delay` | string | `"1s"` | Base for linear retry delays. Invalid values silently fall back to `1s` |

## Application tables and CDC

Set `columns` to select typed destination fields. The sink validates the destination columns and unique key at startup. CDC also requires a checkpoint table and at-least-once delivery. See the [SQL definitions and connector examples](https://github.com/apache/iggy-connectors/tree/master/sinks/postgres_sink#write-to-an-application-table).

## Payload Format

The `payload_format` option determines the type of the `payload` column and how the message payload is stored:

| Format | Column Type | Description |
| ------ | ----------- | ----------- |
| `bytea` | `BYTEA` | Bytes after stream decoding and transforms (default). Use `schema = "raw"` and no payload-changing transform to preserve original bytes. |
| `json` / `jsonb` | `JSONB` | Native JSON. Enables JSON operators and GIN indexing. Payload must be valid JSON accepted by PostgreSQL JSONB. |
| `text` | `TEXT` | UTF-8 text. Payload must be valid UTF-8 accepted by PostgreSQL TEXT. |

Format names are case-insensitive. Unrecognized names silently use `bytea`. JSONB accepts objects, arrays and scalars, but PostgreSQL rejects `\u0000` in JSONB and zero bytes in TEXT. JSON decoding and JSONB storage can change the original representation. Message headers are not stored. See [PostgreSQL JSON types](https://www.postgresql.org/docs/15/datatype-json.html) for JSONB restrictions.

With the default `bytea` format, valid UTF-8 JSON payloads can still be queried by converting the bytes: `convert_from(payload, 'UTF8')::jsonb->>'user_id'`. With `json`, the native operators apply directly: `payload->>'user_id'`.

## Table Schema

With `auto_create_table = true` and all three metadata flags enabled, the connector creates the following structure if the table is absent. The `payload` column type follows `payload_format`:

```sql
CREATE TABLE iggy_messages (
    id DECIMAL(39, 0) PRIMARY KEY,
    iggy_offset BIGINT,
    iggy_timestamp TIMESTAMP WITH TIME ZONE,
    iggy_stream TEXT,
    iggy_topic TEXT,
    iggy_partition_id INTEGER,
    iggy_checksum BIGINT,
    iggy_origin_timestamp TIMESTAMP WITH TIME ZONE,
    payload BYTEA,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

Disabling `include_metadata` omits the five offset/timestamp/stream/topic/partition columns. Checksum and origin timestamp flags work independently. `id`, `payload` and `created_at` are always created. With `auto_create_table = false`, provision a compatible table yourself. The envelope writer first checks that schema when it writes a chunk.

`id` stores the full unsigned 128-bit message ID as a decimal, without stream, topic, partition or offset in the key. Offset and checksum values are cast to signed 64-bit integers, and partition IDs to signed 32-bit integers. Values above those signed ranges appear negative.

Message and origin timestamps are interpreted as Unix microseconds. Zero becomes the Unix epoch. A timestamp outside the date library's range falls back to the current time. `created_at` is generated by PostgreSQL when inserting.

## Querying the Data

Run these queries with `docker exec -it iggy-postgres psql -U iggy -d iggy`, or your PostgreSQL client:

```sql
-- Get all messages from a specific stream
SELECT * FROM iggy_messages WHERE iggy_stream = 'user_events';

-- Read a bytea payload as text (for text/JSON payloads)
SELECT id, iggy_offset, convert_from(payload, 'UTF8') as payload_text
FROM iggy_messages
WHERE iggy_stream = 'user_events';
```

The README includes example JSONB queries, text searches and indexes. [PostgreSQL sink README](https://github.com/apache/iggy-connectors/tree/master/sinks/postgres_sink)

## Delivery Semantics

The default Iggy message table uses strict inserts. A duplicate message ID rejects the entire chunk. To keep the existing row on redelivery, set `write_mode = "ignore"`. Use stable, unique message IDs across every stream that writes to this table.

The runtime defaults to at-most-once delivery. To store Iggy offsets after PostgreSQL acknowledges the writes, set `[delivery].guarantee = "at_least_once"` and select `ignore`, `upsert`, or `cdc`. CDC requires at-least-once delivery. Keep PostgreSQL durability enabled for the destination and checkpoint. A permanent payload or schema error stops at-least-once delivery.

With at-least-once delivery, the sink stops at the first failed chunk so a later write cannot overtake it. With at-most-once delivery, the sink attempts the remaining chunks and reports any failure. Earlier successful chunks stay committed.

The sink retries network failures, connection pool timeouts, deadlocks, serialization conflicts, lock timeouts, connection limits and server restarts. A read-only session can occur during writer failover. The sink discards that connection and reconnects through the configured endpoint. The destination must be writable.

The default `max_retries = 3` includes the first attempt. Zero permits one attempt. Waits grow linearly from `retry_delay`, which defaults to one second. A permanent payload or schema error fails the chunk immediately.

## Performance Considerations

- Use an appropriate `batch_size` for your workload (larger batches give better throughput)
- Create indexes on frequently queried columns (`iggy_stream`, `iggy_topic`, `created_at`)
- Set the pool limit with `max_connections`. It does not report pool usage
- The envelope writer binds one array per variable column. The chunk boundary stays at 7,281 rows with all metadata enabled. The runtime's `batch_length` also limits callback size.
