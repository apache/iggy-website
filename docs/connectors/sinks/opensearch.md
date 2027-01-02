# OpenSearch Sink

> Index messages from Iggy streams into an OpenSearch index or alias with the bulk API, at most once or at least once.

Rendered page: https://iggy.apache.org/docs/connectors/sinks/opensearch/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sinks/opensearch.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The OpenSearch sink connector consumes messages from Iggy streams and indexes them into an OpenSearch index or alias with the `_bulk` API. Document IDs are deterministic, so a replayed message overwrites itself in the same concrete index, unless a transform computes the `document_id_field` value. The sink supports both of the runtime's delivery guarantees. It is tested against OpenSearch 3.8. This page is a summary. The [sink README](https://github.com/apache/iggy-connectors/tree/master/sinks/opensearch_sink) is the full reference.

## Configuration

Use the broker credentials and runtime setup from the [sink guide](https://iggy.apache.org/docs/connectors/sinks/sink/#configuration), but not its Apache Iggy 0.10.0 checkout, which does not contain this plugin. From the root of an [apache/iggy-connectors](https://github.com/apache/iggy-connectors) checkout, build the plugin and the runtime together so that both come from one revision:

```bash
cargo build --release -p iggy-connectors -p iggy_connector_opensearch_sink
```

For a local OpenSearch without security, for testing only:

```bash
docker run -d --name iggy-opensearch -p 127.0.0.1:9200:9200 \
  -e discovery.type=single-node \
  -e DISABLE_SECURITY_PLUGIN=true \
  -e DISABLE_INSTALL_DEMO_CONFIG=true \
  opensearchproject/opensearch:3.8.0
until curl --silent --fail http://localhost:9200/_cluster/health; do sleep 2; done
```

Save this connector file in the runtime's connector directory:

```toml
type = "sink"
key = "opensearch"
enabled = true
version = 0
name = "OpenSearch sink"
path = "target/release/libiggy_connector_opensearch_sink"

[[streams]]
stream = "example_stream"
topics = ["example_topic"]
schema = "json"
batch_length = 1000
consumer_group = "opensearch_sink_connector"

[plugin_config]
url = "http://localhost:9200"
index = "iggy_messages"
create_index_if_not_exists = true
include_metadata = true
```

Unknown keys and values of the wrong type fail config parsing, so a misspelled option is not silently ignored. A duration that does not parse is the exception: `timeout`, `retry_delay` or `max_retry_delay` then becomes `1s`, and the sink only logs a warning.

For a cluster with the security plugin, use `https://` and Basic authentication. Basic authentication sends the password with every request, so use `https://` for any host other than loopback. The sink logs a warning when credentials are configured with `http://`, or with no scheme, for such a host. `tls_ca_cert_path` is needed only when the cluster's certificate is signed by a private CA:

```toml
[plugin_config]
url = "https://opensearch.example.com:9200"
index = "iggy_messages"
username = "iggy_sink"
password = "change-me"
tls_ca_cert_path = "/etc/iggy/opensearch-ca.pem"
```

### Plugin config options

| Option | Default | Description |
| ------ | ------- | ----------- |
| `url` | required | Base URL. A path is kept as the base for every request, so a reverse-proxy subpath works. A URL without a scheme is treated as `http://`. Credentials in the URL are rejected, and so is any URL that contains `@` (write a literal one in a base path as `%40`) |
| `index` | required | Target index or alias. Wildcards, comma lists and date math fail validation. A data stream is not supported |
| `username` / `password` | none | HTTP Basic authentication. Both or neither. An environment override parses a password that looks like a number, so `0123` becomes `123`: set such a password in the TOML file as a quoted string. AWS SigV4, as used by Amazon OpenSearch Service and OpenSearch Serverless, is not supported |
| `tls_ca_cert_path` | none | PEM file of extra CA certificates to trust for an `https://` URL. The hostname is still verified, and OpenSearch's demo certificate names only `node-0.example.com`, `localhost`, `127.0.0.1` and `::1`. There is no option to accept any certificate |
| `document_id_field` | none | Top-level field of a JSON object payload that supplies the document `_id`: a string, integer or boolean. Without it, the `_id` is generated |
| `create_index_if_not_exists` | `true` | Create a missing index at startup. When `false`, a missing index or alias fails startup |
| `index_mapping` | none | Body of the create-index request (`mappings`, `settings`). Applies only to an index the sink creates |
| `include_metadata` | `true` | Add `iggy_*` provenance fields to each document |
| `batch_size` | `1000` | Maximum documents per `_bulk` request |
| `max_bulk_bytes` | `5242880` | Maximum bytes per `_bulk` request. Keep it below the cluster's `http.max_content_length` |
| `timeout` | `"30s"` | Timeout per request, including reading the response. Values under 1s become 1s |
| `refresh` | unset (OpenSearch's default, `false`) | Bulk `refresh` parameter: `"false"`, `"true"` or `"wait_for"` |
| `max_retries` | `3` | Transient retries for a bulk request after the first attempt |
| `retry_delay` / `max_retry_delay` | `"500ms"` / `"5s"` | Exponential backoff bounds for bulk and startup retries |
| `max_open_retries` | `5` | Transient retries for each startup request after the first attempt |
| `verbose_logging` | `false` | Log per-batch counts at info instead of debug |

A request closes at whichever of `batch_size` and `max_bulk_bytes` it reaches first, and the stream's `batch_length` caps it too. With the defaults, an unreachable cluster can hold startup for about 3 minutes and each bulk request for about 2 minutes, and the runtime opens its sinks one at a time.

A document larger than `max_bulk_bytes` is sent in a request of its own. One larger than the cluster's `http.max_content_length` (100 MiB by default, 10 MiB on some managed clusters) gets a 413 at any `max_bulk_bytes`. The document is larger than the message: the sink adds the `iggy_*` metadata and headers, and base64-encodes a raw payload that is not JSON. So raise that limit, or shrink the payload or set `include_metadata = false`. [Delivery semantics](https://iggy.apache.org/docs/connectors/sinks/opensearch/#delivery-semantics) covers what happens to the document that got the 413.

With the security plugin enabled, the user needs `cluster_composite_ops` at cluster scope, plus `crud` and `indices:admin/get` on the index pattern, and `create_index` there when the sink has to create the index. For an alias, a pattern that matches the alias name is enough, before and after a rollover. `cluster:monitor/health` is not required: a 403 on the startup health check only logs a warning, while a 401 fails startup.

## Payload handling

| Payload | Document |
| ------- | -------- |
| JSON object | The object itself |
| JSON array or scalar | `{"value": ...}` |
| Raw bytes that parse as JSON | As for JSON, with the exceptions below |
| Other raw bytes | `{"data": "<base64>", "data_type": "raw", "data_encoding": "base64"}` |
| Proto text holding a JSON document | As for JSON |
| Text, or other Proto text | `{"text": "...", "data_type": "text"}` |

A raw JSON payload is written with each number as the producer sent it and the keys of each object sorted, and a repeated key keeps its last value. OpenSearch still rejects a number that the type of its field cannot hold, such as `1e400`, and with its default `index.mapping.depth.limit` a document nested deeper than 20 levels. Raw JSON nested deeper than 127 levels, or holding a lone surrogate escape such as `\ud800`, is indexed as base64.

FlatBuffer and Avro payloads are dropped and counted as errors, as is a JSON object payload whose `document_id_field` value is `null`, an array, an object, a number with a fraction or an exponent (such as `1.5`, `1e2` or `1.0`), empty, only whitespace or over 512 bytes. The rest of the batch is still indexed.

With `include_metadata = true`, the sink writes `iggy_message_id`, `iggy_offset`, `iggy_stream`, `iggy_topic`, `iggy_partition`, `iggy_checksum`, `iggy_timestamp`, `iggy_origin_timestamp` and `iggy_ingested_at`, replacing payload fields of the same name. `iggy_timestamp` and `iggy_origin_timestamp` are microseconds since the Unix epoch, while `iggy_ingested_at` is milliseconds. Message headers go under `iggy_headers`, and a top-level payload key that continues one of these field names with a dot, such as `iggy_headers.trace`, is removed, since OpenSearch reads the dot as a path into that field. To keep such a value, have the producer send it under another name. When the sink creates the index, it adds dynamic templates that keep header values and the sink's string fields mapped as strings, so a value that looks like a date does not break later ones. The same holds for a value that looks like a number when `index_mapping` enables numeric detection. These templates take precedence over yours for `iggy_stream`, `iggy_topic`, `iggy_message_id` and `iggy_checksum`, unless your template uses the same name, such as `iggy_stream_string`.

## Document IDs

With `document_id_field`, the field's value becomes the `_id`. Otherwise the sink hashes the stream, topic, partition, offset and message ID into a fixed-length `_id` prefixed `iggy_`. As the `_id`, a number with a fraction or an exponent is not accepted, `1.0` included, so have a producer that writes whole numbers as floats send the key as an integer or a string. Only a JSON object supplies the field: a JSON payload that is an object, or a raw or Proto payload that parses to one. The fields the sink wraps other payloads in (`value`, `data`, `data_type`, `data_encoding` and `text`) never do. A message without the field, or whose payload is not a JSON object, gets the generated `_id` too. Bulk `index` replaces a document with the same `_id`, so a replayed or redelivered message overwrites itself instead of duplicating.

With `document_id_field`, a message overwrites itself only if the field holds the same value each time the message is processed. The runtime runs the sink's [transforms](https://iggy.apache.org/docs/connectors/transforms.md) again on a redelivered or replayed message, so a field that a transform fills with a computed value, such as `uuid_v7`, gives a new `_id` and another document. Name a field the producer sends and no transform computes, or leave `document_id_field` unset.

Replaying an older message also overwrites a newer document that has the same `_id`.

When several messages of one batch have the same `_id`, the sink sends every one in message order, so the last message's content stays and each write raises the document's `_version`. A key that changes often therefore costs one write for each message. A rejected message fails the call whichever copy it is. When a copy is rejected with a 429 or a 5xx, the sink sends it again with the later copies of its `_id` that were written, which raises `_version` again.

A failed call can leave the document with an older copy's content: at least once the runtime redelivers the batch after a transient failure, which writes every copy again, while a permanent one stops the topic until its cause is fixed (see [Delivery semantics](https://iggy.apache.org/docs/connectors/sinks/opensearch/#delivery-semantics)), and at most once it stays until a newer message is written.

The order relies on OpenSearch running the writes of one request to one shard in the order sent. OpenSearch does not document that, so with `document_id_field` the sink checks the `_seq_no` values of every response and sends the request again when the copies of an `_id` in one index are not in order. A response without `_seq_no` for a repeated `_id` cannot be checked and is a permanent failure. It breaks when an ingest pipeline rewrites `_id`, `_routing` or `_index`.

That order holds for requests the sink got an answer to. A bulk request that the sink retried or gave up on, after a timeout, a dropped connection or a proxy error, can still reach OpenSearch after a later request, of the same batch or a later one, wrote a newer value for the same `document_id_field` value. Bulk `index` is last write wins, so the late request puts the older value back, and the sink reports no error. A generated `_id` belongs to one message, so there a late request rewrites the same message. What can go back is whatever differs between two times the message is processed: `iggy_ingested_at`, when the sink writes it, and any value a transform takes from the clock or generates at random, such as `timestamp_millis` or `uuid_v7`. A longer `timeout` makes a late request rarer, and only leaving `document_id_field` unset rules out an older message replacing a newer one.

An `_id` is unique only within one concrete index. When the write index of an alias changes between two writes of the same `_id`, the alias can return both copies.

## Aliases and rollover

`index` can name an alias. The sink writes through it but never creates an alias or its backing indices. With `create_index_if_not_exists = true` and no alias yet, it creates a plain index under that name, which cannot be rolled over. To use a rolling alias:

- Create an index template for the backing indices before the first one exists. It must carry what `index_mapping` would, plus the metadata templates shown in the [sink README](https://github.com/apache/iggy-connectors/tree/master/sinks/opensearch_sink#metadata), since the sink applies them only to an index it creates.
- Create the first backing index, for example `orders-000001`, with the alias marked `"is_write_index": true`.
- Set `create_index_if_not_exists = false`, so that a missing alias fails startup.

Without a write index, OpenSearch rejects every document once the alias spans several indices, while startup still succeeds. Mark the write index even when the alias has a single index, since a rollover otherwise moves the alias to the new index and searches through it lose the older documents. The [sink README](https://github.com/apache/iggy-connectors/tree/master/sinks/opensearch_sink#aliases-and-rollover) has the full steps, including ISM rollover, [moving an existing index behind an alias](https://github.com/apache/iggy-connectors/tree/master/sinks/opensearch_sink#moving-an-existing-index-behind-the-alias), and [deduplicating at query time](https://github.com/apache/iggy-connectors/tree/master/sinks/opensearch_sink#duplicate-ids-across-backing-indices). Moving an existing index stops the sink for the whole migration.

## Delivery semantics

The sink reads the per-document results of every `_bulk` response, so one bad document does not cost the rest. HTTP 429, 5xx, client-side timeouts, refused connections and malformed responses are transient and retried up to `max_retries`, with only the documents still failing resent, plus the later copies of their `_id` that were written. An integer-seconds `Retry-After` on a 429 answer to a whole bulk request can lengthen the backoff, up to `max_retry_delay`, but never shorten it. A cluster that asks for a wait longer than `max_retry_delay` is retried sooner than it asked, so raise `max_retry_delay`, `max_retries` or both to cover the rate-limit windows you expect. Other failures, such as a mapping conflict, an index write block, 401, 403 or 413, are permanent and not retried. A document that an ingest pipeline's `drop` processor discards is permanent too: OpenSearch reports it without an error, and the sink does not count it as indexed. At most once, a call with a discarded document still indexes the rest of its batch and counts once in the runtime's `/stats` `errors`, like any failed call. At least once, the first discarded document stops the delivery of the topic, and a restart does not help, since the pipeline discards it again: change the pipeline so that it keeps the document, or move the consumer offset past it. A pipeline that discards documents on purpose therefore does not fit this sink, so leave those messages out at the producer.

**At most once (the default), a failed batch is lost.** The runtime has already committed the offset. The failed call counts in the runtime's `/stats` `errors`, the connector keeps running, and the sink logs one error with the stream, topic, partition and the offsets it did not index. Alert on `/stats` `errors`.

**At least once, no message is skipped.** Add a `[delivery]` table to the connector file:

```toml
[delivery]
guarantee = "at_least_once"
```

The sink then fails the call whenever any document was not indexed, and the runtime hands the batch over again. A transient failure is retried until it clears. When `retry_max_attempts` is set in the `[delivery]` table and runs out, the delivery of that topic stops. A call with both a transient and a permanent failure counts as transient, so it is retried until only the permanent one is left. A malformed `_bulk` response, such as a misbehaving proxy may return, is transient too, so it is retried without end unless `retry_max_attempts` is set. That includes one from a proxy that strips the `result` of each item, which the sink needs to tell an indexed document from a discarded one. A permanent failure, or a record the sink cannot index, stops the delivery of that topic. In the runtime's `/stats` `errors`, a failed call counts once however often the sink retried inside it, and each failed redelivery counts again.

A stopped delivery shows on `GET /sinks/{key}` as `"status": "error"` with a `last_error`, so alert on that status. It does not resume on its own. Fix the cause and restart the sink, for example with `POST /sinks/{key}/restart`. A record the sink can never index stops it again at the same message, and `invalid_messages = "skip"` in the same table does not cover it, since that covers only messages the runtime cannot hand over. Move the consumer offset past such a record with `iggy consumer-offset set`, as the runtime's [sink delivery guarantees](https://github.com/apache/iggy-connectors/blob/master/runtime/README.md#sink-delivery-guarantees) describe.

A failure at startup, such as an unreachable cluster or a missing index with `create_index_if_not_exists = false`, gives the connector `"status": "error"` on `GET /sinks/{key}` in both modes. The sink logs the cause as `Failed to open OpenSearch sink connector with ID: <id>: <cause>`.
