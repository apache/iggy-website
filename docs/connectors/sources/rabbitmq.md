# RabbitMQ Source

> Read messages from a RabbitMQ queue and write them to an Iggy stream.

Rendered page: https://iggy.apache.org/docs/connectors/sources/rabbitmq/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sources/rabbitmq.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The RabbitMQ source reads messages from one existing classic or quorum queue and writes them to one Iggy stream and topic. It uses AMQP 0-9-1 and manual acknowledgements. Create the queue and its bindings in RabbitMQ before you start the connector. The connector does not create RabbitMQ topology.

Never replace the configured queue with a RabbitMQ stream queue, even if you keep the same name. The source does not support stream queues. If the source connects to a replacement stream queue, it can skip messages published before it subscribes.

## Configuration

Build `iggy_connector_rabbitmq_source` from the same release source as the runtime. The runtime creates the Iggy stream and topic if they do not exist. If you create the topic before startup, set `durability = "persisted"`; the runtime rejects an existing topic with another durability setting. Add this file to the [local provider](https://iggy.apache.org/docs/connectors/runtime/#local-file-provider):

```toml
type = "source"
key = "rabbitmq"
enabled = true
version = 1
name = "RabbitMQ source"
path = "target/release/libiggy_connector_rabbitmq_source"
plugin_config_format = "json"

[[streams]]
stream = "events"
topic = "rabbitmq"
schema = "raw"
batch_length = 100
linger_time = "5ms"

[plugin_config]
amqp_url = "amqp://rabbit_user:replace-me@127.0.0.1:5672/%2f"
queue = "events"
batch_size = 100
batch_timeout = "10ms"
include_metadata = false
timeout_secs = 30
verbose_logging = false
```

Set `amqp_url` to a broker that the runtime can reach. Set `queue` to an existing classic or quorum queue. The URL must use `amqp://` without TLS or `amqps://` with TLS. The default RabbitMQ virtual host is `/`, encoded as `%2f` in the URL path. Encode reserved characters in the username and password. Do not commit real credentials.

## Options

| Option | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `amqp_url` | Yes | None | RabbitMQ URL. Use `amqp://` or `amqps://`. |
| `queue` | Yes | None | Name of an existing classic or quorum queue. The name must contain 1 to 255 bytes. |
| `batch_size` | No | `100` | Maximum messages in a batch and the broker prefetch count. It must be from 1 to 65,535. |
| `batch_timeout` | No | `"10ms"` | Window for collecting deliveries after the first delivery arrives. It must be greater than zero. |
| `max_consecutive_nacks` | No | None | Stop the source after this many rejected batches. Set a positive integer. Omit it to retry without a limit. |
| `include_metadata` | No | `false` | Set to `true` to emit a JSON envelope. Use the `json` stream schema. |
| `timeout_secs` | No | `30` | Timeout in seconds. The batch acknowledgement and the deferred rejection each get this timeout. If either operation fails, the connection close shares the timeout of the failed operation. Connection setup, consumer setup, rejection during collection, and other connection closes each use a separate timeout. It must be greater than zero. If an acknowledgement, rejection, or close deadline exceeds the clock limit at runtime, the source uses the 30-second default for that deadline. |
| `verbose_logging` | No | `false` | Log prepared batches at info level when enabled. |
| `tls.ca_file` | No | None | PEM file for a custom CA. |
| `tls.client_cert_file` | No | None | PEM client certificate for mutual TLS. Set it with `tls.client_key_file`. |
| `tls.client_key_file` | No | None | PEM client key for mutual TLS. Set it with `tls.client_cert_file`. |

The broker prefetch count equals `batch_size`. A batch can end when it reaches that message count, when `batch_timeout` expires, or when adding another message would exceed the batch size limit in bytes. The source acknowledges a batch before it collects the next one.

## Payload format

Set the stream schema to match `include_metadata`.

| `include_metadata` | Stream schema | Output |
| :--- | :--- | :--- |
| `false` | `raw` | Original body bytes and selected AMQP values in Iggy headers. |
| `true` | `json` | JSON envelope with a Base64 body and AMQP metadata. |

In raw mode, the source can add these Iggy headers when RabbitMQ provides their values:

| Iggy header | AMQP value |
| :--- | :--- |
| `amqp.exchange` | Exchange name. The source omits it for the default exchange. |
| `amqp.routing_key` | Routing key. The source omits it when empty. |
| `amqp.redelivered` | Redelivery flag. |
| `amqp.message_id` | Message ID. |

Raw mode does not copy user-defined AMQP headers or other AMQP properties. The source leaves the Iggy message ID unset, so Iggy assigns it. RabbitMQ's `message_id` stays in AMQP metadata. Consumers can use it to detect duplicates after redelivery, but the connector does not remove duplicates.

In metadata mode, the envelope contains `version`, `body_base64`, `properties`, `headers`, and `delivery`. AMQP header values include their type. Binary header values use Base64. Unset properties are omitted. The `timestamp` property is a decimal string in Unix seconds. The AMQP message type uses the `type` key.

## Delivery and retries

RabbitMQ keeps deliveries unacknowledged until Iggy accepts the batch. If Iggy rejects a batch, the source retains and retries it before reading newer deliveries. The source retries without a limit by default. If the source reaches `max_consecutive_nacks`, it closes its RabbitMQ connection so RabbitMQ can redeliver any unacknowledged messages.

After Iggy accepts a batch, the source acknowledges the last delivery. If the acknowledgement fails, the source reconnects. RabbitMQ can redeliver unacknowledged messages, which can create duplicates in Iggy. A crash after Iggy accepts a batch but before RabbitMQ receives the acknowledgement can also create duplicates.

RabbitMQ 4.0 and later set a default [delivery limit](https://www.rabbitmq.com/docs/quorum-queues#poison-message-handling) of 20 for quorum queues. If a channel or connection closes with several unacknowledged deliveries, RabbitMQ can return them to the queue together. If this happens repeatedly to the same messages, several can exceed the delivery limit together. This broker limit is separate from `max_consecutive_nacks`, which counts batch rejections from Iggy.

RabbitMQ sends messages that exceed the limit to the configured [dead-letter exchange](https://www.rabbitmq.com/docs/dlx#how-dead-lettering-is-configured). If the queue has no dead-letter exchange, RabbitMQ drops them. To retain them, bind a destination queue to the exchange so that it receives those messages.

Keep the runtime setting `exactly_once` set to `false`. This source does not support `exactly_once = true`. It does not persist pending batches. After a restart, RabbitMQ can redeliver unacknowledged messages, but the source cannot reliably restore the same batch. With `exactly_once = true`, the runtime can reuse an earlier producer sequence for new messages. Iggy can treat those messages as duplicates and the source can acknowledge them to RabbitMQ. This can cause message loss. The runtime currently accepts this setting and does not reject it for this source.

## TLS

Use an `amqps://` URL when the RabbitMQ listener uses TLS. The connector can use the platform trust store for a trusted broker CA. Set `ca_file` for a private CA:

```toml
[plugin_config.tls]
ca_file = "/absolute/path/to/ca.pem"
```

For mutual TLS, set both the client certificate and key:

```toml
[plugin_config.tls]
ca_file = "/absolute/path/to/ca.pem"
client_cert_file = "/absolute/path/to/client-cert.pem"
client_key_file = "/absolute/path/to/client-key.pem"
```

The broker must trust the client certificate and require client certificates. RabbitMQ username and password authentication still applies. Use absolute file paths because the runtime reads these files.

## Limits and operations

The 64,000,000-byte limit applies to each encoded Iggy message and to the sum of the encoded message sizes in a batch. In raw mode, the size includes the original body, the fixed Iggy message header, and the encoded Iggy headers that carry selected AMQP values. In metadata mode, it includes the JSON envelope and the fixed Iggy message header.

The source can also hold prefetched deliveries. RabbitMQ counts prefetched messages regardless of size, so a large `batch_size` can use substantial memory. Lower `batch_size` when the queue carries large messages.

The source treats deliveries that exceed the message size limit as unsupported. In raw mode, it also treats deliveries with an empty body as unsupported.

When `amqp_url` omits `frame_max`, the source leaves it unset and lets Lapin negotiate a limit with RabbitMQ. To request an explicit value, set `frame_max` in the URL. This limit applies to each AMQP frame, not the complete delivery.

The source recommends raising `frame_max` only when Lapin reports that a frame exceeds the limit.

For an unsupported delivery, the source logs the reason and sends `basic.reject` with requeuing disabled. If valid deliveries are pending, the source ends batch collection and waits for Iggy to accept the batch. Once the source acknowledges the batch to RabbitMQ, it attempts the rejection with a new `timeout_secs` timeout.

If a rejection fails, the source attempts to close the connection.

If RabbitMQ accepts the rejection, it dead-letters the message when a dead-letter route exists. Otherwise, RabbitMQ drops it. If the rejection times out, RabbitMQ may already have applied it. RabbitMQ requeues only deliveries that remain unsettled when the connection closes.

Check the runtime logs for startup, connection, and delivery errors. Check the queue's consumer count and its ready and unacknowledged message counts in RabbitMQ. Publish a message, then read it from the configured Iggy topic to make sure that the full path works.
