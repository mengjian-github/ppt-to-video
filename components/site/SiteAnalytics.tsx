"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
  }
}

function appendScript(src: string, attrs: Record<string, string> = {}): void {
  if (document.head.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
  document.head.appendChild(script);
}

/**
 * Loads the owner's analytics tags (lib/site-config.json `analyticsTags`) in
 * production builds only. Renders nothing.
 */
export function SiteAnalytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if ((window as Window & { __ssAnalyticsLoaded?: boolean }).__ssAnalyticsLoaded) return;
    (window as Window & { __ssAnalyticsLoaded?: boolean }).__ssAnalyticsLoaded = true;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;

    const ga4 = typeof tags.ga4 === "string" ? tags.ga4.trim() : "";
    if (ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(Array.from(arguments));
      };
      window.gtag("js", new Date());
      window.gtag("config", ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
    }

    const clarity = typeof tags.clarity === "string" ? tags.clarity.trim() : "";
    if (clarity) {
      window.clarity =
        window.clarity ||
        function clarity() {
          // eslint-disable-next-line prefer-rest-params
          (window.clarity!.q = window.clarity!.q || []).push(Array.from(arguments));
        };
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`);
    }

    const gtm = typeof tags.gtm === "string" ? tags.gtm.trim() : "";
    if (gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
    }

    const cloudflare = typeof tags.cloudflare === "string" ? tags.cloudflare.trim() : "";
    if (cloudflare) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: cloudflare }),
      });
    }

    const plausibleSrc = typeof tags.plausible?.src === "string" ? tags.plausible.src.trim() : "";
    if (plausibleSrc) {
      try {
        if (new URL(plausibleSrc).protocol === "https:") {
          const domain = typeof tags.plausible?.domain === "string" ? tags.plausible.domain.trim() : "";
          appendScript(plausibleSrc, domain ? { "data-domain": domain } : {});
        }
      } catch {
        // Skip an invalid Plausible URL.
      }
    }
  }, []);

  return null;
}

export default SiteAnalytics;
