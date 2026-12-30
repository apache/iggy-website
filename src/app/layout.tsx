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

import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import Script from "next/script";
import { AnnouncementState } from "@/components/announcement-bar";
import { Matomo } from "@/components/matomo";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";
import "./global.css";

const OG_IMAGE = "/img/og-card.png";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Apache Iggy",
    template: "%s | Apache Iggy",
  },
  description: SITE_DESCRIPTION,
  // Relative values resolve against the current route, so every page gets its own canonical.
  alternates: { canonical: "./" },
  // No title/description here on purpose: Next fills og:title and og:description
  // from each page's own metadata, so per-page titles survive.
  openGraph: {
    type: "website",
    siteName: "Apache Iggy",
    url: "./",
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "Apache Iggy",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [OG_IMAGE],
  },
  icons: { icon: "/img/favicon.png" },
};

// Structured data. Kept deliberately small: only claims the site already makes elsewhere.
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "The Apache Software Foundation",
      url: "https://www.apache.org/",
      logo: `${SITE_URL}/img/asf_logo.svg`,
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "technical support",
        email: "dev@iggy.apache.org",
        url: `${SITE_URL}/community/`,
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Apache Iggy",
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#software`,
      name: "Apache Iggy",
      applicationCategory: "DeveloperApplication",
      description: SITE_DESCRIPTION,
      url: `${SITE_URL}/`,
      license: "https://www.apache.org/licenses/LICENSE-2.0",
      sameAs: ["https://github.com/apache/iggy"],
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

/**
 * JSON-LD has to be injected as raw text: React would HTML-escape it as a child
 * and the quotes would end up as entities. The object above is built from
 * constants in this file, so nothing here is user input, but JSON.stringify does
 * not escape "<" -- so escape it, and a stray "</script>" can never close the tag.
 */
function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <AnnouncementState />
        <link rel="describedby" type="text/plain" href="/llms.txt" />
        <link rel="index" type="application/json" href="/llms.json" />
      </head>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
        />
        <RootProvider
          search={{
            options: { type: "static" as const },
            links: [
              ["Quickstart", "/docs/introduction/quickstart"],
              ["Core concepts", "/docs/introduction/concepts"],
              ["SDKs", "/docs/sdk/introduction"],
              ["Server configuration", "/docs/server/configuration"],
              ["Troubleshooting", "/docs/troubleshooting"],
            ],
          }}
          theme={{ defaultTheme: "dark" }}
        >
          {children}
        </RootProvider>
        {/* Snippet supplied by the Apache Privacy Team */}
        <Script id="matomo" strategy="afterInteractive">
          {`var _paq = window._paq = window._paq || [];
_paq.push(["setDoNotTrack", true]);
_paq.push(["disableCookies"]);
_paq.push(['trackPageView']);
_paq.push(['enableLinkTracking']);
(function() {
  var u="https://analytics.apache.org/";
  _paq.push(['setTrackerUrl', u+'matomo.php']);
  _paq.push(['setSiteId', '80']);
  var d=document, g=d.createElement('script'), s=d.getElementsByTagName('script')[0];
  g.async=true; g.src=u+'matomo.js'; s.parentNode.insertBefore(g,s);
})();`}
        </Script>
        <Matomo />
        {/*
          kapa.ai "Ask AI" widget, through the Kapa Open Source Program. kapa.ai
          is approved in the ASF privacy policy:
          https://privacy.apache.org/policies/privacy-policy-public.html#i-kapaai
          The widget script loads on every page, but no question goes to kapa
          until the visitor accepts the consent screen, and kapa's analytics
          cookie and fingerprinting are off. The launcher is hidden; the
          "Ask the docs" button in the navbar opens the modal.
        */}
        <Script
          id="kapa-widget"
          src="https://widget.kapa.ai/kapa-widget.bundle.js"
          strategy="afterInteractive"
          data-website-id="3ddb8a09-e3b6-497a-ba43-b48a5d983815"
          data-project-name="Apache Iggy"
          data-modal-title="Ask the Apache Iggy docs"
          data-modal-ask-ai-input-placeholder="How do I create a consumer group?"
          data-project-color="#fb4800"
          data-project-logo="https://iggy.apache.org/img/favicon.png"
          data-color-scheme-selector=".dark"
          data-button-hide="true"
          data-modal-override-open-class="kapa-ask-ai"
          data-consent-required="true"
          data-consent-screen-disclaimer="Ask the docs is run by kapa.ai, a third-party service. Your questions are sent to kapa.ai to generate answers, and the form is protected by hCaptcha. By continuing you agree to the [kapa.ai privacy policy](https://www.kapa.ai/content/privacy-policy) and the [hCaptcha privacy policy](https://www.hcaptcha.com/privacy)."
          data-bot-protection-mechanism="hcaptcha"
          data-user-analytics-cookie-enabled="false"
          data-user-analytics-fingerprint-enabled="false"
          data-modal-disclaimer="Answers are generated by AI from the Apache Iggy docs and code, and can be wrong. Check them against the docs before relying on them."
        />
      </body>
    </html>
  );
}
