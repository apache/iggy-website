/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

export const benchmarks = {
  title: "Transparent benchmarks",
  description: "We publish iggy-bench and OpenMessaging Benchmark (OMB) runs.",
  links: [
    { label: "Dashboard", url: "https://benchmarks.iggy.apache.org/" },
    { label: "iggy-bench runs", url: "https://benchmarks.iggy.apache.org/explore" },
    { label: "OMB runs", url: "https://benchmarks.iggy.apache.org/omb" },
    { label: "Methodology", url: "https://benchmarks.iggy.apache.org/methodology" },
  ],
};

export const architecture = [
  {
    title: "Thread per core",
    description: "Each shard owns its partitions and runs on a dedicated thread with its own compio executor.",
    url: "/docs/introduction/architecture",
    links: [
      { label: "Shard routing", url: "/docs/introduction/architecture#request-routing" },
      { label: "Memory pool", url: "/docs/server/storage-engine#memory-pool" },
    ],
  },
  {
    title: "io_uring",
    description: "Iggy shares submission and completion queues with the Linux kernel to batch I/O and reduce system calls.",
    url: "/docs/introduction/architecture#io_uring-and-compio",
    links: [
      { label: "Kernel access", url: "/docs/server/linux-tuning#runtime-access-and-process-limits" },
      { label: "Design story", url: "/blogs/2026/02/27/thread-per-core-io_uring" },
    ],
  },
  {
    title: "Partitioned logs",
    description: "Producers append messages to partitions. Consumers track offsets and replay retained messages.",
    url: "/docs/introduction/concepts",
    links: [
      { label: "Durability", url: "/docs/server/durability" },
      { label: "Polling by offset", url: "/docs/introduction/concepts#polling-messages" },
    ],
  },
  {
    title: "Clustering",
    description: "Iggy uses Viewstamped Replication (VSR) for consensus. Distribute partition leaders across nodes and choose replication per topic.",
    url: "/docs/clustering/multi-leader",
    links: [
      { label: "Consensus", url: "/docs/clustering/vsr" },
      { label: "Rack-aware routing", url: "/docs/clustering/client-failover#read-and-send-in-the-clients-rack" },
    ],
  },
];

export const platform = [
  {
    title: "Zero-copy deserialization",
    architecture: true,
    description: "Iggy reads headers and payloads directly from the batch buffer, avoiding a separate allocation and copy for each message.",
    url: "/docs/binary-protocol/messages",
    links: [
      { label: "Zero-copy serialization", url: "/blogs/2025/05/08/zero-copy-deserialization" },
      { label: "Payload formats", url: "/docs/introduction/serialising-messages" },
    ],
  },
  {
    title: "Direct I/O",
    upcoming: true,
    description: "Set disk_io = \"direct\" under [partition] and restart the Linux server to bypass the page cache for segment and WAL data.",
    url: "/docs/server/configuration#direct-io",
    links: [
      { label: "Disk I/O", url: "/docs/server/storage-engine#disk-io" },
      { label: "Bounded read-ahead", url: "/docs/server/storage-engine#reading-in-direct-mode" },
    ],
  },
  {
    title: "Shared memory IPC",
    upcoming: true,
    description: "After TCP sign-in, supported clients on the same Linux host can switch to iceoryx2 shared memory and skip the kernel TCP stack for requests.",
    url: "/docs/server/shared-memory-link",
    links: [
      { label: "Enable IPC", url: "/docs/server/shared-memory-link#turn-it-on" },
      { label: "TCP fallback", url: "/docs/server/shared-memory-link#fallback-to-tcp" },
    ],
  },
  {
    title: "Linux kernel tuning",
    architecture: true,
    description: "Keep network interrupts off shard CPUs. Measure how NUMA placement, transparent huge pages and kernel writeback affect tail latency.",
    url: "/docs/server/linux-tuning",
    links: [
      { label: "CPU and IRQ placement", url: "/docs/server/cpu-placement" },
      { label: "Huge pages", url: "/docs/server/linux-tuning#transparent-huge-pages-and-mimalloc" },
    ],
  },
  {
    title: "Transport protocols",
    description: "Connect over TCP, QUIC or WebSocket using the binary protocol, or use the HTTP API. All four transports support TLS.",
    url: "/docs/server/networking",
    links: [
      { label: "Connection strings", url: "/docs/sdk/connection-strings" },
      { label: "TLS", url: "/docs/server/networking#tls" },
    ],
  },
  {
    title: "Producers and consumers",
    description: "Retry batches with idempotent producers. Let a poll wait for new messages or read several partitions in one request.",
    url: "/docs/sdk/deferred-polling",
    links: [
      { label: "Idempotent producers", url: "/docs/sdk/idempotent-producers" },
      { label: "Consumer groups", url: "/docs/introduction/concepts#consumer-groups" },
    ],
  },
  {
    title: "Tiered storage",
    upcoming: true,
    description: "Upload sealed segments to object storage. Keep recent data on local disks and read older messages through the same consumer API.",
    url: "/docs/server/tiered-storage",
    links: [
      { label: "Read cache", url: "/docs/server/topic-options#read-cache" },
      { label: "Configuration", url: "/docs/server/configuration#tiered_storage" },
    ],
  },
  {
    title: "Active-active geo topics",
    upcoming: true,
    description: "Each datacenter accepts local writes. Peers read from object storage or replicate committed messages over TCP without a bucket. Ordering stays local to each origin.",
    url: "/docs/clustering/geo-topics",
    links: [
      { label: "Direct TCP replication", url: "/docs/clustering/geo-topics#the-geo_link-mode" },
      { label: "Geo modes", url: "/docs/clustering/geo-topics#create-a-geo-topic" },
    ],
  },
  {
    title: "Kafka gateway",
    description: "Use existing Kafka producers and consumers with Iggy. Check API support before migrating records and offsets separately. Transactions are unsupported.",
    url: "/docs/gateways/kafka",
    links: [
      { label: "Coming from Kafka", url: "/docs/introduction/coming-from-kafka" },
      { label: "Supported APIs", url: "/docs/gateways/kafka#supported-operations" },
      { label: "Geo topics", url: "/docs/clustering/geo-topics#kafka-clients" },
    ],
  },
  {
    title: "Cluster operations",
    upcoming: true,
    description: "Move replicas or change metadata voters online. Check whether a node can stop before maintenance.",
    url: "/docs/sdk/cluster-placement",
    links: [
      { label: "Membership", url: "/docs/sdk/cluster-membership" },
      { label: "Upgrade planning", url: "/docs/server/upgrading#plan-and-run-upgrades-with-iggy-upgrade" },
      { label: "Migration", url: "/docs/server/upgrading#move-to-an-independent-cluster" },
    ],
  },
  {
    title: "Security and access control",
    description: "Use personal access tokens and grant access per stream or topic. Encrypt stored messages with a separate key for each stream.",
    url: "/docs/server/security",
    links: [
      { label: "Permissions", url: "/docs/server/security#authorization" },
      { label: "Encryption at rest", url: "/docs/server/security#data-encryption-at-rest" },
    ],
  },
  {
    title: "Web UI and APIs",
    description: "Inspect messages and chart server metrics in the Web UI. Use the OpenAPI specification for the HTTP API or the binary protocol for native clients.",
    url: "/docs/web_ui/start#metrics-page",
    links: [
      { label: "OpenAPI", url: "/openapi.json" },
      { label: "Binary protocol", url: "/docs/binary-protocol" },
      { label: "CLI", url: "/docs/cli/commands" },
      { label: "Monitoring", url: "/docs/server/monitoring" },
    ],
  },
];

export const proposals = [
  { label: "Web UI single sign-on", url: "https://github.com/apache/iggy/pull/5585" },
  { label: "Follow a partition in the CLI", url: "https://github.com/apache/iggy/pull/5465" },
  { label: "Schema registry RFC", url: "https://github.com/apache/iggy/pull/5261" },
];

export const useCases = [
  {
    title: "AI agent event logs",
    description: "Record tool calls, approvals and results as immutable events. Replay a session to recover state or audit an action.",
    url: "/docs/ai/agent-event-log",
  },
  {
    title: "Event-driven services",
    description: "Build a Python order processor. Stop one consumer and watch another take over its partitions.",
    url: "/docs/tutorials/event-driven-service",
  },
  {
    title: "Kafka migration",
    description: "Try the gateway with Kafka command-line tools, then run Java and Python producers and consumers.",
    url: "/blogs/2026/11/10/kafka-tools-with-iggy",
  },
  {
    title: "Real-time analytics",
    description: "Create a ClickHouse table and configure a sink to insert events from an Iggy topic.",
    url: "/docs/connectors/sinks/clickhouse",
  },
  {
    title: "Telemetry ingestion",
    description: "Subscribe to MQTT device telemetry and send readings to an Iggy topic in batches.",
    url: "/docs/connectors/sources/mqtt",
  },
  {
    title: "Observability",
    description: "Run Iggy with Prometheus and Grafana and watch broker metrics as you publish messages.",
    url: "/docs/tutorials/grafana-dashboard",
  },
];

export const agentEvents = [
  { offset: 41, action: "Draft created", state: "The agent prepared a reply. It still needs approval." },
  { offset: 42, action: "Reply approved", state: "A reviewer approved this draft. No send request has been recorded." },
  { offset: 43, action: "Send requested", state: "The outcome is unknown. Check the provider using the operation ID before retrying." },
  { offset: 44, action: "Receipt recorded", state: "The provider accepted the reply. Update the ticket without sending another email." },
];
