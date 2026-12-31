"use client";

import { useState } from "react";

type Tier = {
  id: string;
  name: string;
  monthly: { price: string; note: string; href: string; product: string };
  yearly: { price: string; note: string; href: string; product: string };
  slides: string;
  exports: string;
  features: string[];
  featured?: boolean;
  free?: boolean;
};

const ENTRY_OFFER = "pro-intro-monthly";

const TIERS: Tier[] = [
  {
    id: "free",
    name: "Free",
    monthly: { price: "$0", note: "No account, no upload", href: "/#tool", product: "" },
    yearly: { price: "$0", note: "No account, no upload", href: "/#tool", product: "" },
    slides: "Up to 20 slides per deck",
    exports: "3 exports a month in your browser",
    features: [
      "Converts on your device — your file never leaves the browser",
      "Keeps your slide timings and narration",
      "Watermark-free MP4 for standard decks",
    ],
    free: true,
  },
  {
    id: "pro",
    name: "Pro",
    monthly: {
      price: "$3",
      note: "First month, then $9/month",
      href: "/api/pay/checkout?plan=pro-monthly",
      product: "pro-monthly",
    },
    yearly: {
      price: "$7.50",
      note: "per month, billed $90 a year",
      href: "/api/pay/checkout?plan=pro-yearly",
      product: "pro-yearly",
    },
    slides: "Up to 100 slides per deck",
    exports: "60 exports a month",
    features: [
      "Longer decks and more exports every month",
      "Priority export lane for big decks",
      "Email support from the contact page",
    ],
    featured: true,
  },
  {
    id: "studio",
    name: "Studio",
    monthly: {
      price: "$19",
      note: "per month",
      href: "/api/pay/checkout?plan=studio-monthly",
      product: "studio-monthly",
    },
    yearly: {
      price: "$15.83",
      note: "per month, billed $190 a year",
      href: "/api/pay/checkout?plan=studio-yearly",
      product: "studio-yearly",
    },
    slides: "Up to 300 slides per deck",
    exports: "200 exports a month",
    features: [
      "Huge decks and teaching libraries",
      "200 exports a month for teams",
      "Priority email support",
    ],
  },
];

export function PricingPlans() {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  return (
    <div className="pricing-plans" data-billing={billing}>
      <div className="billing-toggle" role="group" aria-label="Billing period">
        <button
          type="button"
          className={`billing-btn${billing === "monthly" ? " is-active" : ""}`}
          aria-pressed={billing === "monthly"}
          onClick={() => setBilling("monthly")}
        >
          Monthly
        </button>
        <button
          type="button"
          className={`billing-btn${billing === "yearly" ? " is-active" : ""}`}
          aria-pressed={billing === "yearly"}
          onClick={() => setBilling("yearly")}
        >
          Yearly <span className="billing-save">save 17%</span>
        </button>
      </div>
      <div className="pricing-grid">
        {TIERS.map((t) => {
          const plan = billing === "yearly" ? t.yearly : t.monthly;
          return (
            <article
              key={t.id}
              className={`plan-card${t.featured ? " is-featured" : ""}`}
              data-plan={t.id}
            >
              <header className="plan-head">
                <h2 className="plan-name">{t.name}</h2>
                {t.featured ? <span className="plan-badge">Most popular</span> : null}
              </header>
              <p className="plan-price">
                <span className="plan-amount">{plan.price}</span>
                <span className="plan-period">
                  {billing === "yearly" && !t.free ? "/mo" : t.free ? "" : "/mo"}
                </span>
              </p>
              <p className="plan-note">{plan.note}</p>
              <ul className="plan-features">
                {t.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <ul className="plan-limits">
                <li>{t.slides}</li>
                <li>{t.exports}</li>
              </ul>
              {t.free ? (
                <a className="ss-btn" href="/#tool">
                  Convert a deck free
                </a>
              ) : (
                <a
                  className={`ss-btn${t.featured ? " ss-btn-primary" : ""}`}
                  href={plan.href}
                  data-shipsite-checkout
                  data-product={plan.product}
                  data-shipsite-cta
                  data-shipsite-moment="page"
                  data-shipsite-offer={t.id === "pro" ? ENTRY_OFFER : t.id}
                >
                  {billing === "yearly" ? `Choose ${t.name} yearly` : `Choose ${t.name}`}
                </a>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

export default PricingPlans;
