# Redshift

> Send Iggy messages to Redshift with the connector runtime.

Rendered page: https://iggy.apache.org/docs/connectors/sinks/redshift/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sinks/redshift.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The Redshift sink serializes batches to Parquet, stages them in S3 and loads an existing Redshift table with COPY. Configure both the Redshift connection and S3 access before starting the runtime.

## Configuration

Use the [sink runtime setup](https://iggy.apache.org/docs/connectors/sinks/sink.md) and build `iggy_connector_redshift_sink`. The plugin requires `connection_string`, `target_table`, `aws_iam_role`, `s3_bucket`, `s3_prefix` and `aws_region`. Supply S3 credentials through the supported credential configuration for your deployment.

| Setting | Default | Purpose |
| --- | --- | --- |
| `target_schema` | Connection's current schema | Existing schema for both target and staging tables |
| `batch_size` | 100 | Messages buffered per Parquet file and COPY operation |
| `max_connections` | 5 | Redshift connection pool size |
| `include_metadata` | `true` | Include stream, topic, partition, offset, timestamp and schema |
| `include_checksum` | `false` | Include the Iggy checksum |
| `include_origin_timestamp` | `false` | Include producer time |
| `payload_format` | `varbyte` | Payload encoding in Parquet |
| `max_retries` | 3 | COPY retries after the first attempt |
| `retry_delay` | One second | Pause between attempts |
| `archive` | `false` | Retain successfully loaded staging files under the archive prefix |

`aws_access_key_id` and `aws_secret_access_key` supply explicit staging credentials. `s3_endpoint` supports an alternate S3 endpoint. The [complete example configuration](https://github.com/apache/iggy-connectors/blob/master/sinks/redshift_sink/config.toml) includes a local staging service setup. Replace its credentials and role before use.

## Schema and table names

Set `target_schema` to select an existing schema, including one outside the connection's search path. If you omit it, the sink uses `current_schema()` at startup. Startup fails if neither an explicit schema nor a current schema is available.

```toml
[plugin_config]
target_schema = "analytics"
target_table = "iggy_messages"
```

Supply each name separately, without SQL quotation marks. `target_table` is one identifier, not a `schema.table` expression. The sink quotes each component and writes to `"analytics"."iggy_messages"`, with staging in `"analytics"."staging_iggy_messages"`. Catalog lookups match both names and their byte lengths, so a namesake in another schema or a name differing only by trailing spaces cannot satisfy schema validation.

Both names must be nonempty and contain no NUL characters. Spaces, including leading and trailing spaces, are preserved. Redshift folds ASCII letters to lowercase when `enable_case_sensitive_identifier` is off and preserves case when it is on.

Schema names can contain at most 127 UTF-8 bytes. Target table names can contain at most 119 UTF-8 bytes, leaving eight bytes for the `staging_` prefix within Redshift's 127-byte identifier limit. The sink checks both names before creating either table. These limits apply to raw names, before SQL quoting.

The local configuration provider interprets environment overrides such as `123` or `true` as a number or boolean. For a schema with one of these names, use a quoted TOML string such as `target_schema = "123"` or `target_schema = "true"` and leave its `IGGY_CONNECTORS_SINK_<KEY>_PLUGIN_CONFIG_TARGET_SCHEMA` environment override unset (`<KEY>` is the uppercase connector key).

## Payloads and delivery

`payload_format="json"` writes a string column, not a native Redshift SUPER value. Use Redshift JSON parsing when structured queries need that representation. `varbyte` preserves the serialized payload as bytes.

With `archive=false`, a successfully loaded staging file is deleted. With it enabled, the file is moved under the archive prefix. A staged file alone does not prove that COPY completed.

The runtime commits offsets on read. A COPY failure that outlasts plugin retries is logged and is not replayed by the runtime. A retry after an uncertain load can duplicate rows. See the [source reference](https://github.com/apache/iggy/blob/server-0.10.0/core/connectors/sinks/redshift_sink/README.md).
