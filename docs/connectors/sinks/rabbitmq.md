# RabbitMQ

> Send Iggy messages to RabbitMQ with the connector runtime.

Rendered page: https://iggy.apache.org/docs/connectors/sinks/rabbitmq/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/sinks/rabbitmq.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The RabbitMQ sink publishes messages to an AMQP 0.9.1 exchange. It declares the configured exchange, enables publisher confirmations and uses mandatory publishing. Configure a queue and binding that match the routing key before sending messages.

## Configuration

Use the [sink runtime setup](https://iggy.apache.org/docs/connectors/sinks/sink.md) and build `iggy_connector_rabbitmq_sink`. Its plugin configuration is:

```toml
[plugin_config]
amqp_url = "amqp://guest:guest@localhost:5672"
exchange = "iggy_events"
exchange_type = "topic"
routing_key = "iggy.messages"
durable_exchange = true
delivery_mode = "persistent"
include_metadata = true
verbose_logging = false
max_retries = 3
retry_delay_secs = 1
max_retry_delay_secs = 5
timeout_secs = 30
```

Use the guest credentials only with a local broker. Exchange type accepts `direct`, `topic`, `fanout` or `headers`. Exchange durability must match an existing exchange. Delivery mode accepts `persistent` or `non_persistent`. Durable delivery also depends on the broker and queue configuration.

## Headers and failure handling

User headers are preserved. With metadata enabled, the sink also adds `iggy_stream`, `iggy_topic`, `iggy_partition_id` and `iggy_offset`. String headers become AMQP LongString and raw headers become ByteArray.

The sink pipelines publishes and waits for confirmations. Transient failures retry from the first unconfirmed message. An in-flight tail can already be delivered, so retries can duplicate it.

`max_retries` counts publish attempts per batch. Both `0` and `1` allow one attempt. An unroutable mandatory publish fails the batch with a permanent error. The sink reconnects before the next batch without spending a publish attempt.

The runtime commits Iggy offsets on read and does not replay a failed callback after its retry budget. Publisher confirmations do not provide an end-to-end exactly-once guarantee. See the [source reference](https://github.com/apache/iggy/blob/server-0.10.0/core/connectors/sinks/rabbitmq_sink/README.md).
