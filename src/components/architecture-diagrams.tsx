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

"use client";

import { useState, useEffect } from "react";
import { ChevronDown } from "lucide-react";

export function MessageFlowDiagram() {
  const [step, setStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const totalSteps = 7;

  useEffect(() => {
    setIsPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setStep((s) => (s + 1) % totalSteps);
    }, 2000);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const steps = [
    { label: "Client", desc: "Client sends messages via TCP/QUIC/WS/HTTP", icon: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93z" },
    { label: "Listener", desc: "Shard 0 accepts connections; the connection owner decodes requests", icon: "M21 3L3 10.53v.98l6.84 2.65L12.48 21h.98L21 3z" },
    { label: "Stream", desc: "Resolve the stream ID or name from local metadata", icon: "M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z" },
    { label: "Topic", desc: "Resolve the topic and target partition; compression is not applied", icon: "M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z" },
    { label: "Router", desc: "Request routed to owning shard via IggyNamespace hash", icon: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" },
    { label: "Partition", desc: "The partition primary admits and replicates the write through VSR", icon: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14z" },
    { label: "Segment", desc: "Flushed to .log file via vectored I/O (io_uring)", icon: "M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11z" },
  ];

  return (
    <div className="not-prose @container my-8 rounded-xl border border-fd-border bg-fd-card p-3 sm:p-6">
      <div className="flex flex-wrap gap-2 items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-fd-foreground m-0">Message Flow</h3>
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className="px-3 py-1 rounded-md text-xs font-medium bg-fd-accent text-fd-accent-foreground hover:opacity-80 transition-opacity"
        >
          {isPlaying ? "Pause" : "Play"}
        </button>
      </div>

      <div className="space-y-2">
        {steps.map((s, i) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={i === step}
            onClick={() => {
              setStep(i);
              setIsPlaying(false);
            }}
            className={`flex w-full items-center gap-2 @xs:gap-4 rounded-lg border px-2 @xs:px-4 py-3 text-left motion-safe:transition-colors
              ${i <= step ? "bg-fd-primary/10 border-fd-primary/30" : "bg-fd-muted/30 border-transparent hover:bg-fd-muted"}
              ${i === step ? "ring-2 ring-fd-primary/50" : ""}`}
          >
            <span className={`hidden @xs:flex size-9 shrink-0 items-center justify-center rounded-lg ${i <= step ? "bg-fd-primary text-fd-primary-foreground" : "bg-fd-muted text-fd-muted-foreground"}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d={s.icon} />
              </svg>
            </span>
            <span className="min-w-0 text-sm">
              <span className="block font-mono font-semibold text-fd-foreground">
                {i + 1}. {s.label}
              </span>
              <span className="mt-1 block text-fd-muted-foreground">{s.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ShardDiagram() {
  const [activeShard, setActiveShard] = useState(0);

  const shards = [
    {
      id: 0,
      label: "Shard 0 (Coordinator)",
      color: "var(--color-fd-primary)",
      features: ["Binds all listeners: TCP, QUIC, HTTP, WS", "Replica plane listener", "Metadata plane (left-right write handle)", "QUIC + HTTP terminate here", "Hands TCP/WS, plaintext or TLS, to shards (fd transfer)"],
      partitions: ["P0", "P3", "P6"],
    },
    {
      id: 1,
      label: "Shard 1",
      color: "#3b82f6",
      features: ["Metadata read handle (left-right)", "TCP/WS, plaintext or TLS, via fd transfer", "Owns partitions"],
      partitions: ["P1", "P4", "P7"],
    },
    {
      id: 2,
      label: "Shard 2",
      color: "#8b5cf6",
      features: ["Metadata read handle (left-right)", "TCP/WS, plaintext or TLS, via fd transfer", "Owns partitions"],
      partitions: ["P2", "P5", "P8"],
    },
  ];

  return (
    <div className="@container my-8 rounded-xl border border-fd-border bg-fd-card p-3 sm:p-6">
      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-6">Thread-per-Core Shard Architecture</h3>

      <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-4 mb-6">
        {shards.map((shard) => (
          <button
            key={shard.id}
            aria-pressed={activeShard === shard.id}
            onClick={() => setActiveShard(shard.id)}
            className={`
              relative rounded-xl border-2 p-4 text-left transition-all duration-300
              ${activeShard === shard.id
                ? "border-fd-primary bg-fd-primary/5 shadow-lg shadow-fd-primary/10"
                : "border-fd-border bg-fd-card hover:border-fd-muted-foreground/30"
              }
            `}
          >
            <div className="flex items-center gap-2 mb-3">
              <div
                className="w-3 h-3 rounded-full shard-pulse"
                style={{ backgroundColor: shard.color }}
              />
              <span className="text-xs font-mono font-bold text-fd-foreground">{shard.label}</span>
            </div>

            <div className="rounded-md bg-fd-muted/50 p-2 mb-2">
              <span className="text-[10px] font-mono text-fd-muted-foreground block mb-1">compio runtime</span>
              <div className="flex items-center gap-1">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 ring-glow" />
                <span className="text-[10px] text-fd-foreground">io_uring (default capacity: 4096)</span>
              </div>
            </div>

            <div className="space-y-1">
              {shard.features.map((f) => (
                <div key={f} className="flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full bg-fd-muted-foreground/50" />
                  <span className="text-[11px] text-fd-muted-foreground">{f}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {shard.partitions.map((p) => (
                <span
                  key={p}
                  className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-fd-accent text-fd-accent-foreground"
                >
                  {p}
                </span>
              ))}
            </div>

            <div className="absolute -top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-fd-secondary text-fd-secondary-foreground border border-fd-border">
              CPU {shard.id}
            </div>
          </button>
        ))}
      </div>

      <div className="rounded-lg bg-fd-muted/30 p-4">
        <div className="flex items-center gap-2 mb-2">
          <svg width="16" height="16" viewBox="0 0 16 16" className="text-fd-muted-foreground">
            <path d="M2 8h12M10 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" fill="none" />
          </svg>
          <span className="text-xs font-medium text-fd-muted-foreground">Inter-shard communication</span>
        </div>
        <p className="text-xs text-fd-muted-foreground m-0">
          Shards communicate via <code className="text-[11px]">crossfire</code> bounded mpsc channels. Metadata mutations route to Shard 0, the only shard that commits metadata; peers hold left-right read handles.
          CPU labels and partition assignments above are illustrative. Partition ops route to the owning shard via the lock-free <code className="text-[11px]">papaya::HashMap&lt;IggyNamespace, PartitionLocation&gt;</code>.
        </p>
      </div>
    </div>
  );
}

export function IoUringComparison() {
  return (
    <div className="my-8 grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="rounded-xl border border-fd-border bg-fd-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
          <h4 className="text-sm font-semibold text-fd-foreground m-0">epoll (readiness-based)</h4>
        </div>
        <div className="space-y-3">
          {["App asks: \"Is FD ready?\"", "Kernel: \"Yes, it's ready\"", "App performs the I/O itself"].map((text, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="mt-0.5 text-xs font-mono text-fd-muted-foreground w-4 shrink-0">{i + 1}.</span>
              <div className="rounded-md bg-fd-muted/50 p-2 flex-1">
                <span className="text-[11px] text-fd-foreground block">{text}</span>
              </div>
            </div>
          ))}
          <div className="rounded-md bg-red-500/10 border border-red-500/20 p-2 mt-2">
            <span className="text-[11px] text-red-800 dark:text-red-400 block">Regular files cannot be registered with epoll. Tokio uses a blocking pool for file I/O (512 threads by default, configurable).</span>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-fd-primary/30 bg-fd-card p-5 shadow-lg shadow-fd-primary/5">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-2.5 h-2.5 rounded-full bg-fd-primary shard-pulse" />
          <h4 className="text-sm font-semibold text-fd-foreground m-0">io_uring (completion-based)</h4>
        </div>
        <div className="space-y-3">
          {["App submits I/O to Submission Queue (SQ)", "Kernel completes the I/O asynchronously", "Result placed in Completion Queue (CQ)"].map((text, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="mt-0.5 text-xs font-mono text-fd-muted-foreground w-4 shrink-0">{i + 1}.</span>
              <div className="rounded-md bg-fd-primary/10 p-2 flex-1">
                <span className="text-[11px] text-fd-foreground block">{text}</span>
              </div>
            </div>
          ))}
          <div className="rounded-md bg-emerald-500/10 border border-emerald-500/20 p-2 mt-2">
            <span className="text-[11px] text-emerald-800 dark:text-emerald-400 block">SQ and CQ are shared ring buffers. Batching amortizes submission and completion syscalls across operations.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SegmentVisualization() {
  const [expanded, setExpanded] = useState<number | null>(0);

  const segments = [
    { offset: 0, size: "1 GiB", messages: "~16M msgs", status: "sealed", startOffset: 0, endOffset: 15999999 },
    { offset: 16000000, size: "1 GiB", messages: "~16M msgs", status: "sealed", startOffset: 16000000, endOffset: 31999999 },
    { offset: 32000000, size: "412 MiB", messages: "~6.5M msgs", status: "active", startOffset: 32000000, endOffset: 38500000 },
  ];

  return (
    <div className="my-8 rounded-xl border border-fd-border bg-fd-card p-3 sm:p-6 @container">
      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-2">Partition Storage Layout</h3>
      <p className="text-xs text-fd-muted-foreground m-0 mb-5">
        Example partition at the default 1 GiB segment size. Rotation can exceed that size by one batch. Message counts depend on payload and batch sizes. Select a segment to inspect its files.
      </p>

      <div className="space-y-3">
        {segments.map((seg, i) => (
          <button
            key={i}
            aria-expanded={expanded === i}
            onClick={() => setExpanded(expanded === i ? null : i)}
            className={`
              w-full text-left rounded-lg border p-3 @lg:p-4 transition-colors duration-300
              ${seg.status === "active"
                ? "border-fd-primary/50 bg-fd-primary/5"
                : "border-fd-border bg-fd-muted/20 hover:border-fd-muted-foreground/30"
              }
              ${expanded === i ? "shadow-lg" : ""}
            `}
          >
            <div className="flex flex-col gap-2 @sm:flex-row @sm:items-center @sm:justify-between">
              <div className="flex min-w-0 flex-col gap-2 @lg:flex-row @lg:items-center">
                <div className="w-full @lg:w-32 h-2 rounded-full bg-fd-muted/50 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      seg.status === "active"
                        ? "bg-fd-primary segment-fill-active"
                        : "bg-fd-muted-foreground/40"
                    }`}
                    style={{ width: seg.status === "active" ? "40%" : "100%" }}
                  />
                </div>
                <div>
                  <span className="text-xs font-mono font-bold text-fd-foreground block">
                    {String(seg.offset).padStart(20, "0")}
                  </span>
                  <span className="text-xs text-fd-muted-foreground">
                    {seg.size} / {seg.messages}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    seg.status === "active"
                      ? "bg-fd-primary text-fd-primary-foreground"
                      : "bg-fd-muted text-fd-muted-foreground"
                  }`}
                >
                  {seg.status === "active" ? "writing" : "sealed"}
                </span>
                <svg width="12" height="12" viewBox="0 0 12 12" className={`text-fd-muted-foreground transition-transform duration-200 ${expanded === i ? "rotate-180" : ""}`}>
                  <path d="M3 4.5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                </svg>
              </div>
            </div>

            {expanded === i && (
              <div className="mt-4 pt-3 border-t border-fd-border/50 animate-fade-in">
                <div className="grid @xs:grid-cols-2 gap-3 mb-3">
                  <div className="rounded-lg bg-fd-accent/30 p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-2 h-2 rounded bg-fd-primary/60" />
                      <span className="text-xs font-mono font-bold text-fd-foreground">.log</span>
                    </div>
                    <span className="text-xs text-fd-muted-foreground block">Message data (headers + payloads)</span>
                    <span className="text-xs text-fd-muted-foreground block">batch records, 48-byte header per message</span>
                  </div>
                  <div className="rounded-lg bg-fd-accent/30 p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-2 h-2 rounded bg-blue-500/60" />
                      <span className="text-xs font-mono font-bold text-fd-foreground">.index</span>
                    </div>
                    <span className="text-xs text-fd-muted-foreground block">Positional + time indexes</span>
                    <span className="text-xs text-fd-muted-foreground block">Fast offset and timestamp lookups</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs text-fd-muted-foreground">
                  <span>Offsets: <code className="text-fd-foreground">{seg.startOffset.toLocaleString()}</code> .. <code className="text-fd-foreground">{seg.endOffset.toLocaleString()}</code></span>
                  {seg.status === "sealed" && <span>Read-only segment</span>}
                  {seg.status === "active" && <span>Active, flushed with vectored I/O</span>}
                </div>
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function FieldBar({ fields, active }: {
  fields: { name: string; size: number; color: string }[];
  active?: string;
}) {
  return (
    <div aria-hidden className="mb-4 flex h-3 divide-x divide-fd-card overflow-hidden rounded">
      {fields.map(({ name, size, color }) => (
        <div
          key={name}
          className="transition-opacity"
          style={{ flex: size, backgroundColor: color, opacity: active && active !== name ? 0.3 : 1 }}
        />
      ))}
    </div>
  );
}

export function MessageHeaderDiagram() {
  const [active, setActive] = useState<string>();

  const fields = [
    { name: "checksum", bytes: "0-8", size: 8, type: "u64", desc: "xxHash3 integrity checksum", color: "#ef4444" },
    { name: "id", bytes: "8-24", size: 16, type: "u128", desc: "Client-supplied 128-bit ID. The Rust SDK generates a UUIDv4 when omitted", color: "#f59e0b" },
    { name: "offset", bytes: "24-32", size: 8, type: "u64", desc: "Increasing offset within the partition", color: "#10b981" },
    { name: "timestamp", bytes: "32-40", size: 8, type: "u64", desc: "Server-assigned timestamp", color: "#3b82f6" },
    { name: "origin_ts", bytes: "40-48", size: 8, type: "u64", desc: "Client-provided timestamp", color: "#6366f1" },
    { name: "hdrs_len", bytes: "48-52", size: 4, type: "u32", desc: "User headers length", color: "#8b5cf6" },
    { name: "pay_len", bytes: "52-56", size: 4, type: "u32", desc: "Payload length", color: "#a855f7" },
    { name: "reserved", bytes: "56-64", size: 8, type: "u64", desc: "Reserved (must be 0)", color: "#6b7280" },
  ];

  return (
    <div className="not-prose @container my-8 rounded-xl border bg-fd-card p-3 sm:p-6">
      <h3 className="mb-2 text-lg font-semibold text-fd-foreground">Rust SDK Header (64 bytes, little-endian)</h3>
      <p className="mb-5 text-sm text-fd-muted-foreground">
        This is the SDK byte representation. Wire and disk batches use a 48-byte per-message frame header.
      </p>
      <FieldBar fields={fields} active={active} />
      <div className="grid items-start gap-2 @lg:grid-cols-2">
        {fields.map((field) => {
          const open = active === field.name;
          return (
            <div key={field.name} className="rounded-lg border">
              <button
                type="button"
                aria-expanded={open}
                className="flex min-h-11 w-full items-center gap-[8px] rounded-lg px-[10px] py-2 text-left hover:bg-fd-accent aria-expanded:bg-fd-accent"
                onClick={() => setActive(open ? undefined : field.name)}
              >
                <span className="size-[10px] shrink-0 rounded-sm" style={{ backgroundColor: field.color }} />
                <span className="flex flex-1 flex-wrap items-center justify-between gap-x-2 font-mono">
                  <span className="text-sm font-medium text-fd-foreground">{field.name}</span>
                  <span className="text-xs text-fd-muted-foreground">Bytes {field.bytes}</span>
                </span>
                <ChevronDown aria-hidden className={`size-[16px] shrink-0 ${open ? "rotate-180" : ""}`} />
              </button>
              {open && (
                <div className="p-3 text-sm">
                  <span className="font-mono text-xs text-fd-muted-foreground">{field.type}, {field.size} bytes</span>
                  <p>{field.desc}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BenchmarkChart() {
  const metrics = [
    { label: "8 partitions P9999", tokio: 100, tpc: 19, improvement: "81%" },
    { label: "16 partitions P95", tokio: 100, tpc: 72, improvement: "28%" },
    { label: "16 partitions P99", tokio: 100, tpc: 68, improvement: "32%" },
    { label: "16 partitions P9999", tokio: 100, tpc: 8, improvement: "92%" },
    { label: "32 partitions P95", tokio: 100, tpc: 43, improvement: "57%" },
    { label: "32 partitions P99", tokio: 100, tpc: 40, improvement: "60%" },
  ];

  return (
    <div className="my-8 rounded-xl border border-fd-border bg-fd-card p-6">
      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-2">Latency Improvements: Tokio vs Thread-per-Core</h3>
      <p className="text-xs text-fd-muted-foreground m-0 mb-5">
        Selected historical results (lower is better): v0.5.0 vs v0.7.0 at approximately 1,000 MB/s per node. See the linked migration benchmark for workloads.
      </p>

      <div className="space-y-4">
        {metrics.map((m, i) => (
          <div key={i}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-mono text-fd-muted-foreground">{m.label}</span>
              <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400">-{m.improvement}</span>
            </div>
            <div className="flex gap-1.5">
              <div className="flex-1 h-5 rounded bg-fd-muted/50 relative overflow-hidden">
                <div className="h-full rounded bg-red-500/40 bench-bar" style={{ width: `${m.tokio}%` }} />
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-mono text-fd-foreground">tokio</span>
              </div>
              <div className="flex-1 h-5 rounded bg-fd-muted/50 relative overflow-hidden">
                <div className="h-full rounded bg-fd-primary/45 bench-bar" style={{ width: `${m.tpc}%` }} />
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-mono text-fd-foreground">thread-per-core</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NamespacePacking() {
  const fields = [
    { name: "Zero for partitions", size: 12, color: "#78859c", range: "63..52" },
    { name: "Stream", size: 20, color: "#f59e0b", range: "51..32", limit: "1,048,576" },
    { name: "Topic", size: 12, color: "#3b82f6", range: "31..20", limit: "4,096" },
    { name: "Partition", size: 20, color: "#10b981", range: "19..0", limit: "1,000,000" },
  ];

  return (
    <div className="not-prose @container my-8 rounded-xl border bg-fd-card p-3 sm:p-6">
      <h3 className="mb-2 text-lg font-semibold text-fd-foreground">Iggy<wbr />Namespace Bit Packing (u64)</h3>
      <p className="mb-5 text-sm text-fd-muted-foreground">
        Stream, topic, and partition IDs are packed into a single u64 for efficient hashing and shard routing. Bit 63 is reserved for the separate metadata consensus group.
      </p>
      <FieldBar fields={fields} />
      <dl className="grid gap-2 @lg:grid-cols-2">
        {fields.map((field) => (
          <div key={field.name} className="rounded-lg border p-3 text-sm">
            <dt className="flex flex-wrap items-center justify-between gap-x-2">
              <span className="flex items-center gap-2 font-medium text-fd-foreground">
                <span className="size-[10px] shrink-0 rounded-sm" style={{ backgroundColor: field.color }} />
                {field.name}
              </span>
              <span className="font-mono text-xs text-fd-muted-foreground">Bits {field.range}</span>
            </dt>
            <dd className="mt-1 flex flex-wrap justify-between gap-x-2 text-fd-muted-foreground">
              <span>{field.size} bits</span>
              {field.limit && <span>Max {field.limit}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function StreamHierarchy() {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    stream: true,
    "topic-user": true,
    "topic-order": true,
    "partition-user-0": false,
    "partition-user-1": false,
    "partition-user-2": false,
    "partition-order-0": false,
    "partition-order-1": false,
    "partition-order-2": false,
  });

  const toggle = (key: string) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const Chevron = ({ open }: { open: boolean }) => (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      className={`shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`}
    >
      <path d="M5 3l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );

  const SegmentBadge = ({ label, active }: { label: string; active?: boolean }) => (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-mono ${
        active
          ? "bg-fd-primary/10 border border-fd-primary/30 text-fd-primary"
          : "bg-fd-muted/40 border border-fd-border text-fd-muted-foreground"
      }`}
    >
      {active && <span className="w-1.5 h-1.5 rounded-full bg-fd-primary animate-pulse" />}
      {label}
    </span>
  );

  const partitions = (topicKey: string) =>
    [0, 1, 2].map((p) => {
      const pKey = `partition-${topicKey}-${p}`;
      return (
        <div key={pKey} className="@lg:ml-8 mt-1.5">
          <button
            aria-expanded={!!expanded[pKey]}
            onClick={() => toggle(pKey)}
            className="flex items-center gap-2 w-full rounded-md @xs:px-3 py-2 text-left transition-colors hover:bg-[#10b981]/10 border border-transparent hover:border-[#10b981]/20"
          >
            <Chevron open={!!expanded[pKey]} />
            <span className="w-2 h-2 rounded-full bg-[#10b981] shrink-0" />
            <span className="text-sm font-mono font-medium text-fd-foreground">Partition {p}</span>
            <span className="ml-auto hidden text-xs text-fd-muted-foreground @lg:block">append-only log</span>
          </button>
          {expanded[pKey] && (
            <div className="@lg:ml-10 mt-1.5 flex flex-wrap gap-1.5">
              <SegmentBadge label="seg-0 (sealed)" />
              <SegmentBadge label="seg-1 (sealed)" />
              <SegmentBadge label={`seg-2 (active)`} active />
            </div>
          )}
        </div>
      );
    });

  const topics = [
    { key: "user", name: "user-events", partitionCount: 3, messageRate: "~2.4M msg/s" },
    { key: "order", name: "order-events", partitionCount: 3, messageRate: "~1.8M msg/s" },
  ];

  return (
    <div className="not-prose @container my-8 rounded-xl border border-fd-border bg-fd-card p-3 sm:p-6">
      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-5">Stream Hierarchy</h3>

      <div className="rounded-xl border-2 border-fd-primary/40 bg-fd-primary/5 p-2 @lg:p-4">
        <button
          aria-expanded={expanded.stream}
          onClick={() => toggle("stream")}
          className="flex items-center gap-2 w-full text-left"
        >
          <Chevron open={expanded.stream} />
          <span className="w-3 h-3 rounded bg-fd-primary shrink-0" />
          <span className="text-sm font-mono font-bold text-fd-foreground">Stream: orders</span>
          <span className="ml-auto hidden text-xs text-fd-muted-foreground @lg:block">ID: 0</span>
        </button>

        {expanded.stream && (
          <div className="mt-3 space-y-2">
            {topics.map((topic) => (
              <div
                key={topic.key}
                className="@lg:ml-4 rounded-lg border border-[#3b82f6]/30 bg-[#3b82f6]/5 p-3"
              >
                <button
                  aria-expanded={!!expanded[`topic-${topic.key}`]}
                  onClick={() => toggle(`topic-${topic.key}`)}
                  className="flex items-center gap-2 w-full text-left"
                >
                  <Chevron open={!!expanded[`topic-${topic.key}`]} />
                  <span className="w-2.5 h-2.5 rounded bg-[#3b82f6] shrink-0" />
                  <span className="text-sm font-mono font-bold text-fd-foreground">Topic: {topic.name}</span>
                  <span className="ml-auto hidden text-xs text-fd-muted-foreground @lg:block">{topic.partitionCount} partitions / {topic.messageRate}</span>
                </button>

                {expanded[`topic-${topic.key}`] && (
                  <div className="mt-1">
                    {partitions(topic.key)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-fd-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-fd-primary" /> Stream</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-[#3b82f6]" /> Topic</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#10b981]" /> Partition</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-fd-muted-foreground/40" /> Segment</span>
      </div>
    </div>
  );
}

export function AppendOnlyLogViz() {
  const [last, setLast] = useState(5);
  const [consumer, setConsumer] = useState(2);
  const first = Math.max(0, last - 11);

  return (
    <div className="not-prose my-8 rounded-xl border bg-fd-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">Append-only log</h3>
        <div className="flex flex-wrap items-center gap-3 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              setLast(5);
              setConsumer(2);
            }}
            className="text-fd-muted-foreground hover:text-fd-foreground"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => setLast((offset) => offset + 1)}
            className="rounded-lg border bg-fd-secondary px-3 py-1.5 hover:bg-fd-accent"
          >
            Append message
          </button>
        </div>
      </div>
      <p className="mt-3 text-sm text-fd-muted-foreground">
        Select a message to move the consumer. Appending a message leaves the consumer at its current offset.
      </p>
      <div className="my-5 grid grid-cols-[repeat(auto-fit,minmax(3.75rem,1fr))] gap-2">
        {Array.from({ length: last - first + 1 }, (_, index) => {
          const offset = first + index;
          return (
            <button
              type="button"
              key={offset}
              aria-pressed={consumer === offset}
              onClick={() => setConsumer(offset)}
              className="flex flex-col items-center rounded-lg border py-2 font-mono hover:bg-fd-accent aria-pressed:border-fd-primary aria-pressed:bg-fd-primary/10 aria-pressed:text-fd-primary"
            >
              <span className="text-xs">msg</span>
              <span className="font-semibold">{offset}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-between gap-2 font-mono text-sm" role="status">
        <span className="text-fd-primary">Consumer offset {consumer}</span>
        <span>Last offset {last}</span>
      </div>
    </div>
  );
}

export function ConsumerGroupViz() {
  const consumers = [
    { id: "A", color: "#f59e0b", partitions: ["P0", "P3"] },
    { id: "B", color: "#3b82f6", partitions: ["P1", "P4"] },
    { id: "C", color: "#10b981", partitions: ["P2", "P5"] },
  ];

  const allPartitions = ["P0", "P1", "P2", "P3", "P4", "P5"];

  const getConsumerForPartition = (p: string) =>
    consumers.find((c) => c.partitions.includes(p))!;

  return (
    <div className="@container my-8 rounded-xl border border-fd-border bg-fd-card p-3 sm:p-6">
      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-2">Consumer Group</h3>
      <p className="text-xs text-fd-muted-foreground m-0 mb-6">
        Within this group, each partition has at most one member permitted to poll it. Joins and leaves trigger rebalancing; pending handoffs can temporarily pause polling.
      </p>

      <div className="grid grid-cols-1 @2xl:grid-cols-[1fr_auto_1fr] gap-6 items-center">
        <div className="space-y-3">
          <span className="text-[11px] font-mono text-fd-muted-foreground uppercase tracking-wider">Consumers</span>
          {consumers.map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-3 rounded-lg border border-fd-border p-3 bg-fd-muted/10"
              style={{ borderLeftColor: c.color, borderLeftWidth: 3 }}
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                style={{ backgroundColor: c.color }}
              >
                {c.id}
              </div>
              <div>
                <span className="text-xs font-mono font-medium text-fd-foreground block">Consumer {c.id}</span>
                <span className="text-[10px] text-fd-muted-foreground">{c.partitions.join(", ")}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden @2xl:flex flex-col items-center gap-1">
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const consumer = consumers[i % 3];
            return (
              <div key={i} className="flex items-center gap-0">
                <div className="w-12 h-px" style={{ backgroundColor: consumer.color + "80" }} />
                <svg width="8" height="8" viewBox="0 0 8 8" style={{ color: consumer.color }}>
                  <path d="M0 0L8 4L0 8z" fill="currentColor" opacity="0.6" />
                </svg>
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          <span className="text-[11px] font-mono text-fd-muted-foreground uppercase tracking-wider">Partitions</span>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2">
            {allPartitions.map((p) => {
              const consumer = getConsumerForPartition(p);
              return (
                <div
                  key={p}
                  className="flex items-center gap-2 rounded-lg border border-fd-border p-2.5 bg-fd-muted/10"
                >
                  <div
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: consumer.color }}
                  />
                  <span className="text-xs font-mono font-bold text-fd-foreground">{p}</span>
                  <span
                    className="text-[9px] font-mono ml-auto px-1.5 py-0.5 rounded"
                    style={{ backgroundColor: consumer.color + "20", color: consumer.color }}
                  >
                    {consumer.id}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ServerEcosystem() {
  const ring = [
    { label: "Producers", sub: "Send messages", color: "#f59e0b", pos: "top" },
    { label: "Consumers", sub: "Poll messages", color: "#10b981", pos: "top" },
    { label: "Consumer Groups", sub: "Horizontal scaling", color: "#3b82f6", pos: "top" },
    { label: "Web UI", sub: "Dashboard", color: "#a855f7", pos: "bottom", href: "/docs/web_ui/start" },
    { label: "CLI", sub: "Terminal management", color: "#6366f1", pos: "bottom", href: "/docs/cli/start" },
    { label: "MCP Server", sub: "LLM integration", color: "#ec4899", pos: "bottom", href: "/docs/ai/mcp" },
    { label: "Connectors", sub: "Sources & Sinks", color: "#14b8a6", pos: "bottom", href: "/docs/connectors/introduction" },
    { label: "Benchmarks", sub: "iggy-bench", color: "#f97316", pos: "bottom", href: "/docs/server/benchmarking" },
  ];

  return (
    <div className="my-8 rounded-xl border border-fd-border bg-fd-card p-6">
      <div className="flex flex-col items-center mb-6">
        <div className="relative rounded-2xl border-2 border-fd-primary/40 bg-gradient-to-br from-fd-primary/10 to-fd-primary/5 px-8 py-5 text-center shadow-lg shadow-fd-primary/10">
          <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-fd-primary shard-pulse" />
          <span className="text-lg font-bold text-fd-primary block">Iggy Server</span>
          <span className="text-xs text-fd-muted-foreground block mt-1">Thread-per-core + io_uring (Linux)</span>
          <div className="flex justify-center gap-1.5 mt-2">
            {["TCP :8090", "QUIC :8080", "HTTP :3000", "WS :8092"].map((p) => (
              <span key={p} className="px-1.5 py-0.5 rounded text-[8px] font-mono font-medium bg-fd-primary/15 text-fd-primary">{p}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {ring.map((item) => {
          const inner = (
            <>
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-xs font-semibold text-fd-foreground group-hover:text-fd-primary transition-colors">{item.label}</span>
              </div>
              <span className="text-[10px] text-fd-muted-foreground pl-3.5">{item.sub}</span>
            </>
          );
          const cls = "rounded-lg border border-fd-border bg-fd-muted/10 p-3 transition-all hover:border-fd-primary/30 hover:shadow-md hover:shadow-fd-primary/5 group";
          if ("href" in item && item.href) {
            return <a key={item.label} href={item.href} className={`${cls} no-underline`}>{inner}</a>;
          }
          return <div key={item.label} className={cls}>{inner}</div>;
        })}
      </div>

      <div className="mt-4 rounded-lg bg-fd-muted/20 p-3">
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-[10px] text-fd-muted-foreground">
          <span><strong className="text-fd-foreground">SDKs:</strong> Rust, Python, Java, Go, Node.js, C#, C++, PHP</span>
          <span><strong className="text-fd-foreground">Security:</strong> TLS, Argon2id, AES-256-GCM, RBAC</span>
          <span><strong className="text-fd-foreground">Observability:</strong> Prometheus, OpenTelemetry</span>
        </div>
      </div>
    </div>
  );
}

export function ConnectorPipeline() {
  const sources = [
    { name: "PostgreSQL", color: "#336791" },
    { name: "Elasticsearch", color: "#00bfb3" },
    { name: "Random", color: "#6b7280" },
  ];
  const sinks = [
    { name: "PostgreSQL", color: "#336791" },
    { name: "MongoDB", color: "#47a248" },
    { name: "Elasticsearch", color: "#00bfb3" },
    { name: "Iceberg", color: "#4a90d9" },
    { name: "Quickwit", color: "#a855f7" },
    { name: "Stdout", color: "#6b7280" },
  ];
  const transforms = ["add_fields", "delete_fields", "filter_fields", "update_fields"];

  const Arrow = () => (
    <>
      <svg width="40" height="16" viewBox="0 0 40 16" className="text-fd-primary hidden md:block shrink-0">
        <path d="M0 8h32l-5-5M32 8l-5 5" stroke="currentColor" strokeWidth="1.5" fill="none" />
      </svg>
      <svg width="16" height="32" viewBox="0 0 16 32" className="text-fd-primary md:hidden shrink-0 mx-auto">
        <path d="M8 0v24l-5-5M8 24l5-5" stroke="currentColor" strokeWidth="1.5" fill="none" />
      </svg>
    </>
  );

  return (
    <div className="my-8 rounded-xl border border-fd-border bg-fd-card p-6">
      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-2">Source Flow (Ingest)</h3>
      <p className="text-xs text-fd-muted-foreground m-0 mb-4">Source plugins fetch or generate data for Iggy streams</p>

      <div className="flex flex-col md:flex-row items-center gap-3 mb-8">
        <div className="flex-1 w-full rounded-lg border border-fd-border bg-fd-muted/20 p-4">
          <span className="text-xs font-semibold text-fd-muted-foreground block mb-2">Data source</span>
          <div className="flex flex-wrap gap-1.5">
            {sources.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-fd-card text-fd-foreground border border-fd-border">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        </div>

        <Arrow />

        <div className="flex-1 w-full rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
          <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-400 block mb-1">Connector runtime</span>
          <span className="text-[10px] text-fd-muted-foreground block mb-2">Source plugin: poll()</span>
          <div className="rounded bg-fd-muted/30 px-2 py-1">
            <span className="text-[10px] text-fd-muted-foreground">Runtime transforms: </span>
            {transforms.map((t, i) => (
              <span key={t}>
                <code className="text-[9px] text-fd-foreground">{t}</code>
                {i < transforms.length - 1 && <span className="text-[10px] text-fd-muted-foreground">, </span>}
              </span>
            ))}
          </div>
          <span className="text-[10px] text-fd-muted-foreground block mt-2">Encode and send to Iggy</span>
        </div>

        <Arrow />

        <div className="shrink-0 rounded-lg border-2 border-fd-primary/40 bg-fd-primary/5 px-5 py-3 text-center">
          <span className="text-sm font-bold text-fd-primary block">Iggy</span>
          <span className="text-[10px] text-fd-muted-foreground">Stream / Topic</span>
        </div>
      </div>

      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-2">Sink Flow (Egress)</h3>
      <p className="text-xs text-fd-muted-foreground m-0 mb-4">Iggy messages are polled, transformed and passed to sink plugins</p>

      <div className="flex flex-col md:flex-row items-center gap-3">
        <div className="shrink-0 rounded-lg border-2 border-fd-primary/40 bg-fd-primary/5 px-5 py-3 text-center">
          <span className="text-sm font-bold text-fd-primary block">Iggy</span>
          <span className="text-[10px] text-fd-muted-foreground">Consumer Group</span>
        </div>

        <Arrow />

        <div className="flex-1 w-full rounded-lg border border-blue-500/30 bg-blue-500/5 p-4">
          <span className="text-xs font-semibold text-blue-800 dark:text-blue-400 block mb-1">Connector runtime</span>
          <span className="text-[10px] text-fd-muted-foreground block mb-2">Poll and decode from Iggy</span>
          <div className="rounded bg-fd-muted/30 px-2 py-1">
            <span className="text-[10px] text-fd-muted-foreground">Runtime transforms: </span>
            {transforms.map((t, i) => (
              <span key={t}>
                <code className="text-[9px] text-fd-foreground">{t}</code>
                {i < transforms.length - 1 && <span className="text-[10px] text-fd-muted-foreground">, </span>}
              </span>
            ))}
          </div>
          <span className="text-[10px] text-fd-muted-foreground block mt-2">Sink plugin: consume()</span>
        </div>

        <Arrow />

        <div className="flex-1 w-full rounded-lg border border-fd-border bg-fd-muted/20 p-4">
          <span className="text-xs font-semibold text-fd-muted-foreground block mb-2">External System</span>
          <div className="flex flex-wrap gap-1.5">
            {sinks.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-fd-card text-fd-foreground border border-fd-border">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WhyIggy() {
  const comparisons = [
    {
      label: "Runtime",
      traditional: "JVM / Go runtime with GC pauses",
      iggy: "Native Rust, zero GC, predictable latency",
      iggyColor: "#10b981",
    },
    {
      label: "I/O model",
      traditional: "epoll + blocking thread pool for disk",
      iggy: "io_uring completion-based I/O on Linux",
      iggyColor: "#f59e0b",
    },
    {
      label: "Threading",
      traditional: "Work-stealing across shared threads",
      iggy: "Thread-per-core, configurable CPU/NUMA affinity",
      iggyColor: "#3b82f6",
    },
    {
      label: "Serialization",
      traditional: "Full deserialization on every read",
      iggy: "Zero-copy views into raw buffers",
      iggyColor: "#8b5cf6",
    },
    {
      label: "Memory",
      traditional: "Heap allocations on hot path",
      iggy: "4 GiB pool budget, on-demand buffers, 28 sizes (4 KiB to 512 MiB)",
      iggyColor: "#ec4899",
    },
    {
      label: "Binary",
      traditional: "JVM + Zookeeper / KRaft + dependencies",
      iggy: "Single ~20 MB binary with native OS libraries",
      iggyColor: "#14b8a6",
    },
  ];

  return (
    <div className="not-prose my-8 rounded-xl border border-fd-border bg-fd-card p-4 sm:p-6">
      <h3 className="text-lg font-semibold text-fd-foreground m-0 mb-2">Why Iggy?</h3>
      <p className="text-sm text-fd-muted-foreground m-0 mb-5">How Iggy compares to traditional message streaming platforms</p>

      <div className="space-y-2 text-sm leading-normal">
        <div className="grid grid-cols-2 sm:grid-cols-[100px_1fr_1fr] md:grid-cols-[120px_1fr_1fr] gap-2 mb-1">
          <span className="hidden sm:block font-semibold text-fd-muted-foreground" />
          <span className="font-semibold text-fd-muted-foreground text-center">Traditional</span>
          <span className="font-semibold text-fd-primary text-center">Iggy</span>
        </div>
        {comparisons.map((c) => (
          <div key={c.label} className="grid grid-cols-2 sm:grid-cols-[100px_1fr_1fr] md:grid-cols-[120px_1fr_1fr] gap-2 items-center">
            <span className="col-span-2 sm:col-span-1 font-semibold text-fd-foreground">{c.label}</span>
            <div className="flex h-full items-center rounded-md bg-fd-muted/30 p-3">
              <span className="text-fd-muted-foreground">{c.traditional}</span>
            </div>
            <div className="flex h-full items-center rounded-md border p-3" style={{ borderColor: `${c.iggyColor}40`, backgroundColor: `${c.iggyColor}08` }}>
              <span className="text-fd-foreground">{c.iggy}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function QuickStartSnippet() {
  const steps = [
    { n: "1", label: "Start the server", code: "docker run --cap-add=SYS_NICE --security-opt seccomp=unconfined --ulimit memlock=-1:-1 -p 8090:8090 -e IGGY_TCP_ADDRESS=0.0.0.0:8090 -e IGGY_NODE_ADVERTISED_ADDRESS=localhost -e IGGY_ROOT_USERNAME=iggy -e IGGY_ROOT_PASSWORD=iggy apache/iggy" },
    { n: "2", label: "Add the SDK", code: "cargo add iggy" },
    { n: "3", label: "Connect and send", code: 'let client = IggyClient::from_connection_string("iggy://iggy:iggy@localhost:8090")?;\nclient.connect().await?;' },
  ];

  return (
    <div className="my-8 rounded-xl border border-fd-primary/20 bg-gradient-to-br from-fd-card to-fd-primary/3 p-6">
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-lg font-semibold text-fd-foreground m-0">Quick start</h3>
        <a href="/docs/introduction/getting-started" className="text-xs text-fd-primary no-underline hover:underline">Full tutorial →</a>
      </div>

      <div className="space-y-4">
        {steps.map((s) => (
          <div key={s.n} className="flex items-start gap-3">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-fd-primary text-fd-primary-foreground text-xs font-bold shrink-0 mt-1">{s.n}</span>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-semibold text-fd-foreground block mb-1.5">{s.label}</span>
              <pre className="text-[12px] font-mono text-fd-muted-foreground bg-fd-muted/30 rounded-lg px-3 py-2 m-0 overflow-x-auto whitespace-pre"><code>{s.code}</code></pre>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5 mt-4 pl-9">
        <span className="text-[10px] text-fd-muted-foreground mr-1">SDKs:</span>
        {["Rust", "Python", "Java", "Go", "Node.js", "C#", "C++", "PHP"].map((l) => (
          <span key={l} className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-fd-muted/50 text-fd-muted-foreground">{l}</span>
        ))}
      </div>
    </div>
  );
}
