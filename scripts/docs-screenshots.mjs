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

import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { screenshots } from "../src/lib/docs-screenshots.mjs";

export const screenshotTarget = "public/img/docs";

export function copyScreenshots(assets) {
  const available = new Map();
  for (const { name, alt } of screenshots) {
    const pair = [`${name}.png`, `${name}_light.png`];
    const complete = pair.every((file) => lstatSync(join(assets, file), { throwIfNoEntry: false })?.isFile());
    for (const file of pair) {
      const dst = join(screenshotTarget, file);
      if (!complete) {
        rmSync(dst, { force: true });
        continue;
      }
      const bytes = readFileSync(join(assets, file));
      if (existsSync(dst) && bytes.equals(readFileSync(dst))) continue;
      mkdirSync(screenshotTarget, { recursive: true });
      writeFileSync(dst, bytes);
    }
    if (complete) available.set(name, `![${alt}](/img/docs/${name}.png)`);
  }
  return available;
}

export function replaceScreenshots(name, raw, available) {
  switch (name) {
    case join("introduction", "about.mdx"):
      return Buffer.from(
        raw.toString()
          .replace(/^!\[[^\]\n]*\]\(\/img\/iggy_server\.png\)$/m, available.get("server") ?? "")
          .replace(
            /^Historical startup screenshot from server 0\.5\.0\. See (\[configuration\]\([^)]+\)) for the [\d.]+ settings\.$/m,
            "See $1 for the server settings.",
          ),
      );
    case join("web_ui", "start.mdx"):
      return Buffer.from(
        raw.toString().replace(
          /^!\[[^\]\n]*\]\(\/img\/iggy_web_ui\.png\)$/m,
          available.get("web_ui") ?? "",
        ),
      );
    case join("server", "benchmarking.mdx"):
      return Buffer.from(
        raw.toString()
          .replace(
            /^!\[[^\]\n]*\]\(\/img\/bench_(?:dashboard|platform)\.png\)$/m,
            available.get("benchmarking_platform") ?? "",
          )
          .replace(/^\*Historical dashboard screenshot showing a 0\.5\.0 run, not [\d.]+ measurements\.\*$/m, "")
          .replace(
            /^\*A ([\d.]+) (\[run page\]\([^)]+\)) on the benchmark dashboard: (.+)\.\*$/m,
            "For example, the $1 $2 shows $3.",
          )
          .replace(/^!\[[^\]\n]*\]\(\/img\/bench_cli\.png\)$/m, available.get("bench") ?? "")
          .replace(/^\*Historical CLI screenshot\..+?`iggy-bench --help`\.\*\r?\n\r?\n/m, ""),
      );
    default:
      return raw;
  }
}
