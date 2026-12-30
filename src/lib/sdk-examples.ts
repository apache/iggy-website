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

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { source } from "@/lib/source";

const languages: Record<string, { language: string; file: string; dependency?: RegExp }> = {
  Rust: { language: "rust", file: "main.rs", dependency: /^cargo add iggy.*$/m },
  Python: { language: "python", file: "producer.py", dependency: /^pip install apache-iggy.*$/m },
  Java: { language: "java", file: "Producer.java", dependency: /implementation 'org\.apache\.iggy:iggy:[^']+'/ },
  Go: { language: "go", file: "main.go", dependency: /^go get github\.com\/apache\/iggy\/foreign\/go@.*$/m },
  "Node.js": { language: "typescript", file: "producer.ts", dependency: /^npm install apache-iggy.*$/m },
  "C#": { language: "csharp", file: "Program.cs", dependency: /^dotnet add package Apache\.Iggy.*$/m },
  "C++": { language: "cpp", file: "main.cpp" },
  PHP: { language: "php", file: "producer.php" },
  Swift: { language: "swift", file: "Producer.swift", dependency: /^\.package\(url: .*$/m },
};

// Keep examples in the SDK guides. A new SDK without a producer sample
// links to its guide until an example is available.
export function sdkExample(name: string, url: string) {
  const page = source.getPageByHref(url)?.page;
  const config = languages[name];
  if (!page || !config) return;
  const guide = readFileSync(join(process.cwd(), "content/docs", page.path), "utf8");
  const blocks = guide.matchAll(/^```(\w+)[^\n]*\n([\s\S]*?)^```/gm);
  for (const [, language, code] of blocks) {
    if (language === config.language && /\bsend(?:_?messages(?:async)?)?\s*\(/i.test(code)) {
      return {
        file: config.file,
        code: code.trimEnd(),
        dependency: config.dependency?.exec(guide)?.[0],
      };
    }
  }
}
