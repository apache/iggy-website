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

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { highlight } from "sugar-high";

type Client = {
  name: string;
  icon: ReactNode;
  url: string;
  example?: { file: string; code: string; dependency?: string };
};

export function LandingCodeTabs({ clients }: { clients: Client[] }) {
  const [active, setActive] = useState(clients[0]?.name ?? "");
  const [copied, setCopied] = useState("");
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);
  const client = clients.find((item) => item.name === active) ?? clients[0];
  if (!client) return null;
  const { example, url } = client;

  function copyButton(text: string, label: string) {
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(label);
          } catch {
            setCopied("Select the text to copy it manually.");
          }
          clearTimeout(timeout.current);
          timeout.current = setTimeout(() => setCopied(""), 2000);
        }}
      >
        {copied === label ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
      </button>
    );
  }

  return (
    <div className="landing-sdk">
      <div role="group" aria-label="SDK examples" className="landing-languages">
        {clients.map(({ name, icon }) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === active}
            onClick={() => {
              setActive(name);
              setCopied("");
            }}
          >
            {icon} {name}
          </button>
        ))}
      </div>
      {example ? (
        <div className="landing-sample">
          <div>
            <span>{example.file}</span>
            <a href={url}>{active} SDK docs <ArrowUpRight size={15} aria-hidden /></a>
            {copyButton(example.code, "Copy example")}
          </div>
          <pre key={active} tabIndex={0} aria-label={active + " example"}>
            <code dangerouslySetInnerHTML={{ __html: highlight(example.code) }} />
          </pre>
          <div>
            {example.dependency ? (
              <>
                <code>{example.dependency}</code>
                {copyButton(example.dependency, "Copy dependency")}
              </>
            ) : (
              <a href={url}>Build {active} from source <ArrowUpRight size={15} aria-hidden /></a>
            )}
          </div>
          <span role="status" className={copied.startsWith("Select") ? "block p-3" : "sr-only"}>
            {copied.startsWith("Copy") ? "Copied" : copied}
          </span>
        </div>
      ) : (
        <a href={url}>Open the {active} SDK guide <ArrowUpRight size={15} aria-hidden /></a>
      )}
    </div>
  );
}
