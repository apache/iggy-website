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

import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

function read(url) {
  const { pathname } = new URL(url, "https://iggy.apache.org");
  return readFileSync(join("out", pathname, pathname.endsWith("/") ? "index.html" : ""), "utf8");
}

const docs = JSON.parse(read("/llms.json"));
const index = read(docs.index);
const full = read(docs.full);
const sections = new Map(docs.sections.map(({ slug, markdown }) => {
  assert.ok(index.includes(markdown), markdown);
  return [slug, read(markdown)];
}));
const copies = globSync(["docs.md", "docs/**/*.md"], { cwd: "out" });
assert.deepEqual(
  docs.pages.map(({ markdown }) => new URL(markdown).pathname.slice(1)).sort(),
  copies.sort(),
  "The JSON index and Markdown exports must cover the same pages.",
);
assert.ok(JSON.parse(read(docs.openapi)).paths);
let headings = 0;
for (const page of docs.pages) {
  const html = read(page.url);
  const md = read(page.markdown);
  assert.ok(index.includes(`(${page.markdown})`), page.markdown);
  assert.equal(Buffer.byteLength(md), page.bytes, page.markdown);
  assert.ok(md.includes(`Rendered page: ${page.url}`), page.url);
  assert.ok(md.includes(`Source: ${page.source}`), page.source);
  assert.ok(md.includes(`Docs version: ${docs.version}`), page.url);
  assert.ok(full.includes(md), page.markdown);
  if (page.section) assert.ok(sections.get(page.section)?.includes(md), page.section);
  assert.ok(html.includes(`href="${page.markdown}"`), page.url);
  assert.ok(html.includes('href="/llms.txt"') && html.includes('href="/llms.json"'), page.url);
  for (const { id } of page.headings) {
    assert.ok(html.includes(`id="${id}"`), `${page.url}#${id}`);
    headings++;
  }
}
console.log(`Verified ${copies.length} Markdown pages, ${headings} headings and ${sections.size} section downloads.`);
