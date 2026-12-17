import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { formatZodError } from "@/lib/security/validation";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";

const NewsletterBodySchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254)
      .toLowerCase()
      .pipe(z.email({ message: "Please enter a valid email address." })),
    source: z
      .string()
      .transform((val) => sanitizePlainText(val, 40) || "footer")
      .optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = NewsletterBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const email = parsed.data.email;
    const source = parsed.data.source || "footer";

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Store database is not configured." },
        { status: 503 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is missing." },
        { status: 503 }
      );
    }

    const { error } = await admin
      .from("newsletter_subscribers")
      .upsert(
        {
          email,
          source,
        },
        { onConflict: "email" }
      );

    if (error) {
      return NextResponse.json(
        {
          error: formatSupabaseMutationError(
            error,
            "Unable to save newsletter subscription."
          ),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ subscribed: true, email }, { status: 201 });
  } catch (err) {
    console.error("[api/newsletter] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to process newsletter signup." },
      { status: 500 }
    );
  }
}
