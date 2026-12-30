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

/**
 * Emits a Markdown copy of every docs page and blog post next to its HTML
 * route, so an agent can fetch `/docs/server/security.md` instead of parsing
 * the rendered page.
 *
 * Static Markdown files support direct links on every host. Apache can also
 * serve the same files at the page URL when a client requests Markdown.
 *
 * Site-relative links become absolute, since a copied page loses the site it
 * came from, and diagram components become the text in diagram-text.mjs.
 */

import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, statSync } from "fs";
import { join, relative, dirname, basename } from "path";
import { DIAGRAM_TEXT } from "./diagram-text.mjs";
import { docsSourceUrl } from "../src/lib/docs-source.mjs";

const CONTENT = "content/docs";
const BLOG = "content/blog";
const PUBLIC = "public";
const SITE_URL = "https://iggy.apache.org";
// The blog posts live in this repository. The docs pages come from the docs
// repositories, so their Source line uses docsSourceUrl.
const REPO_BLOB = "https://github.com/apache/iggy-website/blob/main";
// The same file src/lib/site.ts reads for DOCS_VERSIONS.
const DOCS_VERSIONS = JSON.parse(readFileSync("src/lib/docs-version.json", "utf8")).docsVersions;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return entry.name.endsWith(".mdx") ? [path] : [];
  });
}

/** content/docs/server/security.mdx -> public/docs/server/security.md
 *  content/docs/binary-protocol/index.mdx -> public/docs/binary-protocol.md
 *  content/docs/index.mdx -> public/docs.md */
function outputPath(source) {
  const rel = relative(CONTENT, source).replace(/\.mdx$/, "");
  const stem = basename(rel) === "index" ? dirname(rel) : rel;
  return join(PUBLIC, "docs" + (stem === "." ? "" : `/${stem}`) + ".md");
}

/** Frontmatter is YAML, but only a few scalar keys are read here, so it is not
 *  worth a parser dependency. */
function splitFrontmatter(raw) {
  if (!raw.startsWith("---\n")) return { meta: {}, body: raw };
  const end = raw.indexOf("\n---", 3);
  if (end === -1) return { meta: {}, body: raw };
  const meta = {};
  for (const line of raw.slice(4, end).split("\n")) {
    const match = /^(title|description|date|draft):\s*(.*)$/.exec(line);
    if (match) meta[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
  return { meta, body: raw.slice(end + 4).replace(/^\n+/, "") };
}

// Fragments need the original page even in a combined section file.
// Prefer Markdown for whole pages, including pages linked from diagrams.
function absoluteLinks(text, pageUrl, copies) {
  return text.replace(/\]\(((?:\/|#|https:\/\/iggy\.apache\.org\/)[^\s)]*)\)/g, (_, href) => {
    const url = new URL(href, pageUrl);
    const markdown = url.pathname.replace(/\/$/, "") + ".md";
    if (url.origin === SITE_URL && copies.has(markdown)) {
      url.pathname = url.hash ? markdown.slice(0, -3) + "/" : markdown;
    }
    return `](${url.href})`;
  });
}

function transformBody(source, body, pageUrl, copies) {
  let inFence = false;
  return body
    .split("\n")
    .map((line) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      if (/^\s*<div className=|^\s*<\/div>\s*$/.test(line)) return "";
      const chart = /^<DashboardChart .*?title="([^"]+)".*\/>$/.exec(line);
      if (chart) return `**${chart[1]}**`;
      const component = /^\s*<([A-Z][A-Za-z0-9]*)\b[^>]*\/>\s*$/.exec(line);
      if (component) {
        const text = DIAGRAM_TEXT[component[1]];
        if (!text) {
          throw new Error(
            `${source}: <${component[1]} /> has no text version. Add one to scripts/diagram-text.mjs.`,
          );
        }
        return absoluteLinks(text, pageUrl, copies);
      }
      return absoluteLinks(line, pageUrl, copies);
    })
    .join("\n");
}

function render(source, raw, pageUrl, copies) {
  const { meta, body } = splitFrontmatter(raw);
  const isDocs = source.startsWith(CONTENT);
  const head = [
    `# ${meta.title ?? basename(source, ".mdx")}`,
    ...(meta.description ? [`> ${meta.description}`] : []),
    ...(meta.date ? [`Published: ${meta.date}`] : []),
    `Rendered page: ${pageUrl}`,
    `Source: ${isDocs ? docsSourceUrl(relative(CONTENT, source)) : `${REPO_BLOB}/${source}`}`,
    ...(isDocs ? [`Docs version: ${DOCS_VERSIONS}`] : []),
  ].join("\n\n");
  return `${head}\n\n${transformBody(source, body, pageUrl, copies).trimEnd()}\n`;
}

/** content/blog/release-0.8.0.mdx dated 2026-04-22 -> public/blogs/2026/04/22/release-0.8.0.md.
 *  The date is read the same way as the blog route (src/app/(site)/blogs), so
 *  the copy sits next to the post's URL. Drafts are skipped. */
function blogOutputPath(source, meta) {
  const date = new Date(meta.date);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return join(PUBLIC, "blogs", String(year), month, day, `${basename(source, ".mdx")}.md`);
}

/** Everything this script wrote last time. Nothing else under public/ is .md. */
function clean(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) clean(path);
    else if (entry.name.endsWith(".md")) rmSync(path);
  }
}

function main() {
  const sources = walk(CONTENT).sort();
  for (const dir of [join(PUBLIC, "docs"), join(PUBLIC, "blogs")]) {
    try {
      if (statSync(dir).isDirectory()) clean(dir);
    } catch {
      // Nothing generated there yet.
    }
  }
  rmSync(join(PUBLIC, "docs.md"), { force: true });

  const entries = sources.map((source) => ({ source, target: outputPath(source) }));
  for (const source of walk(BLOG).sort()) {
    const { meta } = splitFrontmatter(readFileSync(source, "utf8"));
    if (meta.draft === "true" || !meta.date) continue;
    entries.push({ source, target: blogOutputPath(source, meta) });
  }
  const copies = new Set(entries.map(({ target }) => target.slice(PUBLIC.length)));
  for (const { source, target } of entries) {
    const url = SITE_URL + target.slice(PUBLIC.length).replace(/\.md$/, "/");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, render(source, readFileSync(source, "utf8"), url, copies));
  }
  const posts = entries.length - sources.length;
  console.log(`Generated ${sources.length} Markdown copies of docs pages and ${posts} of blog posts.`);
}

main();
