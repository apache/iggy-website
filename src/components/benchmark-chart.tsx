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

import { ArrowRight, ArrowUpRight } from "lucide-react";
import { benchmarks } from "@/lib/docs-overview.mjs";

// The two passes per topology in content/blog/open-benchmarks.mdx.
// Both percentiles are measured per batch, in milliseconds.
const runs = [
  { nodes: 1, pass: 1, p99: 1.99, p999: 3.17, run: "2d47d398-04d9-4a4f-8e1b-a7cbbb43b6e3" },
  { nodes: 1, pass: 2, p99: 1.69, p999: 3.00, run: "4126ed60-acba-4b61-b8b8-1f56941d87a6" },
  { nodes: 3, pass: 1, p99: 1.90, p999: 2.90, run: "38500985-dbea-45d3-a8bd-3b0c2da62a79" },
  { nodes: 3, pass: 2, p99: 2.02, p999: 3.24, run: "390f4174-96c6-4ab9-9885-dc1c8e85803e" },
];
const largest = Math.max(...runs.map((row) => row.p999));

function Latency({ ms, label }: { ms: number; label: string }) {
  return (
    <span className="landing-latency">
      <span aria-hidden style={{ width: `${100 * ms / largest}%` }} />
      <span><span className="sr-only">{label} </span>{ms.toFixed(2)} ms</span>
    </span>
  );
}

export function BenchmarkSection() {
  const [dashboard, ...resources] = benchmarks.links;
  return (
    <section className="landing-section landing-width" id="benchmarks">
      <div className="landing-section-head">
        <h2>{benchmarks.title}</h2>
        <a href={dashboard.url}>Benchmark dashboard <ArrowRight size={16} aria-hidden /></a>
      </div>
      <div className="landing-benchmark">
        <div>
          <h3>Persisted writes at 800 MB/s</h3>
          <p>20 producers sent batches of 250 messages to Apache Iggy 0.10.0 on AWS i4i.4xlarge. Each bar shows the latency per batch measured by iggy-bench.</p>
          <p>Open a run for its command, hardware and raw results. In separate <a href="/blogs/2026/11/09/release-0.10.0/#single-node-090--0100">single-node throughput tests</a> without a rate limit, Iggy wrote 2.09 GB/s and read 2.65 GB/s.</p>
          <a href="/blogs/2026/11/19/open-benchmarks/">How we ran the tests <ArrowRight size={16} aria-hidden /></a>
        </div>
        <div>
          <div className="landing-run landing-legend" aria-hidden>
            <span>Cluster</span>
            <span>p99</span>
            <span>p99.9</span>
          </div>
          {runs.map(({ nodes, pass, p99, p999, run }) => {
            const cluster = nodes === 1 ? "1 node" : "3 nodes";
            return (
              <a
                key={run}
                href={`https://benchmarks.iggy.apache.org/runs/${run}`}
                className="landing-run"
              >
                <span>{cluster} <small>Run {pass}</small></span>
                <Latency label="p99" ms={p99} />
                <Latency label="p99.9" ms={p999} />
                <ArrowUpRight size={16} aria-hidden />
              </a>
            );
          })}
        </div>
      </div>
      <nav className="landing-benchmark-links" aria-label="Published benchmarks">
        {resources.map(({ label, url }) => (
          <a href={url} key={url}>
            {label === "OMB runs" ? "OpenMessaging Benchmark (OMB) runs" : label}
            <ArrowUpRight size={16} aria-hidden />
          </a>
        ))}
      </nav>
    </section>
  );
}
