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

import { statSync } from "node:fs";
import { join } from "node:path";
import { docsSourceUrl } from "@/lib/docs-source.mjs";
import { docsSections, docsUrlsInNavOrder, sectionFileUrl } from "@/lib/llms";
import { absoluteFileUrl, absoluteUrl, DOCS_VERSIONS } from "@/lib/site";
import { source } from "@/lib/source";

export const dynamic = "force-static";

// Static clients can choose a section or page by size and cite its HTML anchors.
export function GET() {
  const chapters = docsSections();
  const pages = docsUrlsInNavOrder().map((url) => {
    const page = source.getPageByHref(url)?.page;
    if (!page) throw new Error(`Missing docs page ${url}`);
    const { title, description, structuredData } = page.data;
    const markdown = `${url}.md`;
    return {
      title,
      description,
      section: chapters.find((chapter) => chapter.urls.includes(url))?.slug ?? null,
      url: absoluteUrl(url),
      markdown: absoluteFileUrl(markdown),
      bytes: statSync(join(process.cwd(), "public", markdown)).size,
      source: docsSourceUrl(page.path),
      headings: structuredData.headings.map(({ id, content }) => ({ id, title: content })),
    };
  });

  return Response.json({
    version: DOCS_VERSIONS,
    index: absoluteFileUrl("/llms.txt"),
    full: absoluteFileUrl("/llms-full.txt"),
    openapi: absoluteFileUrl("/openapi.json"),
    sections: chapters.map(({ slug, title }) => ({
      slug,
      title,
      markdown: absoluteFileUrl(sectionFileUrl(slug)),
    })),
    pages,
  });
}
