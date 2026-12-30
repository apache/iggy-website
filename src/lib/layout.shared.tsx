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

import type {
  BaseLayoutProps,
  LinkItemType,
} from "fumadocs-ui/layouts/shared";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { GitHubStars } from "@/components/github-stars";
import { DiscordMembers } from "@/components/discord-members";
import { AskAIButton } from "@/components/ask-ai-button";
import { ASFDropdown } from "@/components/asf-dropdown";
import { ASFMobileLinks } from "@/components/asf-mobile-links";
import { NavDropdown, type NavDropdownLink } from "@/components/nav-dropdown";

const eventsLinks: NavDropdownLink[] = [
  { text: "Meetups", url: "/meetups" },
  { text: "Presentations", url: "/presentations" },
];

const communityLinks: NavDropdownLink[] = [
  { text: "Team", url: "/community/team" },
  { text: "How to Contribute", url: "/community/how-to-contribute" },
  { text: "Become a Committer", url: "/community/become-a-committer" },
  { text: "How to Release", url: "/community/how-to-release" },
  { text: "Graduation Checklist", url: "/community/graduation-checklist" },
  { text: "Brand Kit", url: "/community/brand-kit" },
];

// Each dropdown is a custom item in the navbar and a fumadocs menu in the
// mobile menu, which stacks its items.
const eventsLinkItems: LinkItemType[] = [
  {
    type: "custom",
    on: "nav",
    children: <li><NavDropdown label="Events" links={eventsLinks} /></li>,
  },
  { type: "menu", text: "Events", on: "menu", items: eventsLinks },
];

const communityLinkItems: LinkItemType[] = [
  {
    type: "custom",
    on: "nav",
    children: <li><NavDropdown label="Community" links={communityLinks} /></li>,
  },
  {
    type: "menu",
    text: "Community",
    url: "/community",
    on: "menu",
    items: communityLinks,
  },
];

const sharedLinks: BaseLayoutProps["links"] = [
  { text: "Docs", url: "/docs" },
  { text: "Features", url: "/features" },
  { text: "Blogs", url: "/blogs" },
  { text: "Downloads", url: "/downloads" },
  ...eventsLinkItems,
  { text: "Powered By", url: "/powered-by" },
  ...communityLinkItems,
  {
    text: "Benchmarks",
    url: "https://benchmarks.iggy.apache.org",
    external: true,
  },
  {
    type: "custom",
    on: "nav",
    children: <li><ASFDropdown /></li>,
  },
  {
    type: "custom",
    on: "menu",
    children: <ASFMobileLinks />,
  },
  // Fumadocs renders custom items directly inside a list on desktop and a div on mobile.
  ...[AskAIButton, GitHubStars, DiscordMembers].flatMap<LinkItemType>((Action) => [
    { type: "custom", secondary: true, on: "nav", children: <li className="flex"><Action /></li> },
    { type: "custom", secondary: true, on: "menu", children: <Action /> },
  ]),
];

export function homeOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <Logo className="h-9 w-auto shrink-0 md:h-10" />,
      transparentMode: "top",
    },
    searchToggle: { enabled: false },
    links: sharedLinks,
  };
}

export function siteOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <Logo className="h-10 w-auto shrink-0 md:h-12" />,
      transparentMode: "top",
    },
    searchToggle: { enabled: false },
    links: sharedLinks,
  };
}

export function docsOptions() {
  const links: LinkItemType[] = [
    {
      type: "menu",
      text: "Resources",
      items: [
        { text: "Features", url: "/features" },
        { text: "Blogs", url: "/blogs" },
        { text: "Downloads", url: "/downloads" },
        ...eventsLinks,
        { text: "Powered By", url: "/powered-by" },
        { text: "Community", url: "/community" },
        ...communityLinks,
      ],
    },
    {
      type: "custom",
      children: (
        <div className="flex items-center gap-2">
          <AskAIButton />
          <GitHubStars />
        </div>
      ),
    },
  ];

  return {
    nav: {
      mode: "top" as const,
      title: <Logo className="h-9 w-auto shrink-0 md:h-10" />,
      children: (
        <Link href="/docs" className="docs-home-link">
          Docs
        </Link>
      ),
    },
    links,
  };
}
