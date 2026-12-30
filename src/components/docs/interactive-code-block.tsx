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
import { CodeBlock, Pre, type CodeBlockProps } from "fumadocs-ui/components/codeblock";
import { WrapText } from "lucide-react";

export function InteractiveCodeBlock({ children, title, ...props }: CodeBlockProps) {
  const [wrap, setWrap] = useState(false);
  return (
    <CodeBlock
      {...props}
      title={title}
      Actions={({ className, children: copy }) => (
        <div className={`flex items-center gap-1 ${className}`}>
          <button
            type="button"
            aria-label="Wrap lines"
            aria-pressed={wrap}
            title={wrap ? "Disable line wrapping" : "Wrap lines"}
            onClick={() => setWrap(!wrap)}
            className="rounded-md p-1.5 hover:bg-fd-accent aria-pressed:bg-fd-primary/10 aria-pressed:text-fd-primary"
          >
            <WrapText size={15} aria-hidden />
          </button>
          {copy}
        </div>
      )}
    >
      <Pre className={wrap ? "w-full whitespace-pre-wrap wrap-anywhere" : undefined}>
        {children}
      </Pre>
    </CodeBlock>
  );
}
