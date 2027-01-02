# Quickstart

> Run the Iggy server and send and receive your first message with the Rust SDK, in one file.

Rendered page: https://iggy.apache.org/docs/introduction/quickstart/

Source: https://github.com/apache/iggy/blob/master/docs/introduction/quickstart.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

This page gets a server running and a message sent and received, in one file. To build separate producer and consumer applications step by step, see [Getting started](https://iggy.apache.org/docs/introduction/getting-started.md). For other languages, see the [SDK section](https://iggy.apache.org/docs/sdk/introduction.md).

Apache Iggy 0.10.0 skips memory binding on a single-NUMA-node topology. The older Docker Desktop workaround is no longer required for that case. Use `IGGY_SHARDING_CPU_ALLOCATION=all` when you explicitly want CPU pinning without NUMA memory binding.

## Start the server

```bash
docker run --rm \
  --cap-add=SYS_NICE --security-opt seccomp=unconfined --ulimit memlock=-1:-1 \
  -p 8090:8090 \
  -e IGGY_TCP_ADDRESS=0.0.0.0:8090 \
  -e IGGY_NODE_ADVERTISED_ADDRESS=localhost \
  -e IGGY_ROOT_USERNAME=iggy -e IGGY_ROOT_PASSWORD=iggy \
  apache/iggy:0.10.0
```

See [Docker](https://iggy.apache.org/docs/server/docker.md) for what each option does.

## Send and receive a message

Create a project and add the SDK and the async runtime:

```bash
cargo new iggy-quickstart
cd iggy-quickstart
cargo add iggy@0.12.0
cargo add tokio --features macros,rt-multi-thread
```

Replace `src/main.rs` with:

```rust
use iggy::prelude::*;
use std::str::FromStr;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let client = IggyClient::from_connection_string("iggy://iggy:iggy@127.0.0.1:8090")?;
    client.connect().await?;

    // Re-running this example is fine: an existing stream or topic is not an error.
    match client.create_stream("my-stream", &StreamCreateOptions::default()).await {
        Ok(_) | Err(IggyError::StreamNameAlreadyExists(_)) => {}
        Err(e) => return Err(e.into()),
    }
    // Every topic knob rides `TopicCreateOptions`. Fields left as `None`
    // resolve against the server's defaults at admission.
    match client
        .create_topic(
            &"my-stream".try_into()?,
            "my-topic",
            &TopicCreateOptions {
                partitions_count: Some(1),
                message_expiry: Some(IggyExpiry::NeverExpire),
                ..TopicCreateOptions::default()
            },
        )
        .await
    {
        Ok(_) | Err(IggyError::TopicNameAlreadyExists(_, _)) => {}
        Err(e) => return Err(e.into()),
    }

    let msg = IggyMessage::from_str("hello world")?;
    client
        .send_messages(
            &"my-stream".try_into()?,
            &"my-topic".try_into()?,
            &Partitioning::partition_id(0),
            &mut [msg],
        )
        .await?;
    println!("Message sent");

    let polled = client
        .poll_messages(
            &"my-stream".try_into()?,
            &"my-topic".try_into()?,
            0,
            &Consumer::default(),
            &PollingStrategy::next(),
            PollOptions {
                count: 10,
                commit: CommitPolicy::OnRead,
                ..PollOptions::default()
            },
        )
        .await?;

    for message in &polled.messages {
        let payload = std::str::from_utf8(&message.payload)?;
        println!("Offset: {}, Payload: {}", message.header.offset, payload);
    }

    Ok(())
}
```

Run it with `cargo run`. Partition IDs are **0-based**, so the first partition of a topic is partition `0`.

## Next steps

- Build a producer and a consumer as two applications: [Getting started](https://iggy.apache.org/docs/introduction/getting-started.md).
- Use the producer and consumer builders with batching and offset management: [High-level SDK](https://iggy.apache.org/docs/sdk/rust/high-level-sdk.md).
- Use another language: [SDK section](https://iggy.apache.org/docs/sdk/introduction.md).
