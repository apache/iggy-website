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

import { useState } from "react";
import { agentEvents as events } from "@/lib/docs-overview.mjs";

export function AgentLog() {
  const [index, setIndex] = useState(events.length - 1);

  return (
    <div className="not-prose my-5 rounded-xl border bg-fd-card p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
        {events.map(({ offset, action }, i) => (
          <button
            key={offset}
            type="button"
            aria-pressed={i === index}
            className="rounded-lg border p-3 text-start text-sm hover:bg-fd-accent aria-pressed:border-fd-primary aria-pressed:bg-fd-primary/10 aria-pressed:text-fd-primary"
            onClick={() => setIndex(i)}
          >
            <span className="block font-mono text-xs">Offset {offset}</span>
            <span className="font-medium">{action}</span>
          </button>
        ))}
      </div>
      <p role="status" className="mt-4 text-sm leading-relaxed">
        <strong>Through offset {events[index].offset}.</strong> {events[index].state}
      </p>
    </div>
  );
}
