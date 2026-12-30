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

import { ExternalLink, Maximize2 } from "lucide-react";
import { useTheme } from "next-themes";
import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

type ScreenshotProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

const subscribe = () => () => {};

export function Screenshot({ src, alt, width, height }: ScreenshotProps) {
  const { resolvedTheme } = useTheme();
  const theme = useSyncExternalStore(subscribe, () => resolvedTheme, () => undefined);
  const light = src.replace(/\.png$/, "_light.png");
  const url = theme === "light" ? light : src;
  return (
    <a className="docs-screenshot" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open full-size image of ${alt}`}>
      <picture>
        {!theme && <source media="(prefers-color-scheme: light)" srcSet={light} />}
        <Image src={url} width={width} height={height} unoptimized alt={alt} />
      </picture>
      <Maximize2 size={16} aria-hidden />
    </a>
  );
}

export function ScreenshotGallery({ items }: {
  items: (ScreenshotProps & { label: string; url: string })[];
}) {
  const [selected, setSelected] = useState(0);
  const current = items[selected] ?? items[0];
  if (!current) return null;
  return (
    <section id="screenshots" className="docs-gallery">
      <div className="docs-section-heading">
        <h2>Apache Iggy in action</h2>
        <Link href={current.url} prefetch={false}>{current.label} <ExternalLink aria-hidden /></Link>
      </div>
      <div className="docs-gallery-view">
        <div role="group" aria-label="Choose a screenshot" className="docs-gallery-options">
          {items.map((item, index) => (
            <button type="button" aria-pressed={current === item} key={item.src} onClick={() => setSelected(index)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="docs-gallery-preview" aria-live="polite">
          <Screenshot {...current} />
        </div>
      </div>
    </section>
  );
}
