# Runtime

> How the connector runtime loads plugins, resolves its configuration, and manages connector lifecycles.

Rendered page: https://iggy.apache.org/docs/connectors/runtime/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/runtime.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

Runtime is responsible for managing the lifecycle of the connectors and providing the necessary infrastructure for the connectors to run.

The runtime uses a shared [Tokio runtime](https://tokio.rs) for its connector-management and forwarding tasks. Each loaded plugin library also has an SDK Tokio runtime shared by its instances. Additionally, it has built-in support for logging via [tracing](https://docs.rs/tracing/latest/tracing/) crate.

The connector are implemented as Rust libraries, and these are loaded dynamically during the runtime initialization process.

Internally, [dlopen2](https://github.com/OpenByteDev/dlopen2) loads plugin libraries and resolves their C FFI symbols. Plugins execute inside the runtime process.

By default, runtime will look for the configuration file, to decide which connectors to load and how to configure them.

Set the broker credentials and connector configuration directory before starting the runtime. The embedded default has an empty connector directory and cannot start unchanged. For a complete setup, follow the [quick start](https://iggy.apache.org/docs/connectors/introduction/#quick-start).

## Docker images

The [`apache/iggy-connect:0.6.0` image](https://hub.docker.com/r/apache/iggy-connect) contains only the runtime. The next stable release, planned for **0.7.0**, moves `latest` to the fat image. Edge builds leave `latest` unchanged.

- `edge` bundles all sink and source plugins. From 0.7.0, the plan is for `latest` and version tags such as `0.7.0` to do the same.
- `edge-slim` contains only the runtime. If you mount your own plugins, use `latest-slim` or a versioned tag such as `0.7.0-slim` once available.

Both rolling tags refresh when a merge to `master` changes the image inputs. The default (fat) image stores plugins in `/usr/local/lib`. For example, set `path = "libiggy_connector_stdout_sink"` in the Stdout sink configuration. The runtime finds the library and adds the `.so` extension.

Follow the [Docker quick start](https://iggy.apache.org/docs/connectors/introduction/#run-the-fat-image) to send messages from the bundled Random source to the Stdout sink. To list the plugins in an image, run `docker run --rm --entrypoint ls apache/iggy-connect:edge /usr/local/lib`.

Some plugins require additional software. For example, the [Oracle XStream source](https://iggy.apache.org/docs/connectors/sources/oracle_xstream.md) still needs an Oracle client supplied by the operator.

## How configuration is resolved

- The configuration file path defaults to `runtime/config.toml` relative to the working directory. Override it with `IGGY_CONNECTORS_CONFIG_PATH`.
- A default configuration is embedded in the binary and always merged as the base, so omitted settings inherit its values. A local provider still needs a nonempty `connectors.config_dir`.
- On startup the runtime loads environment variables from the first `.env` file found in the working directory or its parents, or from the file pointed to by `IGGY_CONNECTORS_ENV_PATH`.
- Supported scalar fields and indexed list entries can be overridden by environment variables using the `IGGY_CONNECTORS_<SECTION>_<KEY>` convention (nested keys joined by underscores), e.g. `IGGY_CONNECTORS_IGGY_USERNAME` or `IGGY_CONNECTORS_HTTP_ADDRESS`.

Run `iggy-connectors --list-config-env-vars` to print the supported names and templates, then exit before dotenv and configuration loading, runtime creation, plugin loading, or other startup activity. The output is sorted and uses these placeholders:

- `<N>` is a vector index from `0` through `255` for connector stream fields. Whole-value vectors are listed once without a placeholder.
- `<KEY>` is the configured connector key, uppercased. These per-connector overrides are available only with the local configuration provider.
- `<FIELD>` sets one lowercased top-level plugin configuration key. Underscores are preserved (`A_B` becomes `a_b`, not nested `a.b`), and nested plugin configuration keys cannot be set through environment variables. `FORMAT` is reserved and is listed separately as `..._PLUGIN_CONFIG_FORMAT`. The passthrough template does not guarantee that a plugin accepts every field.

## How plugins are resolved

The `path` field of a connector configuration accepts both `plugin.so` and `plugin` - the OS-specific extension (`.so` / `.dylib` / `.dll`) is appended when missing. Absolute paths are checked at the literal location. Relative paths are searched in order:

1. Literal path (relative to the working directory)
2. Directory of the runtime binary (filename only)
3. Current working directory (filename only)
4. `/usr/lib`, `/usr/lib64`, `/lib`, `/lib64`, `/usr/local/lib`, `/usr/local/lib64`

To require your own plugin, set an absolute path inside the container. For example, if the mount is missing, `path = "/plugins/libiggy_connector_stdout_sink.so"` fails to load. With `path = "plugins/libiggy_connector_stdout_sink.so"`, the search continues and can load the copy in the fat image.

A connector whose plugin cannot be resolved or loaded is surfaced with the `Error` status via the HTTP API instead of blocking the remaining connectors. A plugin built with an SDK of another plugin interface version is refused the same way. One built before the SDK reported that version still loads, with a warning to rebuild it, as long as it exports all required FFI symbols.

## Shutdown

SIGTERM or SIGINT stops every connector and closes its plugin, then the runtime exits with status 0. The runtime listens for both from before it opens the first plugin. A signal during the startup lets the plugins that are opening finish, skips the connectors not opened yet, and then stops the rest like any other shutdown.

During the shutdown a restart through the HTTP API is refused with `503 Service Unavailable` and the error code `shutting_down`, so no connector starts again after the shutdown stopped it.

Any SIGINT during the shutdown (whether shutdown began from SIGINT or SIGTERM) ends a shutdown that hangs at once, with status 130 and without closing the remaining connectors. A second SIGTERM is logged and the shutdown goes on, because an orchestrator sends SIGKILL itself when its grace period ends.

A sink stops at a shutdown or a restart only once the plugin call of each of its consume tasks has returned and each consumer has shut down, and only then is its plugin closed. The wait has no limit, because the runtime cannot interrupt a plugin call, and a plugin closed before it would refuse the batch that the task still holds. While it waits the sink is listed as `stopping`, and the runtime logs a warning each time the longest shutdown of its consumers passes, about 70 seconds with the default `max_wait`. All sinks and sources stop at the same time during shutdown. Give an orchestrator a grace period that covers the whole stop: the slowest connector's full teardown, whether a source's in-flight send or state save with its retries and plugin close, or a sink's in-flight plugin call (such as a slow delivery with its retries), its final flush, its final offset stores (up to one 30-second deadline), its consumer shutdown (about 70 seconds with the default `max_wait`), and its plugin close. At most once, the consumer shutdown also moves the offset of each partition back over the messages that the consumer held, one partition after another and each under its own request deadline of up to 30 seconds, so the rewinds of three partitions alone can outlast the 70-second warning interval. Allow 30 seconds more for each partition that an at-most-once sink consumes. A SIGKILL before that completes leaves at-most-once consumers without their offset rewind and skips messages they already read.

A source stop first removes the sender of the source, and the runtime takes batches from the plugin until then. A batch that the plugin hands over after that is refused, and the plugin gets a NACK for it, since nothing sent it. The stop then waits until the forwarding task has sent the batches it took, tried to save their state and handed the plugin the ACK or NACK of each, and only then closes the plugin, so the plugin gets the real result of the batch in flight. A save that fails does not hold the stop, so `stopped` does not mean that the checkpoint of the last batch was saved: the plugin got a NACK for that batch, and the next instance starts from the last saved state. The wait has no limit either, because a send or a state save that is cut off can still change the topic or the state after the next instance started. While it waits the source is listed as `stopping`, and the runtime logs a warning every 5 seconds. At startup the runtime opens plugins one at a time before the HTTP API starts, so a slow plugin delays startup of the API and the other connectors. On restarts, plugins open and close on the blocking pool so a slow plugin does not hold up the HTTP API or other connectors. A panic while the runtime forwards a batch of a source ends its forwarding. The source is then listed as `error`, with the panic in `last_error`, until it is restarted.

With at-most-once delivery the reads have already stored the offsets of the messages that a consumer holds, and its shutdown moves them back. If that fails, for example because the server cannot be reached, those messages are skipped. The sink then ends in `error` with a `last_error` that names the sink, stream, and topic, an error is counted, and a restart that stopped it answers `500 Internal Server Error` with `sink_stop_failed` instead of starting the sink again.

## Minimal configuration

The runtime opens two Iggy TCP clients, one for producers and one for consumers. Set credentials matching the broker and a connector configuration provider. Omitted settings use the embedded defaults, including file-based source state storage. Save this example as `connectors.toml` in the repository root and replace `path/to/connectors` with your connector configuration directory.

```toml
[iggy]
address = "localhost:8090"
username = "iggy"
password = "iggy"
token = "" # Personal Access Token (PAT) can be used instead of username and password

[iggy.tls] # Optional TLS configuration for Iggy TCP connection
enabled = false
ca_file = "core/certs/iggy_ca_cert.pem"
domain = "" # Optional domain for TLS connection

[state]
path = "local_state"

[connectors]
config_type = "local"
config_dir = "path/to/connectors"
```

Start it from the repository root:

```bash
IGGY_CONNECTORS_CONFIG_PATH=connectors.toml cargo run --bin iggy-connectors
```

Beyond these sections, the runtime configuration also supports `[http]` for the HTTP API (see below), and `[telemetry]`, `[logging]`, and `[http.metrics]` covered on the **[Observability page](https://iggy.apache.org/docs/connectors/observability.md)**.

## State storage

Source plugins supply optional checkpoint bytes. The default `file` backend writes them to `{state.path}/source_{key}.state` using a temporary file, file synchronization and atomic rename. On Unix, it also synchronizes the parent directory. The runtime stores these bytes unchanged. The SDK provides MessagePack serialization helpers.

To use an HTTP state server, replace the `[state]` section above and add:

```toml
[state]
storage = "http"

[state.http]
url = "http://127.0.0.1:8080/connectors/state"
load_method = "get"
save_method = "put"
timeout = "5s"

[state.http.request_headers]
authorization = "Bearer your-state-api-token"

[state.http.retry]
enabled = true
max_attempts = 4
initial_backoff = "200ms"
max_backoff = "2s"
backoff_multiplier = 2
```

The runtime appends `source_{key}` as a URL path segment, preserving any query string. URL query values are redacted from runtime configuration logs and transport errors. Static request headers are passed to the state server. Configure this map in TOML. The other state settings support environment overrides such as `IGGY_CONNECTORS_STATE_STORAGE` and `IGGY_CONNECTORS_STATE_HTTP_URL`.

The HTTP server must implement this checkpoint contract:

- Load uses `GET` by default, or `POST`. Return `200` with the stored bytes and a strong `ETag`, or `404` when no state exists. An empty `200` body is valid state.
- Save uses `PUT` by default, or `POST`/`PATCH`, with `Content-Type: application/octet-stream`. Atomically enforce `If-Match` for a known ETag or `If-None-Match: *` for a new checkpoint. Successful `200`, `201` or `204` responses must include the new strong `ETag`.
- Each logical save has an `Idempotency-Key`, reused across retries and resolution of an uncertain write. Only a save that the recovery below still could not settle when its wait budget ends goes out once more under a new key. The server must replay the original outcome for that key without applying the write again.
- `If-Match`, `If-None-Match`, `Idempotency-Key` and `Content-Type` are managed by the runtime and cannot be overridden in `request_headers`.

Timeouts, connection failures, `408`, `425`, `429` and `5xx` responses are retried. `max_attempts` counts retries after the first request, so the default 4 allows up to 5 requests for one attempt of a save. The recovery of a `412` or `409` described below has a wait budget of its own, so one save can send more requests than that. Integer-seconds `Retry-After` values are honored up to `max_backoff`. Other save failures, including version conflicts or missing ETags, latch the provider: further saves fail until the connector restarts. A failed load that a save runs first latches it too. An HTTP state-load failure while an enabled source starts aborts runtime startup.

A `412` or `409` that answers a repeat of a save whose earlier try reached the server without a final answer is not a conflict yet, since that try may have stored the state or may still run. A refused connection sends nothing, so it does not count as such a try. The runtime then loads the stored state. If it still holds the version the save expects, the earlier try has not committed yet; the runtime waits within a bounded budget while repeating the save with the same key, and if the version is still unchanged once that wait ends, repeats it under a new key before returning a transient failure. No repeat goes out before the time that the `Retry-After` of the last refusal allows, capped at `max_backoff`, even after the budget ends, under the new key or in a later attempt. If the version changed and holds the bytes of the save, the save is done. Anything else latches. A server may answer `409` to a repeat that arrives while the first request with its key still runs. Once a repeated save is confirmed before a batch is sent, a save of the same bytes after that batch sends no second write. A later batch writes again. On a source restart within the same runtime process, a save that is still pending passes in memory to the next instance, also from a latched provider, which settles it before loading the state. Until it settles, the load fails: with a transient error while the save may still run, and with a permanent error when the server refuses the repeat for another reason than a version conflict or the stored state cannot be read. Only a version conflict drops the save and lets the instance load the stored state. A load that fails ends the restart before the plugin opens, with `500 Internal Server Error` and `connector_start_failed`, and leaves the source in `error`. Restart it again once the save settled. If the state server always refuses the pending save, for example with `413`, every connector restart fails and the save never settles. Fix the refusal on the server before retrying the restart, or restart the runtime process, which discards every pending save. This handover does not survive a runtime process restart: a new process loads the old version, and if a late save from the previous process commits afterward, the next save gets `412` and latches.

The runtime forwards a source batch to Iggy, saves its optional checkpoint, then acknowledges the batch to the plugin. A failed send or checkpoint save produces a negative acknowledgement. A source whose checkpoint save failed is listed as `error` until a later save succeeds (including the save of a batch without messages) or an acknowledged batch sends messages without a saved checkpoint. An error from a failed send clears only with a batch whose messages went out, also when a checkpoint save failed after the send. Remote checkpoint durability depends on the state server. Connector lifecycle operations do not delete remote state.

## Configuration Providers

The runtime supports two types of configuration providers for managing connector configurations:

### Local File Provider

The default configuration provider reads connector configurations from local files. Each connector (source or sink) is configured in its own separate file within the directory specified by `connectors.config_dir`. An empty `config_dir` is a fatal startup error. A missing directory is created automatically with a warning, and no connectors are loaded from it.

```toml
[connectors]
config_type = "local"
config_dir = "path/to/connectors"
```

Additional mechanics of the local provider:

- Only `*.toml` files directly inside the directory are loaded - hidden files (starting with `.`) and `Cargo.toml` are skipped.
- Multiple files sharing the same connector `key` form a version history (each file carries its own `version`). The active version of each connector is persisted in `{config_dir}/.active_versions.toml` and can be selected via the HTTP API. Without a saved selection, the highest version is used. Changing this selection does not update a running connector. The selected version runs after the next connector restart or process startup.
- If `.active_versions.toml` cannot be read or parsed, startup and connector restarts fall back to the highest version of each connector, but `PUT /{sinks|sources}/{key}/configs/active` and `DELETE /{sinks|sources}/{key}/configs` fail without changing anything, so they cannot overwrite the selections of other connectors. Repair or remove the file before you retry those requests.
- On Unix, the provider syncs the directory after each change. If that sync fails after the new file is in place, the API answers `500 Internal Server Error` although the change is stored: `POST /{sinks|sources}/{key}/configs` has added the new version, and a delete has removed its version. A retry of the same request then adds another version or deletes another one, so list the stored versions with `GET /{sinks|sources}/{key}/configs` before you retry. A delete whose selection change cannot be saved puts the previous selection back.
- Top-level `plugin_config` fields can be overridden per connector via environment variables using the `IGGY_CONNECTORS_{SINK|SOURCE}_{KEY}_PLUGIN_CONFIG_<FIELD>` convention, e.g. `IGGY_CONNECTORS_SINK_QUICKWIT_PLUGIN_CONFIG_URL`.

### HTTP Configuration Provider

The HTTP configuration provider allows the runtime to fetch connector configurations from a remote HTTP/REST API. The provider fetches active configurations at startup and handles configuration operations requested through the runtime API. It does not periodically poll for remote changes.

```toml
[connectors]
config_type = "http"
base_url = "http://localhost:8080/api"
timeout = "10s"

[connectors.request_headers]
api-key = "your-api-key"

[connectors.retry]
enabled = true
max_attempts = 3 # Retries after the first request, up to four requests total
initial_backoff = "1 s"
max_backoff = "30 s"
backoff_multiplier = 2

[connectors.url_templates]
# Optional: Customize URL templates for specific operations
# If not specified, default RESTful URL patterns are used
create_sink = "/sinks/{key}/configs"
create_source = "/sources/{key}/configs"
get_active_configs = "/configs/active"

[connectors.response]
# Optional: Extract data from nested response structures
data_path = "data"        # Path to data in response (e.g., {"data": {...}})
error_path = "error"      # Path to error in response (e.g., {"error": "..."})
```

#### Configuration Options

- **base_url** (required): Base URL of the configuration API endpoint
- **timeout** (optional): HTTP request timeout (default: 10s)
- **request_headers** (optional): Custom headers to include in all HTTP requests (e.g., authentication headers)
- **url_templates** (optional): Custom URL templates for API endpoints. Supports variable substitution with `{key}` and `{version}` placeholders.
- **response.data_path** (optional): Dot-separated object keys or numeric array indexes used to extract data (e.g., `data.config` or `data.0`).
- **response.error_path** (optional): A path with the same syntax. Any non-null value at this path is treated as an error, including `false` or an empty string.

#### Default URL Templates

If not customized, the HTTP provider uses the following RESTful URL patterns:

- Create sink config: `POST {base_url}/sinks/{key}/configs`
- Create source config: `POST {base_url}/sources/{key}/configs`
- Get active configs: `GET {base_url}/configs/active`
- Get active versions: `GET {base_url}/configs/active/versions`
- Set active sink version: `PUT {base_url}/sinks/{key}/configs/active`
- Set active source version: `PUT {base_url}/sources/{key}/configs/active`
- Get sink configs: `GET {base_url}/sinks/{key}/configs`
- Get sink config by version: `GET {base_url}/sinks/{key}/configs/{version}`
- Get active sink config: `GET {base_url}/sinks/{key}/configs/active`
- Get source configs: `GET {base_url}/sources/{key}/configs`
- Get source config by version: `GET {base_url}/sources/{key}/configs/{version}`
- Get active source config: `GET {base_url}/sources/{key}/configs/active`
- Delete sink config: `DELETE {base_url}/sinks/{key}/configs`
- Delete source config: `DELETE {base_url}/sources/{key}/configs`

The HTTP provider expects the remote API to implement these endpoints and return connector configuration data in the same format as used by the local provider.

Each create request carries an `Idempotency-Key` header with a new random value, and every retry of that request repeats the same value. A config server that saved the config but lost its reply can answer a repeated key with the config it saved, instead of saving it again as another version. A server that ignores the header saves one version for every attempt. The runtime sets this header itself, so an `Idempotency-Key` in `request_headers` does not apply to create requests.

## HTTP API

Connector runtime has an HTTP API which is **enabled by default** at `127.0.0.1:8081`. It can be disabled by setting the `enabled` flag to `false` in the `[http]` section.

When `api_key` is set, every request must carry it in the `api-key` header - except `GET /` and `GET /health`, which stay public. An empty key disables authentication. Configuration endpoints return plugin credentials and accept configuration changes, so set an API key before exposing this API to other hosts. Enable TLS or use a trusted TLS proxy for remote access.

```toml
[http] # Optional HTTP API configuration
enabled = true
address = "127.0.0.1:8081"
api_key = "" # Optional API key for authentication to be passed as `api-key` header

[http.cors] # Optional CORS configuration for HTTP API
enabled = false
allowed_methods = ["GET", "POST", "PUT", "DELETE"]
allowed_origins = ["*"]
allowed_headers = ["content-type"]
exposed_headers = [""]
allow_credentials = false
allow_private_network = false

[http.metrics] # Optional Prometheus metrics endpoint (see the Observability page)
enabled = false
endpoint = "/metrics"

[http.tls] # Optional TLS configuration for HTTP API
enabled = false
cert_file = "core/certs/iggy_cert.pem"
key_file = "core/certs/iggy_key.pem"
```

With `[http.tls]` enabled, `cert_file` and `key_file` must name regular files, or symbolic links to them. The runtime refuses a named pipe or another special file at startup, because a read from a pipe that has no writer cannot be cancelled and would keep the runtime from exiting after a shutdown signal.

When CORS is enabled, put `"*"` first in `allowed_origins` to allow every origin.
A wildcard after a specific origin fails startup. With `allow_credentials = true`, use explicit origins and headers.

If the connector exists but the requested configuration version does not, the API returns
`404 Not Found` with `sink_config_not_found` or `source_config_not_found`.

A restart applies the `enabled` field of the configuration it starts from. With
`enabled = false` the connector stops and stays stopped, and `GET /sinks/{key}` or
`GET /sources/{key}` shows it as disabled. A connector that was disabled when the
runtime started is listed as stopped and disabled, but the runtime loads plugins
only when it starts, so a restart that enables it answers `409 Conflict` with
`plugin_not_loaded` until the runtime itself restarts. A connector whose plugin
loaded at startup keeps it loaded when a restart disables it, so a later restart
can enable it again. If the plugin failed to load at startup, a restart that
disables the connector succeeds, but a later restart that enables it answers
`409 Conflict` with `plugin_not_loaded` until the runtime itself restarts.

A restart reads the configuration and runs the checks of the runtime, which need
no connection, before it stops the running connector, so a configuration that
fails them leaves it running and answers `400 Bad Request` with
`invalid_configuration`. For a sink they cover no stream at all or a stream
without topics, empty or invalid stream, topic, or consumer group names, the
same stream and topic listed twice, `poll_interval`, out-of-range poll limits
(`max_wait`, `min_count`, or `batch_length`), invalid transforms, invalid Avro
schemas, or an invalid `[delivery]` setting. A plugin consumes the batches of
every entry under the same stream and topic, so it cannot keep two consumers of
one topic apart. For a source they cover no streams, an invalid `linger_time`,
invalid stream or topic names, invalid transforms, or invalid Avro schemas. The
runtime does not check `plugin_config`. The plugin reads it only when it opens
after the stop, so a value that the plugin refuses, such as one of the wrong
type, leaves the connector in `error` and the restart answers
`500 Internal Server Error` with `connector_start_failed`.
`POST /sinks/{key}/configs` and `POST /sources/{key}/configs` refuse the same
enabled configurations, and a connector that starts with one is listed as
`error`. A connector whose plugin did not load keeps its status and `last_error`
on a restart that keeps the connector enabled. A sink restart answers `500 Internal Server Error` with
`sink_stop_failed` naming the stopped sink when a consume task of that sink
ended abnormally or an at-most-once consumer failed to move its offsets back. A
plugin whose close fails is only logged as a warning, and the restart goes on. A
start that fails after the stop leaves the connector in `error`, with the reason
in `last_error`, and answers `500 Internal Server Error` with
`connector_start_failed` so callers can tell it apart from a pre-stop
`400 invalid_configuration` refusal. A restart of a connector that another
restart still runs for answers `409 Conflict` with `restart_in_progress`, so
repeat it once that restart ended to start from a newer configuration. A sink or
source restart runs to its end also when the client stops waiting for the
answer. A sink restart connects an Iggy client of its own, and that connect is
bounded and ends when a runtime shutdown begins. A source restart reuses the
producer client of the runtime, so neither applies to it, and a shutdown waits
until its producer setup ends.

The HTTP API exposes these endpoints.

- `GET /`: welcome message.
- `GET /health`: process liveness response. It does not check connector health. Inspect `/stats`, `/sources` or `/sinks` for connector status.
- `GET /stats`: runtime statistics (process info plus per-connector status and message counters).
- `GET /metrics`: Prometheus metrics, available when `[http.metrics]` is enabled (path configurable via its `endpoint` key).
- `GET /sinks`: list of sinks.
- `GET /sinks/{key}`: sink details.
- `GET /sinks/{key}/configs`: list of configuration versions for the sink.
- `POST /sinks/{key}/configs`: add a new configuration version for the sink.
- `DELETE /sinks/{key}/configs`: delete one configuration version, chosen by the `version` query parameter or the locally saved active selection.
- `GET /sinks/{key}/configs/{version}`: configuration details for a specific version.
- `GET /sinks/{key}/configs/active`: active configuration details.
- `PUT /sinks/{key}/configs/active`: activate a specific configuration version for the sink.
- `GET /sinks/{key}/configs/plugin`: sink plugin config, including the optional `format` query parameter to specify the config format.
- `GET /sinks/{key}/transforms`: sink transforms to be applied to the fields.
- `POST /sinks/{key}/restart`: restart the sink connector.
- `GET /sources`: list of sources.
- `GET /sources/{key}`: source details.
- `GET /sources/{key}/configs`: list of configuration versions for the source.
- `POST /sources/{key}/configs`: add a new configuration version for the source.
- `DELETE /sources/{key}/configs`: delete one configuration version, chosen by the `version` query parameter or the locally saved active selection.
- `GET /sources/{key}/configs/{version}`: configuration details for a specific version.
- `GET /sources/{key}/configs/active`: active configuration details.
- `PUT /sources/{key}/configs/active`: activate a specific configuration version for the source.
- `GET /sources/{key}/configs/plugin`: source plugin config, including the optional `format` query parameter to specify the config format.
- `GET /sources/{key}/transforms`: source transforms to be applied to the fields.
- `POST /sources/{key}/restart`: restart the source connector.

## Deferred sink reads

Sink stream entries use `max_wait` and `min_count`. The default wait is one second and the minimum count is one. `batch_length` limits returned messages. A wait must be positive, and `min_count` must be from one through the batch length. The server can cap a requested wait.

```toml
[[streams]]
stream = "events"
topics = ["users"]
schema = "json"
batch_length = 1000
min_count = 1000
max_wait = "5s"
```

The sink starts processing when the read is ready, its byte budget is reached or the wait ends. Replace the old `poll_interval` field. A sink that still supplies it fails to start, even when `max_wait` is also present.

By default the runtime selects `CommitPolicy::OnRead`. Offsets can advance before a plugin finishes its callback. A failed sink callback is recorded and does not cause the runtime to replay that batch. Deferred reads change waiting and batching, not this delivery guarantee. A partition whose messages the server cannot read from tiered storage stops the delivery of its topic with an error under either guarantee, since no retry changes such a read. Restart the sink once the storage serves them again. A `[delivery]` table with `guarantee = "at_least_once"` makes a sink deliver at least once instead, as the runtime's [sink delivery guarantees](https://github.com/apache/iggy-connectors/blob/master/runtime/README.md#sink-delivery-guarantees) describe. Its waits `flush_interval`, `retry_initial_backoff` and `retry_max_backoff` accept at most 24 hours, so a sink with a longer one fails to start, and a restart to such a configuration answers `400 Bad Request` with `invalid_configuration`. The failed `consume` and `flush` calls of a partition count together against its `retry_max_attempts`, until a flush proves the message that failed.

## Exactly-once sources

`exactly_once=true` enables producer batch identity for a source. The plugin must reproduce the same messages from its saved state. The runtime stores producer ID, epoch, sequence and partition with the plugin checkpoint before sending.

```toml
exactly_once = true

[[streams]]
stream = "orders"
topic = "created"
schema = "json"
partition_id = 0
```

All batches go to one partition, zero when omitted. Each plugin batch is one request. `batch_length` and `linger_time` do not apply in this mode. Use a topic with `persisted` durability and upgrade every node and reader before enabling producer-aware batches.

The guarantee has limits. A partition retains five batches per producer, at most 4096 producers, and expires producers idle for 24 hours. A changed batch count, a changed partition, expired producer state, or more than five unsaved batches can cause duplicates after recovery. A batch whose save did not complete counts as unsaved, and so does a batch acknowledged without state, so a plugin that returns no state for more than four batches in a row can get duplicates after a crash. After a changed batch count, a crash before the next save can write every unsaved batch again. The plugin must return new checkpoint state often enough to preserve its replay position.

Turning the mode off preserves plugin state in the ordinary format after the next save. Before rolling back to an older runtime, disable it and wait for that save. Older runtimes do not understand the producer record. See [Idempotent producers](https://iggy.apache.org/docs/sdk/idempotent-producers.md).
