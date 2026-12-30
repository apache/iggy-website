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

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bot, Cable, ChevronRight, GitBranch, MessageCircle, Network, SquareTerminal } from "lucide-react";
import Github from "devicons-react/lib/icons/GithubOriginal";
import { LandingCodeTabs } from "@/components/code-tabs";
import { BenchmarkSection } from "@/components/benchmark-chart";
import { clientSDKs } from "@/components/docs/sdk-links";
import { architectureTopics, featureTopics, useCaseTopics } from "@/components/feature-topics";
import { sdkExample } from "@/lib/sdk-examples";
import { LATENCY_MS, PRODUCER_BENCHMARK_URL } from "@/lib/benchmark";
import { source } from "@/lib/source";
import { SITE_DESCRIPTION } from "@/lib/site";

export const metadata: Metadata = {
  title: "Hyper-Efficient Message Streaming written in Rust",
  description: SITE_DESCRIPTION,
};

const release = "/blogs/2026/11/09/release-0.10.0";

function Intro() {
  const clients = clientSDKs(source.getPageTree());
  const highlights = [
    { figure: "Millions", label: "Messages/Second/Node", href: "#benchmarks" },
    { figure: `~${LATENCY_MS.producer.avg.toFixed(1)} ms`, label: "Avg Write Latency", href: PRODUCER_BENCHMARK_URL, title: "Apache Iggy 0.8.0, average per batch of 250 messages" },
    { figure: clients.length, label: "Language SDKs", href: "#sdks" },
    { figure: "100%", label: "Free & Open Source", href: "https://www.apache.org/licenses/LICENSE-2.0" },
  ];
  return (
    <section className="landing-hero">
      <div className="landing-width">
        <Link prefetch={false} href={release} className="landing-release">
          <span /> Apache Iggy 0.10.0 <ChevronRight size={15} aria-hidden />
        </Link>
        <div className="landing-headline">
          <h1>Hyper-Efficient <span>Message Streaming</span> at Laser Speed</h1>
        </div>
        <p className="landing-lead">
          <span>Apache Iggy™ is a high-performance, persistent message streaming platform written in <strong>Rust</strong>, capable of processing <strong>millions of messages per second</strong> with <strong>ultra-low latency</strong>.</span>
          <span className="landing-short">Built in Rust for <strong>millions of messages per second</strong> at <strong>ultra-low latency</strong>.</span>
        </p>
        <div className="landing-actions">
          <Link className="landing-primary" href="/docs/introduction/quickstart">Get started <ArrowRight size={18} aria-hidden /></Link>
          <a href="https://github.com/apache/iggy"><Github size={19} aria-hidden /> GitHub</a>
          <a href="https://discord.gg/apache-iggy"><MessageCircle size={18} aria-hidden /> Join Discord</a>
        </div>
        <dl className="landing-highlights">
          {highlights.map(({ figure, label, href, title }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <a href={href} title={title} aria-label={`${figure} ${label}${title ? ", " + title : ""}`}>
                  {figure}
                </a>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Capabilities({ tools = false }: { tools?: boolean }) {
  const upcoming = [
    ...featureTopics.filter((topic) => topic.upcoming),
    { title: "Rack-aware routing", url: "/docs/clustering/client-failover#read-and-send-in-the-clients-rack", Icon: Network },
  ];
  const core = featureTopics.filter((topic) => topic.architecture);
  const capabilities = tools ? [
    ...featureTopics.filter((topic) => !topic.upcoming && !topic.architecture),
    { title: "Optional connectors", description: "Move data between Iggy and external systems with source and sink plugins. Transform messages as they flow.", url: "/docs/connectors/introduction", Icon: Cable },
    { title: "MCP server", description: "Give agents access to streams, topics and consumer groups over HTTP or stdio. Limit tools to read-only operations when needed.", url: "/docs/ai/mcp", Icon: Bot },
    { title: "CLI", description: "Manage clusters, publish messages and inspect consumer offsets from the terminal. Switch between servers using named contexts.", url: "/docs/cli/start", Icon: SquareTerminal },
  ] : [...architectureTopics, ...core];

  return (
    <section className="landing-section landing-width" id={tools ? "tools" : "features"}>
      {tools ? (
        <div className="landing-section-head">
          <h2>Complete ecosystem</h2>
          <Link href="/docs" prefetch={false}>Browse docs <ArrowRight aria-hidden size={16} /></Link>
        </div>
      ) : (
        <div className="landing-performance">
          <h2>Built for <span>performance</span></h2>
          <p><span>Iggy combines <strong>io_uring</strong> with a <strong>thread-per-core, shared-nothing architecture</strong>.</span> <span>Pin each shard to its own CPU core with NUMA-aware memory placement.</span> <span>Lock-free metadata reads avoid thread contention on the hot path. Rust runs without GC pauses.</span></p>
          <nav aria-label="Performance">
            <Link href="/docs/introduction/architecture" prefetch={false}>Explore the architecture <ArrowRight size={16} aria-hidden /></Link>
            <Link href="/features" prefetch={false}>All features <ArrowRight size={16} aria-hidden /></Link>
          </nav>
        </div>
      )}
      <div className="landing-features">
        {capabilities.map(({ title, description, url, Icon }) => (
          <Link key={url} prefetch={false} href={url}>
            <Icon className="landing-icon" aria-hidden size={22} />
            <h3>{title} <ArrowUpRight size={16} aria-hidden /></h3>
            <p>{description}</p>
          </Link>
        ))}
      </div>
      {!tools && (
        <div className="landing-upcoming">
          <div>
            <GitBranch aria-hidden size={23} />
            <h3>In the next release</h3>
            <p>Replicate across datacenters over TCP or through object storage, move replicas online and read older data from tiered storage.</p>
          </div>
          <ul>
            {upcoming.map(({ title, url, Icon }) => (
              <li key={url}>
                <Link href={url} prefetch={false}><Icon size={17} aria-hidden /> {title} <ArrowUpRight aria-hidden size={16} /></Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Examples() {
  return (
    <section className="landing-section landing-width" id="sdks">
      <h2>How it works</h2>
      <ol className="landing-steps">
        <li><h3>Publish</h3><p>Producers send messages to a topic. A key, a partition ID or a balancing strategy selects the partition.</p></li>
        <li><h3>Route</h3><p>The shard that owns the partition appends the batch to its in-memory journal.</p></li>
        <li><h3>Persist</h3><p>Iggy writes batches to append-only segments with indexes for offsets and timestamps.</p></li>
        <li><h3>Replay</h3><p>Consumers read from an offset or timestamp. Consumer groups share the partitions and resume from saved offsets.</p></li>
      </ol>
      <div className="landing-section-head">
        <h3>Start streaming</h3>
        <Link prefetch={false} href="/docs/sdk/introduction">Compare SDKs <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <LandingCodeTabs clients={clientSDKs(source.getPageTree()).map(({ name, url, Icon }) => (
        { name, url, example: sdkExample(name, url), icon: <Icon size={22} aria-hidden /> }
      ))} />
    </section>
  );
}

function UseCases() {
  return (
    <section className="landing-section landing-width" id="use-cases">
      <div className="landing-section-head">
        <h2>Use cases</h2>
        <Link href="/powered-by#use-cases" prefetch={false}>Who uses Iggy <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <div className="landing-cases">
        {useCaseTopics.map(({ title, url, Icon, description }) => (
          <Link href={url} prefetch={false} key={url}>
            <Icon size={20} aria-hidden />
            <div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
            <ChevronRight size={18} aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <Intro />
      <Capabilities />
      <BenchmarkSection />
      <Examples />
      <Capabilities tools />
      <UseCases />
    </>
  );
}
