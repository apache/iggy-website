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

import { ArrowRight, ArrowUpRight, CodeXml, Gauge } from "lucide-react";
import { architectureTopics, featureTopics, useCaseTopics } from "@/components/feature-topics";
import Link from "next/link";
import { benchmarks, proposals } from "@/lib/docs-overview.mjs";
import { source } from "@/lib/source";
import { UpcomingNotice } from "@/components/upcoming-notice";
import { DocsDirectory } from "./directory";
import { getScreenshots } from "./docs-images";
import { ScreenshotGallery } from "./screenshot";
import { WelcomeSections } from "./sections";
import { SDKLinks } from "./sdk-links";
import { DocsActions } from "./page-actions";
import "./hero.css";

function TopicLinks({ topics }: { topics: typeof featureTopics }) {
  return (
    <div className="docs-topics">
      {topics.map(({ title, description, url, links, Icon }) => (
        <div className="docs-topic" key={url}>
          <Link href={url} prefetch={false} className="docs-topic-main">
            <h3>
              <Icon aria-hidden />
              {title}
              <ArrowUpRight aria-hidden />
            </h3>
            <p>{description}</p>
          </Link>
          {links && (
            <div className="docs-related">
              {links.map((link) => (
                link.url.endsWith(".json") ? (
                  <a key={link.url} href={link.url}>{link.label}</a>
                ) : (
                  <Link key={link.url} href={link.url} prefetch={false}>{link.label}</Link>
                )
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Benchmarks() {
  return (
    <nav className="docs-benchmarks" aria-labelledby="benchmarks-title">
      <h2 id="benchmarks-title"><Gauge size={19} aria-hidden />{benchmarks.title}</h2>
      <p>
        <span className="hidden @xl:inline">{benchmarks.description}</span>
        <span className="@xl:hidden">We publish iggy-bench and <abbr title="OpenMessaging Benchmark">OMB</abbr> runs.</span>
      </p>
      <div>
        {benchmarks.links.map(({ url, label }) => (
          <a key={url} href={url}>{label} <ArrowUpRight size={14} aria-hidden /></a>
        ))}
      </div>
    </nav>
  );
}

export function DocsHero() {
  const tree = source.getPageTree();
  const page = source.getPage([]);
  const images = getScreenshots();

  return (
    <div className="not-prose docs-overview">
      <header className="docs-hero">
        <div className="docs-hero-main">
          <div className="docs-hero-text">
            <div className="docs-eyebrow">
              <span aria-hidden /> Apache Iggy
            </div>
            <h1 className="docs-hero-lead">Hyper-Efficient Message Streaming at <strong>Laser Speed</strong></h1>
            <p className="docs-hero-description">Apache Iggy is a <strong>persistent message streaming</strong> platform written in <strong>Rust</strong>, capable of processing <em>millions of messages per second</em> at <em>ultra-low latency</em>.</p>
            <p className="mt-2"><Link href="/docs/connectors/introduction">Optional connectors</Link> link Iggy to external systems.</p>
            <div className="docs-hero-actions">
              <Link href="/docs/introduction/quickstart">
                Quickstart <ArrowRight />
              </Link>
              <a href="#sdks">
                <CodeXml /> Explore SDKs
              </a>
            </div>
          </div>
          <HeroLogo />
        </div>
        <Benchmarks />
      </header>

      <WelcomeSections screenshots={images.length > 0} />
      <DocsDirectory>
        <TopicLinks topics={architectureTopics} />
      </DocsDirectory>
      <section id="features">
        <div className="docs-section-heading">
          <h2>Features</h2>
          <Link href="/features">All features <ArrowRight /></Link>
        </div>
        <TopicLinks topics={featureTopics} />
        <nav className="docs-proposals" aria-label="Proposals on GitHub">
          <strong>Proposals</strong>
          {proposals.map(({ label, url }) => (
            <a key={url} href={url}>{label} <ArrowUpRight size={14} aria-hidden /></a>
          ))}
        </nav>
      </section>
      <section className="docs-use-cases" id="use-cases">
        <div className="docs-section-heading">
          <h2>Use cases</h2>
          <Link href="/powered-by#use-cases">More use cases <ArrowRight /></Link>
        </div>
        <TopicLinks topics={useCaseTopics} />
      </section>
      <SDKLinks tree={tree} />
      <ScreenshotGallery items={images} />

      <section className="docs-overview-links" id="overview">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2>Apache Iggy overview</h2>
          {page && <DocsActions url={page.url} path={page.path} />}
        </div>
        <p className="mb-4 text-fd-foreground">
          Producers append messages to a persistent log. Consumers read at their own pace and can replay retained messages. Applications connect directly over <Link href="/docs/server/networking">QUIC, WebSocket, TCP or HTTP</Link>. Run a <Link href="/docs/server/introduction">single server</Link> or a <Link href="/docs/clustering/deploy">cluster</Link> and <Link href="/docs/server/benchmarking">measure throughput and latency</Link> on your hardware.
        </p>
        <UpcomingNotice />
        <nav aria-label="On this page">
          {page?.data.toc.map((item) => (
            <a key={item.url} href={item.url}>{item.title}</a>
          ))}
        </nav>
      </section>
    </div>
  );
}

const beams = [
  ["#ff8736", "M-60 22H16C108 22 140 85 146 154"],
  ["#ffb44d", "M-60 84H14C66 84 112 108 134 152"],
  ["#818bff", "M-60 143H6C56 143 84 145 118 163"],
  ["#5e91ff", "M-60 218H-4C36 218 79 181 120 181"],
  ["#fc6596", "M-60 278H8C78 278 76 213 131 190"],
  ["#ff8736", "M378 83C516 83 495 20 618 20H660"],
  ["#9f83ff", "M466 101C561 101 563 70 630 70H660"],
  ["#5e91ff", "M425 218C555 218 527 256 627 256H660"],
  ["#fc6596", "M315 230C462 230 479 292 610 292H660"],
];

function HeroLogo() {
  return (
    <div className="docs-logo-art" aria-hidden>
      <svg viewBox="-60 0 720 300" fill="none" strokeLinecap="round">
        {beams.map(([color, d]) => (
          <g key={d} color={color} stroke="currentColor">
            <path d={d} strokeOpacity=".45" strokeWidth="1.5" />
            <path className="docs-signal" d={d} pathLength="100" strokeDasharray="1 23 14 4 1 57" strokeWidth="3" />
          </g>
        ))}
        <path fill="#ff973e" d="M206 25l2.5 8.5L217 36l-8.5 2.5L206 47l-2.5-8.5L195 36l8.5-2.5ZM584 121l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" />
        <circle cx="453" cy="50" r="2.5" fill="#ff973e" />
        <circle cx="269" cy="256" r="3" fill="#829cff" />
      </svg>
      <div className="docs-wordmark" />
    </div>
  );
}
