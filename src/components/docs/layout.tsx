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

import type { ReactNode } from "react";
import type * as PageTree from "fumadocs-core/page-tree";
import { DocsLayout as Notebook } from "fumadocs-ui/layouts/notebook";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import {
  Binary,
  BookOpen,
  Bot,
  Boxes,
  Cable,
  CircleHelp,
  GraduationCap,
  House,
  Monitor,
  Network,
  Server,
  SquareTerminal,
  Unplug,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { docsOptions } from "@/lib/layout.shared";
import { docsVersions } from "@/lib/docs-versions";
import { AnnouncementBar } from "@/components/announcement-bar";
import { SiteFooter } from "@/components/site-footer";
import { SearchViewport } from "./search-viewport";
import "./docs.css";
import "./overview.css";
import "./mobile.css";

const icons: Record<string, LucideIcon> = {
  Welcome: House,
  Introduction: BookOpen,
  Tutorials: GraduationCap,
  Troubleshooting: Wrench,
  Server,
  Clustering: Network,
  "Binary Protocol": Binary,
  Gateways: Cable,
  Connectors: Unplug,
  SDK: Boxes,
  CLI: SquareTerminal,
  "Web UI": Monitor,
  AI: Bot,
  FAQ: CircleHelp,
};

const groups: Record<string, string> = {
  Welcome: "Getting started",
  Server: "Platform",
  SDK: "Clients & tools",
};

function sidebarTree(tree: PageTree.Root): PageTree.Root {
  const children: PageTree.Node[] = [];
  for (const node of tree.children) {
    const name = typeof node.name === "string" ? node.name : "";
    const Icon = icons[name];
    if (groups[name]) children.push({ type: "separator", name: groups[name] });
    children.push(Icon ? { ...node, icon: <Icon aria-hidden /> } : node);
  }
  return { ...tree, children };
}

export function DocsLayout({
  tree,
  archive,
  children,
}: {
  tree: PageTree.Root;
  archive?: string;
  children: ReactNode;
}) {
  return (
    <div className={`iggy-docs ${GeistSans.variable} ${GeistMono.variable}`}>
      <SearchViewport />
      <AnnouncementBar />
      <Notebook
        tree={sidebarTree(tree)}
        {...docsOptions()}
        tabs={docsVersions}
        sidebar={{
          prefetch: false,
          banner: archive && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
              Apache Iggy {archive} docs (archived).{" "}
              <Link href="/docs" className="font-medium text-fd-primary underline">
                Current docs
              </Link>
            </div>
          ),
        }}
      >
        {children}
      </Notebook>
      <SiteFooter />
    </div>
  );
}
