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

import { GitBranch } from "lucide-react";
import Link from "next/link";
import { docsVersions } from "@/lib/docs-versions";

// The newest archive, which holds the docs of the last release.
const lastRelease = docsVersions[1];

/** Shown on every /docs page, because /docs follows master of both docs repositories. */
export function UpcomingNotice() {
  return (
    <div className="docs-release">
      <GitBranch size={16} aria-hidden />
      <span>
        These docs cover the upcoming release.{" "}
        <Link href={lastRelease.url}>View the {lastRelease.title} docs</Link>
      </span>
    </div>
  );
}
