import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { HomePage } from "./HomePage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { PowerPointExportGuidePage } from "./PowerPointExportGuidePage";
import { PowerPointToVideoWithNarrationPage } from "./PowerPointToVideoWithNarrationPage";
import { PptToMp4Page } from "./PptToMp4Page";
import { PricingPage } from "./PricingPage";
import { PrivacyPage } from "./PrivacyPage";
import { RefundPage } from "./RefundPage";
import { SupportPage } from "./SupportPage";
import { TermsPage } from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/powerpoint-export-guide/": PowerPointExportGuidePage,
  "/powerpoint-to-video-with-narration/": PowerPointToVideoWithNarrationPage,
  "/ppt-to-mp4/": PptToMp4Page,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/support/": SupportPage,
  "/terms/": TermsPage,
};

