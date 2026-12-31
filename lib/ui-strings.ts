// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.

/** Every string the site's code uses, in the primary language. */
const primary = {
  skipToContent: "Skip to content",
  menu: "Menu",
  closeMenu: "Close menu",
  brandHome: "Ppt to Video home",
  footerNote: "Ppt to Video converts PowerPoint decks to MP4 inside your browser. Files stay on your device.",

  // Tool: inputs
  deckLabel: "PowerPoint deck",
  deckChoose: "Choose a deck",
  deckDrop: "Drop a .pptx here, or choose a file",
  deckHint: "A .pptx or .pdf file. It is read on this device and never uploaded.",
  deckInputLabel: "Choose a PowerPoint deck to convert",
  narrationLabel: "Narration audio (optional)",
  narrationChoose: "Choose audio",
  narrationDrop: "Add an MP3, WAV or M4A narration track",
  narrationHint: "Optional. It becomes the MP4's AAC audio track.",
  narrationInputLabel: "Choose a narration audio file",
  removeNarration: "Remove narration",
  sampleButton: "Try a 6-slide sample deck",
  sampleNote: "Sample deck, built into the page",
  secondsLabel: "Seconds per slide",
  secondsHint: "Each slide holds on screen this long.",
  moreOptions: "More options",

  // Tool: filmstrip
  filmstripLabel: "Slides in order",
  slideLabel: "Slide {n}",
  moveUp: "Move slide {n} up",
  moveDown: "Move slide {n} down",
  removeSlide: "Remove slide {n}",

  // Tool: primary action and states
  primaryNotReady: "Add a deck first",
  primaryReady: "Export MP4",
  primaryWorking: "Exporting…",
  cancelExport: "Cancel export",
  outputEmpty: "Add a deck to get started.",
  outputReading: "Reading the deck…",
  outputDeck: "{slides} slides · {duration} · ready to export",
  outputWorking: "{slides} slides · {duration} · {stage}",
  outputDone: "{slides} slides · {duration} · MP4 ready: H.264 video + AAC audio, {width} × {height}, {frames} frames checked",
  outputDoneNoAudio: "{slides} slides · {duration} · MP4 ready: H.264 video, {width} × {height}, {frames} frames checked (AAC audio unavailable in this browser)",
  stagePrepare: "preparing slides",
  stageVideo: "rendering and encoding video",
  stageAudio: "encoding AAC audio",
  stageFinish: "finishing the MP4",
  progressLabel: "Export progress",
  downloadLabel: "Download MP4",
  downloadNote: "Saved straight to your device. Nothing was uploaded.",

  // Tool: errors
  errLegacyPpt: "This is a legacy .ppt file. Open it in PowerPoint, save it as .pptx, then choose it again.",
  errUnsupportedFile: "That file type is not supported. Choose a .pptx or .pdf deck.",
  errUnreadableDeck: "This deck could not be read. It may be damaged or password-protected.",
  errEmptyDeck: "This deck has no slides to export.",
  errAudioDecode: "That narration file could not be read as audio. It will be dropped if you export now.",
  errNoEncoder: "This browser cannot encode MP4 video (WebCodecs is unavailable). Open the page in a current Chrome, Edge or Safari to export.",
  errEncodeFailed: "The export failed before an MP4 was finished. Your deck is still here; try again.",
  errCancelled: "Export cancelled. Your deck is still here.",
  errSampleFailed: "The sample deck could not be built. Reload the page and try again.",

  // Tool: small labels
  noSlides: "No slides yet.",
  deckNameUnknown: "Selected deck",
  narrationEmpty: "Narration file was empty; exporting silent AAC audio.",

  // Contact form
  contactName: "Name",
  contactEmail: "Your email",
  contactMessage: "Message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactRequired: "Please add your email and a message.",
  contactSent: "Thanks — your message was stored. We reply to the email you gave.",
  contactFailed: "Your message could not be sent just now. Please try again, or email us directly.",
  contactStatusIdle: "We answer every message within two business days.",

  // Account / header
  signIn: "Sign in",
  signOut: "Sign out",
  account: "Account",
  planFree: "Free plan",
  pricing: "Pricing",

  // Pricing page toggle
  periodMonth: "Monthly",
  periodYear: "Yearly",
  perMonth: "/month",
  perYear: "/year",
  billedYearly: "Billed {price} a year",
  featuredPlan: "Recommended",
  saveLabel: "Save {percent}%",
  checkout: "Get {plan}",
  currentPlan: "Current plan",

  // Generic
  tableCaption: "Comparison",
  lastChecked: "Last checked {date}",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.deckHint, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
