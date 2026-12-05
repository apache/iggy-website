# Postgres Source

> Stream rows from PostgreSQL into Iggy topics by incremental table polling or change data capture over logical replication.

Rendered page: https://iggy.apache.org/docs/connectors/sources/postgres/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sources/postgres.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The PostgreSQL source connector fetches data from PostgreSQL databases and streams it to Iggy topics. It supports incremental table polling and Change Data Capture (CDC) via logical replication.

The source README includes custom queries, payload extraction and a procedure for seeding a PostgreSQL destination from the same snapshot used to create its CDC slot. [PostgreSQL source README](https://github.com/apache/iggy-connectors/tree/master/sources/postgres_source#seed-a-postgresql-destination-before-starting-pgoutput).

## Features

- **Table Polling**: Incrementally fetch rows using a tracking column
- **Change Data Capture**: Monitor committed changes using PostgreSQL logical replication with `pgoutput` or `test_decoding`
- **Payload Column Extraction**: Emit a single column directly as the message payload (raw bytes, text, or JSONB)
- **Custom Queries**: Use custom SQL with parameter substitution instead of simple table polling
- **Delete / Mark Processed**: Optionally delete rows or flag them in a boolean column after acknowledgement
- **Offset Tracking**: Per-table tracking offsets are persisted as connector state and survive restarts
- **Automatic Retries**: Transient polling-query errors are retried with a configurable delay

## Configuration

Use the broker credentials and main runtime configuration from the [source guide](https://iggy.apache.org/docs/connectors/sources/source#configuration). Build the plugin from the root of the connectors repository.

```bash
cargo build --release -p iggy_connector_postgres_source
```

The example uses an existing PostgreSQL database named `iggy`, with an `iggy` user and password. Run this SQL in that database:

```sql
CREATE TABLE users (
    id BIGINT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE orders (
    id BIGINT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    description TEXT NOT NULL
);
INSERT INTO users VALUES
    (123, 'John Doe', 'john@example.com', '2024-01-15T10:29:50Z');
INSERT INTO orders VALUES (1, 123, 'Example order');
```

Save this entry in the runtime's connector directory and start the runtime from the checkout root:

```toml
type = "source"
key = "postgres"
enabled = true
version = 1
name = "Postgres Source"
path = "target/release/libiggy_connector_postgres_source"
plugin_config_format = "toml"

[[streams]]
stream = "database_changes"
topic = "table_events"
schema = "json"
batch_length = 100
linger_time = "5ms"

[plugin_config]
connection_string = "postgresql://iggy:iggy@localhost:5432/iggy"
mode = "polling"
tables = ["users", "orders"]
poll_interval = "30s"
backlog_poll_interval = "0s"
batch_size = 1000
tracking_column = "id"
```

Create the destination before starting the runtime:

```bash
./target/release/iggy --username iggy --password iggy stream create database_changes
./target/release/iggy --username iggy --password iggy topic create database_changes table_events 1 none 1d --durability persisted
```

After a polling cycle, read the produced records:

```bash
./target/release/iggy --username iggy --password iggy message poll --offset 0 database_changes table_events 0
```

### Plugin config options

| Option | Type | Default | Description |
| ------ | ---- | ------- | ----------- |
| `connection_string` | string | required | PostgreSQL connection string |
| `mode` | string | required | `polling` or `cdc` |
| `tables` | array | required | Polling tables. An empty list polls none. In CDC, an empty list captures all tables |
| `poll_interval` | string | `10s` | Delay before the first poll, after partial batches, and after delivery errors. Invalid values use the default. |
| `backlog_poll_interval` | string | `poll_interval` | Delay after a full acknowledged batch when the source can advance. Set to `0s` to drain a backlog at database and broker speed. |
| `batch_size` | u32 | `1000` | Polling: limit per table, with `0` returning no rows. CDC requires at least 1 and checks the limit at transaction boundaries |
| `tracking_column` | string | `"id"` | Column used by the strict `>` polling watermark |
| `initial_offset` | string | none | Exclusive starting value when a table has no saved offset |
| `max_connections` | u32 | `10` | Max database connections |
| `snake_case_columns` | bool | `false` | Polling only. CDC preserves published column names |
| `include_metadata` | bool | `true` | Polling envelope layout. `false` currently nests the row under `data.data` and retains metadata |
| `payload_column` | string | none | Column to extract directly as the message payload |
| `payload_format` | string | none | Use `row` for a whole polling row. The default `json` emits an envelope or reads a selected JSON payload |
| `delete_after_read` | bool | `false` | Delete selected rows after Ack. Takes precedence over marking |
| `processed_column` | string | none | Adds a `FALSE` filter to the default query and marks selected rows after Ack |
| `primary_key_column` | string | `tracking_column` | Primary key used for delete/mark operations |
| `custom_query` | string | none | Custom SQL with parameter substitution |
| `replication_slot` | string | `"iggy_slot"` | Replication slot name (CDC mode only) |
| `capture_operations` | array | `["INSERT","UPDATE","DELETE"]` | CDC operations to capture |
| `cdc_backend` | string | `builtin` | Output plugin, either `builtin` for test_decoding or `pgoutput` for a native publication |
| `publication` | string | none | Existing PostgreSQL publication name, required with pgoutput |
| `json_as_raw` | bool | `false` | Pass encoded JSON bytes through raw streams. Polling requires a selected JSON payload column |
| `create_replication_slot` | bool | `true` | Create the logical slot if missing. Set to false for an operator-managed slot |
| `verbose_logging` | bool | `false` | Log at info level instead of debug |
| `max_retries` | u32 | `3` | Total polling-query attempts, including the first. `0` still makes one attempt |
| `retry_delay` | string | `"1s"` | Linear delay: this duration times the failed attempt number. Invalid values fall back to `1s` |

## Polling and Delivery

The default query selects rows with `tracking_column > last_offset`, orders that column ascending, and applies `batch_size` separately to each table. Use a non-null, unique tracking value that increases in the database's sort order. A timestamp with ties can skip rows at a batch boundary, and inserts or updates at or below the watermark are not revisited. Polling does not capture deletions.

Generated queries escape the saved watermark as a SQL literal. PostgreSQL reads it using the current tracking column type, and can use the tracking index for the range scan.

A `custom_query` supplies its own ordering, limit and processed-row filter. Its placeholders are `$table`, `$offset`, `$limit`, `$now` (RFC3339 UTC) and `$now_unix` (integer seconds). The connector quotes and escapes `$offset` as a SQL literal. A query using this placeholder must return a scalar tracking value for every row in ascending order. Configure an `initial_offset` suitable for the column type. Keep templates and other substitutions trusted.

Polling stages its cursor and processed-row count until the runtime forwards the batch, saves its checkpoint and sends `Ack`. `Nack` discards that candidate so the next poll can read the rows again. A failure after forwarding can therefore duplicate messages. IDs are random UUIDs for each poll, so replayed rows do not retain a stable message ID.

`delete_after_read` and `processed_column` checkpoint cleanup keys and row versions before changing the database. Nack leaves rows available for replay. On Ack, the source sends paired arrays of keys and row versions to PostgreSQL. Concurrently modified rows survive cleanup. A restart retries outstanding work and retires it before selecting more rows. Three consecutive cleanup failures stop the source.

The file state backend stores `source_postgres.state` under the runtime's state path (default `local_state`). Its MessagePack state contains per-table offsets, a last-poll time and a processed-row count. The HTTP state backend is also available. Polling starts fresh with missing or unreadable state. CDC refuses unreadable checkpoints. File access errors prevent startup. Stop the runtime before resetting its checkpoint. `initial_offset` is used only where saved offsets are absent.

The plugin's retries cover transient polling `SELECT` failures, including connection I/O, pool timeouts, serialization failures and deadlocks. Transient CDC fetch failures also use this retry schedule. A poll error is logged and polling continues without incrementing the runtime's forwarding-error counter. Repeated delivery or checkpoint failures instead receive `Nack`. The SDK stops after five consecutive Nacks.

Use a separate connector key and checkpoint when switching a polling source to a different database or replacing a table. Polling checkpoints identify their tables by configured name, and pending cleanup contains database-local row versions. Finish pending cleanup against the original database before retiring its checkpoint.

## Output Format

By default (no `payload_column`), each row is wrapped in a JSON envelope:

```json
{
  "table_name": "users",
  "operation_type": "SELECT",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com",
    "updated_at": "2024-01-15T10:29:50Z"
  },
  "old_data": null
}
```

The stream config should use `schema = "json"`. Flat-schema sinks such as Iceberg need the `unwrap_envelope` transform to extract the `data` field. See the [transforms documentation](https://iggy.apache.org/docs/connectors/transforms).

### Whole-row JSON and pgvector

Use `payload_format = "row"` and `schema = "json"` to send a JSON object with the table's column names at the top level. Omit `payload_column` in this mode. This shape can feed a PostgreSQL sink that maps message fields to destination columns.

Whole-row polling encodes pgvector `vector` and `halfvec` values as JSON arrays of coordinates. A `sparsevec` becomes a PostgreSQL input string such as `{2:4,8:-1}/8`, with one-based indices and the dimension after the slash. The PostgreSQL sink can insert this value into a sparse vector column. SQL NULL becomes JSON null. Install pgvector in the database that owns the vector columns.

### Payload Column Extraction

In polling mode, an existing `payload_column` bypasses the envelope. Use `bytea` or `raw` for a BYTEA column with `schema = "raw"`, `text` for a text column with `schema = "text"`, and `json_direct`, `jsonb` or `jsonb_direct` for JSON/JSONB with `schema = "json"`. A null BYTEA/text payload becomes empty bytes, which the Iggy message builder rejects. The entire batch is Nacked. Use non-null, non-empty BYTEA/text payloads. A null JSON/JSONB payload becomes JSON `null` and can be delivered.

With a selected column, the default `payload_format = "json"` reads BYTEA containing a JSON document. `json_direct` reads JSON or JSONB with the precision PostgreSQL returns. Generated queries read only the payload, tracking value and any cleanup key or version, and validate the selected column and type on startup. The source prepares the custom query and checks its payload column at startup.

With no selected column, `include_metadata = false` currently retains the envelope and adds an extra `data` level. BYTEA uses PostgreSQL hex in `row` format and base64 in the polling envelope. Keep database timestamps in the payload when needed. The runtime does not copy the plugin's timestamp fields into broker message metadata.

## CDC Mode

Use PostgreSQL 11 or later. Set `wal_level = logical` and restart PostgreSQL before creating the logical replication slot. Give each source a dedicated logical slot in its database.

The source peeks at WAL over SQL, emits committed changes in commit order, and advances the slot after the runtime acknowledges the batch. A NACK leaves the changes available for replay. A transaction can exceed `batch_size` because PostgreSQL checks the limit at commit boundaries. Size the runtime and broker for the largest transaction the publication can emit.

For ordered CDC delivery, set `partition_id = 0` on the source stream. The source README covers publication setup, operation filters, raw JSON transport and checkpoint recovery. [PostgreSQL CDC reference](https://github.com/apache/iggy-connectors/tree/master/sources/postgres_source#cdc-mode).

### Connecting to Aurora PostgreSQL

Use the cluster writer endpoint and configure the connector URL with `sslmode=verify-full` and `sslrootcert` pointing to the RDS CA bundle available to the runtime. [Aurora certificate verification](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraPostgreSQL.Security.html).

In the Aurora cluster parameter group, enable `rds.logical_replication` and apply the change according to the engine version. Check `SHOW wal_level` on the writer and provision a dedicated publication and slot. Set `create_replication_slot = false` to require that slot. Check the slot and retained WAL after failover before resuming consumption. [Aurora logical replication setup](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraPostgreSQL.Replication.Logical.Configure.html).
