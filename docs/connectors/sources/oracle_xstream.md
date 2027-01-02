# Oracle XStream Source

> Stream committed row changes from Oracle Database into an Iggy stream through XStream Out, with at-least-once delivery.

Rendered page: https://iggy.apache.org/docs/connectors/sources/oracle_xstream/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sources/oracle_xstream.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The Oracle XStream source connector streams committed row changes (`INSERT`, `UPDATE`, `DELETE`) from Oracle Database into an Iggy stream. An XStream Out outbound server inside the database captures changes from the redo log, assembles whole transactions and delivers them in commit order. The connector is the client of that outbound server. Delivery is at-least-once: the connector tells Oracle that a change is processed only after the runtime has acknowledged the batch.

Target: Oracle 19c Enterprise Edition and later, multitenant (CDB). A non-CDB is not tested. The table checks at open read the `CDB_*` views and look up the captured database in `CDB_PDBS`, and Oracle does not document that list for a non-CDB. There the checks are expected to find no table and only warn, so a named table with an unsupported column is not refused at open.

**Licence.** Oracle documents that the XStream APIs require a license for the Oracle GoldenGate product. Every user of this connector needs it. The Oracle client library is loaded at run time and is never redistributed with Iggy.

**Verification.** The whole test suite and the live statement tests ran on Oracle Database 19.3 Enterprise Edition, multitenant, in Docker, on the commit that the pull request names. The wallet login test needs `ORACLE_XSTREAM_WALLET_CONNECT`, skips without it and ran in a separate run with a wallet. The Oracle client was Instant Client Basic 19.33 for Linux x86_64, and other client versions, for example 23.x, were not tested. It did not run on the newest 19c release, on a non-CDB database or on any other edition or platform. A kill of the connector process and a saved state of another database with a real second PDB are not tested either. This project publishes no performance figures. The Oracle tests do not run in PR CI, so test the connector against your own licensed Oracle before you use it for an application. See "Support and verification" in the README.

This page is a curated subset of the documentation. The canonical reference, including the database setup, is the [oracle_xstream_source README](https://github.com/apache/iggy-connectors/tree/master/sources/oracle_xstream_source) in the `apache/iggy-connectors` repository.

## Requirements

- An outbound server that a DBA created. The connector never runs DDL.
- Oracle Instant Client (Basic) on the host that runs the connectors runtime, and `libaio` on Linux. Use release 18c or later, because Oracle documents the call timeout that the connector sets only for those clients.
- `DIAG_SIGHANDLER_ENABLED=FALSE` in the client's `sqlnet.ora`. Without it, the first OCI call installs signal handlers for `SIGINT`, `SIGQUIT`, `SIGILL`, `SIGTRAP`, `SIGABRT`, `SIGFPE`, `SIGXCPU`, `SIGXFSZ` and `SIGSYS` in the runtime process. The list of signals was measured on Instant Client 19 for Linux: Oracle documents the parameter, not the signals.
- `ENABLE_GOLDENGATE_REPLICATION` set to `TRUE` (Oracle documents it as the switch for the services of Oracle GoldenGate, and it requires the GoldenGate license) and `streams_pool_size` of at least 300M, the minimum that the XStream Guide names for the Streams pool.
- The database in `ARCHIVELOG` mode, and supplemental logging on the captured tables (`ALTER TABLE <table> ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS` for full before images on updates). Oracle documents that this logs the fixed-length maximum size columns of the row, so a LOB column is not covered. With it, `before` and `after` of an update hold every column of the tested tables. Without it, Oracle can log only the changed columns and the key, and `after` then omits the others.
- An outbound server created with `include_ddl => TRUE`, so that DDL rules exist next to the DML rules. The Oracle reference lists `include_ddl` with the default `FALSE`. On the 19.3 database we tested, the DDL rule also existed when the argument was left out, but set it anyway.
- A schema rule on the outbound server if new tables must be captured. Table rules match owner and table name, and schema rules match the owner, so a table that is created later is captured only under a schema rule. In our tests a table rule also stopped following a renamed table, which Oracle does not document.

## Configuration

Use the broker credentials and main runtime configuration from the [source guide](https://iggy.apache.org/docs/connectors/sources/source/#configuration). Build the plugin from the checkout root:

```bash
cargo build --release -p iggy_connector_oracle_xstream_source
```

Save this entry in the runtime's connector directory. Create the stream and topic first, and fill in the connection and outbound server values. The runtime requires `persisted` durability on the topic. It creates a missing topic that way and refuses to start the connector with a topic created with another durability, so create a topic ahead of time with `persisted`. The runtime keeps running and reports the error for that connector.

```toml
type = "source"
key = "oracle"
enabled = true
version = 0
name = "Oracle source"
path = "target/release/libiggy_connector_oracle_xstream_source"
plugin_config_format = "toml"

[[streams]]
stream = "oracle"
topic = "changes"
schema = "json"
partition_id = 0
batch_length = 1000
linger_time = "5ms"

[plugin_config]
connect_string = "dbhost:1521/ORCLCDB"
username = "c##xstrmadmin"
password = "change-me"
outbound_server = "IGGY_XOUT"
tables = ["APP.ORDERS"]
```

### Options

| Option | Type | Default | Description |
| ------ | ---- | ------- | ----------- |
| `connect_string` | string | **required** | Easy Connect string of the CDB root service |
| `username` | string | **required** unless `external_auth` | Connect user of the outbound server: the user that ran `CREATE_OUTBOUND`, unless `connect_user` was set |
| `password` | string | **required** unless `external_auth` | Secret. Not logged |
| `external_auth` | bool | `false` | Log in with the wallet identity of the Oracle client. `username` and `password` must be absent or empty. Tested only with the secure external password store, see the README. The wallet entry must carry the same text as `connect_string`: Oracle matches the connect string of the login with the one of the entry, so an entry for a TNS alias does not serve an Easy Connect string of the same service |
| `outbound_server` | string | **required** | Outbound server name, 1 to 30 bytes. Write it as Oracle reports it, normally in upper case: the check at `open` ignores case, but the attach and the saved state do not |
| `oci_library_path` | string | platform default | Path of `libclntsh` |
| `tables` | list | all captured tables | `OWNER.TABLE` names or `OWNER.*`, which also covers tables created later. Each entry must have exactly one dot, no quote, no white space and no `*` other than the whole table part, or `open` rejects it. Names match as Oracle's `UPPER` does, so a table created with a quoted mixed-case name, such as `APP."Orders"`, and `APP.ORDERS` are not told apart. `APP.STRASSE` does not cover a table `APP."Straße"`, because Oracle keeps the sharp s in upper case. An earlier edge build matched them, so if you need both tables, list both names before you upgrade |
| `poll_interval` | string | `100ms` | Pause after a poll that returned neither changes nor a new commit position. Any other poll is followed by the next one at once. Durations are text such as `250ms` or `2s` |
| `poll_budget` | string | `500ms` | Time a poll may spend collecting a batch when the stream is busy, including time spent skipping rows of tables that are not captured. A poll waits for its receive for at most `poll_budget` plus 30 seconds, see Performance. |
| `max_batch_events` | usize | `1000` | Changes (rows and schema changes) per batch. Must be greater than zero |
| `reattach_backoff` | string | `5s` | Pause before re-attaching after a stale session, a database or outbound server that is down or restarting, or any other attach error |
| `max_reattach_attempts` | u32 | `5` | Attempt limit for re-attaching, greater than zero. When used up the connector stops. A rejected login (wrong password, locked or expired account, a user without `CREATE SESSION` (ORA-01045), or a wallet that cannot be opened, ORA-12578) stops it at once. A receive that fails this many times in a row stops it too |
| `start_scn` | u64 | none | Without a saved position, attach at this SCN instead of the outbound server's own position. The first change delivered is the transaction that committed at this SCN, with all its rows, or the first one after it (measured on 19.3). Must be greater than zero. A saved state takes precedence, also one that cannot be decoded, with a log line. The position is built in the format that the server reports as `LCRID_VERSION` in `DBA_XSTREAM_OUTBOUND` (versions 2 and 1 tested on 19.3). An SCN ahead of the database is accepted, delivers nothing until the database reaches it and leaves the position of the server in place (measured with the largest 64 bit value on a server with version 2 positions on 19.3). A version 1 position holds an SCN up to 2^47 - 1, and a larger `start_scn` on such a server is refused at `open`. An SCN below `START_SCN` of the server in `DBA_XSTREAM_OUTBOUND`, from which its capture process captures, is refused at `open`. An SCN below the processed low position of the server is rejected by Oracle and stops the connector, see Delivery |
| `allow_position_reset` | bool | `false` | When the saved position is below the outbound server's processed low position (Oracle rejects the attach, which was `ORA-21560` on 19.3), stop with an error. When `true`, attach from the server's own position instead, which skips every change in between. The saved position stays until the next acknowledged commit replaces it. Also allows a start from the server's own position when the saved state cannot be decoded |
| `verbose_logging` | bool | `false` | Log every batch |

## Messages

The connector produces one Iggy message per row change, in Oracle commit order within a partition. Set `partition_id = 0` on the stream, or use a topic with one partition: without it the runtime spreads messages over the partitions of an existing topic and the commit order is lost. The headers `table` and `op` carry the table name and the operation (`insert`, `update`, `delete` or `ddl`). Column values: `NUMBER` is a JSON number when it is an integer that fits a signed 64 bit integer, or when its decimal text survives a round trip through a double, and otherwise a string with the exact decimal text, so a 38 digit value is never rounded. A very large or very small number that takes the double path can be written with an exponent, such as `1e22`. A JSON number beyond 2^53 is exact in the payload, but `JSON.parse` in JavaScript rounds it, so a consumer must use a lossless JSON parser or read such values as text. Character columns are strings. `DATE` is an ISO 8601 string without fractions. `TIMESTAMP` has nine fraction digits, and `TIMESTAMP WITH TIME ZONE` also carries its offset. `RAW` is base64. `BINARY_FLOAT` is widened to a double, so 1.1 arrives as `1.100000023841858`. `BINARY_FLOAT` and `BINARY_DOUBLE` are numbers, except `NaN` and the infinities, which are the strings `"NaN"`, `"inf"` and `"-inf"`. A NULL is `null`. An insert has `before` null, a delete has `after` null, and `source_time` is null when Oracle sends no time.

```json
{
  "table": "APP.ORDERS",
  "source_database": "PDB1",
  "op": "update",
  "position": "00000000001934F7...",
  "xid": "10.25.831",
  "source_time": "2026-11-25T10:11:12",
  "before": {"ID": 7, "STATUS": "NEW"},
  "after": {"ID": 7, "STATUS": "SHIPPED"}
}
```

The message id is derived from the position of the change, which Oracle makes unique per change and keeps identical on every replay. A replay carries the same ids, also when `tables` or the outbound rules have changed in between. Row messages carry exactly the columns of their change record. Apply a schema change to the target when its message arrives.

`source_database` names the database that wrote the change. The `table` header and the `tables` filter do not carry it, so capture one PDB per outbound server. If the server sends a change from a second database, the connector delivers the commits read before it, then stops with an error that names both databases.

A header value is limited to 255 bytes, so a table name that long loses only its header, and the payload still names the table.

## Schema changes

A DDL statement never stops the connector. A DDL record is forwarded when its object (`OWNER.OBJECT`) passes the `tables` filter and its command is not `COMMENT`, `CREATE INDEX` or `GRANT OBJECT`. The object is not always a table: with no `tables` or with an `OWNER.*` entry, DDL on other objects of the schema, such as indexes and views, is forwarded too, and `table` holds the object name. A forwarded record is one message in stream order with `op` set to `ddl`, the Oracle `command` and the `statement` text, and without `before` or `after`. This covers `ALTER TABLE`, `CREATE TABLE`, `TRUNCATE TABLE`, `DROP TABLE` and `RENAME`. The tests cover `ALTER TABLE ... ADD` and `CREATE TABLE` live, and the other commands only in unit tests. The consumer decides what to do with them.

Stopping on DDL is not offered, because Oracle replays the DDL record after a restart.

## Checks at open

At `open` the connector refuses a setup that cannot work and does not retry it. The error names the fix. Every other error at `open`, for example a listener that is down, is retried like an attach error, and the checks run again. With a saved position, a table check that fails, for example on a missing grant or a timed out query, is logged and skipped, because it could only warn.

- On Linux, when `oci_library_path` is a path with a directory part and the file exists, the connector refuses an Oracle client installation that would crash the whole process at the first OCI call: an Instant Client whose data library (`libociei.so`, or `libociicus.so` for Basic Light) the loader does not find through `LD_LIBRARY_PATH` or the loader cache, or a database home where `ORACLE_HOME` is not set or lacks `nls/data/lx00001.nlb`, `nls/data/lx20001.nlb` or the directory `oracore/zoneinfo` (a directory where a file belongs, or the reverse, counts as missing). This was measured on 19c. A layout that was not seen failing passes.
- The outbound server must exist and must not be `ABORTED`. When it has a connect user, that user must be the login user. Oracle uses the creator when `connect_user` is NULL. Any other status passes, including `ATTACHED`, because Oracle shows the old client as attached after a killed runtime until it notices the dead connection.
  On 19.3 Oracle restarts the apply coordinator of the server after every detach, which takes 1 to 4 seconds, and an attach during that restart left the server `ABORTED` in the tests (10 of 92 reopens within milliseconds of the detach). Until the connector waits for that restart itself, leave a few seconds between stopping the runtime and starting it again.
- Every `tables` entry is checked in the PDB of the saved state, or, when the state has none, in the PDB that the outbound server reports as its source database. A table that an entry names is refused when its support mode in `CDB_XSTREAM_OUT_SUPPORT_MODE` is not `FULL` (`NONE` or `ID KEY`). The error names the table and the mode. A message lists at most 20 tables or columns.
- A table that only an `OWNER.*` entry matches is not refused. A warning that starts with `UNSUPPORTED TABLES` names it with its mode, because that entry also covers tables created later, which no check can see. Changes of a `NONE` table are not retrieved. Oracle documents that an `ID KEY` table delivers changes only when the capture parameter `capture_idkey_objects` is `Y`, and its default is `N`. What XStream sends for an `ID KEY` table was not tested.
- A table that an entry names is also refused when it has a column of a type that the connector does not decode, which is any type not listed under Limits. Oracle can capture most of those types, so the limit is the connector's. The error names the table, the column and the type. For a table that only an `OWNER.*` entry matches, a warning that starts with `UNSUPPORTED COLUMN TYPES` names the columns, which are not retrieved. If a captured row carries such a column, the connector delivers the commits before it and then stops with an error that names the column. To keep a table whose unsupported column is always NULL on a first start, use an `OWNER.*` entry: it only warns. That entry also sends every other captured table of the schema to the same topic, so use it only when you want all of them. Use it only for a table with support mode `FULL`: the entry does not make Oracle capture an `ID KEY` or `NONE` table.
- A `VARCHAR2` or `NVARCHAR2` column above 4000 bytes, or a `RAW` column above 2000 bytes (`MAX_STRING_SIZE = EXTENDED`), is not refused, but a warning that starts with `POSSIBLY CHUNKED COLUMNS` names it. XStream can send a long value of such a column in chunks, which the connector does not retrieve: it then delivers the commits before that row and stops with an error that names the column.
- When the state holds a saved position (a commit was acknowledged before), a table that an entry names is not refused for either reason. The same warnings name it, because the saved position can lie before the change that made the table unsupported, and the commits before that change must still be delivered. A row that carries such a column stops the connector at that row, as described under Limits.
- The wildcard warnings can name a table or a column of a table whose rows never arrive, because the outbound server may capture only some of the tables. List tables by name in `tables` to avoid the warning, and keep that list non-empty, because an empty list forwards every captured table.
- An entry that matches no table passes with a warning, because the table may be created later. A table created later, or a column added later, is not checked, and a row with such a column still stops the connector as described under Limits. The checks compare owner and table name in upper case, as the table filter of the connector does and as Oracle's `UPPER` does, so an entry also covers a table with a quoted mixed-case name.
- The table checks need the captured database to be a PDB that `CDB_PDBS` lists. A check that cannot find the PDB, for example on a database without PDBs, finds no table and only warns. The checks are also skipped, with a warning, when the outbound server reports no source database and no state is saved. When the support view lists the tables of an entry but `CDB_TAB_COLUMNS` shows no column of them (`CONTAINER_DATA` set for single views), `open` refuses a named table and a wildcard entry only warns.
- The login user reads `DBA_XSTREAM_OUTBOUND` and, when `tables` has entries, `CDB_XSTREAM_OUT_SUPPORT_MODE`, `CDB_TAB_COLUMNS` and `CDB_PDBS` from the CDB root. Tested on 19.3: the administrator that `xstream_setup_19c.sql` creates reads them. A login user must also be the connect user of the outbound server, and Oracle requires that the connect user holds `EXECUTE` on the rule sets of the outbound server and on every rule-based transformation function that they use. For another common login user, grant `SELECT` on the four views and run `ALTER USER <user> SET CONTAINER_DATA = ALL CONTAINER = CURRENT`, because without it the CDB views return no row for the PDBs and the table checks only warn. Set the attribute as the default, as shown, or for each of the three `CDB_` views. Oracle accepts the attribute for single views only when they are container data objects, and `DBA_XSTREAM_OUTBOUND` is not one (it has no `CON_ID` column, checked on 19.3). When `CDB_PDBS` or `CDB_XSTREAM_OUT_SUPPORT_MODE` hides the PDB, the checks find no table and only warn. When `CDB_TAB_COLUMNS` hides it while the support view shows the tables, `open` refuses a named table and warns for a wildcard entry. A query of the four views by such a user worked on 19.3. Without the grant, `open` fails with the name of the view: that is a failed query. A query that succeeds but returns no column for a table that the support view lists only warns with a saved position, as described above. Tested on 19.3 with a common user that holds these grants and is the connect user: the connector delivers, also with `start_scn`. `CREATE_OUTBOUND` with `connect_user` failed there with `ORA-01722: invalid number`, and `ALTER_OUTBOUND` set the connect user.
- With no `tables`, only the outbound server is checked.
- `open` runs one query for each distinct `tables` entry, which reads `CDB_XSTREAM_OUT_SUPPORT_MODE` and `CDB_TAB_COLUMNS` together, one entry after the other, so thousands of named entries make `open` slow. Use an `OWNER.*` entry for many tables of one schema.
- When the outbound server captures from another CDB (downstream capture, `SOURCE_ROOT_NAME` differs from the connected CDB), the table checks are skipped with a warning, because the dictionary of the connected CDB does not describe those tables. Downstream capture itself is not tested. An outbound server created without `source_database` reports the root of the CDB as its source database (measured on 19.3): the connector then treats the database as unknown, skips the table checks with a warning, and binds the database of the first change.

## Delivery and state

- A batch is staged until the runtime acknowledges it. The runtime publishes the batch, saves the checkpoint that the batch carries (only a batch with a commit carries one), and then acknowledges. If the checkpoint cannot be saved, the batch is negatively acknowledged and sent again. On acknowledgement the connector hands the processed low position to the Oracle client, which sends it to Oracle when the next receive starts a stream or at detach, so that the database can purge redo it no longer needs. A receive that continues an active stream does not send it, so Oracle can report the previous position for a while after an acknowledgement.
- On a negative acknowledgement, the same batch is sent again from memory without detaching from the outbound server.
- A batch that fills in the middle of a transaction ends there. Its acknowledgement does not move the low position into the open transaction, so a crash replays that whole transaction.
- Unacknowledged transactions are replayed in full after a restart, a killed runtime or a lost session.
- Order is guaranteed for the first delivery only. After a negative acknowledgement the same batch is sent again on the next poll, after the retry delay of the SDK. After a restart or a lost session, Oracle replays everything after the last checkpoint, so commits that may already be in the topic can arrive behind later commits. The replayed messages carry the same message ids, so a consumer must deduplicate by message id and must not rely on arrival order for replayed changes.
- Do not set `exactly_once = true` on this source. The runtime then expects the plugin to reproduce the same messages from its saved state, and a replay of the connector can cut its batches differently, for example after a restart with another `max_batch_events`, `poll_budget` or `tables`. Use the message id for deduplication instead.
- If Oracle rejects the saved position because it is below its processed low position (the attach fails, with `ORA-21560` on 19.3), the changes in between are no longer available. The connector stops, unless `allow_position_reset` is `true`: it then attaches without a position and the outbound server picks its own start. The changes in between are not replayed. A `start_scn` below the processed low position stops the connector in every case, with the advice to remove it, because removing it gives the same start without a standing reset. The error names no lower bound: on 19.3 Oracle also rejected an SCN equal to `PROCESSED_LOW_SCN` of `ALL_XSTREAM_OUTBOUND_PROGRESS` and the one above it. A replay of older changes needs a DBA to move the capture process of the outbound server with the `start_scn` of `ADD_OUTBOUND` or `ALTER_OUTBOUND`, which Oracle accepts from the first SCN of the capture process on.
- The runtime stops a source after 5 consecutive negative acknowledgements (the SDK default). Nothing is lost, because the position only moves on acknowledgement, so a restart replays the unacknowledged transactions.
- A checkpoint written for another outbound server fails the connector at start, and so does one with the same layout and another version number. A checkpoint that cannot be decoded also fails the start, unless `allow_position_reset` is `true`: the connector then starts from the outbound server's own position, which replays everything after its processed low position.
- The checkpoint also holds the source database that the outbound server reports at open. After a restart or a reconnect, when the attach succeeds, a change from another database ends the stream with an error. The names are compared byte for byte, and this was checked only on 19.3. The name can carry the `DB_DOMAIN`, for example `PDB1.EXAMPLE.COM`, so a change of the domain between runs stops the connector at the first change. When the checkpoint holds a database other than the one that the outbound server reports now, `open` logs a warning with both names and continues, so a checkpoint of another database fails at the first change and not at `open`.

## Retention and recovery

Redo retention is set by the capture process of the outbound server, not by the connector. The connector moves the processed low position only on acknowledgement, so it stays put while the captured tables are quiet, and while the connector is stopped.

- Monitor `DBA_CAPTURE.REQUIRED_CHECKPOINT_SCN`, `FIRST_SCN` and `APPLIED_SCN`, and the free space of the archive log destination. Oracle requires the redo log file that holds the required checkpoint SCN, and every later one, to stay available. A stopped or lagging connector therefore lets the archived logs from `REQUIRED_CHECKPOINT_SCN` onward pile up. On the test database, RMAN refused to delete such logs with [`RMAN-08137`](https://docs.oracle.com/en/error-help/db/rman-08137/) ("needed for standby or upstream capture process"): Oracle documents that a standby or a capture process still needs the log.
- Oracle keeps a checkpoint of the capture process until it is older than `checkpoint_retention_time`, and then purges it by advancing `FIRST_SCN`. The Oracle reference gives the default of 60 days for `DBMS_CAPTURE_ADM.CREATE_CAPTURE`. `CREATE_OUTBOUND` has no such parameter, so read `DBA_CAPTURE.CHECKPOINT_RETENTION_TIME` for the capture process of your outbound server and change it with `DBMS_CAPTURE_ADM.ALTER_CAPTURE`. On Oracle 19c, with quiet tables, the database kept every archived log from `FIRST_SCN` onward and followed the low position only after minutes (`APPLIED_SCN` lagged it). No extra retention from a stale low position was seen. Runs past `checkpoint_retention_time` were not tested.
- The connector never runs DDL. It does not create, alter or drop the outbound server or the capture process.

What happens in each situation:

- The connection or the session is lost: the failed receive fails one poll, which counts toward `max_reattach_attempts`, and the next poll makes up to `max_reattach_attempts` attach attempts of its own, each after `reattach_backoff`. It resumes after the last acknowledged position. After the last attempt it stops with the Oracle error, and with `max_reattach_attempts = 1` the first failed receive stops the source. A login that Oracle rejects, including ORA-12578 for a wallet that cannot be opened, is not retried. Every attach reads the row of the outbound server again, and a server that is missing, `ABORTED` or has another connect user is not retried either.
- The saved position is below the processed low position: the changes in between are gone, so the connector stops, unless `allow_position_reset` is `true`. Then the outbound server picks its own start and the changes in between are not replayed.
- `start_scn` is below the processed low position: the connector stops, and the error says to remove it. `start_scn` below the start SCN of the capture process of the outbound server: `open` fails, because nothing before it was captured. `start_scn` above 2^47 - 1 on a server with version 1 positions: `open` fails, because the position cannot hold it.
- The saved checkpoint belongs to another outbound server: `open` fails. A checkpoint that cannot be decoded fails the start, unless `allow_position_reset` is `true`.
- The saved checkpoint belongs to another database: when the attach succeeds, the connector fails at the first change of the stream, not at `open`. Oracle can reject the position at the attach first, as in the saved position case above.
- The outbound server is missing, `ABORTED` or has another connect user: `open` fails with a message that names the problem. Oracle sets `ABORTED` when it disables the server after an error, and on 19.3 an attach during the restart of its apply coordinator, 1 to 4 seconds after a detach, did that (see Checks at open). Leave a few seconds between stopping the runtime and starting it again, and have the DBA start an `ABORTED` server again with `DBMS_XSTREAM_ADM.START_OUTBOUND`, as the Oracle reference documents.

To decommission a connector, stop it and have the DBA drop the outbound server, for example with `DBMS_XSTREAM_ADM.DROP_OUTBOUND`. Until then the database keeps the archived logs that the capture process needs. `DROP_OUTBOUND` drops the capture process only when `CREATE_OUTBOUND` created it and nothing else uses its queue. A capture process that stays can serve another outbound server, so drop it with `DBMS_CAPTURE_ADM.DROP_CAPTURE` only after the DBA has made sure that nothing else uses it and has stopped it.

### High availability

The connector does not detect a failover or a switchover. It sees a lost session and attaches again to the same connect string. The connector does not manage the capture process. After a switchover, the outbound server, its capture process and its position must exist at the new primary, and that depends on your setup. If the position of the saved checkpoint is below the low position there, the connector stops as described above.

Not tested: RAC, Data Guard, Standard Edition 2 and managed cloud databases. Test them against your own database before you rely on them.

## Performance

This project publishes no performance figures. The notes below describe how the connector behaves. Measure with your own data.

- The time from a commit to the message depends on Oracle's capture process. A poll keeps reading after a commit until the batch holds `max_batch_events` changes, the server has no record ready, `poll_budget` is spent or a record is not supported. The budget ends a batch between transactions, so a batch can hold several transactions, and the budget never cuts a transaction whose rows the connector forwards. One exception exists: a record that the table filter skips can end the batch inside a transaction when the budget is spent. The limit `max_batch_events` can also end a batch inside a transaction. In both cases the saved position stays at the last commit, and the rest of that transaction arrives in the batches that follow, and one transaction can span several of them. A batch with no commit carries no checkpoint, so the runtime saves nothing for it. A batch that holds a commit and then part of the next transaction saves the checkpoint of that commit. If the connector stops before the commit of an open transaction arrives, Oracle sends the whole transaction again after the restart, with the same message ids.
- A poll with no changes lasts as long as the idle receive of Oracle, and each round trip to the database has a 10 second call timeout. Oracle documents a default idle timeout of one second for the receive, and a poll with no changes returned after about 2 seconds on 19c (measured). The connector does not change the idle timeout. A poll waits for its receive for at most `poll_budget` plus 30 seconds. After that the poll fails and the failure counts toward `max_reattach_attempts`, but the receive keeps running. Each later poll waits up to 30 seconds for that receive and fails the same way until it ends, so a stalled receive stops the connector after `max_reattach_attempts` polls in a row. If the receive ends first, its rows arrive in a later poll. If the connector stops first, no row is lost: the saved position did not move, and a restart replays the rows. The 30 seconds is fixed. The wait for the receive lock and the attach retries are not part of this bound.
- A larger `max_batch_events` saves one acknowledgement per batch, and `poll_interval` only applies after a poll that returned neither changes nor a new commit position.
- Rows of tables that `tables` excludes are skipped before their columns are decoded, so a large excluded transaction costs little.

## Limits

- `NUMBER`, `VARCHAR2`, `NVARCHAR2`, `CHAR`, `NCHAR`, `DATE`, `TIMESTAMP` and `TIMESTAMP WITH TIME ZONE`, `RAW`, `BINARY_FLOAT`, `BINARY_DOUBLE` and `FLOAT` are forwarded. Oracle stores `FLOAT` as `NUMBER`, so it is decoded like `NUMBER`, and the live type test checks `FLOAT` and `FLOAT(10)`. `NCHAR` and `NVARCHAR2` were tested only on a database whose national character set is AL16UTF16. If a national text column arrives in another form, the connector stops at that row like at an unsupported column, and the checks at open give no warning for it. A forwarded row with a column of any other type (LOB, `LONG`, `XMLType`, `INTERVAL`, `ROWID`, `TIMESTAMP WITH LOCAL TIME ZONE`) ends the poll there. Oracle can capture most of these types, so the limit is the connector's. On a first start, a table named in `tables` with such a column is refused at `open`. With a saved position or with a wildcard entry it only draws a warning, see Checks at open. The commits read before it are delivered and acknowledged, then the connector stops. The same applies to a text column whose bytes are not valid UTF-8: the error says `invalid UTF-8` and names the table and column. The error that names the table and column is written to the connector log. The runtime reports only a generic stop reason. Oracle replays the stopped transaction from its redo, with the column still in it, so the connector cannot get past it by itself. The `tables` setting skips every change of an excluded table, so an unsupported column or command in a table that you leave out does not stop the connector: list the tables you want without the offending one, then restart. This holds for rows of the same PDB only: a row from a second PDB stops the connector before the table filter runs. A row LCR with a command other than `INSERT`, `UPDATE`, `DELETE` or `COMMIT` (for example `LOB WRITE`) is handled the same way. When a transaction spans several batches, the earlier batches have already been delivered.
- There is no initial snapshot. The stream starts at the outbound server's position, or at `start_scn` without a saved position.
- On shutdown the connector waits up to 30 seconds for a receive in progress, and then detaching reads the stream to idle with a drain budget of 10 seconds, checked between receives, so a row that arrives in chunks or the detach itself can run past it. A poll waits `poll_budget` plus 30 seconds for its receive, see Performance. The connector sets a 10 second call timeout (`OCI_ATTR_CALL_TIMEOUT`, which Oracle applies to each round trip to the database), so a receive on a connection that died without a reset ends with the Oracle error for a timed out call (`ORA-03156`, and `ORA-03113` or `ORA-03114` can follow) and the connector attaches again. Oracle does not say whether a receive that runs longer than 10 seconds counts as one round trip. The tests on 19.3 did not show a timeout of a healthy receive, and a timeout of a dead connection was not reproduced. The timeout is set after the login, so a connect to a host that does not answer is limited only by the network timeouts of the connector host. The queries of the checks at `open` run under a call timeout of 60 seconds for each round trip, and the 10 second timeout is set before the attach, so a query whose single round trip runs longer fails with `ORA-03156` and is retried like any other attach error, or skipped with a saved position. A query that needs several round trips has no deadline for the whole. If a receive still does not end, close returns without detaching, and that receive detaches its session when it ends.
- An excluded row can carry LOB data. Oracle requires all pending chunks of an LCR before the next LCR, so the connector reads them first, and a very large excluded LOB can keep the drain past `poll_budget` until the chunks end. Commits read before it are held back for that time.
- Retention and high availability: see Retention and recovery.

## Known issues

These are planned for later PRs.

- One connector reads one PDB. For several PDBs, create one outbound server per PDB and run one connector per outbound server. One outbound server over two PDBs delivers the PDB that the server reports as its source database, and stops the connector at the first change of the other PDB, with an error that names both.
- Messages carry the `table` and `op` headers only. A sink that deduplicates has to read `xid` and `position` from the payload. Headers for both are planned.
- The payload has no commit SCN, only the opaque `position` of each row and the `xid`. A decoded `commit_scn` field is planned.
- The connector cannot route a change to a partition by table or primary key, because a produced message has no key or partition field in the connector SDK. Commit order holds only within one partition, so use `partition_id = 0`. Key routing needs an SDK change and is planned as a separate PR.
- Runtime: when `open` fails, the runtime logs only a generic "Plugin initialization failed". The SDK logs the cause just before it, in the line "Failed to open source connector with ID", and the Oracle source logs it too.
- The connector does not wait for the restart of the apply coordinator after a detach, so a restart of the runtime within a few seconds can leave the outbound server `ABORTED`, see Checks at open.
- Runtime: the plugin `open` call and the `close` call of a normal stop run directly on a Tokio worker, so the Oracle login and retries on open and the wait on close (up to 30 seconds, and up to 10 more for the detach) hold that worker. The teardown after a failed start already runs on the blocking pool. A fix for the other calls belongs in the runtime (`spawn_blocking`) and affects every connector.
- The runtime does not tell the plugin that `exactly_once` is on, so the Oracle source cannot refuse it. Do not set `exactly_once = true` on this source.
- An excluded row with LOB data is read through before the next row, which can run a drain past `poll_budget`. Oracle requires all pending chunks of an LCR first, so the connector has no way around it.
