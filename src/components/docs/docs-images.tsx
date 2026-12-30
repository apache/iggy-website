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

import { existsSync, readFileSync } from "node:fs";
import type { ImgHTMLAttributes } from "react";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { screenshots } from "@/lib/docs-screenshots.mjs";
import { Screenshot } from "./screenshot";
import "./screenshots.css";

function screenshotProps(name: string) {
  const src = `/img/docs/${name}.png`;
  const header = readFileSync(`public${src}`);
  return { src, width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

export function DocsImage(props: ImgHTMLAttributes<HTMLImageElement>) {
  const entry = screenshots.find(({ name }) => props.src === `/img/docs/${name}.png`);
  if (!entry) return <defaultMdxComponents.img {...props} />;
  return <Screenshot {...screenshotProps(entry.name)} alt={props.alt || entry.alt} />;
}

export function getScreenshots() {
  return screenshots
    .filter(({ name }) => existsSync(`public/img/docs/${name}.png`))
    .map((item) => ({ ...item, ...screenshotProps(item.name) }));
}
