// api/stripe-webhook.js — Stripe tells Primal AI when someone buys, changes or cancels a plan.
// Stripe sends events to: https://YOUR-SITE.vercel.app/api/stripe-webhook
// Needs: STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_BASIC, STRIPE_PRICE_PRO, SUPABASE_URL, SUPABASE_SECRET_KEY

import { createHmac, timingSafeEqual } from "node:crypto";

const ACTIVE_STATUSES = ["active", "trialing", "past_due"];

function env(name) {
  return (process.env[name] || "").trim();
}

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

// Checks that the event really came from Stripe (Stripe-Signature header).
function verifyStripeSignature(rawBody, header, secret, toleranceSeconds = 300) {
  if (!header || !secret) return false;
  let timestamp = "";
  const signatures = [];
  for (const part of String(header).split(",")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === "t") timestamp = value;
    if (key === "v1" && value) signatures.push(value);
  }
  if (!timestamp || !signatures.length) return false;

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > toleranceSeconds) return false;

  const expected = Buffer.from(
    createHmac("sha256", secret).update(timestamp + "." + rawBody, "utf8").digest("hex"),
    "utf8"
  );
  return signatures.some((sig) => {
    const given = Buffer.from(sig, "utf8");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

async function db(path, method, body, prefer) {
  const url = env("SUPABASE_URL").replace(/\/+$/, "") + path;
  const key = env("SUPABASE_SECRET_KEY") || env("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(url, {
    method,
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      Prefer: prefer || "return=minimal"
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error("Supabase " + res.status + ": " + (await res.text()).slice(0, 300));
}

function upsertProfile(row) {
  return db("/rest/v1/profiles?on_conflict=id", "POST", row, "resolution=merge-duplicates,return=minimal");
}

function updateProfiles(filter, row) {
  return db("/rest/v1/profiles?" + filter, "PATCH", row);
}

function planFromPrice(priceId) {
  if (!priceId) return null;
  if (priceId === env("STRIPE_PRICE_ULTRA")) return "ultra";
  if (priceId === env("STRIPE_PRICE_PRO")) return "pro";
  if (priceId === env("STRIPE_PRICE_BASIC")) return "basic";
  return null;
}

const PAID_PLANS = ["basic", "pro", "ultra"];

export async function POST(request) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  const dbReady = env("SUPABASE_URL") && (env("SUPABASE_SECRET_KEY") || env("SUPABASE_SERVICE_ROLE_KEY"));
  if (!secret || !dbReady) return json(500, { error: "The Stripe webhook isn't set up yet." });

  const rawBody = await request.text();
  if (!verifyStripeSignature(rawBody, request.headers.get("stripe-signature"), secret)) {
    return json(400, { error: "Invalid Stripe signature." });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json(400, { error: "Invalid JSON." });
  }

  const obj = (event.data && event.data.object) || {};
  const now = new Date().toISOString();
  const enc = encodeURIComponent;

  try {
    if (event.type === "checkout.session.completed") {
      const userId = obj.client_reference_id || (obj.metadata && obj.metadata.user_id);
      const plan = obj.metadata && obj.metadata.plan;
      if (obj.mode === "subscription" && obj.payment_status !== "unpaid" && userId && PAID_PLANS.includes(plan)) {
        await upsertProfile({
          id: userId,
          plan,
          stripe_customer_id: obj.customer || null,
          stripe_subscription_id: obj.subscription || null,
          updated_at: now
        });
      }
    } else if (
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const sub = obj;
      const userId = sub.metadata && sub.metadata.user_id;
      const item = sub.items && Array.isArray(sub.items.data) ? sub.items.data[0] : null;
      const plan = planFromPrice(item && item.price && item.price.id) || (sub.metadata && sub.metadata.plan);
      const active = event.type !== "customer.subscription.deleted" && ACTIVE_STATUSES.includes(sub.status);

      if (active && PAID_PLANS.includes(plan)) {
        const row = { plan, stripe_customer_id: sub.customer || null, stripe_subscription_id: sub.id, updated_at: now };
        if (userId) await upsertProfile({ id: userId, ...row });
        else if (sub.customer) await updateProfiles("stripe_customer_id=eq." + enc(sub.customer), row);
      } else if (!active && sub.id) {
        // Only downgrade the account that still has THIS subscription.
        await updateProfiles("stripe_subscription_id=eq." + enc(sub.id), {
          plan: "free",
          stripe_subscription_id: null,
          updated_at: now
        });
      }
    }
  } catch (err) {
    console.error(err);
    return json(500, { error: "Couldn't update the account. Stripe will try again." });
  }

  return json(200, { received: true });
}
