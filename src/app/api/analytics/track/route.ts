import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDemoStoreMutable } from "@/lib/data/store";
import {
  isValidProductOrCollectionId,
  isValidUuid,
  sanitizePlainText,
} from "@/lib/security/sanitize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoModeAllowed, isSupabaseConfigured } from "@/lib/supabase/config";
import type { AnalyticsEvent } from "@/types/database";

const BOT_USER_AGENT_REGEX =
  /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|vercel-screenshot|ahrefs|semrush|yandex|baidu|facebookexternalhit|whatsapp|wget|curl|python-requests|go-http-client/i;

const TrackEventSchema = z
  .object({
    event_type: z.enum([
      "page_view",
      "product_view",
      "swatch_switch",
      "wishlist_add",
      "add_to_bag",
    ]),
    session_id: z
      .string()
      .trim()
      .min(4)
      .max(120)
      .regex(/^[A-Za-z0-9._-]+$/),
    visitor_id: z
      .string()
      .trim()
      .min(4)
      .max(120)
      .regex(/^[A-Za-z0-9._-]+$/)
      .optional(),
    path: z
      .string()
      .trim()
      .max(300)
      .optional(),
    product_id: z
      .string()
      .trim()
      .max(80)
      .refine((v) => !v || isValidProductOrCollectionId(v))
      .nullable()
      .optional(),
    collection_slug: z
      .string()
      .trim()
      .max(100)
      .regex(/^[a-z0-9-]*$/i)
      .nullable()
      .optional(),
    utm_source: z.string().trim().max(120).nullable().optional(),
    utm_medium: z.string().trim().max(120).nullable().optional(),
    utm_campaign: z.string().trim().max(160).nullable().optional(),
    click_id: z.string().trim().max(160).nullable().optional(),
    referrer: z.string().trim().max(300).nullable().optional(),
    device_type: z.enum(["mobile", "tablet", "desktop"]).optional(),
    is_returning: z.boolean().optional(),
  })
  .strict();

function safeDecodeGeoHeader(val: string | null): string {
  if (!val) return "";
  try {
    return sanitizePlainText(decodeURIComponent(val), 80);
  } catch {
    return sanitizePlainText(val, 80);
  }
}

export async function POST(request: NextRequest) {
  const ua = request.headers.get("user-agent") ?? "";
  if (!ua || BOT_USER_AGENT_REGEX.test(ua)) {
    return NextResponse.json({ tracked: false, reason: "bot_filtered" });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = TrackEventSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid analytics event." }, { status: 400 });
  }

  const data = parsed.data;
  const cleanPath = sanitizePlainText(data.path ?? "/", 240) || "/";
  if (cleanPath.startsWith("/admin") || cleanPath.startsWith("/api")) {
    return NextResponse.json({ tracked: false, reason: "internal_route" });
  }

  const cleanSource = sanitizePlainText(data.utm_source ?? "", 120) || "direct";
  const cleanMedium = sanitizePlainText(data.utm_medium ?? "", 120) || "none";
  const cleanCampaign = sanitizePlainText(data.utm_campaign ?? "", 160) || "";
  const cleanClickId = sanitizePlainText(data.click_id ?? "", 160) || "";
  const cleanReferrer = sanitizePlainText(data.referrer ?? "", 300) || "";

  const city = safeDecodeGeoHeader(request.headers.get("x-vercel-ip-city"));
  const region = safeDecodeGeoHeader(
    request.headers.get("x-vercel-ip-country-region")
  );
  const country = safeDecodeGeoHeader(request.headers.get("x-vercel-ip-country"));

  const metadata: Record<string, string | number | boolean> = {
    path: cleanPath,
    device_type: data.device_type ?? "desktop",
    is_returning: Boolean(data.is_returning),
    ...(data.visitor_id ? { visitor_id: data.visitor_id } : {}),
    ...(city ? { city } : {}),
    ...(region ? { region } : {}),
    ...(country ? { country } : {}),
  };

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ tracked: false }, { status: 503 });
    }

    const dbProductId =
      data.product_id && isValidUuid(data.product_id) ? data.product_id : null;

    const { error } = await admin.from("analytics_events").insert({
      event_type: data.event_type,
      product_id: dbProductId,
      collection_slug: data.collection_slug || null,
      session_id: data.session_id,
      revenue_inr: 0,
      utm_source: cleanSource,
      utm_medium: cleanMedium,
      utm_campaign: cleanCampaign || null,
      click_id: cleanClickId || null,
      referrer: cleanReferrer || null,
      metadata,
    });

    if (error) {
      console.warn("[analytics/track] Insert skipped:", error.message);
      return NextResponse.json({ tracked: false }, { status: 200 });
    }

    return NextResponse.json({ tracked: true });
  }

  if (isDemoModeAllowed()) {
    const evt: AnalyticsEvent = {
      id: `evt-${randomUUID()}`,
      event_type: data.event_type,
      product_id: data.product_id ?? null,
      collection_slug: data.collection_slug ?? null,
      session_id: data.session_id,
      revenue_inr: 0,
      utm_source: cleanSource,
      utm_medium: cleanMedium,
      utm_campaign: cleanCampaign || undefined,
      click_id: cleanClickId || undefined,
      referrer: cleanReferrer || undefined,
      metadata,
      created_at: new Date().toISOString(),
    };
    getDemoStoreMutable().analytics.unshift(evt);
  }

  return NextResponse.json({ tracked: true });
}
