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

import { useEffect, useRef } from "react";

export function WelcomeSections({ screenshots }: { screenshots: boolean }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const links = Array.from(nav.querySelectorAll("a"));
    const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
    let active: HTMLAnchorElement | undefined;

    function update() {
      if (!nav) return;
      const edge = nav.getBoundingClientRect().bottom + 32;
      const index = sections.findLastIndex((section) => section && section.getBoundingClientRect().top <= edge);
      const next = links[Math.max(index, 0)];
      if (next === active) return;
      active?.removeAttribute("aria-current");
      active = next;
      active.setAttribute("aria-current", "location");
      if (nav.scrollWidth > nav.clientWidth) {
        nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
      }
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(nav);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, [screenshots]);

  return (
    <nav ref={ref} className="docs-sections" aria-label="Welcome sections">
      <a href="#architecture">Architecture</a>
      <a href="#features">Features</a>
      <a href="#use-cases">Use cases</a>
      <a href="#sdks">SDKs</a>
      {screenshots && <a href="#screenshots">Screenshots</a>}
      <a href="#overview">Overview</a>
    </nav>
  );
}
