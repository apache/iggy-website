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

import { type ReactNode, useMemo, useRef, useState } from "react";
import type * as PageTree from "fumadocs-core/page-tree";
import { useTreeContext } from "fumadocs-ui/contexts/tree";
import { LayoutGrid, List, Search } from "lucide-react";
import Link from "next/link";

function listPages(nodes: PageTree.Node[], path: string[] = []) {
  const pages: { page: PageTree.Item; chapter: string }[] = [];
  for (const node of nodes) {
    if (node.type === "folder") {
      const chapter = [...path, String(node.name)];
      if (node.index) pages.push({ page: node.index, chapter: chapter.join(" / ") });
      pages.push(...listPages(node.children, chapter));
    } else if (node.type === "page") {
      pages.push({ page: node, chapter: path.join(" / ") });
    }
  }
  return pages;
}

export function DocsDirectory({ children }: { children: ReactNode }) {
  const { root } = useTreeContext();
  const pages = useMemo(() => listPages(root.children), [root]);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const toggle = useRef<HTMLButtonElement>(null);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = query.trim()
    ? pages.filter(({ page, chapter }) => {
        const text = `${chapter} ${page.name} ${page.description ?? ""}`.toLowerCase();
        return terms.every((term) => text.includes(term));
      })
    : pages;

  return (
    <section id="architecture">
      <div className="docs-section-heading">
        <h2>{expanded ? "All pages" : "Architecture and design"}</h2>
        <button
          ref={toggle}
          type="button"
          aria-expanded={expanded}
          aria-controls="docs-directory"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? (
            <><LayoutGrid /> Highlights</>
          ) : (
            <><List /> All {pages.length} pages</>
          )}
        </button>
      </div>
      {!expanded && children}
      <div
        id="docs-directory"
        hidden={!expanded}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setExpanded(false);
            toggle.current?.focus();
          }
        }}
      >
        {expanded && (
          <>
            <label>
              <Search size={17} />
              <input
                autoFocus
                type="search"
                placeholder="Filter by chapter, title or description"
                aria-label="Filter pages"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <span role="status">{results.length} {results.length === 1 ? "page" : "pages"}</span>
            </label>
            <div className="docs-results">
              {results.map(({ page, chapter }) => (
                <Link key={page.url} href={page.url} prefetch={false}>
                  <span>{chapter || root.name}</span>
                  <strong>{page.name}</strong>
                  {page.description && <p>{page.description}</p>}
                </Link>
              ))}
            </div>
            {results.length === 0 && <p>No pages match this filter. Try another term.</p>}
          </>
        )}
      </div>
    </section>
  );
}
