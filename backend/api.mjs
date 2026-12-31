// Site backend for Ppt to Video: payments (Stripe), export allowance, contact
// form and the aggregate event intake. Mounted from worker.mjs before assets.

const JSON_CT = "application/json; charset=utf-8";

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": JSON_CT, "Cache-Control": "no-store", ...extra },
  });
}

function isProduction(env) {
  return env.SHIPSITE_ENVIRONMENT === "production";
}

function modeOf(env) {
  return isProduction(env) ? "live" : "test";
}

function stripeKey(env) {
  return isProduction(env) ? env.PAYMENT_SECRET_KEY || "" : env.PAYMENT_TEST_SECRET_KEY || "";
}

function priceIdFor(env, tierId) {
  const name = "STRIPE_PRICE_" + tierId.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  return env[name] || "";
}

export const TIERS = {
  pro: {
    id: "pro",
    name: "Pro",
    period: "month",
    priceUsd: 9,
    introUsd: 3,
    slides: 100,
    exportsPerMonth: 60,
    entitlements: [
      "Decks up to 100 slides",
      "60 MP4 exports a month",
      "1080p output",
      "No watermark",
    ],
  },
  "pro-annual": {
    id: "pro-annual",
    name: "Pro (annual)",
    period: "year",
    priceUsd: 90,
    slides: 100,
    exportsPerMonth: 60,
    entitlements: [
      "Decks up to 100 slides",
      "60 MP4 exports a month",
      "1080p output",
      "No watermark",
      "Two months free against monthly",
    ],
  },
  studio: {
    id: "studio",
    name: "Studio",
    period: "month",
    priceUsd: 19,
    slides: 300,
    exportsPerMonth: 200,
    entitlements: [
      "Decks up to 300 slides",
      "200 MP4 exports a month",
      "1080p output",
      "No watermark",
      "Priority processing",
    ],
  },
  "studio-annual": {
    id: "studio-annual",
    name: "Studio (annual)",
    period: "year",
    priceUsd: 190,
    slides: 300,
    exportsPerMonth: 200,
    entitlements: [
      "Decks up to 300 slides",
      "200 MP4 exports a month",
      "1080p output",
      "No watermark",
      "Priority processing",
      "Two months free against monthly",
    ],
  },
};

export const FREE_TIER = {
  id: "free",
  name: "Free",
  period: "month",
  priceUsd: 0,
  slides: 15,
  exportsPerMonth: 3,
  entitlements: ["Decks up to 15 slides", "3 MP4 exports a month", "720p output"],
};

// ---------- cookies & session ----------

function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sessionOf(request, env) {
  if (!env.DB) return null;
  const token = readCookie(request, "shipsite_session");
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return null;
  try {
    const hash = await sha256Hex(token);
    const row = await env.DB.prepare(
      "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash=? LIMIT 1",
    )
      .bind(hash)
      .first();
    if (!row) return null;
    let exp = typeof row.expires_at === "number" ? row.expires_at : Date.parse(String(row.expires_at || ""));
    if (typeof row.expires_at === "number" && exp < 1e12) exp *= 1000;
    if (!Number.isFinite(exp) || exp <= Date.now()) return null;
    return { id: row.id, sub: row.user_sub, email: row.user_email };
  } catch {
    return null;
  }
}

async function planOf(env, userSub) {
  if (!env.DB || !userSub) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT tier, current_period_end FROM shipsite_plans WHERE client_ref=? AND status='active' LIMIT 1",
    )
      .bind(userSub)
      .first();
    if (!row) return null;
    if (row.current_period_end) {
      const t = Date.parse(row.current_period_end);
      if (Number.isFinite(t) && t <= Date.now()) return null;
    }
    const tier = TIERS[row.tier] || TIERS[String(row.tier || "").replace(/-(month|year|annual)$/, "")];
    return tier ? tier.id : null;
  } catch {
    return null;
  }
}

function baseOrigin(request) {
  const url = new URL(request.url);
  return url.origin;
}

// ---------- Stripe REST ----------

async function stripe(env, method, path, params) {
  const body = new URLSearchParams();
  const add = (key, value) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) value.forEach((v, i) => add(`${key}[${i}]`, v));
    else if (typeof value === "object") for (const [k, v] of Object.entries(value)) add(`${key}[${k}]`, v);
    else body.append(key, String(value));
  };
  for (const [k, v] of Object.entries(params || {})) add(k, v);
  const res = await fetch("https://api.stripe.com/v1/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + stripeKey(env),
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": "2024-06-20",
    },
    body: method === "GET" ? undefined : body.toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || "stripe_error");
    err.stripe = data?.error || {};
    throw err;
  }
  return data;
}

async function verifyStripeSignature(request, env, rawBody) {
  const secret = env.PAYMENT_WEBHOOK_SECRET || "";
  const header = request.headers.get("stripe-signature") || "";
  if (!secret || !header) return false;
  let timestamp = "";
  const signatures = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=");
    if (k === "t") timestamp = v;
    if (k === "v1") signatures.push(v);
  }
  if (!timestamp || !signatures.length) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(timestamp + "." + rawBody));
  const expected = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return signatures.some((s) => s.length === expected.length && s === expected);
}

// ---------- fulfillment ----------

async function grantPlan(env, { orderId, tierId, userSub, currentPeriodEnd }) {
  const now = Date.now();
  const ref = userSub || "order:" + orderId;
  await env.DB.prepare(
    "INSERT INTO shipsite_plans (client_ref, tier, status, current_period_end, order_id, mode, updated_at) " +
      "VALUES (?, ?, 'active', ?, ?, ?, ?) " +
      "ON CONFLICT(client_ref) DO UPDATE SET tier=excluded.tier, status='active', " +
      "current_period_end=excluded.current_period_end, order_id=excluded.order_id, mode=excluded.mode, updated_at=excluded.updated_at",
  )
    .bind(ref, tierId, currentPeriodEnd || null, orderId, modeOf(env), new Date(now).toISOString())
    .run();
}

function periodEndFromStripe(session) {
  const sub = session.subscription;
  if (sub && typeof sub === "object" && sub.current_period_end) {
    return new Date(sub.current_period_end * 1000).toISOString();
  }
  const days = session.mode === "subscription" ? 31 : 0;
  return days ? new Date(Date.now() + days * 86400000).toISOString() : null;
}

async function fulfillCheckoutSession(env, session) {
  const orderId = session?.metadata?.order_id || session?.client_reference_id;
  if (!orderId) return false;
  if (session?.metadata?.shipsite_project_id && session.metadata.shipsite_project_id !== env.SHIPSITE_PROJECT_ID) return false;
  const order = await env.DB.prepare("SELECT * FROM pay_orders WHERE id=? LIMIT 1").bind(orderId).first();
  if (!order) return false;
  if (order.mode !== (session.livemode ? "live" : "test")) return false;
  const paid = session.payment_status === "paid" ||
    (session.payment_status === "no_payment_required" && session.status === "complete");
  if (!paid) return false;
  const tier = TIERS[order.tier_id];
  if (!tier) return false;
  // Verify the charged amount against what we recorded (allow the intro coupon on the first period).
  const total = typeof session.amount_total === "number" ? session.amount_total : null;
  const expected = Math.round(order.amount_usd * 100);
  const intro = tier.introUsd ? Math.round(tier.introUsd * 100) : null;
  if (total !== null && total !== expected && total !== intro && total !== 0) return false;
  if (session.currency && session.currency.toLowerCase() !== "usd") return false;

  const now = new Date().toISOString();
  const periodEnd = periodEndFromStripe(session);
  await env.DB.prepare(
    "UPDATE pay_orders SET status='paid', provider_session=?, provider_customer=?, provider_subscription=?, " +
      "provider_payment=?, paid_at=COALESCE(paid_at, ?), updated_at=?, current_period_end=? WHERE id=? AND status!='refunded'",
  )
    .bind(
      session.id || null,
      typeof session.customer === "string" ? session.customer : session.customer?.id || null,
      typeof session.subscription === "string" ? session.subscription : session.subscription?.id || null,
      typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null,
      now,
      now,
      periodEnd,
      orderId,
    )
    .run();
  const userSub = order.user_sub || session.client_reference_id || session.metadata?.user_sub || null;
  if (userSub) {
    await env.DB.prepare("UPDATE pay_orders SET user_sub=? WHERE id=? AND user_sub IS NULL").bind(userSub, orderId).run();
  }
  await grantPlan(env, { orderId, tierId: order.tier_id, userSub, currentPeriodEnd: periodEnd });
  return true;
}

async function refundOrder(env, { orderId, refundId, amountUsd }) {
  const now = new Date().toISOString();
  if (refundId) {
    const seen = await env.DB.prepare("SELECT id FROM pay_refunds WHERE id=?", ).bind(refundId).first().catch(() => null);
    if (seen) return true;
    await env.DB.prepare("INSERT INTO pay_refunds (id, order_id, amount_usd, created_at) VALUES (?, ?, ?, ?)")
      .bind(refundId, orderId, amountUsd ?? null, now)
      .run()
      .catch(() => {});
  }
  await env.DB.prepare("UPDATE pay_orders SET status='refunded', updated_at=? WHERE id=?").bind(now, orderId).run();
  const order = await env.DB.prepare("SELECT user_sub FROM pay_orders WHERE id=?").bind(orderId).first();
  const ref = order?.user_sub || "order:" + orderId;
  await env.DB.prepare("UPDATE shipsite_plans SET status='cancelled', updated_at=? WHERE client_ref=?").bind(now, ref).run();
  return true;
}

// Plain function shared by POST /api/pay/webhook and the relay mount.
export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event !== "object") return false;
  try {
    const type = event.type || "";
    const obj = event.data?.object || {};
    if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
      return await fulfillCheckoutSession(env, obj);
    }
    if (type === "customer.subscription.updated" || type === "customer.subscription.created") {
      const orderId = obj.metadata?.order_id;
      const tierId = obj.metadata?.shipsite_tier_id;
      if (!orderId || !tierId) return true;
      const order = await env.DB.prepare("SELECT * FROM pay_orders WHERE id=?").bind(orderId).first();
      if (!order || order.status !== "paid") return order ? true : false;
      const status = obj.status;
      const end = obj.current_period_end ? new Date(obj.current_period_end * 1000).toISOString() : null;
      const userSub = order.user_sub;
      const ref = userSub || "order:" + orderId;
      await env.DB.prepare("UPDATE shipsite_plans SET status=?, current_period_end=?, updated_at=? WHERE client_ref=?")
        .bind(status === "active" || status === "trialing" ? "active" : "cancelled", end, new Date().toISOString(), ref)
        .run();
      return true;
    }
    if (type === "customer.subscription.deleted") {
      const orderId = obj.metadata?.order_id;
      if (!orderId) return true;
      const order = await env.DB.prepare("SELECT user_sub FROM pay_orders WHERE id=?").bind(orderId).first();
      if (!order) return true;
      const ref = order.user_sub || "order:" + orderId;
      await env.DB.prepare("UPDATE shipsite_plans SET status='cancelled', updated_at=? WHERE client_ref=?")
        .bind(new Date().toISOString(), ref)
        .run();
      return true;
    }
    if (type === "invoice.paid") {
      if (obj.billing_reason !== "subscription_cycle") return true;
      const subId = typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id;
      if (!subId) return true;
      const order = await env.DB.prepare("SELECT * FROM pay_orders WHERE provider_subscription=? LIMIT 1").bind(subId).first();
      if (!order) return true;
      const end = obj.lines?.data?.[0]?.period?.end ? new Date(obj.lines.data[0].period.end * 1000).toISOString() : null;
      await env.DB.prepare("UPDATE pay_orders SET current_period_end=?, updated_at=? WHERE id=?")
        .bind(end, new Date().toISOString(), order.id)
        .run();
      await DB_UPSERT_RENEWAL(env, order, end);
      return true;
    }
    if (type === "charge.refunded" || type === "refund.created" || type === "refund.updated") {
      const charge = type === "charge.refunded" ? obj : null;
      let paymentIntent = charge?.payment_intent || obj.payment_intent || null;
      if (typeof paymentIntent !== "string" && paymentIntent?.id) paymentIntent = paymentIntent.id;
      if (!paymentIntent) return true;
      const order = await env.DB.prepare("SELECT id FROM pay_orders WHERE provider_payment=? LIMIT 1").bind(paymentIntent).first();
      if (!order) return true;
      const refundId = type === "charge.refunded" ? `chref_${charge.id}` : obj.id;
      const amount = type === "charge.refunded" ? (charge.amount_refunded || 0) / 100 : (obj.amount || 0) / 100;
      return await refundOrder(env, { orderId: order.id, refundId, amountUsd: amount });
    }
    return true;
  } catch {
    return false;
  }
}

async function DB_UPSERT_RENEWAL(env, order, end) {
  if (!order) return;
  const tier = TIERS[order.tier_id];
  if (!tier) return;
  await grantPlan(env, { orderId: order.id, tierId: order.tier_id, userSub: order.user_sub, currentPeriodEnd: end });
}

// ---------- routes ----------

async function handleStatus(request, env) {
  const key = stripeKey(env);
  const bound = Boolean(key);
  let mode = "setup";
  if (bound) mode = key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test";
  else mode = modeOf(env);
  const products = {};
  for (const id of Object.keys(TIERS)) {
    const p = priceIdFor(env, id);
    if (p) products[id] = p;
  }
  return json({
    keysBound: bound,
    ready: bound,
    mode: bound ? mode : "setup",
    project: env.SHIPSITE_PROJECT_ID || "",
    provider: "stripe",
    products,
  });
}

async function handlePlan(request, env) {
  const session = await sessionOf(request, env);
  const current = session ? (await planOf(env, session.sub)) || "free" : "free";
  const canSell = Object.values(TIERS).some((t) => priceIdFor(env, t.id));
  const offer = TIERS.pro.introUsd
    ? {
        id: "pro-intro",
        tierId: "pro",
        amountUsd: TIERS.pro.introUsd,
        thenUsd: TIERS.pro.priceUsd,
        period: "month",
        label: `$${TIERS.pro.introUsd} first month, then $${TIERS.pro.priceUsd}/month`,
      }
    : null;
  return json({
    project: env.SHIPSITE_PROJECT_ID || "",
    mode: modeOf(env),
    salesOpen: canSell,
    current,
    signedIn: Boolean(session),
    offer,
    plans: [
      {
        id: FREE_TIER.id,
        name: FREE_TIER.name,
        priceUsd: FREE_TIER.priceUsd,
        period: FREE_TIER.period,
        limits: { slidesPerDeck: FREE_TIER.slides, exportsPerMonth: FREE_TIER.exportsPerMonth },
        entitlements: FREE_TIER.entitlements,
        buyable: false,
      },
      ...Object.values(TIERS).map((t) => ({
        id: t.id,
        name: t.name,
        priceUsd: t.priceUsd,
        introUsd: t.introUsd || null,
        period: t.period,
        limits: { slidesPerDeck: t.slides, exportsPerMonth: t.exportsPerMonth },
        entitlements: t.entitlements,
        buyable: Boolean(priceIdFor(env, t.id)),
      })),
    ],
  });
}

async function handleCheckout(request, env) {
  const url = new URL(request.url);
  const tierId = url.searchParams.get("plan") || url.searchParams.get("tier") || "";
  const tier = TIERS[tierId];
  if (!tier) return json({ error: "unknown_plan" }, 404);
  const priceId = priceIdFor(env, tierId);
  const key = stripeKey(env);
  if (!priceId || !key) return json({ error: "payments_not_configured", ready: false }, 503);
  const session = await sessionOf(request, env);
  const orderId = "ord_" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  const now = new Date().toISOString();
  const origin = baseOrigin(request);
  try {
    await env.DB.prepare(
      "INSERT INTO pay_orders (id, user_sub, email, tier_id, period, amount_usd, currency, mode, provider, status, created_at, updated_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, 'usd', ?, 'stripe', 'pending', ?, ?)",
    )
      .bind(orderId, session?.sub || null, session?.email || null, tier.id, tier.period, tier.priceUsd, modeOf(env), now, now)
      .run();
  } catch {
    return json({ error: "order_store_unavailable" }, 503);
  }
  const returnUrl = `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}&order=${encodeURIComponent(orderId)}`;
  const params = {
    mode: "subscription",
    "line_items": [{ price: priceId, quantity: 1 }],
    success_url: returnUrl,
    cancel_url: `${origin}/pricing/?checkout=cancelled`,
    client_reference_id: session?.sub || orderId,
    "metadata": { shipsite_project_id: env.SHIPSITE_PROJECT_ID || "", order_id: orderId, shipsite_tier_id: tier.id },
    "subscription_data": {
      metadata: { shipsite_project_id: env.SHIPSITE_PROJECT_ID || "", order_id: orderId, shipsite_tier_id: tier.id },
    },
  };
  if (session?.email) params.customer_email = session.email;
  const introPromo = env.STRIPE_PROMO_PRO_INTRO || "";
  if (tier.id === "pro" && tier.introUsd && introPromo && !session) {
    params.discounts = [{ promotion_code: introPromo }];
  }
  let created;
  try {
    created = await stripe(env, "POST", "checkout/sessions", params);
  } catch (err) {
    if (params.discounts) {
      // A returning customer is not eligible for the first-time promotion: charge the regular price.
      delete params.discounts;
      try {
        created = await stripe(env, "POST", "checkout/sessions", params);
      } catch (err2) {
        await env.DB.prepare("UPDATE pay_orders SET status='failed', updated_at=? WHERE id=?").bind(new Date().toISOString(), orderId).run().catch(() => {});
        return json({ error: "checkout_unavailable", detail: err2.stripe?.code || undefined }, 502);
      }
    } else {
      await env.DB.prepare("UPDATE pay_orders SET status='failed', updated_at=? WHERE id=?").bind(new Date().toISOString(), orderId).run().catch(() => {});
      return json({ error: "checkout_unavailable" }, 502);
    }
  }
  await env.DB.prepare("UPDATE pay_orders SET provider_session=?, updated_at=? WHERE id=?")
    .bind(created.id, new Date().toISOString(), orderId)
    .run()
    .catch(() => {});
  if (!created.url) return json({ error: "checkout_unavailable" }, 502);
  return new Response(null, { status: 302, headers: { Location: created.url, "Cache-Control": "no-store" } });
}

async function handleReturn(request, env) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id") || "";
  const orderId = url.searchParams.get("order") || "";
  const origin = baseOrigin(request);
  const redirectTo = (path) =>
    new Response(null, {
      status: 302,
      headers: { Location: origin + path, "Cache-Control": "no-store" },
    });
  if (!sessionId || !orderId) return redirectTo("/?payment=pending");
  const key = stripeKey(env);
  if (!key) return redirectTo("/pricing/?payment=unavailable");
  try {
    const order = await env.DB.prepare("SELECT * FROM pay_orders WHERE id=? LIMIT 1").bind(orderId).first();
    if (!order) return redirectTo("/?payment=pending");
    const session = await stripe(env, "GET", "checkout/sessions/" + encodeURIComponent(sessionId) + "?expand[]=subscription", {});
    if (session.metadata?.order_id !== orderId) return redirectTo("/?payment=pending");
    if (session.id !== order.provider_session && order.provider_session) return redirectTo("/?payment=pending");
    const ok = await fulfillCheckoutSession(env, session);
    if (!ok) return redirectTo("/?payment=pending");
    const headers = new Headers({ Location: origin + "/?paid=1", "Cache-Control": "no-store" });
    headers.append("Set-Cookie", `pptv_order=${encodeURIComponent(orderId)}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`);
    return new Response(null, { status: 302, headers });
  } catch {
    return redirectTo("/?payment=pending");
  }
}

async function handleWebhook(request, env) {
  const raw = await request.text();
  const ok = await verifyStripeSignature(request, env, raw);
  if (!ok) return json({ error: "invalid_signature" }, 401);
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_payload" }, 400);
  }
  if (!event?.id || !event?.type) return json({ error: "invalid_payload" }, 400);
  if (env.SHIPSITE_PROJECT_ID && event.data?.object?.metadata?.shipsite_project_id &&
      event.data.object.metadata.shipsite_project_id !== env.SHIPSITE_PROJECT_ID) {
    return json({ received: true, ignored: true });
  }
  const seen = await env.DB.prepare("SELECT id FROM pay_events WHERE id=?").bind(event.id).first().catch(() => null);
  if (seen) return json({ received: true, duplicate: true });
  const handled = await fulfillStripeEvent(event, env);
  if (!handled) return json({ error: "fulfillment_failed" }, 503);
  await env.DB.prepare("INSERT OR IGNORE INTO pay_events (id, kind, order_id, created_at) VALUES (?, ?, ?, ?)")
    .bind(event.id, event.type, event.data?.object?.metadata?.order_id || null, new Date().toISOString())
    .run()
    .catch(() => {});
  return json({ received: true });
}

async function handlePortal(request, env) {
  const session = await sessionOf(request, env);
  const orderCookie = readCookie(request, "pptv_order");
  if (!stripeKey(env)) return json({ error: "payments_not_configured" }, 503);
  let order = null;
  if (session?.sub) {
    order = await env.DB.prepare(
      "SELECT provider_customer FROM pay_orders WHERE user_sub=? AND provider_customer IS NOT NULL ORDER BY created_at DESC LIMIT 1",
    )
      .bind(session.sub)
      .first()
      .catch(() => null);
  }
  if (!order && orderCookie) {
    order = await env.DB.prepare("SELECT provider_customer FROM pay_orders WHERE id=? AND provider_customer IS NOT NULL")
      .bind(orderCookie)
      .first()
      .catch(() => null);
  }
  const customer = order?.provider_customer;
  if (!customer) return json({ error: "no_subscription" }, 404);
  try {
    const portal = await stripe(env, "POST", "billing_portal/sessions", {
      customer,
      return_url: baseOrigin(request) + "/pricing/",
    });
    return new Response(null, { status: 302, headers: { Location: portal.url, "Cache-Control": "no-store" } });
  } catch {
    return json({ error: "portal_unavailable" }, 502);
  }
}

async function handleAllowance(request, env) {
  const session = await sessionOf(request, env);
  if (!session) return json({ error: "sign_in_required" }, 401);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_payload" }, 400);
  }
  const exportId = typeof body?.export_id === "string" ? body.export_id.slice(0, 120) : "";
  const pages = Number.isInteger(body?.pages) ? body.pages : NaN;
  const heightPx = Number.isInteger(body?.height_px) ? body.height_px : NaN;
  if (!exportId || !Number.isFinite(pages) || pages < 1 || !Number.isFinite(heightPx) || heightPx < 1) {
    return json({ error: "invalid_payload" }, 400);
  }
  if (!env.DB) return json({ error: "usage_unavailable" }, 503);
  const planId = (await planOf(env, session.sub)) || "free";
  const tier = TIERS[planId] || FREE_TIER;
  try {
    const existing = await env.DB.prepare("SELECT user_sub, plan_at_time, pages, height_px FROM export_usage WHERE export_id=?")
      .bind(exportId)
      .first();
    if (existing) {
      if (existing.user_sub !== session.sub) return json({ error: "forbidden" }, 403);
      return json({ allowed: true, plan: existing.plan_at_time, used: null, remaining: null, limit: tier.exportsPerMonth, idempotent: true });
    }
    if (pages > tier.slides) {
      return json({
        allowed: false,
        reason: "slides_limit",
        plan: planId,
        limit: tier.slides,
        pages,
        message: `The ${planId === "free" ? "free" : tier.name} plan exports decks up to ${tier.slides} slides.`,
      });
    }
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const countRow = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM export_usage WHERE user_sub=? AND created_at >= ?",
    )
      .bind(session.sub, monthStart.toISOString())
      .first();
    const used = Number(countRow?.n || 0);
    if (used >= tier.exportsPerMonth) {
      return json({
        allowed: false,
        reason: "export_limit",
        plan: planId,
        limit: tier.exportsPerMonth,
        used,
        remaining: 0,
        message: `You have used all ${tier.exportsPerMonth} exports this month on the ${planId === "free" ? "free" : tier.name} plan.`,
      });
    }
    await env.DB.prepare(
      "INSERT INTO export_usage (export_id, user_sub, plan_at_time, pages, height_px, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(exportId, session.sub, planId, pages, heightPx, new Date().toISOString())
      .run();
    const remaining = tier.exportsPerMonth - used - 1;
    return json({ allowed: true, plan: planId, used: used + 1, limit: tier.exportsPerMonth, remaining });
  } catch {
    return json({ error: "usage_unavailable" }, 503);
  }
}

async function handleContact(request, env) {
  let body;
  try {
    const ct = request.headers.get("content-type") || "";
    body = ct.includes("application/json") ? await request.json() : Object.fromEntries(await request.formData());
  } catch {
    return json({ ok: false, stored: false, error: "invalid_payload" }, 400);
  }
  const email = String(body?.email || "").trim().slice(0, 200);
  const message = String(body?.message || "").trim().slice(0, 5000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 2) {
    return json({ ok: false, stored: false, error: "invalid_input" }, 400);
  }
  if (!env.DB) return json({ ok: false, stored: false, error: "storage_unavailable" }, 503);
  try {
    await env.DB.prepare("INSERT INTO contact_messages (id, email, message, path, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind("msg_" + crypto.randomUUID(), email, message, String(body?.path || "").slice(0, 200), new Date().toISOString())
      .run();
    return json({ ok: true, stored: true });
  } catch {
    return json({ ok: false, stored: false, error: "storage_unavailable" }, 503);
  }
}

async function handleEvents(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false }, 400);
  }
  const name = typeof body?.name === "string" ? body.name.slice(0, 80) : "";
  if (!name) return json({ ok: false }, 400);
  const props = body?.props && typeof body.props === "object" ? body.props : {};
  try {
    if (env.DB) {
      await env.DB.prepare("INSERT INTO shipsite_events (name, path, props, created_at) VALUES (?, ?, ?, ?)")
        .bind(name, String(body?.path || "").slice(0, 300), JSON.stringify(props).slice(0, 4000), new Date().toISOString())
        .run();
    }
  } catch {
    /* event intake is best effort */
  }
  return json({ ok: true });
}

export async function handleApi(request, env) {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (!path.startsWith("/api/")) return null;
  const method = request.method.toUpperCase();
  try {
    if (path === "/api/pay/status" && method === "GET") return await handleStatus(request, env);
    if (path === "/api/pay/plan" && method === "GET") return await handlePlan(request, env);
    if (path === "/api/pay/checkout" && method === "GET") return await handleCheckout(request, env);
    if (path === "/api/pay/return" && method === "GET") return await handleReturn(request, env);
    if (path === "/api/pay/webhook" && method === "POST") return await handleWebhook(request, env);
    if (path === "/api/pay/portal" && method === "GET") return await handlePortal(request, env);
    if (path === "/api/export/allowance" && method === "POST") return await handleAllowance(request, env);
    if (path === "/api/contact" && method === "POST") return await handleContact(request, env);
    if (path === "/api/_site/events" && method === "POST") return await handleEvents(request, env);
    if (path === "/api/health" && method === "GET") return json({ ok: true, project: env.SHIPSITE_PROJECT_ID || "" });
    // Fallbacks for when the platform sign-in bridge is not bound: the pages
    // still get a well-formed answer (sign-in off) instead of a 404.
    if (path === "/api/auth/config" && method === "GET") return json({ sign_in_ready: false, email_link_ready: false });
    if (path === "/api/auth/me" && method === "GET") return json({ signedIn: false }, 401);
    if (path === "/api/auth/logout" && method === "POST") return json({ ok: true });
  } catch {
    return json({ error: "server_error" }, 500);
  }
  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);
  return null;
}
