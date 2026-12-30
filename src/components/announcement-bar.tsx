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

import { ArrowRight, Star } from "lucide-react";
import { DismissAnnouncement } from "./dismiss-announcement";
import "./announcement-bar.css";

const announcement = {
  enabled: true,
  id: "star-apache-iggy",
  text: "If Apache Iggy is useful to you, give it a star on GitHub",
  linkText: "Star apache/iggy",
  href: "https://github.com/apache/iggy",
};

const storageKey = "iggy:announcement:" + announcement.id;

// Apply the tab's preference before paint to avoid shifting the navigation on reload.
export function AnnouncementState() {
  if (!announcement.enabled) return null;
  const key = JSON.stringify(storageKey).replace(/</g, "\\u003c");
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `try { if (sessionStorage.getItem(${key})) document.documentElement.dataset.announcementDismissed = ""; } catch {}`,
      }}
    />
  );
}

export function AnnouncementBar() {
  if (!announcement.enabled) return null;
  return (
    <div className="site-announcement">
      <a href={announcement.href}>
        <Star size={15} aria-hidden />
        <span>{announcement.text}</span>{" "}
        <strong>{announcement.linkText} <ArrowRight size={14} aria-hidden /></strong>
      </a>
      <DismissAnnouncement storageKey={storageKey} />
    </div>
  );
}
