import { NextRequest, NextResponse } from "next/server";
import { getCoupons } from "@/lib/data/store";
import { evaluateCouponAgainstBase } from "@/lib/payments/pricing";
import {
  formatZodError,
  ValidateCouponBodySchema,
} from "@/lib/security/validation";

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { valid: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = ValidateCouponBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { valid: false, error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const { code, subtotalInr } = parsed.data;

  const coupons = await getCoupons();
  const result = evaluateCouponAgainstBase(coupons, code, subtotalInr);

  if (!result.valid || !result.code) {
    return NextResponse.json(
      { valid: false, error: result.error ?? "Invalid coupon code." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    valid: true,
    code: result.code,
    description: result.description ?? "",
    discountInr: result.discountInr,
  });
}
