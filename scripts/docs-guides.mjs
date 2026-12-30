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

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, posix } from "node:path";
import { agentGuidePath, agentGuideSource, guideSources } from "../src/lib/docs-source.mjs";

const guides = [
  {
    path: "clustering/geo-topics.mdx",
    after: "multi-leader",
    title: "Geo topics",
    description: "Active-active streaming across datacenters with independent logs, object storage and direct TCP replication.",
    prepare(text) {
      const intro = "For direct TCP replication without an object store, see [the `geo_link` mode](#the-geo_link-mode).";
      return text
        .replace(/^# Geo topics\s+/, intro + "\n\n## Replication through object storage\n\n")
        .replace(/^> \[!IMPORTANT\]\n((?:> .*\n)+)/gm, (_, body) => body.replace(/^> /gm, ""))
        .replace(/^## Contents\n[\s\S]*?(?=^## )/m, "")
        .replace("[server README]", "[server reference]");
    },
  },
  {
    path: "server/tiered-storage.mdx",
    after: "storage-engine",
    title: "Tiered storage and geo peers",
    description: "Configure object storage for sealed segments, shadow streams and consumer positions across datacenters.",
    prepare(text) {
      const section = text.match(/^### Tiered storage\n[\s\S]*?(?=^## [^#]|(?![\s\S]))/m);
      return section?.[0].replace(/^### /gm, "## ");
    },
  },
  {
    path: "sdk/java/flink.mdx",
    after: "examples",
    title: "Apache Flink connector",
    description: "Read and write Iggy topics with Apache Flink, including Flink SQL, checkpoints and geo topics.",
    prepare(text) {
      return text.replace(/^# [^\n]+\n+/, "");
    },
  },
];

const openapi = "core/server/openapi.json";
export const guideFiles = [...Object.values(guideSources), openapi];

function copyOpenApi(root) {
  const input = join(root, openapi);
  const target = "public/openapi.json";
  if (!existsSync(input)) {
    rmSync(target, { force: true });
    return;
  }
  const bytes = readFileSync(input);
  if (!existsSync(target) || !bytes.equals(readFileSync(target))) writeFileSync(target, bytes);
}

function rewriteLinks(text, file, routes) {
  let fence = false;
  return text.split("\n").map((line) => {
    if (/^\s*```/.test(line)) fence = !fence;
    if (fence) return line;
    return line.replace(/\]\(([^)#:\s]+)(#[^)]*)?\)/g, (_, href, hash = "") => {
      const path = posix.normalize(posix.join(posix.dirname(file), href));
      let url = routes.get(path);
      if (path === "core/server/config.toml") url = "/docs/server/configuration#tiered_storage";
      if (path === "gateways/kafka/README.md") url = "/docs/gateways/kafka";
      if (path.startsWith("docs/")) url = "/" + path.replace(/\.mdx?$/, "");
      return `](${url ?? "https://github.com/apache/iggy/blob/master/" + path}${hash})`;
    });
  }).join("\n");
}

export function importGuides(source) {
  copyOpenApi(dirname(source));
  const output = new Map();
  const routes = new Map();
  const pages = [];
  for (const guide of [...guides, { path: agentGuidePath, after: "introduction" }]) {
    const file = guideSources[guide.path];
    const input = file ? join(dirname(source), file) : agentGuideSource;
    const metaPath = join(dirname(guide.path), "meta.json");
    if (!existsSync(input) || !existsSync(join(source, metaPath))) continue;
    const raw = readFileSync(input, "utf8").replaceAll("\r\n", "\n");
    const text = guide.prepare ? guide.prepare(raw) : raw;
    if (!text) continue;
    const slug = basename(guide.path, ".mdx");
    const meta = JSON.parse(output.get(metaPath) ?? readFileSync(join(source, metaPath), "utf8"));
    if (!meta.pages.includes(slug)) {
      const index = meta.pages.indexOf(guide.after);
      meta.pages.splice(index === -1 ? meta.pages.length : index + 1, 0, slug);
      output.set(metaPath, Buffer.from(JSON.stringify(meta, null, 2) + "\n"));
    }
    if (!file) {
      output.set(guide.path, Buffer.from(text));
      continue;
    }
    routes.set(file, "/docs/" + guide.path.slice(0, -4));
    pages.push({ ...guide, file, text });
  }
  for (const { path, file, title, description, text } of pages) {
    const frontmatter = `---\ntitle: ${title}\ndescription: ${JSON.stringify(description)}\n---\n\n`;
    output.set(path, Buffer.from(frontmatter + rewriteLinks(text, file, routes)));
  }
  return output;
}
