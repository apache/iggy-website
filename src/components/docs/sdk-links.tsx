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

import { flattenTree, type Root } from "fumadocs-core/page-tree";
import Rust from "devicons-react/lib/icons/RustOriginal";
import Python from "devicons-react/lib/icons/PythonOriginal";
import Java from "devicons-react/lib/icons/JavaOriginal";
import Go from "devicons-react/lib/icons/GoOriginalWordmark";
import Node from "devicons-react/lib/icons/NodejsOriginal";
import Csharp from "devicons-react/lib/icons/CsharpOriginal";
import Cpp from "devicons-react/lib/icons/CplusplusOriginal";
import Php from "devicons-react/lib/icons/PhpOriginal";
import Swift from "devicons-react/lib/icons/SwiftOriginal";
import { ArrowRight, CodeXml } from "lucide-react";
import Link from "next/link";

const logos: Record<string, typeof Rust> = {
  Rust, Python, Java, Go, Node, "C#": Csharp, "C++": Cpp, PHP: Php, Swift,
};

export function clientSDKs(tree: Root) {
  const sdk = tree.children.find((node) => node.name === "SDK");
  if (sdk?.type !== "folder") return [];
  return sdk.children.flatMap((node) => {
    if (node.type !== "folder" || typeof node.name !== "string") return [];
    const [page] = flattenTree([node]);
    if (!page) return [];
    const name = node.name === "Node" ? "Node.js" : node.name;
    return [{ name, url: page.url, Icon: logos[node.name] ?? CodeXml }];
  });
}

export function SDKLinks({ tree }: { tree: Root }) {
  const clients = clientSDKs(tree);
  if (!clients.length) return null;
  return (
    <section id="sdks">
      <div className="docs-section-heading">
        <h2>Client SDKs</h2>
        <Link href="/docs/sdk/introduction">SDK overview <ArrowRight /></Link>
      </div>
      <div className="docs-languages">
        {clients.map(({ name, url, Icon }) => (
          <Link href={url} key={url} prefetch={false}>
            <Icon size={28} aria-hidden />
            {name}
          </Link>
        ))}
      </div>
    </section>
  );
}
