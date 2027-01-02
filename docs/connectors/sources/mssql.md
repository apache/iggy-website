# MSSQL Source

> Stream row changes from Microsoft SQL Server into an Iggy stream through change data capture (CDC), in commit order across tables, with at-least-once delivery.

Rendered page: https://iggy.apache.org/docs/connectors/sources/mssql/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sources/mssql.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The MSSQL source connector streams row changes (`INSERT`, `UPDATE`, `DELETE`) from Microsoft SQL Server into an Iggy stream. It reads the change tables that SQL Server change data capture (CDC) fills, merges every configured table into one stream in commit order and emits one JSON event per change. Delivery is at-least-once: the checkpoint moves only after the runtime has acknowledged a batch.

The connector never writes to SQL Server. It does not enable CDC, create capture instances or run cleanup.

This page is a curated subset of the documentation. The canonical reference, including capture instance rotation, availability groups and every failure mode, is the [mssql_source README](https://github.com/apache/iggy-connectors/tree/master/sources/mssql_source) in the `apache/iggy-connectors` repository.

## Requirements

- CDC enabled on the database and on every table in `tables`. The connector checks this at startup and fails with a message that names the problem.
- SQL Server Agent running. Without it the capture job never runs, the change tables stay empty and the connector stays `Running` without changes. In the official container image, set `MSSQL_AGENT_ENABLED=true`.
- A login with the grants below.

Tested on SQL Server 2022.

A DBA enables CDC. `sys.sp_cdc_enable_db` needs `sysadmin`, and `sys.sp_cdc_enable_table` needs `db_owner`:

```sql
USE shop;
EXEC sys.sp_cdc_enable_db;
EXEC sys.sp_cdc_enable_table
    @source_schema = N'dbo',
    @source_name   = N'users',
    @role_name     = NULL;   -- or a gating role
```

The login needs no server-level permission, and none beyond these in the database:

```sql
USE master;
CREATE LOGIN [<user>] WITH PASSWORD = '<password>';

USE [<database>];
CREATE USER [<user>] FOR LOGIN [<user>];
GRANT SELECT ON SCHEMA::cdc TO [<user>];
-- For each source table. SELECT on every captured column also works, computed columns included.
GRANT SELECT ON [<schema>].[<table>] TO [<user>];
-- For each capture instance enabled with @role_name.
ALTER ROLE [<gating_role>] ADD MEMBER [<user>];
```

`VIEW DEFINITION` on a table is not enough. Without `SELECT` on the table or membership in the gating role, startup fails with an error that names the missing access.

## Configuration

Use the broker credentials and main runtime configuration from the [source guide](https://iggy.apache.org/docs/connectors/sources/source/#configuration). Build the plugin from the checkout root:

```bash
cargo build --release -p iggy_connector_mssql_source
```

Save this entry in the runtime's connector directory and fill in the connection string and tables. The runtime requires `persisted` durability on the topic. It creates a missing topic that way, with one partition, and refuses to start with a topic created with another durability.

```toml
type = "source"
key = "mssql"
enabled = true
version = 1
name = "MSSQL source"
path = "target/release/libiggy_connector_mssql_source"
plugin_config_format = "json"

[[streams]]
stream = "cdc"
topic = "mssql"
schema = "json"
partition_id = 0
batch_length = 1000
linger_time = "5ms"

[plugin_config]
connection_string = "Server=tcp:sql.example.com,1433;Database=shop;User Id=iggy_cdc;Password=replace-me;Encrypt=true"
tables = ["dbo.users"]
```

Events are in commit order only within one partition. Set `partition_id = 0` on the stream, or use a topic with one partition. Without either, the runtime spreads messages over the partitions of an existing topic and the commit order is lost.

### Options

| Option | Type | Default | Description |
| ------ | ---- | ------- | ----------- |
| `connection_string` | string | **required** | ADO.NET connection string. It must name the server with `Server=` (or `Data Source=`) and the database with `Database=` (or `Initial Catalog=`). Secret. Not logged, but the runtime's HTTP API returns it in plain text (`GET /sources/{key}/configs/plugin`), so set the runtime's `api_key` |
| `tables` | list | **required** | Unquoted `schema.table` names, for example `["dbo.users", "sales.order items"]`, without brackets. Each table must already be enabled for CDC |
| `poll_interval` | string | `1s` | Delay between polls. Also the reconnect backoff |
| `batch_size` | integer | `1000` | Target change rows per batch. A batch can exceed it to finish its last position, so `batch_size = 1` still reads both rows of an update |
| `max_batch_bytes` | integer | `33554432` (32 MiB) | Target size of one batch, in bytes: the JSON, the `mssql.commit_time` header and Iggy's fixed cost per message. A batch is cut between positions and always holds its first one, so a change above the limit is sent alone |
| `query_timeout` | string | `30s` | Upper bound for connecting and for each query. The connection is dropped when it expires |
| `start_position` | string | `earliest` | Where to start when no checkpoint is saved. `earliest` reads every change that CDC still retains. `latest` skips the changes captured before the first start |
| `verbose_logging` | bool | `false` | Log every batch at `info` instead of `debug` |

The driver reads the server only from `Server` or `Data Source`. If both are set, `Server` is used. It ignores other aliases such as `Address`, and without a server it would connect to `localhost`, so startup rejects a connection string that names no server. Without a port the connection uses 1433. A named instance (`Server=host\instance`) needs its port, as in `Server=tcp:host,port`: a SQL Browser lookup is not supported, so startup rejects a named instance without one.

TLS is set in the connection string. `Encrypt=true` encrypts the connection, and so does a connection string without `Encrypt`. `Encrypt=strict` uses TDS 8.0 strict encryption, and `Encrypt=false` leaves the session unencrypted. The server certificate is verified whatever `Encrypt` is set to, and SQL Server's auto-generated certificate is rejected. `TrustServerCertificate=true` turns off certificate verification, so use it only for local development.

Keep `max_batch_bytes` below the server's `message_bus.max_message_size` (64 MiB by default). That limit applies to one request, and a request carries up to `batch_length` messages of a batch. With `exactly_once = true` a request carries the whole batch, whatever `batch_length` is. The server rejects a larger request on every attempt, so the connector ends a batch before the position whose changes would take it past `max_batch_bytes`. A position is one change, except that changes SQL Server records at one position stay in one batch. The default leaves half of the server's default limit for transforms that make messages larger. A batch the server still rejects is sent again on every attempt, and the failure shows late. The server closes the connection on such a request, and the client first retries, so for a while the connector stays `Running` with no error counted and the runtime log shows only `Failed to send a request` lines. After about one minute, or about two minutes with `exactly_once = true`, the runtime logs `Failed to send <n> messages`, counts one error in `/stats` and sets the connector to `Error`. Each further attempt counts another error. The times are from a test against a server with a 1 MiB limit.

Every option can be set through an environment variable. Use this for the connection string, so the password stays out of configuration files:

```bash
export IGGY_CONNECTORS_SOURCE_MSSQL_PLUGIN_CONFIG_CONNECTION_STRING="Server=tcp:sql,1433;Database=shop;User Id=iggy_cdc;Password=secret"
```

## Messages

The connector produces one Iggy message per row change. The payload is one JSON object:

```json
{
  "source": { "database": "shop", "schema": "dbo", "table": "users" },
  "op": "update",
  "lsn": "0x0000002C000002400003",
  "command_id": 1,
  "seqval": "0x0000002C000002400002",
  "commit_time": "2026-10-20T22:42:52.530+00:00",
  "before": { "id": 1, "balance": "10.50" },
  "after": { "id": 1, "balance": "11.00", "note": "vip" },
  "unavailable_columns": ["note"]
}
```

| Field | Meaning |
| ----- | ------- |
| `source` | Database, schema and table of the change |
| `op` | `insert`, `update` or `delete` |
| `lsn` | Commit LSN. Every change in one transaction shares it |
| `command_id` | Order of the change inside its transaction, across tables |
| `seqval` | Log sequence of the change. The delete and insert of one row in a deferred update can share it |
| `commit_time` | Commit time with a UTC offset. See [Limits](https://iggy.apache.org/docs/connectors/sources/mssql/#limits) for servers not running in UTC. `null` when SQL Server has no time for the LSN |
| `before` | Row before the change. `null` for inserts |
| `after` | Row after the change. `null` for deletes |
| `unavailable_columns` | Columns of `before` that SQL Server did not record. They are left out of `before` instead of being reported as `null` |

Each message carries one string header, `mssql.commit_time`, with the same text as the payload field `commit_time`, unless that field is `null`. The message's origin timestamp is the time the runtime sent it, not the commit time.

The before and after images of an update become one event. A primary key update stays a delete plus an insert, as SQL Server records it.

`unavailable_columns` lists every LOB column (`(max)` types, `xml`, `geography`, `geometry`, `text`, `ntext`, `image`) that an update did not change, and `text`, `ntext` and `image` columns in every before image and every delete.

The message id is a hash of the database name, its recovery fork, the table's `object_id`, the commit LSN, the command id, the sequence value and the operation. The recovery fork is `recovery_fork_guid` in `sys.database_recovery_status`. It keeps a restored copy of a database from reusing the ids of the original, since both can record different changes at the same LSN. A change that is sent again carries the same id, also after the table was renamed, so a consumer can deduplicate by message id.

### Value mapping

| SQL Server type | JSON |
| --------------- | ---- |
| `tinyint`, `smallint`, `int`, `bigint` | number |
| `bit` | boolean |
| `decimal`, `numeric`, `money`, `smallmoney` | string with full scale, for example `"10.50"` |
| `real`, `float` | number |
| `char`, `varchar`, `nchar`, `nvarchar`, `text`, `ntext`, `xml` | string, padding kept |
| `date` | `"2026-10-20"` |
| `time`, `datetime`, `datetime2`, `smalldatetime` | ISO 8601 without offset, up to 7 fraction digits |
| `datetimeoffset` | ISO 8601 with offset |
| `uniqueidentifier` | lowercase string |
| `binary`, `varbinary`, `image`, `rowversion` | base64 string |
| `geography`, `geometry`, `hierarchyid` | base64 string of the serialized value |

A column of an alias type or of `sysname` maps as its base type. Computed columns are left out, because CDC always records them as NULL. A captured column of any other type, such as `sql_variant`, fails startup with a message that names it. Leave such columns out with `@captured_column_list`.

## Delivery and state

- A poll reads one batch and stages a checkpoint. The connector commits the checkpoint only when the runtime acknowledges the batch.
- On a negative acknowledgement, the next poll reads the same changes again, with the same message ids.
- The limit on consecutive negative acknowledgements is turned off. CDC rows stay in SQL Server until retention cleanup, so an Iggy outage only pauses the connector, and it resumes without a restart. A transform or encode error that fails every time is also retried forever, so watch the runtime's error count.
- A state save can keep failing, and what happens then depends on the state backend. With the file backend, the save is tried again with every batch, and the same batch reaches Iggy again on every attempt, as duplicates. With the HTTP backend, a failure that can pass is retried without limit: a timeout, a connection failure, or a `408`, `425`, `429` or `5xx` response. While a save is unresolved the runtime sends nothing, and it tries the save again before each batch. When the save goes through, the batch is sent again, so each save that fails after its batch was sent can add one more copy. The connector shows `Error` during that time and returns to `Running` when a batch with changes is acknowledged or when a state save succeeds for an empty batch. A `409` or `412` for a save is not taken as a conflict at once when an earlier attempt of that save reached the state server without a final answer, such as a timeout or a `5xx` response, because that attempt may have stored the state or may still run. The runtime reads the stored state. If it still holds the version that the save expects, the save stays unresolved and is tried again like a failure that can pass. If it holds a new version with the bytes of the save, the save is done. Anything else is a version conflict. Any other save failure with the HTTP backend is not retried and latches the state provider. Examples are such a version conflict, a `409` or `412` for a save with no uncertain attempt, a lost authorization and a response without a strong `ETag`. The runtime logs `latched after a permanent save error` and rejects every later batch with `while resolving a pending checkpoint`. The connector shows `Error` and sends nothing until it is restarted. Fix the cause on the state server before the restart: a state load that fails at startup stops the whole runtime. After the restart the batch may be sent again, depending on what the state server holds. Deduplicate by message id in every case.
- After a start that changed the saved state, such as the first one, the first batch is empty and carries only that state. No change is read until it is acknowledged.
- A transaction larger than `batch_size` or `max_batch_bytes` is split across batches, so a consumer can see part of a transaction before the rest. A restart resumes after the last saved checkpoint, which can be inside a transaction. Changes that reached Iggy before their checkpoint was saved, for example because the runtime crashed in between, are sent again with the same message ids.
- Leave `exactly_once` off for this source, and deduplicate by message id instead. `exactly_once = true` does not reliably remove these duplicates, and it can lose changes. The runtime does not reject the setting for this source. After a crash, or after a state save that failed, the runtime polls the connector again and expects the batch whose checkpoint was not saved. The Iggy server that this connector builds against recognizes that batch by its producer, its sequence and its number of messages, not by its content. If the poll returns a different number of changes, for example because more were captured in between, the runtime moves to a new epoch, logs `moves to a new epoch`, and the unsaved batch can land twice. If it returns different changes in the same number, Iggy does not store the batch, the checkpoint moves past it, and the changes that only the second batch held are lost, with nothing logged. This can happen after a change to `tables` between the crash and the restart, when the replayed batch happens to hold as many changes as the first one.
- When the connector is caught up, it moves its checkpoint to the newest LSN in the database, also with no changes for its tables. This keeps the checkpoint ahead of retention cleanup on quiet tables.

## When the source stops

The connector stops instead of skipping changes. Either startup fails, or a running source stops and the runtime shows it in the `Error` state. The log names the cause.

| Cause | What to do |
| ----- | ---------- |
| CDC cleanup deleted changes the connector has not read | If a running source stopped, restart it with its saved state first: startup switches to another capture instance of the table that still holds the changes, and a reset would skip them with `start_position = "latest"`. If startup fails with this cause, follow its error. When it names a capture instance that the login cannot read, grant access and restart, as that instance may still hold the changes. When it says to reset, no other instance can close the gap: reset the saved state and restart. If the connector can be down for longer than the CDC retention (three days by default), raise it with `EXEC sys.sp_cdc_change_job @job_type = N'cleanup', @retention = <minutes>`. A cleanup whose low-water mark lies past the saved checkpoint is reported this way even when no change of the table lay in between, because the deleted range can no longer be read. The one exception is a mark at the LSN right after the checkpoint of a source that was caught up. For a manual `sys.sp_cdc_cleanup_change_table`, pass the `start_lsn` of the `Saved checkpoint` log line as `@low_water_mark`, or the `start_lsn` of an earlier entry in `cdc.lsn_time_mapping`. The connector logs that line when it stops, and steps 3 and 4 of the README's [capture instance rotation](https://github.com/apache/iggy-connectors/blob/master/sources/mssql_source/README.md#capture-instance-rotation) say how to get it. When several connectors read the table, the mark is the lowest `start_lsn` among their lines. A reader with saved state and no line, for example after a failed start, has no safe mark yet, and neither has one whose line shows `none` or `not saved yet`: enable that connector if it is disabled, or fix what made its start fail, then start it, let it save a checkpoint and stop it again |
| Database restored, re-created or renamed | First check that `connection_string` reaches the database the checkpoint was saved for. Another database, or an older copy of the same one, gives the same error, and the checkpoint is still valid for the original: point the connection back at it and restart. A reset would skip the unread changes there with `start_position = "latest"`. Reset the saved state and restart only after a real restore, re-creation, rename or rollback, or to read another database on purpose. A renamed database keeps its checkpoint if it is renamed back |
| CDC disabled on the database | Enable CDC again on the database and on each table, grant `SELECT` on schema `cdc` to the login again, reset the saved state and restart. Disabling CDC drops every capture instance and the `cdc` schema with its grants. If CDC was enabled again before a running source noticed, the source stops with the capture instance or cleanup error instead, or logs `server error 229` on every poll while the grant is missing |
| Capture instance dropped | Restart with the saved state first: startup switches to another capture instance of the table if it holds every change after the checkpoint, and a reset would skip those with `start_position = "latest"`. If startup fails, follow its error. When it lists a capture instance with a zero minimum, the login cannot read that instance, which may still hold the changes: grant access to it, `SELECT` on its captured columns and its gating role, and restart. When it says to reset, the changes after the checkpoint are lost with the dropped instance: enable a capture instance if the table has none, then reset the saved state and restart. To drop an instance without loss, follow [capture instance rotation](https://github.com/apache/iggy-connectors/blob/master/sources/mssql_source/README.md#capture-instance-rotation) |
| Capture instance re-created under the same name | Restart first, as for CDC cleanup in the first row: startup switches to another capture instance of the table if one still holds the changes, or fails with an error that says what to do next |
| Capture instance dropped and its name given to another table | If the table has another capture instance, restart with the saved state: startup switches to it if it holds every change after the checkpoint. If startup fails, follow its error as in the row "Capture instance dropped". Otherwise create one under a new name, because the old name is taken, then reset the saved state and restart. If the other table is the configured table itself, dropped and re-created under its name, reset the saved state and restart. In every case, changes captured after the last checkpoint are lost with the dropped capture instance, unless another instance of the table holds them |
| Login lost access to the capture instance | Restore access and restart |
| First read of a table with a capture instance that the login cannot read and that holds changes the readable one does not | Grant the login access to the unreadable instance, wait until CDC cleanup has removed what only it holds (three to four days with the default retention), or drop it. Waiting and dropping both give up the changes only it holds. Then restart |
| Captured column altered to another supported type that is read differently | Restart. The saved state stays valid |
| Captured column altered to an unsupported type | A restart fails with the same error. The column usually cannot be put back: SQL Server refuses to alter a `sql_variant` column to another type, and a dropped column keeps its type in the change table. Create a capture instance without the column, drop the old one, reset the saved state and restart. Changes not yet delivered are lost |
| Saved state cannot be decoded | Reset the saved state and restart |
| Table renamed | A running source keeps reading. The next startup fails until `tables` names the new name. The saved state follows the table |
| A new table took the name of a renamed table that is still captured | Add the renamed table's new name to `tables`, so its unsent changes are read, then restart. To give them up, reset the saved state and restart. Every configured table then starts over. If the error names an `object_id`, the login lost access to the original table, or the table was dropped and the capture job has not processed the drop yet. For lost access, restore it and restart: the error then names the table. For a drop, see the next row |
| Table dropped and re-created under its name, or CDC disabled on a renamed table whose name a new table took | Any change that table made after the last checkpoint is lost with its capture instance, and the connector does not start past that. Reset the saved state and restart, after enabling CDC on the new table if it has no capture instance. Every configured table then starts over. While the capture job has not processed the drop, the error names an `object_id` instead. The capture job has to be running for that, and the README's [Recovering from a stop](https://github.com/apache/iggy-connectors/blob/master/sources/mssql_source/README.md#recovering-from-a-stop) has a query that shows whether it was processed |

With `start_position = "latest"` and no saved checkpoint, the first-read failure for an unreadable capture instance clears without a fix: each start takes a new position, so a later restart succeeds once the capture job has passed the readable instance's start. With a saved checkpoint it does not clear, because the checkpoint cannot move while startup fails.

With the file state backend, resetting the state means deleting `source_<key>.state` in the runtime state directory. With `start_position = "earliest"`, the connector then reads all retained history again, so consumers see changes they already have. After a restore that starts a new recovery fork (`RESTORE ... WITH RECOVERY`), those changes carry new message ids, so consumers cannot drop them by id. The same holds after a reset that keeps a renamed database or reads a copy under another name, because the message id includes the database name. A rollback that keeps the fork, such as a storage or VM snapshot, is the opposite case: new changes can reuse ids that were already sent, so do not deduplicate by message id across it.

A lost connection or a query timeout does not stop the source: the next poll reconnects after `poll_interval`.

A change that cannot be converted to JSON, or whose JSON is larger than Iggy's payload limit of 64 MB (64,000,000 bytes), does not stop the source either. The connector reads it again at the first poll that comes 60 seconds or more after the last attempt, which with a `poll_interval` above a minute is once per poll, and logs it at `error` each time. The log line gives the age of the change when SQL Server has a commit time for it, but never for a value that could not be decoded. The connector waits at the change with the status `Running`, so alert on that log line. The deadline to fix it counts from the saved checkpoint, the point where reading resumes, and not from the bad change. CDC cleanup moves the minimum of a capture instance to a captured commit of any captured table, and once the minimum of an instance is past what its own table needs next, the source stops with the cleanup error, also when no unread change of its tables was deleted yet. The log line gives the lowest of those points, which is the earliest a stop can come, and its age, as `The source stops with a gap once CDC retention passes start_lsn ..., where reading resumes`. For a value that could not be decoded it gives the LSN without the age. The stop can come later than that age suggests, never earlier. Fix the data or raise the retention before retention reaches that point.

## Limits

- There is no initial snapshot. Only changes captured by CDC are streamed.
- One database per connector.
- Columns outside `@captured_column_list`, and columns added after the capture instance was created, are not captured. A captured column dropped from the table reads as NULL from then on, and a dropped `(max)` column is still listed in `unavailable_columns` of an update. A schema change needs a new capture instance, and SQL Server allows two per table. [Capture instance rotation](https://github.com/apache/iggy-connectors/blob/master/sources/mssql_source/README.md#capture-instance-rotation) describes how to switch without loss.
- A table added to `tables` later starts at the current checkpoint. Its older retained history is skipped.
- SQL Server captures a `char`, `varchar` or `text` column wrongly when the column's collation uses another code page than the database's. Every character outside the database's code page is stored in the change table as `?`, for example Japanese text in a `Japanese_CI_AS` column of a database with a Latin collation. The source table is intact, but the connector reads the change table, so it sends the `?` and logs nothing. This was seen on SQL Server 2022. Use `nchar` and `nvarchar` columns, or a database collation with the same code page.
- A schema or table name that contains a dot cannot be configured.
- A poll can hold `batch_size` full rows in memory, plus the rows that finish its last position. The read is sized from the last acknowledged batch that held changes, so this happens before such a batch is acknowledged, and when rows are much wider than those of that batch. From one such batch to the next, a read can at most double in rows, so a backlog that alternates narrow and wide rows does not swing between a full read and a single row. After a read sized from wide rows, the reads need several acknowledged batches to grow back. Lower `batch_size` for tables with wide `(max)` columns. On a table enabled for CDC, SQL Server rejects a single `(max)` value above `max text repl size` (65,536 bytes by default, error 7139).
- SQL Server stores the commit time as local time without an offset. On SQL Server 2022 and later the connector attaches the offset of that local time. The hour that repeats when clocks go back is ambiguous: a change committed in the repeated hour after the switch gets the offset from before the switch, so its `commit_time` is early by the DST difference. The `mssql.commit_time` header has the same error. Run the server in UTC to avoid this. Messages arrive in commit order, so do not order changes by `commit_time`.
- On SQL Server 2019 and older, `commit_time` uses today's UTC offset for every change, so it is off by the DST difference for a change committed on the other side of a DST switch. Run such servers in UTC to avoid this.
- Azure SQL Database redirects are not supported.
- Availability groups: point `Server=` at the listener, and add the CDC capture and cleanup jobs on every replica that can become primary. The integration tests do not cover availability groups.
