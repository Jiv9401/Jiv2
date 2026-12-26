"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  QrCode,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import {
  DEFAULT_BLOUSE_STITCHING_FEE_INR,
  DEFAULT_FALL_PICO_FEE_INR,
  useStore,
  type CartItem,
} from "@/components/storefront/StoreProvider";
import { getAnalyticsAttribution } from "@/lib/analytics/client-tracker";
import type { ShippingAddress } from "@/types/database";
import {
  safeClientHref,
  safeClientMediaSrc,
  safeSlugSegment,
} from "@/lib/security/client-url";
import { cn, formatINR } from "@/lib/utils";

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80";

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => {
      open: () => void;
      on?: (event: string, callback: (resp: unknown) => void) => void;
    };
  }
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => void | Promise<void>;
  modal?: {
    ondismiss?: () => void;
  };
}

export interface CheckoutClientProps {
  freeShippingThresholdInr?: number;
  fallPicoFeeInr?: number;
  blouseStitchingFeeInr?: number;
}

interface ShippingFormState {
  fullName: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

interface FormErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  line1?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

interface OrderBreakdown {
  subtotalInr: number;
  customizationTotalInr: number;
  discountInr: number;
  appliedCouponCode: string | null;
  couponDescription: string | null;
  shippingFeeInr: number;
  taxableValueInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalGstInr: number;
  totalInr: number;
  amountPaise: number;
  isIntrastate: boolean;
  shippingState: string;
}

interface UpiDirectPaymentPayload {
  upiId: string;
  payeeName: string;
  qrImageUrl: string;
  upiUri: string;
  amountInr: number;
}

interface CreateOrderResponse {
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string | null;
  demoMode: boolean;
  paymentMethod?: "razorpay" | "upi_prepaid" | "cod";
  upiPayment?: UpiDirectPaymentPayload | null;
  breakdown: OrderBreakdown;
  error?: string;
}

interface VerifyPaymentResponse {
  verified: boolean;
  orderNumber: string;
  orderId: string;
  paymentStatus: string;
  orderStatus: string;
  error?: string;
}

interface ConfirmedOrderSnapshot {
  orderId: string;
  orderNumber: string;
  paymentId: string;
  paymentMethod?: "razorpay" | "upi_prepaid" | "cod";
  codWhatsappConfirm?: boolean;
  customerName: string;
  customerEmail: string;
  city?: string;
  state?: string;
  shippingSummary: string;
  verifyHint?: string;
  breakdown: OrderBreakdown;
  items: CartItem[];
}

interface StorefrontPaymentsConfig {
  razorpay_enabled: boolean;
  upi_cod_to_prepaid_enabled: boolean;
  upi_prepaid_discount_inr: number;
  upi_id: string;
  upi_payee_name: string;
  upi_qr_image_url: string;
  cod_enabled: boolean;
  cod_otp_required: boolean;
  cod_whatsapp_confirm_enabled: boolean;
}

const INDIAN_STATES_AND_UTS = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

const SAMPLE_COUPONS = [
  {
    code: "JIVHERITAGE10",
    hint: "10% off up to ₹8,000 on ₹20,000+",
  },
  {
    code: "BRIDAL5000",
    hint: "Flat ₹5,000 off on ₹50,000+",
  },
];

const STANDARD_SHIPPING_FEE_INR = 0;

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function validateShippingForm(form: ShippingFormState): FormErrors {
  const errors: FormErrors = {};
  if (form.fullName.trim().length < 2) {
    errors.fullName = "Enter the recipient's full name.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = "Enter a valid email for your GST invoice & tracking updates.";
  }
  const digits = form.phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) {
    errors.phone = "Enter a valid 10-digit Indian mobile number.";
  }
  if (form.line1.trim().length < 5) {
    errors.line1 = "Enter street address, building, or house number.";
  }
  if (form.city.trim().length < 2) {
    errors.city = "Enter delivery city or town.";
  }
  if (!form.state.trim()) {
    errors.state = "Select a state or union territory for GST billing.";
  }
  if (!/^\d{6}$/.test(form.pincode.trim())) {
    errors.pincode = "Enter a valid 6-digit Indian PIN code.";
  }
  return errors;
}

export function CheckoutClient({
  fallPicoFeeInr = DEFAULT_FALL_PICO_FEE_INR,
  blouseStitchingFeeInr = DEFAULT_BLOUSE_STITCHING_FEE_INR,
}: CheckoutClientProps) {
  const router = useRouter();
  const {
    items,
    bagCount,
    subtotalInr,
    customizationTotalInr,
    totalInr: merchandiseTotalInr,
    appliedCouponCode,
    setAppliedCouponCode,
    updateQuantity,
    removeItem,
    toggleItemCustomization,
    clearBag,
    wishlistCount,
  } = useStore();

  const [form, setForm] = useState<ShippingFormState>({
    fullName: "",
    email: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "Maharashtra",
    pincode: "",
  });
  const [formErrors, setFormErrors] = useState<FormErrors>({});

  // Coupon state
  const [couponInput, setCouponInput] = useState(appliedCouponCode ?? "");
  const [couponStatus, setCouponStatus] = useState<{
    valid: boolean;
    code: string | null;
    description: string | null;
    discountInr: number;
    message: string | null;
  }>({
    valid: false,
    code: null,
    description: null,
    discountInr: 0,
    message: null,
  });
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);

  // Payment state
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] =
    useState<ConfirmedOrderSnapshot | null>(null);

  // Storefront live payments & COD Safety config
  const [paymentConfig, setPaymentConfig] = useState<StorefrontPaymentsConfig>({
    razorpay_enabled: true,
    upi_cod_to_prepaid_enabled: true,
    upi_prepaid_discount_inr: 0,
    upi_id: "gevariya19-7@okhdfcbank",
    upi_payee_name: "Sanjay Gevariya",
    upi_qr_image_url: "/images/upi-qr-sanjay-gevariya.jpg",
    cod_enabled: true,
    cod_otp_required: true,
    cod_whatsapp_confirm_enabled: true,
  });
  const [whatsappBusinessPhone, setWhatsappBusinessPhone] =
    useState("+91 98200 11223");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<
    "razorpay" | "upi_prepaid" | "cod"
  >("razorpay");
  const [pendingUpiOrder, setPendingUpiOrder] =
    useState<CreateOrderResponse | null>(null);
  const [upiUtrInput, setUpiUtrInput] = useState("");
  const [upiCopied, setUpiCopied] = useState(false);
  const [upiVerifyError, setUpiVerifyError] = useState<string | null>(null);
  const [codOtpSent, setCodOtpSent] = useState(false);
  const [codOtpInput, setCodOtpInput] = useState("");
  const [codOtpVerified, setCodOtpVerified] = useState(false);
  const [codOtpLoading, setCodOtpLoading] = useState(false);
  const [codOtpFeedback, setCodOtpFeedback] = useState<string | null>(null);
  const [codOtpError, setCodOtpError] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const editedFieldsRef = useRef<Set<keyof ShippingFormState>>(new Set());

  // Softly load live payment & COD safety toggles configured in Admin CMS
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/storefront/config", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const cfg = (await res.json()) as {
          payments?: Partial<StorefrontPaymentsConfig>;
          whatsapp?: { business_phone?: string };
        };
        if (!active) return;
        if (cfg.payments) {
          const nextCfg: StorefrontPaymentsConfig = {
            razorpay_enabled: cfg.payments.razorpay_enabled ?? true,
            upi_cod_to_prepaid_enabled:
              cfg.payments.upi_cod_to_prepaid_enabled ?? true,
            upi_prepaid_discount_inr:
              cfg.payments.upi_prepaid_discount_inr ?? 500,
            upi_id: cfg.payments.upi_id?.trim() || "gevariya19-7@okhdfcbank",
            upi_payee_name:
              cfg.payments.upi_payee_name?.trim() || "Sanjay Gevariya",
            upi_qr_image_url:
              cfg.payments.upi_qr_image_url?.trim() ||
              "/images/upi-qr-sanjay-gevariya.jpg",
            cod_enabled: cfg.payments.cod_enabled ?? true,
            cod_otp_required: cfg.payments.cod_otp_required ?? true,
            cod_whatsapp_confirm_enabled:
              cfg.payments.cod_whatsapp_confirm_enabled ?? true,
          };
          setPaymentConfig(nextCfg);
          if (!nextCfg.razorpay_enabled && nextCfg.upi_cod_to_prepaid_enabled) {
            setSelectedPaymentMethod("upi_prepaid");
          } else if (!nextCfg.razorpay_enabled && nextCfg.cod_enabled) {
            setSelectedPaymentMethod("cod");
          }
        }
        if (cfg.whatsapp?.business_phone?.trim()) {
          setWhatsappBusinessPhone(cfg.whatsapp.business_phone.trim());
        }
      } catch {
        // Keep safe defaults
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Softly pre-fill empty shipping fields if the patron has an active session
  useEffect(() => {
    let active = true;
    const prefillFromSession = async () => {
      try {
        const res = await fetch("/api/auth/customer/session", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          customer?: {
            phoneE164?: string;
            last10?: string;
            fullName?: string | null;
            email?: string | null;
            savedAddress?: ShippingAddress | null;
          } | null;
        };
        if (!active || !data.authenticated || !data.customer) return;

        const customer = data.customer;
        const addr = customer.savedAddress ?? null;
        const resolvedPhone =
          addr?.phone?.trim() ||
          customer.phoneE164?.trim() ||
          (customer.last10 ? `+91 ${customer.last10}` : "");

        setForm((prev) => ({
          fullName: prev.fullName.trim()
            ? prev.fullName
            : addr?.full_name?.trim() || customer.fullName?.trim() || "",
          email: prev.email.trim()
            ? prev.email
            : addr?.email?.trim() || customer.email?.trim() || "",
          phone: prev.phone.trim() ? prev.phone : resolvedPhone,
          line1: prev.line1.trim() ? prev.line1 : addr?.line1?.trim() || "",
          line2: prev.line2.trim() ? prev.line2 : addr?.line2?.trim() || "",
          city: prev.city.trim() ? prev.city : addr?.city?.trim() || "",
          state:
            !editedFieldsRef.current.has("state") && addr?.state?.trim()
              ? addr.state.trim()
              : prev.state,
          pincode: prev.pincode.trim()
            ? prev.pincode
            : addr?.pincode?.trim() || "",
        }));
      } catch {
        // Soft prefill: silently fall back to guest checkout on any error
      }
    };

    void prefillFromSession();
    return () => {
      active = false;
    };
  }, []);

  const validateCouponWithApi = useCallback(
    async (rawCode: string, orderMerchandiseTotal: number) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized || orderMerchandiseTotal <= 0) {
        setCouponStatus({
          valid: false,
          code: null,
          description: null,
          discountInr: 0,
          message: normalized ? "Add sarees to apply a privilege code." : null,
        });
        return;
      }

      setIsValidatingCoupon(true);
      try {
        const res = await fetch("/api/checkout/validate-coupon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: normalized,
            subtotalInr: orderMerchandiseTotal,
          }),
        });
        const data = (await res.json()) as {
          valid: boolean;
          code?: string;
          description?: string;
          discountInr?: number;
          error?: string;
        };

        if (res.ok && data.valid && data.code) {
          setAppliedCouponCode(data.code);
          setCouponInput(data.code);
          setCouponStatus({
            valid: true,
            code: data.code,
            description: data.description ?? null,
            discountInr: data.discountInr ?? 0,
            message: `${data.code} applied — saving ${formatINR(
              data.discountInr ?? 0
            )}`,
          });
        } else {
          setCouponStatus({
            valid: false,
            code: null,
            description: null,
            discountInr: 0,
            message: data.error ?? "Unable to apply privilege code.",
          });
        }
      } catch {
        setCouponStatus({
          valid: false,
          code: null,
          description: null,
          discountInr: 0,
          message: "Could not verify privilege code. Please try again.",
        });
      } finally {
        setIsValidatingCoupon(false);
      }
    },
    [setAppliedCouponCode]
  );

  // Sync persisted coupon from CartDrawer when checkout loads or bag total changes
  useEffect(() => {
    if (!appliedCouponCode || merchandiseTotalInr <= 0 || confirmedOrder) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setCouponInput(appliedCouponCode);
      void validateCouponWithApi(appliedCouponCode, merchandiseTotalInr);
    });
    return () => {
      active = false;
    };
  }, [
    appliedCouponCode,
    merchandiseTotalInr,
    confirmedOrder,
    validateCouponWithApi,
  ]);

  // Live Indian GST & order breakdown preview (matches server pricing.ts)
  const previewBreakdown = useMemo<OrderBreakdown>(() => {
    const couponDiscountInr = couponStatus.valid
      ? Math.min(merchandiseTotalInr, couponStatus.discountInr)
      : 0;
    const upiDiscountInr =
      selectedPaymentMethod === "upi_prepaid" &&
      paymentConfig.upi_cod_to_prepaid_enabled &&
      paymentConfig.upi_prepaid_discount_inr > 0
        ? Math.min(
            Math.max(0, merchandiseTotalInr - couponDiscountInr),
            Math.round(paymentConfig.upi_prepaid_discount_inr)
          )
        : 0;
    const discountInr = couponDiscountInr + upiDiscountInr;
    const afterDiscount = Math.max(0, merchandiseTotalInr - discountInr);
    const shippingFeeInr = STANDARD_SHIPPING_FEE_INR;
    const totalInr = afterDiscount + shippingFeeInr;

    const discountRatio =
      merchandiseTotalInr > 0 ? afterDiscount / merchandiseTotalInr : 1;
    let rawGst = 0;
    for (const item of items) {
      const lineTotal =
        (item.unitPriceInr + item.customizationFeeInr) * item.quantity;
      const rate = item.gstRatePercent || 5;
      rawGst += ((lineTotal * discountRatio) * rate) / (100 + rate);
    }
    if (shippingFeeInr > 0) {
      const primaryRate = items[0]?.gstRatePercent || 5;
      rawGst += (shippingFeeInr * primaryRate) / (100 + primaryRate);
    }

    const totalGstInr = Math.round(rawGst);
    const taxableValueInr = Math.max(0, totalInr - totalGstInr);
    const isIntrastate =
      form.state.trim().toLowerCase() === "maharashtra";

    const cgstInr = isIntrastate ? Math.floor(totalGstInr / 2) : 0;
    const sgstInr = isIntrastate ? totalGstInr - cgstInr : 0;
    const igstInr = isIntrastate ? 0 : totalGstInr;

    return {
      subtotalInr,
      customizationTotalInr,
      discountInr,
      appliedCouponCode: couponStatus.valid ? couponStatus.code : null,
      couponDescription: couponStatus.valid
        ? couponStatus.description
        : upiDiscountInr > 0
          ? "Instant UPI Prepaid Savings"
          : null,
      shippingFeeInr,
      taxableValueInr,
      cgstInr,
      sgstInr,
      igstInr,
      totalGstInr,
      totalInr,
      amountPaise: Math.round(totalInr * 100),
      isIntrastate,
      shippingState: form.state,
    };
  }, [
    items,
    subtotalInr,
    customizationTotalInr,
    merchandiseTotalInr,
    couponStatus,
    form.state,
    selectedPaymentMethod,
    paymentConfig.upi_cod_to_prepaid_enabled,
    paymentConfig.upi_prepaid_discount_inr,
  ]);

  const handleFieldChange = (
    field: keyof ShippingFormState,
    value: string
  ) => {
    editedFieldsRef.current.add(field);
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field in formErrors) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field as keyof FormErrors];
        return next;
      });
    }
  };

  const handleCouponSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await validateCouponWithApi(couponInput, merchandiseTotalInr);
  };

  const handleRemoveCoupon = () => {
    setAppliedCouponCode(null);
    setCouponInput("");
    setCouponStatus({
      valid: false,
      code: null,
      description: null,
      discountInr: 0,
      message: null,
    });
  };

  const finalizeConfirmedOrder = (params: {
    orderId: string;
    orderNumber: string;
    paymentId: string;
    paymentMethod: "razorpay" | "upi_prepaid" | "cod";
    breakdown: CreateOrderResponse["breakdown"];
  }) => {
    const snapshotItems = [...items];
    const addressParts = [
      form.line1.trim(),
      form.line2.trim(),
      `${form.city.trim()}, ${form.state.trim()} — ${form.pincode.trim()}`,
    ].filter(Boolean);
    const phoneDigits = form.phone.replace(/\D/g, "");
    const phoneLast4 = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : "";

    const snapshot: ConfirmedOrderSnapshot = {
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      paymentId: params.paymentId,
      paymentMethod: params.paymentMethod,
      codWhatsappConfirm: paymentConfig.cod_whatsapp_confirm_enabled,
      customerName: form.fullName.trim(),
      customerEmail: form.email.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      shippingSummary: addressParts.join(", "),
      verifyHint: phoneLast4,
      breakdown: params.breakdown,
      items: snapshotItems,
    };

    try {
      window.sessionStorage.setItem(
        "jiv_last_confirmed_order",
        JSON.stringify(snapshot)
      );
    } catch {
      // Ignore storage errors in private browsing
    }

    setConfirmedOrder(snapshot);
    clearBag();

    const targetQs = new URLSearchParams({ order: params.orderNumber });
    if (phoneLast4) {
      targetQs.set("verify", phoneLast4);
    }
    const targetUrl = `/order-confirmed?${targetQs.toString()}`;
    window.setTimeout(() => {
      router.push(targetUrl);
    }, 650);
  };

  const verifyPaymentOnServer = async (params: {
    order: CreateOrderResponse;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    demoBypass?: boolean;
  }) => {
    setIsVerifyingPayment(true);
    setCheckoutError(null);
    try {
      const verifyRes = await fetch("/api/checkout/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: params.order.orderId,
          razorpay_order_id: params.razorpay_order_id,
          razorpay_payment_id: params.razorpay_payment_id,
          razorpay_signature: params.razorpay_signature,
          demoBypass: Boolean(params.demoBypass),
        }),
      });
      const verifyData = (await verifyRes.json()) as VerifyPaymentResponse;

      if (!verifyRes.ok || !verifyData.verified) {
        throw new Error(
          verifyData.error ??
            "Payment verification could not be completed. Please contact concierge."
        );
      }

      finalizeConfirmedOrder({
        orderId: verifyData.orderId || params.order.orderId,
        orderNumber: verifyData.orderNumber || params.order.orderNumber,
        paymentId: params.razorpay_payment_id,
        paymentMethod: selectedPaymentMethod,
        breakdown: params.order.breakdown,
      });
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : "Payment verification failed. Please retry."
      );
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  const handleSendCodOtp = async () => {
    setCodOtpError(null);
    setCodOtpFeedback(null);
    const digits = form.phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setCodOtpError("Enter a valid 10-digit mobile number in Shipping Details first.");
      return;
    }
    setCodOtpLoading(true);
    try {
      const res = await fetch("/api/auth/customer/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: form.phone.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        sent?: boolean;
        demoMode?: boolean;
        demoOtpHint?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.sent) {
        throw new Error(data?.error ?? "Unable to send COD verification OTP.");
      }
      setCodOtpSent(true);
      setCodOtpFeedback(
        data.demoMode && data.demoOtpHint
          ? `OTP sent. Demo test OTP: ${data.demoOtpHint}`
          : "6-digit COD verification OTP sent to your mobile."
      );
    } catch (err) {
      setCodOtpError(
        err instanceof Error ? err.message : "Failed to send COD OTP."
      );
    } finally {
      setCodOtpLoading(false);
    }
  };

  const handleVerifyCodOtp = async () => {
    setCodOtpError(null);
    if (codOtpInput.trim().length < 4) {
      setCodOtpError("Enter the 6-digit OTP code.");
      return;
    }
    setCodOtpLoading(true);
    try {
      const res = await fetch("/api/auth/customer/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: form.phone.trim(),
          otp: codOtpInput.trim(),
          fullName: form.fullName.trim() || undefined,
          email: form.email.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        verified?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.verified) {
        throw new Error(data?.error ?? "Invalid OTP. Please retry.");
      }
      setCodOtpVerified(true);
      setCodOtpFeedback("Mobile number verified for Cash on Delivery.");
    } catch (err) {
      setCodOtpError(
        err instanceof Error ? err.message : "OTP verification failed."
      );
    } finally {
      setCodOtpLoading(false);
    }
  };

  const handlePayNow = async () => {
    setCheckoutError(null);
    const errors = validateShippingForm(form);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (
      selectedPaymentMethod === "cod" &&
      paymentConfig.cod_otp_required &&
      !codOtpVerified
    ) {
      setCheckoutError(
        "COD Safety Check: Please verify your mobile number via OTP before placing a Cash on Delivery order."
      );
      return;
    }

    setIsCreatingOrder(true);
    try {
      const response = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            fallPicoAdded: item.fallPicoAdded,
            blouseStitchingAdded: item.blouseStitchingAdded,
          })),
          shippingAddress: {
            full_name: form.fullName.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            line1: form.line1.trim(),
            line2: form.line2.trim() || undefined,
            city: form.city.trim(),
            state: form.state.trim(),
            pincode: form.pincode.trim(),
            country: "India",
          },
          couponCode: couponStatus.valid ? couponStatus.code : null,
          paymentMethod: selectedPaymentMethod,
          analyticsAttribution: getAnalyticsAttribution() ?? undefined,
        }),
      });

      const data = (await response.json()) as CreateOrderResponse;
      if (!response.ok || !data.orderId) {
        throw new Error(
          data.error ?? "Unable to initiate checkout order. Please verify your details."
        );
      }

      if (selectedPaymentMethod === "cod") {
        finalizeConfirmedOrder({
          orderId: data.orderId,
          orderNumber: data.orderNumber,
          paymentId: "COD — Pay Cash / UPI on Delivery",
          paymentMethod: "cod",
          breakdown: data.breakdown,
        });
        return;
      }

      if (selectedPaymentMethod === "upi_prepaid" && data.upiPayment) {
        setPendingUpiOrder(data);
        setUpiUtrInput("");
        setUpiCopied(false);
        setUpiVerifyError(null);
        return;
      }

      if (!data.keyId || !data.razorpayOrderId) {
        throw new Error(
          "Live Razorpay payment gateway is not configured for online checkout."
        );
      }

      const scriptReady = await loadRazorpayScript();
      if (!scriptReady || !window.Razorpay) {
        throw new Error(
          "Razorpay Checkout failed to load. Please check your connection and try again."
        );
      }

      const razorpay = new window.Razorpay({
        key: data.keyId,
        amount: data.amountPaise,
        currency: data.currency || "INR",
        name: "JIV FASHION",
        description: `Heritage Drape Order ${data.orderNumber}`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: form.fullName.trim(),
          email: form.email.trim(),
          contact: form.phone.trim(),
        },
        theme: {
          color: "#461D28",
        },
        handler: async (rzpResponse) => {
          await verifyPaymentOnServer({
            order: data,
            razorpay_order_id: rzpResponse.razorpay_order_id,
            razorpay_payment_id: rzpResponse.razorpay_payment_id,
            razorpay_signature: rzpResponse.razorpay_signature,
            demoBypass: false,
          });
        },
        modal: {
          ondismiss: () => {
            setIsCreatingOrder(false);
          },
        },
      });

      razorpay.open();
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : "Checkout could not be started. Please try again."
      );
    } finally {
      setIsCreatingOrder(false);
    }
  };

  // 1. Confirmed Order Transition View (redirects smoothly to /order-confirmed)
  if (confirmedOrder) {
    const { breakdown } = confirmedOrder;
    const confirmedHref = confirmedOrder.verifyHint
      ? `/order-confirmed?order=${encodeURIComponent(
          confirmedOrder.orderNumber
        )}&verify=${encodeURIComponent(confirmedOrder.verifyHint)}`
      : `/order-confirmed?order=${encodeURIComponent(confirmedOrder.orderNumber)}`;
    const trackHref = confirmedOrder.verifyHint
      ? `/track-order?order=${encodeURIComponent(
          confirmedOrder.orderNumber
        )}&verify=${encodeURIComponent(confirmedOrder.verifyHint)}`
      : `/track-order?order=${encodeURIComponent(confirmedOrder.orderNumber)}`;

    return (
      <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
        <section className="relative overflow-hidden border-b border-[#5B323D] bg-[#31121B] text-[#FCF9F3]">
          <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6 sm:py-16">
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#F3D3AD] bg-[#461D28] text-[#F3D3AD] shadow-xl">
              <span
                aria-hidden="true"
                className="absolute inset-0 animate-ping rounded-full border border-[#F3D3AD]/50"
              />
              <CheckCircle2 className="relative h-9 w-9" aria-hidden="true" />
            </div>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#F3D3AD]/45 bg-[#461D28] px-4 py-1 text-[11px] font-bold tracking-[0.26em] text-[#F3D3AD] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              ORDER CONFIRMED
            </p>
            <h1 className="mt-3 font-serif text-3xl font-semibold text-[#FCF9F3] sm:text-4xl">
              Thank You, {confirmedOrder.customerName}
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#F3EADD]/90">
              Opening your dedicated Order Confirmation, Parcel Tracking &amp;
              Review page...
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={confirmedHref}
                className="jiv-shimmer-btn inline-flex min-h-11 items-center gap-2 bg-[#F8EDDA] px-6 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#461D28]"
              >
                Open Order Confirmed &amp; Review
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={trackHref}
                className="inline-flex min-h-11 items-center gap-2 border border-[#F3D3AD]/55 px-5 py-3 text-xs font-bold tracking-[0.14em] uppercase text-[#F8EDDA]"
              >
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                Track Order ({confirmedOrder.orderNumber})
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
                <h2 className="font-serif text-xl font-semibold text-[#461D28]">
                  Curated Drapes ({confirmedOrder.items.length})
                </h2>
                <ul className="mt-4 divide-y divide-[#E7DED2]">
                  {confirmedOrder.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex gap-3.5 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="relative h-24 w-18 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                        <Image
                          src={safeClientMediaSrc(
                            item.imageUrl,
                            FALLBACK_DRAPE_IMAGE
                          )}
                          alt={`${item.title} — ${item.colorName}`}
                          fill
                          sizes="72px"
                          className="object-cover object-top"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-base font-semibold text-[#2D2020]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#695B53]">
                          {item.colorName} • Qty {item.quantity} •{" "}
                          <span className="font-mono text-[11px] uppercase">
                            {item.sku}
                          </span>
                        </p>
                        {(item.fallPicoAdded || item.blouseStitchingAdded) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {item.fallPicoAdded && (
                              <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                Fall & Pico
                              </span>
                            )}
                            {item.blouseStitchingAdded && (
                              <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                Custom Blouse Stitch
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <p className="shrink-0 text-sm font-bold text-[#461D28] tabular-nums">
                        {formatINR(
                          (item.unitPriceInr + item.customizationFeeInr) *
                            item.quantity
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
                <h2 className="font-serif text-lg font-semibold text-[#461D28]">
                  Delivery & Payment Receipt
                </h2>
                <dl className="mt-4 space-y-2.5 text-sm">
                  <div>
                    <dt className="text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                      Dispatch Destination
                    </dt>
                    <dd className="mt-0.5 text-[#2D2020]">
                      {confirmedOrder.shippingSummary}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                      Confirmation Email
                    </dt>
                    <dd className="mt-0.5 text-[#2D2020] [overflow-wrap:anywhere]">
                      {confirmedOrder.customerEmail}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                      Payment Reference
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs text-[#461D28] [overflow-wrap:anywhere]">
                      {confirmedOrder.paymentId}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div className="border border-[#E7DED2] bg-[#F3EADD]/65 p-5 sm:p-6">
                <h2 className="font-serif text-lg font-semibold text-[#461D28]">
                  GST Invoice Summary
                </h2>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between text-[#695B53]">
                    <dt>Sarees Subtotal</dt>
                    <dd className="font-medium text-[#2D2020] tabular-nums">
                      {formatINR(breakdown.subtotalInr)}
                    </dd>
                  </div>
                  {breakdown.customizationTotalInr > 0 && (
                    <div className="flex justify-between text-[#695B53]">
                      <dt>Atelier Tailoring</dt>
                      <dd className="font-medium text-[#2D2020] tabular-nums">
                        +{formatINR(breakdown.customizationTotalInr)}
                      </dd>
                    </div>
                  )}
                  {breakdown.discountInr > 0 && (
                    <div className="flex justify-between text-[#8C4A30]">
                      <dt>
                        Discount{" "}
                        {breakdown.appliedCouponCode
                          ? `(${breakdown.appliedCouponCode})`
                          : ""}
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        -{formatINR(breakdown.discountInr)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between text-[#695B53]">
                    <dt>Insured Dispatch</dt>
                    <dd className="font-medium text-[#461D28] tabular-nums">
                      {breakdown.shippingFeeInr === 0
                        ? "Complimentary"
                        : formatINR(breakdown.shippingFeeInr)}
                    </dd>
                  </div>
                  <div className="border-t border-[#E7DED2] pt-2.5 text-xs text-[#695B53]">
                    <div className="flex justify-between">
                      <dt>Taxable Value (HSN 5007)</dt>
                      <dd className="tabular-nums">
                        {formatINR(breakdown.taxableValueInr)}
                      </dd>
                    </div>
                    {breakdown.isIntrastate ? (
                      <>
                        <div className="mt-1 flex justify-between">
                          <dt>CGST (Maharashtra)</dt>
                          <dd className="tabular-nums">
                            {formatINR(breakdown.cgstInr)}
                          </dd>
                        </div>
                        <div className="mt-1 flex justify-between">
                          <dt>SGST (Maharashtra)</dt>
                          <dd className="tabular-nums">
                            {formatINR(breakdown.sgstInr)}
                          </dd>
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 flex justify-between">
                        <dt>IGST (Interstate — {breakdown.shippingState})</dt>
                        <dd className="tabular-nums">
                          {formatINR(breakdown.igstInr)}
                        </dd>
                      </div>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#E7DED2] pt-3">
                    <dt className="font-serif text-base font-semibold text-[#2D2020]">
                      Total Paid
                    </dt>
                    <dd className="text-xl font-bold text-[#461D28] tabular-nums">
                      {formatINR(breakdown.totalInr)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-col gap-3">
                  {confirmedOrder.paymentMethod === "cod" &&
                  confirmedOrder.codWhatsappConfirm ? (
                    <a
                      href={safeClientHref(
                        `https://wa.me/${whatsappBusinessPhone.replace(/\D/g, "").length === 10 ? `91${whatsappBusinessPhone.replace(/\D/g, "")}` : whatsappBusinessPhone.replace(/\D/g, "") || "919820011223"}?text=${encodeURIComponent(`Namaste JIV FASHION! I confirm my Cash on Delivery order ${confirmedOrder.orderNumber} (${formatINR(breakdown.totalInr)}).`)}`,
                        "https://wa.me/"
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-[#874E2B] bg-[#F3EADD] px-5 py-3 text-xs font-bold tracking-[0.14em] uppercase text-[#461D28] transition-colors hover:bg-[#E7DED2]"
                    >
                      <MessageCircle className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
                      <span>Confirm COD Order on WhatsApp</span>
                    </a>
                  ) : null}
                  <Link
                    href={`/track-order?order=${encodeURIComponent(
                      confirmedOrder.orderNumber
                    )}`}
                    className="jiv-shimmer-btn inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[#461D28] px-5 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#F8EDDA] transition-colors hover:bg-[#31121B]"
                  >
                    <PackageCheck className="h-4 w-4" aria-hidden="true" />
                    Track Your Order
                  </Link>
                  <Link
                    href="/collections"
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-[#461D28] bg-[#FCF9F3] px-5 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#461D28] transition-colors hover:bg-[#F3EADD]"
                  >
                    Continue Exploring Collections
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // 2. Empty Bag View
  if (items.length === 0) {
    return (
      <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
        <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="border border-[#E7DED2] bg-white px-6 py-12 text-center shadow-[0_24px_60px_-34px_rgba(70,29,40,0.18)] sm:px-12 sm:py-16">
            <div className="mx-auto flex h-16 w-16 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
              <ShoppingBag className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="mt-6 text-[11px] font-semibold tracking-[0.26em] text-[#874E2B] uppercase">
              Atelier Checkout
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-[#2D2020] sm:text-4xl">
              Your Trousseau Bag is Empty
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#695B53]">
              Select your handwoven Banarasi, Kanjeevaram, or Organza saree
              before proceeding to insured checkout and bespoke tailoring.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/collections"
                className="jiv-shimmer-btn inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[#461D28] px-7 py-3 text-xs font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] sm:w-auto"
              >
                Explore Collections
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {wishlistCount > 0 ? (
                <Link
                  href="/wishlist"
                  className="inline-flex min-h-11 w-full items-center justify-center border border-[#874E2B] bg-[#FCF9F3] px-6 py-3 text-xs font-bold tracking-[0.16em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD] sm:w-auto"
                >
                  View Wishlist ({wishlistCount})
                </Link>
              ) : (
                <Link
                  href="/track-order"
                  className="inline-flex min-h-11 w-full items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] px-6 py-3 text-xs font-bold tracking-[0.16em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD] sm:w-auto"
                >
                  Track an Existing Order
                </Link>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  const isMaharashtra = form.state.trim().toLowerCase() === "maharashtra";

  return (
    <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
      {/* Header Banner */}
      <section className="border-b border-[#5B323D] bg-[#31121B] text-[#FCF9F3]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:py-10 lg:px-8">
          <div>
            <Link
              href="/collections"
              className="inline-flex min-h-11 items-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] text-[#F8EDDA]/85 uppercase transition-colors hover:text-[#F8EDDA]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Continue Shopping
            </Link>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-[#FCF9F3] sm:text-4xl">
              Atelier Checkout
            </h1>
            <p className="mt-1 text-xs text-[#F3EADD]/80 sm:text-sm">
              Insured pan-India dispatch, HSN 5007 GST invoicing, and Razorpay
              secured settlement.
            </p>
          </div>
          <div className="flex items-center gap-2 border border-[#5B323D] bg-[#461D28] px-3.5 py-2 text-xs text-[#F8EDDA]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#874E2B]" aria-hidden="true" />
            <span>
              {bagCount} {bagCount === 1 ? "drape" : "drapes"} •{" "}
              {formatINR(previewBreakdown.totalInr)}
            </span>
          </div>
        </div>
      </section>

      {/* Main Two-Column Checkout Grid */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        {checkoutError ? (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3.5 text-sm text-[#31121B]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Checkout Attention Required</p>
              <p className="mt-0.5 text-xs text-[#2D2020]">{checkoutError}</p>
            </div>
            <button
              type="button"
              onClick={() => setCheckoutError(null)}
              aria-label="Dismiss error"
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[#461D28] hover:text-[#31121B] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left Column: Shipping Form + Drape Review */}
          <div className="min-w-0 space-y-6 lg:col-span-7">
            <form
              ref={formRef}
              onSubmit={(e) => {
                e.preventDefault();
                void handlePayNow();
              }}
              noValidate
              className="border border-[#E7DED2] bg-white p-4 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DED2] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-[#461D28]">
                      Shipping & GST Billing Details
                    </h2>
                    <p className="text-xs text-[#695B53]">
                      Signature-verified delivery across India
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Full Name */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-full-name"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Full Name *
                  </label>
                  <input
                    id="checkout-full-name"
                    type="text"
                    maxLength={120}
                    autoComplete="name"
                    value={form.fullName}
                    onChange={(e) =>
                      handleFieldChange("fullName", e.target.value)
                    }
                    placeholder="e.g. Kavya Malhotra"
                    className={cn(
                      "mt-1.5 min-h-11 w-full border bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:outline-none",
                      formErrors.fullName
                        ? "border-[#8C4A30] focus:border-[#461D28]"
                        : "border-[#E7DED2] focus:border-[#461D28]"
                    )}
                  />
                  {formErrors.fullName ? (
                    <p className="mt-1 text-xs text-[#8C4A30]">
                      {formErrors.fullName}
                    </p>
                  ) : null}
                </div>

                {/* Email */}
                <div>
                  <label
                    htmlFor="checkout-email"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Email Address *
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => handleFieldChange("email", e.target.value)}
                    placeholder="kavya@example.com"
                    className={cn(
                      "mt-1.5 min-h-11 w-full border bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:outline-none",
                      formErrors.email
                        ? "border-[#8C4A30] focus:border-[#461D28]"
                        : "border-[#E7DED2] focus:border-[#461D28]"
                    )}
                  />
                  {formErrors.email ? (
                    <p className="mt-1 text-xs text-[#8C4A30]">
                      {formErrors.email}
                    </p>
                  ) : null}
                </div>

                {/* Phone */}
                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Mobile Number *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    inputMode="tel"
                    maxLength={24}
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => handleFieldChange("phone", e.target.value)}
                    placeholder="+91 98204 77889"
                    className={cn(
                      "mt-1.5 min-h-11 w-full border bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:outline-none",
                      formErrors.phone
                        ? "border-[#8C4A30] focus:border-[#461D28]"
                        : "border-[#E7DED2] focus:border-[#461D28]"
                    )}
                  />
                  {formErrors.phone ? (
                    <p className="mt-1 text-xs text-[#8C4A30]">
                      {formErrors.phone}
                    </p>
                  ) : null}
                </div>

                {/* Line 1 */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-line1"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Address Line 1 *
                  </label>
                  <input
                    id="checkout-line1"
                    type="text"
                    maxLength={240}
                    autoComplete="address-line1"
                    value={form.line1}
                    onChange={(e) => handleFieldChange("line1", e.target.value)}
                    placeholder="House / Flat No., Building, Street"
                    className={cn(
                      "mt-1.5 min-h-11 w-full border bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:outline-none",
                      formErrors.line1
                        ? "border-[#8C4A30] focus:border-[#461D28]"
                        : "border-[#E7DED2] focus:border-[#461D28]"
                    )}
                  />
                  {formErrors.line1 ? (
                    <p className="mt-1 text-xs text-[#8C4A30]">
                      {formErrors.line1}
                    </p>
                  ) : null}
                </div>

                {/* Line 2 */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-line2"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Address Line 2{" "}
                    <span className="font-normal text-[#695B53] lowercase">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="checkout-line2"
                    type="text"
                    maxLength={240}
                    autoComplete="address-line2"
                    value={form.line2}
                    onChange={(e) => handleFieldChange("line2", e.target.value)}
                    placeholder="Apartment, Colony, or Landmark"
                    className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                {/* City */}
                <div>
                  <label
                    htmlFor="checkout-city"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    City *
                  </label>
                  <input
                    id="checkout-city"
                    type="text"
                    maxLength={100}
                    autoComplete="address-level2"
                    value={form.city}
                    onChange={(e) => handleFieldChange("city", e.target.value)}
                    placeholder="Mumbai"
                    className={cn(
                      "mt-1.5 min-h-11 w-full border bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:outline-none",
                      formErrors.city
                        ? "border-[#8C4A30] focus:border-[#461D28]"
                        : "border-[#E7DED2] focus:border-[#461D28]"
                    )}
                  />
                  {formErrors.city ? (
                    <p className="mt-1 text-xs text-[#8C4A30]">
                      {formErrors.city}
                    </p>
                  ) : null}
                </div>

                {/* PIN Code */}
                <div>
                  <label
                    htmlFor="checkout-pincode"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    6-Digit PIN Code *
                  </label>
                  <input
                    id="checkout-pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="postal-code"
                    value={form.pincode}
                    onChange={(e) =>
                      handleFieldChange(
                        "pincode",
                        e.target.value.replace(/\D/g, "").slice(0, 6)
                      )
                    }
                    placeholder="400001"
                    className={cn(
                      "mt-1.5 min-h-11 w-full border bg-[#FCF9F3] px-3.5 py-2.5 font-mono text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:outline-none",
                      formErrors.pincode
                        ? "border-[#8C4A30] focus:border-[#461D28]"
                        : "border-[#E7DED2] focus:border-[#461D28]"
                    )}
                  />
                  {formErrors.pincode ? (
                    <p className="mt-1 text-xs text-[#8C4A30]">
                      {formErrors.pincode}
                    </p>
                  ) : null}
                </div>

                {/* Indian State Dropdown + Live GST Split Indicator */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-state"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Indian State / Union Territory *
                  </label>
                  <select
                    id="checkout-state"
                    value={form.state}
                    onChange={(e) => handleFieldChange("state", e.target.value)}
                    className={cn(
                      "mt-1.5 min-h-11 w-full border bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] focus:outline-none",
                      formErrors.state
                        ? "border-[#8C4A30] focus:border-[#461D28]"
                        : "border-[#E7DED2] focus:border-[#461D28]"
                    )}
                  >
                    <option value="">Select State / Union Territory</option>
                    {INDIAN_STATES_AND_UTS.map((stateName) => (
                      <option key={stateName} value={stateName}>
                        {stateName}
                      </option>
                    ))}
                  </select>
                  {formErrors.state ? (
                    <p className="mt-1 text-xs text-[#8C4A30]">
                      {formErrors.state}
                    </p>
                  ) : null}

                  {/* Live Maharashtra CGST+SGST vs Interstate IGST Indicator */}
                  <div className="mt-2.5 flex items-start gap-2.5 border border-[#E7DED2] bg-[#F3EADD]/80 px-3.5 py-2.5 text-xs">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#874E2B]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      {!form.state ? (
                        <p className="text-[#695B53]">
                          Select your delivery state to preview{" "}
                          <strong className="text-[#461D28]">CGST + SGST</strong>{" "}
                          vs <strong className="text-[#461D28]">IGST</strong>{" "}
                          tax allocation.
                        </p>
                      ) : isMaharashtra ? (
                        <p className="text-[#2D2020]">
                          <span className="font-bold text-[#461D28]">
                            Intrastate Supply (Maharashtra):
                          </span>{" "}
                          Split equally as{" "}
                          <span className="font-semibold text-[#874E2B]">
                            50% CGST + 50% SGST
                          </span>{" "}
                          (HSN 5007 inclusive).
                        </p>
                      ) : (
                        <p className="text-[#2D2020]">
                          <span className="font-bold text-[#461D28]">
                            Interstate Supply ({form.state}):
                          </span>{" "}
                          Billed under{" "}
                          <span className="font-semibold text-[#874E2B]">
                            100% IGST
                          </span>{" "}
                          from our Mumbai Atelier (HSN 5007 inclusive).
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </form>

            {/* Curated Drapes Review */}
            <div className="border border-[#E7DED2] bg-white p-4 sm:p-6">
              <h2 className="font-serif text-xl font-semibold text-[#461D28]">
                Review Your Curated Drapes ({bagCount})
              </h2>
              <ul className="mt-4 divide-y divide-[#E7DED2]">
                {items.map((item) => {
                  const fallPico = item.fallPicoFeeInr ?? fallPicoFeeInr;
                  const blouse =
                    item.blouseStitchingFeeInr ?? blouseStitchingFeeInr;
                  const lineTotal =
                    (item.unitPriceInr + item.customizationFeeInr) *
                    item.quantity;
                  const atMaxStock =
                    typeof item.maxStockQty === "number" &&
                    item.maxStockQty > 0 &&
                    item.quantity >= item.maxStockQty;

                  return (
                    <li
                      key={item.id}
                      className="py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex gap-3.5">
                        <Link
                          href={`/sarees/${safeSlugSegment(item.slug)}`}
                          className="relative h-24 w-18 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD] sm:h-28 sm:w-20"
                        >
                          <Image
                            src={safeClientMediaSrc(
                              item.imageUrl,
                              FALLBACK_DRAPE_IMAGE
                            )}
                            alt={`${item.title} — ${item.colorName}`}
                            fill
                            sizes="80px"
                            className="object-cover object-top"
                          />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/sarees/${safeSlugSegment(item.slug)}`}
                              className="font-serif text-base font-semibold text-[#2D2020] hover:text-[#461D28]"
                            >
                              {item.title}
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              aria-label={`Remove ${item.title}`}
                              className="-mr-2 -mt-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[#695B53] hover:text-[#461D28] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#695B53]">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#2D2020]">
                              <span
                                className="h-3 w-3 rounded-full border border-black/20"
                                style={{ backgroundColor: item.colorHex }}
                                aria-hidden="true"
                              />
                              {item.colorName}
                            </span>
                            <span aria-hidden="true">•</span>
                            <span className="font-mono text-[11px] uppercase">
                              {item.sku}
                            </span>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="inline-flex items-center border border-[#E7DED2] bg-[#FCF9F3]">
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity - 1)
                                }
                                aria-label={`Decrease quantity for ${item.title}`}
                                className="flex min-h-11 min-w-11 items-center justify-center text-[#2D2020] hover:bg-[#F3EADD] hover:text-[#461D28] cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <span className="min-w-8 text-center text-xs font-bold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={atMaxStock}
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity + 1)
                                }
                                aria-label={`Increase quantity for ${item.title}`}
                                className="flex min-h-11 min-w-11 items-center justify-center text-[#2D2020] hover:bg-[#F3EADD] hover:text-[#461D28] disabled:opacity-40 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <p className="text-sm font-bold text-[#461D28] tabular-nums">
                              {formatINR(lineTotal)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() =>
                            toggleItemCustomization(item.id, "fallPico")
                          }
                          aria-pressed={item.fallPicoAdded}
                          className={cn(
                            "flex min-h-11 items-center justify-between gap-2 border px-3 py-2 text-xs transition-colors cursor-pointer",
                            item.fallPicoAdded
                              ? "border-[#461D28] bg-[#F3EADD] font-semibold text-[#461D28]"
                              : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53] hover:border-[#874E2B]"
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Scissors
                              className="h-3.5 w-3.5 text-[#874E2B]"
                              aria-hidden="true"
                            />
                            Fall & Pico
                          </span>
                          <span className="font-mono text-[11px] tabular-nums">
                            +{formatINR(fallPico)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            toggleItemCustomization(item.id, "blouseStitching")
                          }
                          aria-pressed={item.blouseStitchingAdded}
                          className={cn(
                            "flex min-h-11 items-center justify-between gap-2 border px-3 py-2 text-xs transition-colors cursor-pointer",
                            item.blouseStitchingAdded
                              ? "border-[#461D28] bg-[#F3EADD] font-semibold text-[#461D28]"
                              : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53] hover:border-[#874E2B]"
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Sparkles
                              className="h-3.5 w-3.5 text-[#874E2B]"
                              aria-hidden="true"
                            />
                            Custom Blouse Stitch
                          </span>
                          <span className="font-mono text-[11px] tabular-nums">
                            +{formatINR(blouse)}
                          </span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Right Column: Coupon Box + GST Summary + Pay Now */}
          <div className="min-w-0 space-y-5 lg:col-span-5">
            {/* Privilege Coupon Card */}
            <div className="border border-[#E7DED2] bg-white p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.16em] text-[#461D28] uppercase">
                  <Tag className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
                  Privilege Code
                </span>
                {couponStatus.valid ? (
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="inline-flex min-h-11 items-center px-2 text-[11px] font-semibold tracking-[0.12em] text-[#8C4A30] uppercase underline underline-offset-4 hover:text-[#461D28] cursor-pointer"
                  >
                    Remove
                  </button>
                ) : null}
              </div>

              <form onSubmit={handleCouponSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter JIVHERITAGE10"
                  aria-label="Privilege coupon code"
                  className="min-h-11 min-w-0 flex-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-xs uppercase text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isValidatingCoupon}
                  className="min-h-11 shrink-0 bg-[#461D28] px-4 text-[11px] font-bold tracking-[0.16em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-60 cursor-pointer"
                >
                  {isValidatingCoupon ? "Checking..." : "Apply"}
                </button>
              </form>

              <div className="mt-3 flex flex-wrap gap-2">
                {SAMPLE_COUPONS.map((chip) => {
                  const isActive =
                    couponStatus.valid && couponStatus.code === chip.code;
                  return (
                    <button
                      key={chip.code}
                      type="button"
                      title={chip.hint}
                      onClick={() => {
                        setCouponInput(chip.code);
                        void validateCouponWithApi(
                          chip.code,
                          merchandiseTotalInr
                        );
                      }}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1.5 border px-3 text-[11px] font-semibold tracking-[0.08em] uppercase transition-colors cursor-pointer",
                        isActive
                          ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                          : "border-[#E7DED2] bg-[#FCF9F3] text-[#461D28] hover:border-[#874E2B]"
                      )}
                    >
                      {isActive ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : null}
                      <span>{chip.code}</span>
                    </button>
                  );
                })}
              </div>

              {couponStatus.message ? (
                <p
                  className={cn(
                    "mt-2.5 text-xs leading-snug",
                    couponStatus.valid ? "text-[#461D28] font-medium" : "text-[#8C4A30]"
                  )}
                >
                  {couponStatus.message}
                </p>
              ) : (
                <p className="mt-2.5 text-xs text-[#695B53]">
                  Tap a sample privilege code above to verify instant savings.
                </p>
              )}
            </div>

            {/* Order Summary & Pay Now */}
            <div className="border border-[#E7DED2] bg-white p-4 sm:p-6">
              <h2 className="font-serif text-xl font-semibold text-[#461D28]">
                Order Summary
              </h2>

              {/* Insured Shipping Status */}
              <div className="mt-3 flex items-center gap-2 border border-[#E7DED2] bg-[#F3EADD]/80 px-3 py-2.5 text-xs">
                <Truck
                  className="h-4 w-4 shrink-0 text-[#874E2B]"
                  aria-hidden="true"
                />
                <span className="font-medium text-[#461D28]">
                  Complimentary Insured Pan-India Delivery unlocked
                </span>
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-[#695B53]">
                  <dt>Sarees Subtotal</dt>
                  <dd className="font-medium text-[#2D2020] tabular-nums">
                    {formatINR(previewBreakdown.subtotalInr)}
                  </dd>
                </div>

                {previewBreakdown.customizationTotalInr > 0 && (
                  <div className="flex justify-between text-[#695B53]">
                    <dt>Atelier Tailoring</dt>
                    <dd className="font-medium text-[#2D2020] tabular-nums">
                      +{formatINR(previewBreakdown.customizationTotalInr)}
                    </dd>
                  </div>
                )}

                {previewBreakdown.discountInr > 0 && (
                  <div className="flex justify-between text-[#8C4A30]">
                    <dt>
                      {previewBreakdown.appliedCouponCode
                        ? `Privilege Discount (${previewBreakdown.appliedCouponCode}${
                            selectedPaymentMethod === "upi_prepaid" &&
                            paymentConfig.upi_prepaid_discount_inr > 0
                              ? " + UPI"
                              : ""
                          })`
                        : "Instant UPI Prepaid Discount"}
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      -{formatINR(previewBreakdown.discountInr)}
                    </dd>
                  </div>
                )}

                <div className="flex justify-between text-[#695B53]">
                  <dt>Insured Dispatch</dt>
                  <dd className="font-medium text-[#461D28] tabular-nums">
                    {previewBreakdown.shippingFeeInr === 0
                      ? "Complimentary"
                      : formatINR(previewBreakdown.shippingFeeInr)}
                  </dd>
                </div>

                {/* Tax Breakdown Box */}
                <div className="border-t border-[#E7DED2] pt-3 text-xs text-[#695B53]">
                  <div className="flex justify-between">
                    <dt>Taxable Value (HSN 5007)</dt>
                    <dd className="tabular-nums">
                      {formatINR(previewBreakdown.taxableValueInr)}
                    </dd>
                  </div>
                  {isMaharashtra ? (
                    <>
                      <div className="mt-1 flex justify-between">
                        <dt>CGST (Maharashtra 50%)</dt>
                        <dd className="tabular-nums">
                          {formatINR(previewBreakdown.cgstInr)}
                        </dd>
                      </div>
                      <div className="mt-1 flex justify-between">
                        <dt>SGST (Maharashtra 50%)</dt>
                        <dd className="tabular-nums">
                          {formatINR(previewBreakdown.sgstInr)}
                        </dd>
                      </div>
                    </>
                  ) : (
                    <div className="mt-1 flex justify-between">
                      <dt>
                        IGST (Interstate
                        {form.state ? ` — ${form.state}` : ""})
                      </dt>
                      <dd className="tabular-nums">
                        {formatINR(previewBreakdown.igstInr)}
                      </dd>
                    </div>
                  )}
                </div>

                <div className="flex items-baseline justify-between border-t border-[#E7DED2] pt-3">
                  <dt className="font-serif text-lg font-semibold text-[#2D2020]">
                    Total Payable
                  </dt>
                  <dd className="text-xl font-bold text-[#461D28] tabular-nums">
                    {formatINR(previewBreakdown.totalInr)}
                  </dd>
                </div>
              </dl>

              <p className="mt-1.5 text-[11px] text-[#695B53]">
                Inclusive of Indian GST. Silk Mark authenticity certificate
                enclosed.
              </p>

              {/* Payment Mode & COD Safety Controls */}
              <div className="mt-5 space-y-2.5 border-t border-[#E7DED2] pt-4">
                <p className="text-[11px] font-bold tracking-[0.16em] text-[#461D28] uppercase">
                  Select Payment Method
                </p>

                {paymentConfig.razorpay_enabled ? (
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentMethod("razorpay")}
                    className={cn(
                      "flex min-h-11 w-full items-center justify-between gap-3 border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer",
                      selectedPaymentMethod === "razorpay"
                        ? "border-[#461D28] bg-[#F3EADD] font-semibold text-[#461D28]"
                        : "border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] hover:border-[#874E2B]"
                    )}
                  >
                    <span className="inline-flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
                      <span>Razorpay Online (Cards / NetBanking)</span>
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[#874E2B]">
                      Instant
                    </span>
                  </button>
                ) : null}

                {paymentConfig.upi_cod_to_prepaid_enabled ? (
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentMethod("upi_prepaid")}
                    className={cn(
                      "flex min-h-11 w-full items-center justify-between gap-3 border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer",
                      selectedPaymentMethod === "upi_prepaid"
                        ? "border-[#461D28] bg-[#F3EADD] font-semibold text-[#461D28]"
                        : "border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] hover:border-[#874E2B]"
                    )}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
                      <span>
                        UPI Instant Prepaid (GPay / PhonePe / Paytm / QR)
                      </span>
                    </span>
                    {paymentConfig.upi_prepaid_discount_inr > 0 ? (
                      <span className="border border-[#461D28] bg-[#461D28] px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#F8EDDA] uppercase">
                        Save {formatINR(paymentConfig.upi_prepaid_discount_inr)}
                      </span>
                    ) : null}
                  </button>
                ) : null}

                {paymentConfig.cod_enabled ? (
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentMethod("cod")}
                    className={cn(
                      "flex min-h-11 w-full items-center justify-between gap-3 border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer",
                      selectedPaymentMethod === "cod"
                        ? "border-[#461D28] bg-[#F3EADD] font-semibold text-[#461D28]"
                        : "border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] hover:border-[#874E2B]"
                    )}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
                      <span>Cash on Delivery (COD)</span>
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[#695B53]">
                      {paymentConfig.cod_otp_required ? "OTP Verified" : "Pay at Door"}
                    </span>
                  </button>
                ) : null}

                {/* UPI Prepaid Nudge when COD is selected */}
                {selectedPaymentMethod === "cod" &&
                paymentConfig.upi_cod_to_prepaid_enabled &&
                paymentConfig.upi_prepaid_discount_inr > 0 ? (
                  <div className="border border-[#874E2B]/50 bg-[#F3EADD] p-3 text-xs">
                    <p className="font-semibold text-[#461D28]">
                      Pay online via UPI &amp; save{" "}
                      {formatINR(paymentConfig.upi_prepaid_discount_inr)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#695B53]">
                      Skip COD verification and enjoy priority insured dispatch.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedPaymentMethod("upi_prepaid")}
                      className="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[#461D28] bg-[#461D28] px-3 text-[10px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B]"
                    >
                      <Smartphone className="h-3 w-3" aria-hidden="true" />
                      <span>
                        Switch to UPI &amp; Save{" "}
                        {formatINR(paymentConfig.upi_prepaid_discount_inr)}
                      </span>
                    </button>
                  </div>
                ) : null}

                {/* COD Safety: OTP Verification Box */}
                {selectedPaymentMethod === "cod" &&
                paymentConfig.cod_otp_required ? (
                  <div className="space-y-2.5 border border-[#E7DED2] bg-[#FCF9F3] p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#461D28]">
                        COD Safety: Mobile OTP Check
                      </span>
                      {codOtpVerified ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#461D28] uppercase">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Verified
                        </span>
                      ) : null}
                    </div>

                    {!codOtpVerified ? (
                      <>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={codOtpLoading}
                            onClick={() => void handleSendCodOtp()}
                            className="inline-flex min-h-10 cursor-pointer items-center justify-center border border-[#461D28] bg-white px-3 text-[11px] font-bold tracking-[0.1em] text-[#461D28] uppercase hover:bg-[#F3EADD] disabled:opacity-50"
                          >
                            {codOtpSent ? "Resend COD OTP" : "Send COD OTP"}
                          </button>
                        </div>

                        {codOtpSent ? (
                          <div className="flex gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={codOtpInput}
                              onChange={(e) =>
                                setCodOtpInput(
                                  e.target.value.replace(/\D/g, "").slice(0, 6)
                                )
                              }
                              placeholder="Enter 6-digit OTP"
                              aria-label="Enter COD verification OTP"
                              className="min-h-10 min-w-0 flex-1 border border-[#E7DED2] bg-white px-3 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={codOtpLoading}
                              onClick={() => void handleVerifyCodOtp()}
                              className="min-h-10 shrink-0 cursor-pointer bg-[#461D28] px-4 text-[11px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
                            >
                              Verify
                            </button>
                          </div>
                        ) : null}
                      </>
                    ) : null}

                    {codOtpFeedback ? (
                      <p className="text-[11px] font-medium text-[#461D28]">
                        {codOtpFeedback}
                      </p>
                    ) : null}
                    {codOtpError ? (
                      <p className="text-[11px] font-semibold text-[#8C4A30]">
                        {codOtpError}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {selectedPaymentMethod === "cod" &&
                paymentConfig.cod_whatsapp_confirm_enabled ? (
                  <p className="border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2 text-[11px] text-[#695B53]">
                    WhatsApp COD Confirmation: After placing your order, please
                    confirm via WhatsApp so our atelier can schedule dispatch.
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                disabled={isCreatingOrder || isVerifyingPayment}
                onClick={() => void handlePayNow()}
                className="jiv-shimmer-btn mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-6 py-3.5 text-xs font-bold tracking-[0.18em] text-[#F8EDDA] uppercase shadow-md shadow-[#31121B]/20 transition-colors hover:bg-[#31121B] disabled:opacity-60 cursor-pointer"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isCreatingOrder
                    ? "Preparing Secure Order..."
                    : isVerifyingPayment
                      ? "Verifying Payment..."
                      : selectedPaymentMethod === "cod"
                        ? `Place COD Order — ${formatINR(previewBreakdown.totalInr)}`
                        : selectedPaymentMethod === "upi_prepaid"
                          ? `Pay via UPI / QR — ${formatINR(previewBreakdown.totalInr)}`
                          : `Pay Now — ${formatINR(previewBreakdown.totalInr)}`}
                </span>
              </button>

              <div className="mt-3 flex items-center justify-center gap-2 text-center text-[11px] text-[#695B53]">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-[#874E2B]"
                  aria-hidden="true"
                />
                <span>
                  {selectedPaymentMethod === "upi_prepaid"
                    ? `Direct UPI & QR to ${paymentConfig.upi_payee_name} (${paymentConfig.upi_id})`
                    : selectedPaymentMethod === "cod"
                      ? "Insured Doorstep COD Settlement"
                      : "256-bit Encrypted Razorpay Settlement"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Direct UPI App Redirect & QR Scan Modal */}
      {pendingUpiOrder?.upiPayment ? (() => {
        const upiInfo = pendingUpiOrder.upiPayment;
        const upiQuery = upiInfo.upiUri.replace(/^upi:\/\/pay\?/, "");
        const appLinks = [
          {
            label: "Open Any UPI App",
            href: upiInfo.upiUri,
            primary: true,
          },
          {
            label: "Google Pay",
            href: `tez://upi/pay?${upiQuery}`,
            primary: false,
          },
          {
            label: "PhonePe",
            href: `phonepe://pay?${upiQuery}`,
            primary: false,
          },
          {
            label: "Paytm",
            href: `paytmmp://pay?${upiQuery}`,
            primary: false,
          },
        ];

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="direct-upi-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#1E1418]/75 p-4 backdrop-blur-xs"
          >
            <div className="my-auto w-full max-w-lg border border-[#D8CBB8] bg-[#FCF9F3] p-5 shadow-2xl sm:p-6">
              <div className="flex items-start justify-between gap-4 border-b border-[#E7DED2] pb-3.5">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    Direct UPI &amp; QR Settlement
                  </p>
                  <h3
                    id="direct-upi-modal-title"
                    className="mt-1 font-serif text-xl font-semibold text-[#461D28]"
                  >
                    Pay {formatINR(upiInfo.amountInr)} via UPI
                  </h3>
                  <p className="mt-0.5 text-xs text-[#695B53]">
                    Order{" "}
                    <span className="font-mono font-semibold text-[#2D2020]">
                      {pendingUpiOrder.orderNumber}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close UPI payment dialog"
                  onClick={() => setPendingUpiOrder(null)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#461D28] hover:bg-[#F3EADD]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* QR Card & Payee Details */}
              <div className="mt-4 flex flex-col items-center border border-[#E7DED2] bg-white p-4 text-center">
                <p className="text-xs font-semibold text-[#461D28]">
                  Payee:{" "}
                  <span className="font-bold">{upiInfo.payeeName}</span>
                </p>
                <div className="mt-3 overflow-hidden border border-[#E7DED2] bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={safeClientMediaSrc(
                      upiInfo.qrImageUrl,
                      "/images/upi-qr-sanjay-gevariya.jpg"
                    )}
                    alt={`Scan UPI QR to pay ${upiInfo.payeeName} (${upiInfo.upiId})`}
                    className="h-60 w-auto max-w-full object-contain sm:h-64"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <span className="border border-[#E7DED2] bg-[#FCF9F3] px-3 py-1.5 font-mono text-xs font-semibold text-[#2D2020]">
                    {upiInfo.upiId}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) {
                        void navigator.clipboard.writeText(upiInfo.upiId);
                        setUpiCopied(true);
                        window.setTimeout(() => setUpiCopied(false), 2000);
                      }
                    }}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 border border-[#461D28] bg-[#F3EADD] px-3 text-[10px] font-bold tracking-[0.12em] text-[#461D28] uppercase hover:bg-[#461D28] hover:text-[#F8EDDA]"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>{upiCopied ? "Copied!" : "Copy UPI ID"}</span>
                  </button>
                </div>

                {/* Mobile One-Tap Deep Links */}
                <div className="mt-4 w-full space-y-2 border-t border-[#E7DED2] pt-3">
                  <p className="text-[10px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                    Tap on Mobile to Open Your UPI App
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {appLinks.map((appLink) => (
                      <a
                        key={appLink.label}
                        href={appLink.href}
                        rel="noopener noreferrer"
                        className={cn(
                          "inline-flex min-h-10 items-center justify-center gap-1.5 border px-2 text-[11px] font-bold tracking-[0.06em] uppercase transition-colors",
                          appLink.primary
                            ? "col-span-3 border-[#31121B] bg-[#461D28] text-[#F8EDDA] hover:bg-[#31121B]"
                            : "border-[#E7DED2] bg-[#FCF9F3] text-[#461D28] hover:border-[#461D28] hover:bg-[#F3EADD]"
                        )}
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{appLink.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              {/* UTR Verification Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const cleanedUtr = upiUtrInput.trim().toUpperCase();
                  if (!/^[A-Za-z0-9_-]{8,36}$/.test(cleanedUtr)) {
                    setUpiVerifyError(
                      "Please enter the valid 12-digit UPI Ref / UTR ID (8–36 characters) shown in your UPI app receipt."
                    );
                    return;
                  }
                  setUpiVerifyError(null);
                  setIsVerifyingPayment(true);
                  try {
                    const verifyRes = await fetch("/api/checkout/verify", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        orderId: pendingUpiOrder.orderId,
                        paymentMode: "upi_direct",
                        razorpay_order_id: "",
                        upi_utr: cleanedUtr,
                      }),
                    });
                    const verifyData =
                      (await verifyRes.json()) as VerifyPaymentResponse;
                    if (!verifyRes.ok || !verifyData.verified) {
                      throw new Error(
                        verifyData.error ??
                          "Could not verify UPI payment reference. Please recheck UTR."
                      );
                    }
                    const orderToConfirm = pendingUpiOrder;
                    setPendingUpiOrder(null);
                    finalizeConfirmedOrder({
                      orderId: verifyData.orderId || orderToConfirm.orderId,
                      orderNumber:
                        verifyData.orderNumber || orderToConfirm.orderNumber,
                      paymentId: `UPI-UTR-${cleanedUtr}`,
                      paymentMethod: "upi_prepaid",
                      breakdown: orderToConfirm.breakdown,
                    });
                  } catch (err) {
                    setUpiVerifyError(
                      err instanceof Error
                        ? err.message
                        : "Unable to confirm UPI transaction."
                    );
                  } finally {
                    setIsVerifyingPayment(false);
                  }
                }}
                className="mt-4 space-y-3 border border-[#E7DED2] bg-white p-4"
              >
                <div>
                  <label
                    htmlFor="upi-utr-input"
                    className="block text-[11px] font-bold tracking-[0.12em] text-[#461D28] uppercase"
                  >
                    Enter UPI Transaction / UTR Reference ID *
                  </label>
                  <p className="mt-0.5 text-[11px] text-[#695B53]">
                    After completing the transfer of{" "}
                    <strong className="text-[#2D2020]">
                      {formatINR(upiInfo.amountInr)}
                    </strong>{" "}
                    to <span className="font-mono">{upiInfo.upiId}</span>, enter
                    your 12-digit UPI Ref / UTR number below.
                  </p>
                  <input
                    id="upi-utr-input"
                    type="text"
                    required
                    minLength={8}
                    maxLength={36}
                    value={upiUtrInput}
                    onChange={(e) => {
                      setUpiUtrInput(e.target.value);
                      setUpiVerifyError(null);
                    }}
                    placeholder="e.g. 612345678901"
                    className="mt-2 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 font-mono text-sm text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                {upiVerifyError ? (
                  <p className="flex items-start gap-2 border border-[#8C4A30] bg-[#8C4A30]/10 px-3 py-2 text-xs text-[#8C4A30]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{upiVerifyError}</span>
                  </p>
                ) : null}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    disabled={isVerifyingPayment}
                    className="jiv-shimmer-btn inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-4 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isVerifyingPayment
                        ? "Confirming Payment..."
                        : "Verify & Confirm Order"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isVerifyingPayment}
                    onClick={() => setPendingUpiOrder(null)}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] px-4 text-xs font-semibold text-[#461D28] hover:bg-[#F3EADD] disabled:opacity-60"
                  >
                    Change Method
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}
