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

export const screenshots = [
  { name: "server", label: "Server startup", alt: "Apache Iggy server startup log", url: "/docs/server/introduction" },
  { name: "cli", label: "CLI", alt: "Commands and options in the Iggy CLI", url: "/docs/cli/commands" },
  { name: "web_ui", label: "Web UI", alt: "Topics in a stream in the Iggy Web UI", url: "/docs/web_ui/start" },
  { name: "iggy_architecture", label: "Architecture", alt: "How metadata, streams, topics, partitions and shards fit together", url: "/docs/introduction/architecture" },
  { name: "files_structure", label: "Data directory", alt: "Iggy data directory with log segments, indexes and offsets", url: "/docs/server/storage-engine#directory-layout" },
  { name: "iggy_mcp_server", label: "MCP server", alt: "Claude Code listing streams through the Iggy MCP server", url: "/docs/ai/mcp" },
  { name: "bench", label: "iggy-bench", alt: "Help and options for iggy-bench", url: "/docs/server/benchmarking" },
  { name: "benchmarking_platform", label: "Benchmarks", alt: "Apache Iggy public benchmark dashboard", url: "https://benchmarks.iggy.apache.org/" },
];
