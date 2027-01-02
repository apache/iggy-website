# MQTT Sink

> Publish messages from Iggy streams to MQTT 3.1.1 or MQTT 5 brokers.

Rendered page: https://iggy.apache.org/docs/connectors/sinks/mqtt/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sinks/mqtt.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The MQTT sink publishes messages from Iggy streams to an MQTT broker. It supports MQTT 3.1.1 and MQTT 5, QoS 0, 1 and 2, TLS, and mutual TLS. It can send messages to one configured topic, build topics from Iggy stream and topic names, or select a topic for each message.

## Configuration

Use the [minimal runtime configuration](https://iggy.apache.org/docs/connectors/runtime/#minimal-configuration) with your Iggy server's address and credentials.
The runtime needs deferred polls (binary protocol 0.12.1). For local setup, run `./scripts/build-test-server.sh` from the connectors repository root to build `iggy-server` at the commit pinned in `Cargo.toml`.

From the root of your [apache/iggy-connectors](https://github.com/apache/iggy-connectors) checkout, build the runtime and MQTT sink plugin together:

```bash
cargo build --release -p iggy-connectors -p iggy_connector_mqtt_sink
```

Save a connector file in the runtime's configured connector directory. This example uses static topic routing and raw payloads:

```toml
type = "sink"
key = "mqtt"
enabled = true
version = 0
name = "MQTT sink"
path = "target/release/libiggy_connector_mqtt_sink"
plugin_config_format = "json"

[[streams]]
stream = "telemetry"
topics = ["events"]
schema = "raw"
batch_length = 100
max_wait = "1s"
min_count = 1
consumer_group = "mqtt_sink"

[plugin_config]
broker_url = "mqtt://127.0.0.1:1883"
protocol = "mqtt5"
topic_mode = "static"
topic = "iggy.messages"
qos = 1
skip_undeliverable_records = false
retain = false
```

Create the Iggy stream and topic before the runtime reads this connector file. For plain TCP, set `broker_url` to `mqtt://127.0.0.1:1883` or its equivalent `tcp://127.0.0.1:1883`. For TLS, use `mqtts://` or `ssl://`. Put credentials and MQTT options in separate fields, not in the URL. If the broker requires authentication, set both `username` and `password`.

The runtime can read a password from an environment override as a number or Boolean, which the sink rejects because it expects a string. If your password looks like a number or a Boolean, set it as a quoted string under `[plugin_config]` in the connector TOML file, for example `password = "123456"` or `password = "true"`. Remove the corresponding override, `IGGY_CONNECTORS_SINK_{KEY}_PLUGIN_CONFIG_PASSWORD`, where `{KEY}` is the uppercase connector key.

## Topic routing

The default `topic_mode` is `static`. In this mode, `topic` selects the output topic for every message. Static and template modes treat the Iggy payload as opaque. They do not forward Iggy headers to MQTT.

Use template mode to build the MQTT topic from the Iggy stream and topic names:

```toml
topic_mode = "template"
topic_template = "iggy/{stream}/{topic}"
```

Templates accept only `{stream}` and `{topic}`. The sink copies the names as written, including any braces in the names. The rendered topic cannot begin with `$` or contain `+` or `#`.

Use dynamic mode to select the topic for each message:

```toml
topic_mode = "dynamic"
fallback_topic = "{stream}/{topic}"
```

In dynamic mode, the sink ignores missing, empty, or whitespace-only envelope and header topics. It uses the first available topic in this order.

1. The `topic` field in a supported JSON envelope, with MQTT 5 and `schema = "json"`.
2. The `mqtt.topic` header on the Iggy message, if its value is a string.
3. The topic rendered from `fallback_topic`.

If you omit `fallback_topic`, the sink uses `topic_template`, which defaults to `"{stream}/{topic}"`.

For an MQTT 5 envelope, set `topic_mode = "dynamic"`, `protocol = "mqtt5"` and `schema = "json"` on each stream that carries envelopes. The sink decodes `payload_base64` and publishes the decoded payload. If `payload_format_indicator` is `1`, the sink rejects the envelope when the decoded payload is invalid UTF-8. If an object has both `version` and `payload_base64` keys but does not match the envelope format, the sink treats it as a malformed envelope.

## Connection and security

The default protocol is MQTT 5. Set `protocol = "mqtt311"` to use MQTT 3.1.1. Set `qos` to `0`, `1` or `2`. `retain` controls the MQTT retained-message flag.

For a clean session, the sink generates a client ID when `client_id` is omitted. To let the same driver resume its session after a connection loss, set a stable, non-empty `client_id` and `clean_start = false`. For MQTT 5, use a nonzero `session_expiry_interval` so the broker keeps the session after a disconnect. The driver must reconnect before the session expires.

On MQTT 5, a new driver starts a clean session even if `clean_start = false`. On MQTT 3.1.1, a new driver clears the old broker session before it creates a persistent session.

For TLS, use an `mqtts://` or `ssl://` broker URL. The client validates the broker certificate and host name. Set `tls.ca_file` to use a custom CA bundle. For mutual TLS, also set `tls.client_cert_file` and `tls.client_key_file`. The certificate and key must be supplied together. The TLS table must stay in the connector file because environment overrides cannot update nested fields.

For an IPv6 broker, use brackets in the URL, as in `mqtts://[2001:db8::1]:8883`. The broker certificate must include the IPv6 address as an IP subject alternative name.

## Delivery behavior

For QoS 0, the MQTT 3.1.1 sink waits for the client to report a successful socket flush. The MQTT 5 sink waits for the client's `Outgoing::Publish` event. If the wait fails, the sink creates a new client for the retry and requeues records that lack a completion event. QoS 0 has no broker acknowledgment, so a retry can deliver a duplicate if the broker received the original publication.

For QoS 1, the sink waits for `PUBACK`. For QoS 2, it waits for `PUBCOMP`. If an MQTT 5 `PUBACK` or `PUBREC` reports `PacketIdentifierInUse`, the sink retries the publication in a new session. It also starts a new session for the retry if a `PUBCOMP` reports `PacketIdentifierNotFound`.

The sink makes its first submission of each record in Iggy partition offset order. Retries can change the order that subscribers receive records, even for records from the same Iggy partition sent to the same MQTT topic.

By default, the runtime uses at-most-once delivery and saves Iggy offsets when it polls. To save offsets after MQTT acknowledges publication, set `guarantee = "at_least_once"` in the connector's `[delivery]` table and use QoS 1 or 2. If a later group of publications fails with a retryable error before the runtime saves the offset, the runtime can retry the whole batch. This can republish records from earlier groups that the broker already accepted.

In at-most-once mode, the sink finishes publishing the remaining records if it drops an individual record. It then reports an error for that call. The runtime counts the error and continues processing later batches.

In at-least-once mode, a permanent broker rejection of a single publication, malformed or expired envelope, invalid topic resolved for one record in dynamic mode, or oversized packet fails the batch by default. If you want to skip these records, set `skip_undeliverable_records = true` in `[plugin_config]`. The sink logs each skipped offset so the runtime can advance past it without delivering that record.

With `schema = "json"`, the runtime decodes the payload before it calls the MQTT plugin. If decoding fails in at-least-once mode, the default `invalid_messages = "stop"` stops delivery before the plugin can apply `skip_undeliverable_records`. To skip the record and continue delivery, set `invalid_messages = "skip"` in the connector's `[delivery]` table. The runtime counts the decode error and logs the record's offset.

```toml
[delivery]
guarantee = "at_least_once"
invalid_messages = "skip"
```

If an MQTT 5 `DISCONNECT` reports `NotAuthorized` or `TopicNameInvalid` while publications are still pending, the sink fails the batch without retrying. This applies even if `skip_undeliverable_records` is enabled because `DISCONNECT` gives no packet ID that the sink can use to identify a record to skip.

In template mode, the sink validates the rendered topic before it prepares any records. If the topic is invalid, for example because it exceeds 65,535 bytes after expansion, the sink rejects the whole batch. If you enable `skip_undeliverable_records` in at-least-once mode, the sink skips every record in the batch and logs each skipped offset.

The sink calculates the remaining lifetime when the MQTT client can send the publication. It caps that lifetime at the original expiry interval if the Iggy timestamp is ahead of the connector's clock. If the record expired, the sink applies the delivery policy for expired envelopes. If a retry needs to resend a `PUBLISH` with an expiry deadline, the sink starts a new session and calculates the remaining lifetime again before sending it. After the broker accepts a QoS 2 `PUBLISH` with `PUBREC`, the sink can resume the existing session and resend `PUBREL` without recalculating the remaining lifetime.

The sink sends QoS 2 records with an expiry deadline one at a time. This lets a record retry its `PUBLISH` in a new session without interrupting another record that is waiting for `PUBCOMP`, the final QoS 2 acknowledgment.

`max_retries` sets the retry limit for initial connection and publication recovery. The first retry uses `retry_delay` as its target wait. The target doubles for each later retry up to `max_retry_delay`. For every retry, including the first, the sink picks a random wait from 80% to 120% of the target and caps the upper end of that range at `max_retry_delay`.

While the sink is idle, it retries transient connection failures with capped backoff. If either `retry_delay` or `max_retry_delay` is zero, the sink waits one second between idle reconnect attempts. A permanent refusal, such as an authentication failure, stops idle reconnects. The sink returns that error when the next batch starts.

If an MQTT 5 broker sends `ServerMoved` in a CONNACK or DISCONNECT packet, the sink treats the move as a configuration error. If the current batch finishes before it reads the disconnect error, the next batch returns that error. Update `broker_url` to the new broker address.

If an MQTT 5 broker rejects a CONNECT packet with `PacketTooLarge`, the sink treats the refusal as a permanent configuration error and stops retrying the connection.

If a batch starts during an idle reconnect wait, the sink tries to reconnect immediately. A successful CONNACK resets the backoff. After a session reset, the sink recreates its driver and requeues unconfirmed messages. It keeps broker confirmations from the previous session and applies the new connection's packet size limit to messages that still need to be sent. It also starts a fresh session if a lower MQTT 5 Receive Maximum prevents the client from reusing an outstanding packet ID. These retries can duplicate messages whose delivery result was uncertain.

If an MQTT 3.1.1 reconnect fails during a batch because the broker rejects authentication or TLS validation fails, the sink fails the batch with a configuration error.

## Configuration reference

The sink rejects a `client_id`, `username`, or `password` longer than 65,535 bytes before it connects to the broker.
It also rejects a null character (U+0000) in `client_id` or `username`.

| Field | Default | Description |
| :--- | :--- | :--- |
| `broker_url` | Required | MQTT broker URL. Use `mqtt://` or `tcp://` for plain TCP (default port 1883). Use `mqtts://` or `ssl://` for TLS. A trailing slash is optional. The connector rejects credentials, paths other than `/`, query strings, and fragments. |
| `protocol` | `"mqtt5"` | Selects `"mqtt5"` or `"mqtt311"`. |
| `client_id` | Generated for clean sessions | MQTT client identifier. Persistent sessions need a stable, non-empty value. |
| `username`, `password` | None | Broker credentials. Supply both values or omit both. |
| `clean_start` | `true` | Controls session reuse by the same driver. A new driver resets the broker session. |
| `session_expiry_interval` | `3600` | MQTT 5 session expiry time in seconds. |
| `topic_mode` | `"static"` | Selects `"static"`, `"template"` or `"dynamic"` routing. |
| `topic` | `"iggy.messages"` | Output topic for static routing. |
| `topic_template` | `"{stream}/{topic}"` | Topic template for template mode and for dynamic mode when `fallback_topic` is omitted. Accepts only `{stream}` and `{topic}`. |
| `fallback_topic` | Value of `topic_template` | Output topic when dynamic routing has no topic or a blank topic. |
| `qos` | `1` | Publication quality of service. Use `0`, `1` or `2`. |
| `skip_undeliverable_records` | `false` | Lets the MQTT plugin skip and log records it cannot publish in at-least-once mode. See [Delivery behavior](https://iggy.apache.org/docs/connectors/sinks/mqtt/#delivery-behavior) for which failures it can skip. |
| `retain` | `false` | Sets the MQTT retained-message flag. |
| `keep_alive` | `"30s"` | MQTT ping interval. MQTT 3.1.1 accepts `"0s"` or values from `"1s"` through `"65535s"`. MQTT 5 accepts whole seconds from `"0s"` through `"65535s"`. An MQTT 5 broker can override the interval. |
| `request_capacity` | `32` | Maximum number of queued MQTT client requests. The allowed range is 1 through Tokio's `tokio::sync::Semaphore::MAX_PERMITS`, inclusive. |
| `publish_timeout` | `"30s"` | Time limit per broker connection attempt and per attempt to receive acknowledgments for a group of publications. Retries can extend the total wait for the group. If the wait for reconnect at batch start expires, the sink drops the connection and uses its connection retry policy. The maximum value is `"1h"`. |
| `shutdown_timeout` | `"30s"` | Maximum time for MQTT disconnect cleanup. The timer starts after the active batch finishes and the sink begins closing. The sink rejects values outside the system clock's range for a shutdown deadline. The sink sends `DISCONNECT` only if the MQTT connection is open. |
| `max_retries` | `3` | Retry limit after the initial connection attempt. Publish windows share one retry budget for the batch. |
| `retry_delay` | `"1s"` | Base delay for the randomized retry wait. The sink rejects values outside the system clock's range for a retry deadline. |
| `max_retry_delay` | `"30s"` | Maximum retry delay. If `retry_delay` exceeds `max_retry_delay`, the sink swaps the two values and uses the smaller value as the base delay and the larger value as the cap. The sink rejects values outside the system clock's range for a retry deadline. |
| `max_in_flight` | `10` | Maximum number of publications waiting for acknowledgment. The allowed range is 1 through the smaller of `request_capacity` and 65,535. |
| `max_packet_size` | `1048576` | Maximum encoded outgoing MQTT PUBLISH packet size in bytes, capped at 268,435,460 bytes. Incoming packets use the MQTT client's default receive limit. The broker can set a lower outgoing limit for MQTT 5. If the limit drops on reconnect, the sink rechecks pending PUBLISH packets before replaying them or sending the next group of records. |
| `verbose_logging` | `false` | Changes the log level for the number of messages published in each successful batch from `debug` to `info`. |
| `tls.ca_file` | None | PEM file with custom CA certificates. The system trust store is used when omitted. |
| `tls.client_cert_file` | None | PEM client certificate for mutual TLS. Set it with `tls.client_key_file`. |
| `tls.client_key_file` | None | PEM client key for mutual TLS. Set it with `tls.client_cert_file`. |

See the [MQTT sink README](https://github.com/apache/iggy-connectors/tree/master/sinks/mqtt_sink) for the full configuration sample, MQTT 5 envelope format and failure-mode table.
