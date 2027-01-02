# Welcome

> Apache Iggy documentation: how Iggy organizes data into streams, topics, partitions and segments, and where to start.

Rendered page: https://iggy.apache.org/docs/

Source: https://github.com/apache/iggy/blob/master/docs/index.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

**Apache Iggy documentation**

Hyper-Efficient Message Streaming at Laser Speed

Apache Iggy is a persistent message streaming platform written in Rust, capable of processing millions of messages per second at ultra-low latency.

[Optional connectors](https://iggy.apache.org/docs/connectors/introduction.md) link Iggy to external systems.

[Quickstart](https://iggy.apache.org/docs/introduction/quickstart.md) shows how to start a server and send your first message. Applications publish and consume messages directly through the [client SDKs](https://iggy.apache.org/docs/sdk/introduction.md).

**Transparent benchmarks**

We publish iggy-bench and OpenMessaging Benchmark (OMB) runs.

[Dashboard](https://benchmarks.iggy.apache.org/) · [iggy-bench runs](https://benchmarks.iggy.apache.org/explore) · [OMB runs](https://benchmarks.iggy.apache.org/omb) · [Methodology](https://benchmarks.iggy.apache.org/methodology)

**Architecture and design**

- [Thread per core](https://iggy.apache.org/docs/introduction/architecture.md). Each shard owns its partitions and runs on a dedicated thread with its own compio executor. [Shard routing](https://iggy.apache.org/docs/introduction/architecture/#request-routing) · [Memory pool](https://iggy.apache.org/docs/server/storage-engine/#memory-pool)
- [io_uring](https://iggy.apache.org/docs/introduction/architecture/#io_uring-and-compio). Iggy shares submission and completion queues with the Linux kernel to batch I/O and reduce system calls. [Kernel access](https://iggy.apache.org/docs/server/linux-tuning/#runtime-access-and-process-limits) · [Design story](https://iggy.apache.org/blogs/2026/02/27/thread-per-core-io_uring.md)
- [Partitioned logs](https://iggy.apache.org/docs/introduction/concepts.md). Producers append messages to partitions. Consumers track offsets and replay retained messages. [Durability](https://iggy.apache.org/docs/server/durability.md) · [Polling by offset](https://iggy.apache.org/docs/introduction/concepts/#polling-messages)
- [Clustering](https://iggy.apache.org/docs/clustering/multi-leader.md). Iggy uses Viewstamped Replication (VSR) for consensus. Distribute partition leaders across nodes and choose replication per topic. [Consensus](https://iggy.apache.org/docs/clustering/vsr.md) · [Rack-aware routing](https://iggy.apache.org/docs/clustering/client-failover/#read-and-send-in-the-clients-rack)

**Features**

- [Zero-copy deserialization](https://iggy.apache.org/docs/binary-protocol/messages.md). Iggy reads headers and payloads directly from the batch buffer, avoiding a separate allocation and copy for each message. [Zero-copy serialization](https://iggy.apache.org/blogs/2025/05/08/zero-copy-deserialization.md) · [Payload formats](https://iggy.apache.org/docs/introduction/serialising-messages.md)
- [Direct I/O](https://iggy.apache.org/docs/server/configuration/#direct-io). Set disk_io = "direct" under [partition] and restart the Linux server to bypass the page cache for segment and WAL data. [Disk I/O](https://iggy.apache.org/docs/server/storage-engine/#disk-io) · [Bounded read-ahead](https://iggy.apache.org/docs/server/storage-engine/#reading-in-direct-mode)
- [Shared memory IPC](https://iggy.apache.org/docs/server/shared-memory-link.md). After TCP sign-in, supported clients on the same Linux host can switch to iceoryx2 shared memory and skip the kernel TCP stack for requests. [Enable IPC](https://iggy.apache.org/docs/server/shared-memory-link/#turn-it-on) · [TCP fallback](https://iggy.apache.org/docs/server/shared-memory-link/#fallback-to-tcp)
- [Linux kernel tuning](https://iggy.apache.org/docs/server/linux-tuning.md). Keep network interrupts off shard CPUs. Measure how NUMA placement, transparent huge pages and kernel writeback affect tail latency. [CPU and IRQ placement](https://iggy.apache.org/docs/server/cpu-placement.md) · [Huge pages](https://iggy.apache.org/docs/server/linux-tuning/#transparent-huge-pages-and-mimalloc)
- [Transport protocols](https://iggy.apache.org/docs/server/networking.md). Connect over TCP, QUIC or WebSocket using the binary protocol, or use the HTTP API. All four transports support TLS. [Connection strings](https://iggy.apache.org/docs/sdk/connection-strings.md) · [TLS](https://iggy.apache.org/docs/server/networking/#tls)
- [Producers and consumers](https://iggy.apache.org/docs/sdk/deferred-polling.md). Retry batches with idempotent producers. Let a poll wait for new messages or read several partitions in one request. [Idempotent producers](https://iggy.apache.org/docs/sdk/idempotent-producers.md) · [Consumer groups](https://iggy.apache.org/docs/introduction/concepts/#consumer-groups)
- [Tiered storage](https://iggy.apache.org/docs/server/tiered-storage.md). Upload sealed segments to object storage. Keep recent data on local disks and read older messages through the same consumer API. [Read cache](https://iggy.apache.org/docs/server/topic-options/#read-cache) · [Configuration](https://iggy.apache.org/docs/server/configuration/#tiered_storage)
- [Active-active geo topics](https://iggy.apache.org/docs/clustering/geo-topics.md). Each datacenter accepts local writes. Peers read from object storage or replicate committed messages over TCP without a bucket. Ordering stays local to each origin. [Direct TCP replication](https://iggy.apache.org/docs/clustering/geo-topics/#the-geo_link-mode) · [Geo modes](https://iggy.apache.org/docs/clustering/geo-topics/#create-a-geo-topic)
- [Kafka gateway](https://iggy.apache.org/docs/gateways/kafka.md). Use existing Kafka producers and consumers with Iggy. Check API support before migrating records and offsets separately. Transactions are unsupported. [Coming from Kafka](https://iggy.apache.org/docs/introduction/coming-from-kafka.md) · [Supported APIs](https://iggy.apache.org/docs/gateways/kafka/#supported-operations) · [Geo topics](https://iggy.apache.org/docs/clustering/geo-topics/#kafka-clients)
- [Cluster operations](https://iggy.apache.org/docs/sdk/cluster-placement.md). Move replicas or change metadata voters online. Check whether a node can stop before maintenance. [Membership](https://iggy.apache.org/docs/sdk/cluster-membership.md) · [Upgrade planning](https://iggy.apache.org/docs/server/upgrading/#plan-and-run-upgrades-with-iggy-upgrade) · [Migration](https://iggy.apache.org/docs/server/upgrading/#move-to-an-independent-cluster)
- [Security and access control](https://iggy.apache.org/docs/server/security.md). Use personal access tokens and grant access per stream or topic. Encrypt stored messages with a separate key for each stream. [Permissions](https://iggy.apache.org/docs/server/security/#authorization) · [Encryption at rest](https://iggy.apache.org/docs/server/security/#data-encryption-at-rest)
- [Web UI and APIs](https://iggy.apache.org/docs/web_ui/start/#metrics-page). Inspect messages and chart server metrics in the Web UI. Use the OpenAPI specification for the HTTP API or the binary protocol for native clients. [OpenAPI](https://iggy.apache.org/openapi.json) · [Binary protocol](https://iggy.apache.org/docs/binary-protocol.md) · [CLI](https://iggy.apache.org/docs/cli/commands.md) · [Monitoring](https://iggy.apache.org/docs/server/monitoring.md)

**Proposals**

[Web UI single sign-on](https://github.com/apache/iggy/pull/5585) · [Follow a partition in the CLI](https://github.com/apache/iggy/pull/5465) · [Schema registry RFC](https://github.com/apache/iggy/pull/5261)

**Use cases**

- [AI agent event logs](https://iggy.apache.org/docs/ai/agent-event-log.md). Record tool calls, approvals and results as immutable events. Replay a session to recover state or audit an action.
- [Event-driven services](https://iggy.apache.org/docs/tutorials/event-driven-service.md). Build a Python order processor. Stop one consumer and watch another take over its partitions.
- [Kafka migration](https://iggy.apache.org/blogs/2026/11/10/kafka-tools-with-iggy.md). Try the gateway with Kafka command-line tools, then run Java and Python producers and consumers.
- [Real-time analytics](https://iggy.apache.org/docs/connectors/sinks/clickhouse.md). Create a ClickHouse table and configure a sink to insert events from an Iggy topic.
- [Telemetry ingestion](https://iggy.apache.org/docs/connectors/sources/mqtt.md). Subscribe to MQTT device telemetry and send readings to an Iggy topic in batches.
- [Observability](https://iggy.apache.org/docs/tutorials/grafana-dashboard.md). Run Iggy with Prometheus and Grafana and watch broker metrics as you publish messages.

Producers append messages to a persistent log. Consumers read at their own pace and can replay retained messages. Applications connect directly over [QUIC, WebSocket, TCP or HTTP](https://iggy.apache.org/docs/server/networking.md). Run a [single server](https://iggy.apache.org/docs/server/introduction.md) or a [cluster](https://iggy.apache.org/docs/clustering/deploy.md) and [measure throughput and latency](https://iggy.apache.org/docs/server/benchmarking.md) on your hardware.

These docs describe Apache Iggy 0.10.0. The [upgrade guide](https://iggy.apache.org/docs/server/upgrading.md) covers the coordinated cutover and fresh data directory. The [0.9 docs](https://iggy.apache.org/docs/0.9) remain available.

## New in 0.10.0

Partitions distribute their primaries across cluster nodes. Topics can select their replication factor. Consumers can wait for messages and fetch several partitions in one request. Streams have separate encryption keys, and resource updates use set/reset patches.

Read about [multi-leader partitions](https://iggy.apache.org/docs/clustering/multi-leader.md), [deferred polling](https://iggy.apache.org/docs/sdk/deferred-polling.md), [stream options](https://iggy.apache.org/docs/server/stream-options.md), [idempotent producers](https://iggy.apache.org/docs/sdk/idempotent-producers.md), [metadata changes](https://iggy.apache.org/docs/sdk/metadata-changes.md), [external authentication](https://iggy.apache.org/docs/server/external-authentication.md) and the [Kafka gateway](https://iggy.apache.org/docs/gateways/kafka.md).


**Diagram: How Iggy compares with traditional message streaming platforms.**

| Area | Traditional | Iggy |
|---|---|---|
| Runtime | JVM or Go runtime with GC pauses | Native Rust, no GC, predictable latency |
| I/O model | epoll plus a blocking thread pool for disk | io_uring completion-based I/O on Linux |
| Threading | Work-stealing across shared threads | Thread-per-core, configurable CPU and NUMA affinity |
| Serialization | Full deserialization on every read | Zero-copy views into raw buffers |
| Memory | Heap allocations on the hot path | 4 GiB pool budget, buffers allocated on demand, 28 sizes from 4 KiB to 512 MiB |
| Binary | JVM plus ZooKeeper or KRaft and dependencies | Single binary of about 20 MB, using native OS libraries |

## How Iggy organizes data

Iggy uses a hierarchical model: **streams** contain **topics**, topics contain **partitions**, and partitions store messages in **segments** on disk. This gives you flexible multi-tenancy, parallel processing, and efficient storage all in one.

**Diagram: Stream hierarchy.** An example of how data is organised:

- Stream `orders` (ID 0)
  - Topic `user-events`, 3 partitions (about 2.4 million messages a second)
    - Partitions 0, 1 and 2, each an append-only log made of segments: seg-0 and seg-1 are sealed, seg-2 is active.
  - Topic `order-events`, 3 partitions (about 1.8 million messages a second)
    - Partitions 0, 1 and 2, with the same segment layout.

A stream contains topics, a topic contains partitions, and a partition is stored as segments.

## The append-only log

Every partition is an append-only log. Messages are **immutable** once written, consumers can start from a chosen offset, and retained messages can be replayed. Retention removes old data, and offsets can contain gaps.

**Diagram: Append-only log.** Messages are appended in order, each with the next offset (0, 1, 2 and so on). New messages are always written at the end. A consumer tracks its own position in the log with an offset, independently of other consumers.

## Key capabilities

| Capability | Details |
|-----------|---------|
| **Transport** | TCP, QUIC, WebSocket (custom binary protocol), HTTP (REST) |
| **Performance** | Thread-per-core + io_uring on Linux, binary message views, configurable memory pool with a default 4 GiB budget |
| **Security** | TLS on all transports, Argon2id hashing, AES-256-GCM-SIV encryption at rest, [granular permissions](https://iggy.apache.org/docs/server/security.md) with per-stream/per-topic permissions |
| **Connectors** | [17 sink and 6 source plugins](https://iggy.apache.org/docs/connectors/introduction.md) including PostgreSQL, MongoDB, Elasticsearch, ClickHouse, Apache Iceberg, S3, with data transforms |
| **AI Integration** | [MCP server](https://iggy.apache.org/docs/ai/mcp.md) with 40+ tools for LLM-driven message streaming management |
| **Management** | [Web UI](https://iggy.apache.org/docs/web_ui/start.md) dashboard (embedded or standalone), [CLI](https://iggy.apache.org/docs/cli/start.md) with shell completions, Prometheus metrics. Connector OpenTelemetry export ([broker export limits](https://iggy.apache.org/docs/server/configuration/#telemetry)) |
| **Clustering** | Built on [Viewstamped Replication (VSR)](https://iggy.apache.org/docs/clustering/vsr.md) consensus. Single node by default, multi-node via `[cluster]` configuration |
| **Deployment** | Single server process, [Docker](https://iggy.apache.org/docs/server/docker.md), [Helm charts](https://iggy.apache.org/docs/server/helm.md), configurable CPU/NUMA affinity on Linux |

## Ecosystem

Iggy is more than just a server. The project includes a full ecosystem of tools:

- **[Connectors Runtime](https://iggy.apache.org/docs/connectors/introduction.md)** - dynamically loaded Rust plugins for data integration: 17 sinks and 6 sources. Ingest from PostgreSQL, Elasticsearch or InfluxDB into Iggy, or forward to MongoDB, Elasticsearch, ClickHouse, Apache Iceberg, Quickwit, S3 and more. Built-in data transforms and Prometheus metrics.
- **[MCP Server](https://iggy.apache.org/docs/ai/mcp.md)** - Model Context Protocol server exposing 40+ tools for LLM integration. Works with Claude Desktop via stdio and HTTP transports.
- **[Web UI](https://iggy.apache.org/docs/web_ui/start.md)** - dashboard (SvelteKit in 0.10.0, Rust and WebAssembly on master) for stream/topic management, message browsing with JSON/string/XML decoders, and user management.
- **[CLI](https://iggy.apache.org/docs/cli/start.md)** - full-featured command-line interface with named connection contexts, session-based login, and shell completions.
- **[SDKs](https://iggy.apache.org/docs/sdk/introduction.md)** - client libraries for 9 languages (Rust, Python, Java, Go, Node.js, C#, C++, PHP, Swift), most with runnable examples.
- **[Benchmarking](https://iggy.apache.org/docs/server/benchmarking.md)** - built-in `iggy-bench` tool with a Yew/WebAssembly dashboard for performance testing.
