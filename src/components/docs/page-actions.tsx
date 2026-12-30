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

import { FileCode, FileText } from "lucide-react";
import { MarkdownCopyButton } from "fumadocs-ui/layouts/notebook/page";
import { buttonVariants } from "fumadocs-ui/components/ui/button";
import { docsSourceUrl } from "@/lib/docs-source.mjs";

export function DocsActions({ url, path }: { url: string; path: string }) {
  return (
    <div className="docs-actions flex shrink-0 items-center gap-0.5">
      <MarkdownCopyButton
        markdownUrl={markdownUrl(url)}
        title="Copy page as Markdown"
        aria-label="Copy page as Markdown"
        className={pageActionClass}
      >
        <ActionTip>Copy page as Markdown</ActionTip>
      </MarkdownCopyButton>
      <a
        href={markdownUrl(url)}
        title="View page as Markdown"
        aria-label="View page as Markdown"
        className={pageActionClass}
      >
        <FileText />
        <ActionTip>View page as Markdown</ActionTip>
      </a>
      <a
        href={docsSourceUrl(path)}
        target="_blank"
        rel="noreferrer noopener"
        title="View page source on GitHub"
        aria-label="View page source on GitHub"
        className={pageActionClass}
      >
        <FileCode />
        <ActionTip>View page source on GitHub</ActionTip>
      </a>
    </div>
  );
}

// Small icon buttons beside the page title. Also applied to fumadocs'
// MarkdownCopyButton, overriding its text-button styling.
const pageActionClass = buttonVariants({
  color: "ghost",
  size: "icon-sm",
  className:
    "group relative size-8 justify-center border-0 bg-transparent p-0 text-fd-muted-foreground [&_svg]:size-4 [&_svg]:text-fd-muted-foreground",
});

// A label shown under an icon button on hover and keyboard focus. It is also
// the button's text for screen readers.
function ActionTip({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute end-0 top-full z-10 mt-1 whitespace-nowrap rounded-md border bg-fd-popover px-2 py-1 text-xs font-normal text-fd-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  );
}

// The Markdown copy of a docs page, written by scripts/generate-docs-markdown.mjs.
export function markdownUrl(url: string) {
  return `${url}.md`;
}
