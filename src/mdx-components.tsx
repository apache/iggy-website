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

import defaultMdxComponents from "fumadocs-ui/mdx";
import { Mermaid } from "@/components/mermaid";
import { AgentLog } from "@/components/docs/agent-log";
import { DocsHero } from "@/components/docs/hero";
import {
  MessageFlowDiagram,
  ShardDiagram,
  IoUringComparison,
  SegmentVisualization,
  MessageHeaderDiagram,
  BenchmarkChart,
  NamespacePacking,
  StreamHierarchy,
  AppendOnlyLogViz,
  ConsumerGroupViz,
  ConnectorPipeline,
  ServerEcosystem,
  WhyIggy,
  QuickStartSnippet,
} from "@/components/architecture-diagrams";
import { Bench090DurabilityChart, Bench090LatencyChart } from "@/components/bench-0-9-0";
import { DashboardChart } from "@/components/dashboard-chart";
import type { MDXComponents } from "mdx/types";

export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return {
    ...defaultMdxComponents,
    Mermaid,
    MessageFlowDiagram,
    ShardDiagram,
    IoUringComparison,
    SegmentVisualization,
    MessageHeaderDiagram,
    BenchmarkChart,
    NamespacePacking,
    StreamHierarchy,
    AppendOnlyLogViz,
    ConsumerGroupViz,
    ConnectorPipeline,
    ServerEcosystem,
    WhyIggy,
    QuickStartSnippet,
    DocsHero,
    AgentLog,
    Bench090DurabilityChart,
    Bench090LatencyChart,
    DashboardChart,
    ...components,
  };
}
