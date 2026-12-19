"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Heart,
  LogOut,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  User,
  X,
} from "lucide-react";
import { useStore } from "@/components/storefront/StoreProvider";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import type { Order, OrderStatus, ShippingAddress } from "@/types/database";
import { safeClientHref, safeClientMediaSrc } from "@/lib/security/client-url";
import { cn, formatINR } from "@/lib/utils";

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80";

interface CustomerSessionProfile {
  phoneE164: string;
  last10: string;
  fullName: string | null;
  email: string | null;
  savedAddress?: ShippingAddress | null;
  userId?: string | null;
}

interface SessionApiResponse {
  authenticated: boolean;
  customer: CustomerSessionProfile | null;
  currentOrders: Order[];
  previousOrders: Order[];
  demoMode?: boolean;
  error?: string;
}

interface SendOtpResponse {
  sent?: boolean;
  phoneE164?: string;
  demoMode?: boolean;
  demoOtpHint?: string;
  error?: string;
}

interface VerifyOtpResponse {
  verified?: boolean;
  customer?: CustomerSessionProfile;
  error?: string;
}

interface ProfileFormState {
  fullName: string;
  email: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

type AccountTab = "current" | "previous" | "profile";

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

function extractLast10Digits(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits.slice(-10);
}

function formatIndianPhoneDisplay(phoneInput: string): string {
  const digits = extractLast10Digits(phoneInput);
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phoneInput.startsWith("+") ? phoneInput : `+91 ${phoneInput}`;
}

function formatIndianDate(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getOrderStatusMeta(status: OrderStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "pending":
      return {
        label: "Awaiting Confirmation",
        badgeClass: "border-[#E7DED2] bg-[#F3EADD] text-[#695B53]",
      };
    case "paid":
      return {
        label: "Paid",
        badgeClass: "border-[#874E2B]/40 bg-[#F3EADD] text-[#461D28]",
      };
    case "confirmed":
      return {
        label: "Confirmed",
        badgeClass: "border-[#874E2B]/50 bg-[#F3EADD] text-[#461D28]",
      };
    case "packed":
      return {
        label: "Packed",
        badgeClass: "border-[#874E2B] bg-[#F3EADD] text-[#874E2B]",
      };
    case "shipped":
      return {
        label: "Shipped",
        badgeClass: "border-[#461D28] bg-[#461D28] text-[#F8EDDA]",
      };
    case "delivered":
      return {
        label: "Delivered",
        badgeClass: "border-[#461D28]/35 bg-[#F3EADD] text-[#461D28]",
      };
    case "cancelled":
      return {
        label: "Cancelled",
        badgeClass: "border-[#8C4A30]/50 bg-[#FCF9F3] text-[#8C4A30]",
      };
    case "refunded":
      return {
        label: "Refunded",
        badgeClass: "border-[#8C4A30]/50 bg-[#F3EADD] text-[#8C4A30]",
      };
    default:
      return {
        label: status,
        badgeClass: "border-[#E7DED2] bg-[#F3EADD] text-[#2D2020]",
      };
  }
}

function createProfileFormState(
  customer: CustomerSessionProfile | null
): ProfileFormState {
  const addr = customer?.savedAddress;
  return {
    fullName: customer?.fullName ?? addr?.full_name ?? "",
    email: customer?.email ?? addr?.email ?? "",
    line1: addr?.line1 ?? "",
    line2: addr?.line2 ?? "",
    city: addr?.city ?? "",
    state: addr?.state || "Maharashtra",
    pincode: addr?.pincode ?? "",
  };
}

export function CustomerAccountClient() {
  const { wishlistCount } = useStore();
  const { config } = useStorefrontConfig();
  const storeProfile = config.store_profile;

  // Session & Orders
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [customer, setCustomer] = useState<CustomerSessionProfile | null>(null);
  const [currentOrders, setCurrentOrders] = useState<Order[]>([]);
  const [previousOrders, setPreviousOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<AccountTab>("current");

  // OTP Login Flow
  const [otpStep, setOtpStep] = useState<"phone" | "verify">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [normalizedPhoneE164, setNormalizedPhoneE164] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Dashboard & Profile Actions
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [profileForm, setProfileForm] = useState<ProfileFormState>(() =>
    createProfileFormState(null)
  );
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // GST Tax Invoice Modal
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/customer/session", {
        cache: "no-store",
      });
      const data = (await res.json()) as SessionApiResponse;

      if (res.ok && data.authenticated && data.customer) {
        const nextCurrent = Array.isArray(data.currentOrders)
          ? data.currentOrders
          : [];
        const nextPrevious = Array.isArray(data.previousOrders)
          ? data.previousOrders
          : [];

        setAuthenticated(true);
        setCustomer(data.customer);
        setCurrentOrders(nextCurrent);
        setPreviousOrders(nextPrevious);
        setProfileForm(createProfileFormState(data.customer));

        if (nextCurrent.length === 0 && nextPrevious.length > 0) {
          setActiveTab("previous");
        }
      } else {
        setAuthenticated(false);
        setCustomer(null);
        setCurrentOrders([]);
        setPreviousOrders([]);
      }
    } catch {
      setAuthenticated(false);
      setCustomer(null);
    } finally {
      setIsLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!active) return;
      await loadSession();
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadSession]);

  // Escape key closes GST Tax Invoice modal
  useEffect(() => {
    if (!invoiceOrder) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setInvoiceOrder(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [invoiceOrder]);

  const handleSendOtp = async (event?: FormEvent<HTMLFormElement>) => {
    if (event) event.preventDefault();
    setAuthError(null);
    setAuthNotice(null);

    const cleaned10 = extractLast10Digits(phoneInput);
    if (!/^[6-9]\d{9}$/.test(cleaned10)) {
      setAuthError(
        "Please enter a valid 10-digit Indian mobile number starting with 6–9."
      );
      return;
    }

    setIsSendingOtp(true);
    try {
      const res = await fetch("/api/auth/customer/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleaned10,
        }),
      });
      const data = (await res.json()) as SendOtpResponse;
      if (!res.ok || data.sent === false) {
        setAuthError(
          data.error ?? "Unable to send OTP right now. Please try again."
        );
        return;
      }

      setNormalizedPhoneE164(data.phoneE164 ?? `+91${cleaned10}`);
      setOtpStep("verify");
      setOtpInput("");
      setAuthNotice(
        `6-digit SMS OTP sent to ${formatIndianPhoneDisplay(cleaned10)}.`
      );
    } catch {
      setAuthError("Network error while sending OTP. Please retry.");
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError(null);

    const cleanedOtp = otpInput.replace(/\D/g, "").slice(0, 6);
    if (cleanedOtp.length !== 6) {
      setAuthError("Enter the 6-digit verification code.");
      return;
    }

    const cleaned10 = extractLast10Digits(
      normalizedPhoneE164 || phoneInput
    );

    setIsVerifyingOtp(true);
    try {
      const res = await fetch("/api/auth/customer/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleaned10,
          otp: cleanedOtp,
          fullName: nameInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as VerifyOtpResponse;

      if (!res.ok || !data.verified) {
        setAuthError(
          data.error ?? "Invalid or expired OTP. Please check and try again."
        );
        return;
      }

      setAuthNotice(null);
      setOtpStep("phone");
      setOtpInput("");
      setIsLoadingSession(true);
      await loadSession();
    } catch {
      setAuthError("Could not verify OTP. Please try again.");
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await fetch("/api/auth/customer/session", { method: "DELETE" });
    } catch {
      // Clear local state regardless
    } finally {
      setAuthenticated(false);
      setCustomer(null);
      setCurrentOrders([]);
      setPreviousOrders([]);
      setOtpStep("phone");
      setOtpInput("");
      setAuthError(null);
      setAuthNotice(null);
      setIsSigningOut(false);
    }
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileFeedback(null);

    if (profileForm.fullName.trim().length < 2) {
      setProfileFeedback({
        type: "error",
        message: "Please enter your full name (at least 2 characters).",
      });
      return;
    }

    if (
      profileForm.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileForm.email.trim())
    ) {
      setProfileFeedback({
        type: "error",
        message: "Please enter a valid email address.",
      });
      return;
    }

    if (
      profileForm.pincode.trim() &&
      !/^\d{6}$/.test(profileForm.pincode.trim())
    ) {
      setProfileFeedback({
        type: "error",
        message: "PIN code must be exactly 6 digits.",
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const hasAddressFields =
        profileForm.line1.trim() ||
        profileForm.city.trim() ||
        profileForm.pincode.trim();

      const savedAddress: ShippingAddress | null = hasAddressFields
        ? {
            full_name: profileForm.fullName.trim(),
            email: profileForm.email.trim(),
            phone: customer?.phoneE164 ?? "",
            line1: profileForm.line1.trim(),
            line2: profileForm.line2.trim() || undefined,
            city: profileForm.city.trim(),
            state: profileForm.state.trim() || "Maharashtra",
            pincode: profileForm.pincode.trim(),
            country: "India",
          }
        : null;

      const res = await fetch("/api/auth/customer/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: profileForm.fullName.trim(),
          email: profileForm.email.trim() || null,
          savedAddress,
        }),
      });
      const data = (await res.json()) as {
        customer?: CustomerSessionProfile;
        error?: string;
      };

      if (!res.ok) {
        setProfileFeedback({
          type: "error",
          message:
            data.error ?? "Unable to save profile details. Please retry.",
        });
        return;
      }

      if (data.customer) {
        setCustomer(data.customer);
        setProfileForm(createProfileFormState(data.customer));
      } else {
        await loadSession();
      }

      setProfileFeedback({
        type: "success",
        message:
          "Profile & default shipping address saved. Your next checkout will pre-fill automatically.",
      });
    } catch {
      setProfileFeedback({
        type: "error",
        message: "Network error while saving profile details.",
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const formattedCustomerPhone = useMemo(() => {
    if (!customer) return "";
    return formatIndianPhoneDisplay(customer.phoneE164 || customer.last10);
  }, [customer]);

  // 1. Loading State
  if (isLoadingSession) {
    return (
      <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
        <section className="border-b border-[#5B323D] bg-[#31121B] text-[#FCF9F3]">
          <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
            <div className="h-3 w-36 animate-pulse bg-[#5B323D]" />
            <div className="mt-3 h-9 w-64 max-w-full animate-pulse bg-[#461D28]" />
          </div>
        </section>
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <div className="h-72 animate-pulse border border-[#E7DED2] bg-[#F3EADD]" />
        </section>
      </div>
    );
  }

  // 2. Logged-Out Mobile OTP Login View
  if (!authenticated || !customer) {
    return (
      <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
        {/* Deep Wine Atelier Header */}
        <section className="border-b border-[#5B323D] bg-[#31121B] text-[#FCF9F3]">
          <div className="mx-auto max-w-5xl px-4 py-9 text-center sm:px-6 sm:py-12">
            <p className="text-[10px] font-semibold tracking-[0.28em] text-[#F8EDDA]/85 uppercase sm:text-[11px]">
              JIV Private Patron Circle
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-[#FCF9F3] sm:text-4xl">
              My Account &amp; Orders
            </h1>
            <p className="mx-auto mt-2.5 max-w-xl text-xs leading-relaxed text-[#F3EADD]/85 sm:text-sm">
              Sign in effortlessly with your 10-digit Indian mobile number to
              track heirloom saree dispatches, download GST tax invoices, and
              save your delivery address.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="border border-[#E7DED2] bg-white p-5 shadow-[0_24px_60px_-34px_rgba(70,29,40,0.16)] sm:p-8">
            <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
                <Phone className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-xl font-semibold text-[#461D28]">
                  {otpStep === "phone"
                    ? "Mobile OTP Sign In"
                    : "Enter 6-Digit Verification Code"}
                </h2>
                <p className="text-xs text-[#695B53]">
                  {otpStep === "phone"
                    ? "Passwordless authentication for JIV FASHION patrons"
                    : `Sent to ${formatIndianPhoneDisplay(
                        normalizedPhoneE164 || phoneInput
                      )}`}
                </p>
              </div>
            </div>

            {authError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 border border-[#8C4A30] bg-[#F3EADD] px-3.5 py-3 text-xs text-[#31121B]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                  aria-hidden="true"
                />
                <p className="min-w-0 flex-1 leading-relaxed">{authError}</p>
              </div>
            ) : null}

            {authNotice ? (
              <div className="mt-4 flex items-start gap-2.5 border border-[#E7DED2] bg-[#F3EADD]/70 px-3.5 py-3 text-xs text-[#461D28]">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#874E2B]"
                  aria-hidden="true"
                />
                <p className="min-w-0 flex-1 leading-relaxed">{authNotice}</p>
              </div>
            ) : null}

            {otpStep === "phone" ? (
              <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="account-mobile-input"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Mobile Number *
                  </label>
                  <div className="mt-1.5 flex items-stretch border border-[#E7DED2] bg-[#FCF9F3] focus-within:border-[#461D28]">
                    <span className="inline-flex min-h-11 shrink-0 items-center border-r border-[#E7DED2] bg-[#F3EADD] px-3.5 font-mono text-sm font-semibold text-[#461D28]">
                      +91
                    </span>
                    <input
                      id="account-mobile-input"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={14}
                      value={phoneInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setPhoneInput(raw.replace(/[^\d\s+-]/g, ""));
                        setAuthError(null);
                      }}
                      placeholder="98111 44556"
                      className="min-h-11 min-w-0 flex-1 bg-transparent px-3.5 font-mono text-sm text-[#2D2020] placeholder:text-[#695B53]/65 focus:outline-none"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#695B53]">
                    Enter your 10-digit Indian mobile number used at checkout.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="account-name-input"
                    className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                  >
                    Your Name{" "}
                    <span className="font-normal text-[#695B53] lowercase">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="account-name-input"
                    type="text"
                    maxLength={120}
                    autoComplete="name"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g. Kavya Malhotra"
                    className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/65 focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="jiv-shimmer-btn inline-flex min-h-12 w-full items-center justify-center gap-2 bg-[#461D28] px-5 py-3 text-xs font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-60 cursor-pointer"
                >
                  <span>
                    {isSendingOtp
                      ? "Sending OTP..."
                      : "Send Verification OTP"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="account-otp-input"
                      className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                    >
                      6-Digit OTP *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStep("phone");
                        setOtpInput("");
                        setAuthError(null);
                        setAuthNotice(null);
                      }}
                      className="inline-flex min-h-11 items-center px-1 text-[11px] font-semibold tracking-[0.1em] text-[#874E2B] uppercase underline underline-offset-4 hover:text-[#461D28] cursor-pointer"
                    >
                      Change Number
                    </button>
                  </div>

                  <input
                    id="account-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => {
                      setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6));
                      setAuthError(null);
                    }}
                    placeholder="• • • • • •"
                    className="mt-1 min-h-12 w-full border border-[#E7DED2] bg-[#FCF9F3] px-4 text-center font-mono text-xl font-bold tracking-[0.45em] text-[#461D28] placeholder:tracking-[0.3em] placeholder:text-[#695B53]/50 focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifyingOtp}
                  className="jiv-shimmer-btn inline-flex min-h-12 w-full items-center justify-center gap-2 bg-[#461D28] px-5 py-3 text-xs font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isVerifyingOtp
                      ? "Verifying..."
                      : "Verify & Sign In"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSendingOtp}
                  onClick={() => void handleSendOtp()}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-[#E7DED2] bg-[#FCF9F3] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:border-[#874E2B] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isSendingOtp ? "Resending..." : "Resend OTP"}</span>
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    );
  }

  // 3. Logged-In Customer Dashboard
  return (
    <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
      {/* Patron Header Banner */}
      <section className="border-b border-[#5B323D] bg-[#31121B] text-[#FCF9F3]">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.26em] text-[#F8EDDA]/80 uppercase sm:text-[11px]">
                JIV Private Patron Circle
              </p>
              <h1 className="mt-1.5 font-serif text-2xl font-semibold text-[#FCF9F3] [overflow-wrap:anywhere] sm:text-4xl">
                {customer.fullName || "Valued Patron"}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#F3EADD]/90">
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Phone className="h-3.5 w-3.5 text-[#F8EDDA]" aria-hidden="true" />
                  {formattedCustomerPhone}
                </span>
                {customer.email ? (
                  <span className="[overflow-wrap:anywhere] text-[#F3EADD]/80">
                    {customer.email}
                  </span>
                ) : null}
              </div>
            </div>

            {/* Quick Links & Sign Out */}
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/collections"
                className="inline-flex min-h-11 items-center gap-2 border border-[#5B323D] bg-[#461D28] px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D]"
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Browse Sarees</span>
              </Link>
              <Link
                href="/wishlist"
                className="inline-flex min-h-11 items-center gap-2 border border-[#5B323D] bg-[#461D28] px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D]"
              >
                <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Saved Wishlist{wishlistCount > 0 ? ` (${wishlistCount})` : ""}
                </span>
              </Link>
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => void handleSignOut()}
                className="inline-flex min-h-11 items-center gap-2 border border-[#F8EDDA]/35 bg-transparent px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#461D28] disabled:opacity-60 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSigningOut ? "Signing Out..." : "Sign Out"}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Dashboard Content */}
      <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Responsive Tab Navigation */}
        <div
          role="tablist"
          aria-label="Customer account sections"
          className="grid grid-cols-1 gap-2 border border-[#E7DED2] bg-white p-1.5 sm:grid-cols-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "current"}
            onClick={() => setActiveTab("current")}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-xs font-semibold tracking-[0.12em] uppercase transition-colors cursor-pointer",
              activeTab === "current"
                ? "bg-[#461D28] text-[#F8EDDA]"
                : "text-[#695B53] hover:bg-[#F3EADD] hover:text-[#461D28]"
            )}
          >
            <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Current Orders ({currentOrders.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "previous"}
            onClick={() => setActiveTab("previous")}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-xs font-semibold tracking-[0.12em] uppercase transition-colors cursor-pointer",
              activeTab === "previous"
                ? "bg-[#461D28] text-[#F8EDDA]"
                : "text-[#695B53] hover:bg-[#F3EADD] hover:text-[#461D28]"
            )}
          >
            <PackageCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Previous Orders ({previousOrders.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "profile"}
            onClick={() => setActiveTab("profile")}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-xs font-semibold tracking-[0.12em] uppercase transition-colors cursor-pointer",
              activeTab === "profile"
                ? "bg-[#461D28] text-[#F8EDDA]"
                : "text-[#695B53] hover:bg-[#F3EADD] hover:text-[#461D28]"
            )}
          >
            <User className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Profile &amp; Saved Address</span>
          </button>
        </div>

        {/* Tab 1: Current Orders */}
        {activeTab === "current" ? (
          <div className="mt-6 space-y-5">
            {currentOrders.length === 0 ? (
              <div className="border border-[#E7DED2] bg-white px-6 py-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
                  <Package className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 font-serif text-2xl font-semibold text-[#2D2020]">
                  No Active Orders Right Now
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#695B53]">
                  Explore our newest handloom Banarasi, Kanjeevaram, and Organza
                  creations—or view your past orders and GST invoices.
                </p>
                <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    href="/collections"
                    className="jiv-shimmer-btn inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[#461D28] px-6 py-2.5 text-xs font-bold tracking-[0.16em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] sm:w-auto"
                  >
                    <span>Browse Collections</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  {previousOrders.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab("previous")}
                      className="inline-flex min-h-11 w-full items-center justify-center border border-[#874E2B] bg-[#FCF9F3] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD] sm:w-auto cursor-pointer"
                    >
                      View Previous Orders ({previousOrders.length})
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              currentOrders.map((order) => {
                const statusMeta = getOrderStatusMeta(order.order_status);
                const shipment = order.shipment;
                return (
                  <article
                    key={order.id}
                    className="border border-[#E7DED2] bg-white"
                  >
                    {/* Card Header */}
                    <div className="flex flex-col gap-3 border-b border-[#E7DED2] bg-[#F3EADD]/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-[#461D28] [overflow-wrap:anywhere]">
                            {order.order_number}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center border px-2.5 py-0.5 text-[10px] font-bold tracking-[0.14em] uppercase",
                              statusMeta.badgeClass
                            )}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#695B53]">
                          Placed on {formatIndianDate(order.created_at)} •{" "}
                          {order.shipping_address.city},{" "}
                          {order.shipping_address.state}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                        <div className="text-left sm:text-right">
                          <p className="text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                            Order Total
                          </p>
                          <p className="font-serif text-lg font-bold text-[#461D28] tabular-nums">
                            {formatINR(order.total_inr)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Courier & AWB Strip */}
                    <div className="flex flex-col gap-2 border-b border-[#E7DED2] bg-[#FCF9F3] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#2D2020]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#461D28]">
                          <Truck
                            className="h-3.5 w-3.5 text-[#874E2B]"
                            aria-hidden="true"
                          />
                          {shipment?.courier_name ||
                            "JIV Insured Dispatch (Preparing)"}
                        </span>
                        {shipment?.awb_code ? (
                          <span className="font-mono text-[11px] text-[#695B53]">
                            AWB:{" "}
                            <strong className="text-[#2D2020]">
                              {shipment.awb_code}
                            </strong>
                          </span>
                        ) : null}
                      </div>

                      {shipment?.estimated_delivery ? (
                        <span className="text-[11px] font-medium text-[#874E2B]">
                          Est. Delivery:{" "}
                          {formatIndianDate(shipment.estimated_delivery)}
                        </span>
                      ) : null}
                    </div>

                    {/* Itemized Sarees */}
                    <ul className="divide-y divide-[#E7DED2] px-4 py-4 sm:px-6">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex gap-3.5 py-3.5 first:pt-0 last:pb-0"
                        >
                          <div className="relative h-24 w-18 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                            <Image
                              src={safeClientMediaSrc(
                                item.image_url,
                                FALLBACK_DRAPE_IMAGE
                              )}
                              alt={`${item.title} — ${item.color_name}`}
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
                              {item.color_name} • Qty {item.quantity} •{" "}
                              <span className="font-mono text-[11px] uppercase">
                                {item.sku}
                              </span>
                            </p>
                            {(item.fall_pico_added ||
                              item.blouse_stitching_added) && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {item.fall_pico_added && (
                                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                    Fall &amp; Pico
                                  </span>
                                )}
                                {item.blouse_stitching_added && (
                                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                    Custom Blouse Stitch
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <p className="shrink-0 text-sm font-bold text-[#461D28] tabular-nums">
                            {formatINR(item.line_total_inr)}
                          </p>
                        </li>
                      ))}
                    </ul>

                    {/* Footer Actions */}
                    <div className="flex flex-col gap-2.5 border-t border-[#E7DED2] bg-[#FCF9F3] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <p className="text-xs text-[#695B53]">
                        Silk Mark authenticity tag &amp; muslin wrap enclosed.
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(order)}
                          className="inline-flex min-h-11 items-center justify-center gap-1.5 border border-[#E7DED2] bg-white px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-[#461D28] uppercase transition-colors hover:border-[#874E2B] cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>GST Summary</span>
                        </button>
                        {shipment?.tracking_url ? (
                          <a
                            href={safeClientHref(shipment.tracking_url, "#")}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="jiv-shimmer-btn inline-flex min-h-11 items-center justify-center gap-2 bg-[#461D28] px-5 py-2 text-[11px] font-bold tracking-[0.15em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Track via {shipment.courier_name ?? "Shipping Partner"}</span>
                          </a>
                        ) : null}
                        <Link
                          href={`/track-order?order=${encodeURIComponent(
                            order.order_number
                          )}`}
                          className={
                            shipment?.tracking_url
                              ? "inline-flex min-h-11 items-center justify-center gap-2 border border-[#461D28] bg-white px-4 py-2 text-[11px] font-bold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD]"
                              : "jiv-shimmer-btn inline-flex min-h-11 items-center justify-center gap-2 bg-[#461D28] px-5 py-2 text-[11px] font-bold tracking-[0.15em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                          }
                        >
                          <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Track Live Parcel</span>
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : null}

        {/* Tab 2: Previous Orders */}
        {activeTab === "previous" ? (
          <div className="mt-6 space-y-5">
            {previousOrders.length === 0 ? (
              <div className="border border-[#E7DED2] bg-white px-6 py-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
                  <PackageCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 font-serif text-2xl font-semibold text-[#2D2020]">
                  No Completed Orders Yet
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#695B53]">
                  Delivered, cancelled, or refunded saree orders along with
                  their downloadable GST tax invoices will appear here.
                </p>
                <Link
                  href="/collections"
                  className="jiv-shimmer-btn mt-6 inline-flex min-h-11 items-center justify-center gap-2 bg-[#461D28] px-6 py-2.5 text-xs font-bold tracking-[0.16em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                >
                  <span>Explore Heritage Sarees</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              previousOrders.map((order) => {
                const statusMeta = getOrderStatusMeta(order.order_status);
                return (
                  <article
                    key={order.id}
                    className="border border-[#E7DED2] bg-white"
                  >
                    <div className="flex flex-col gap-3 border-b border-[#E7DED2] bg-[#F3EADD]/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-[#461D28] [overflow-wrap:anywhere]">
                            {order.order_number}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center border px-2.5 py-0.5 text-[10px] font-bold tracking-[0.14em] uppercase",
                              statusMeta.badgeClass
                            )}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#695B53]">
                          Ordered {formatIndianDate(order.created_at)} •{" "}
                          {order.shipping_address.city},{" "}
                          {order.shipping_address.state}
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Invoice Total
                        </p>
                        <p className="font-serif text-lg font-bold text-[#461D28] tabular-nums">
                          {formatINR(order.total_inr)}
                        </p>
                      </div>
                    </div>

                    {/* Itemized Sarees */}
                    <ul className="divide-y divide-[#E7DED2] px-4 py-4 sm:px-6">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex gap-3.5 py-3.5 first:pt-0 last:pb-0"
                        >
                          <div className="relative h-24 w-18 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                            <Image
                              src={safeClientMediaSrc(
                                item.image_url,
                                FALLBACK_DRAPE_IMAGE
                              )}
                              alt={`${item.title} — ${item.color_name}`}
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
                              {item.color_name} • Qty {item.quantity} •{" "}
                              <span className="font-mono text-[11px] uppercase">
                                {item.sku}
                              </span>
                            </p>
                            {(item.fall_pico_added ||
                              item.blouse_stitching_added) && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {item.fall_pico_added && (
                                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                    Fall &amp; Pico
                                  </span>
                                )}
                                {item.blouse_stitching_added && (
                                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                    Custom Blouse Stitch
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <p className="shrink-0 text-sm font-bold text-[#461D28] tabular-nums">
                            {formatINR(item.line_total_inr)}
                          </p>
                        </li>
                      ))}
                    </ul>

                    {/* Footer Actions: GST Tax Invoice Modal + Exchange / Return Info */}
                    <div className="flex flex-col gap-2.5 border-t border-[#E7DED2] bg-[#FCF9F3] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <span className="text-xs text-[#695B53]">
                        HSN 5007 Silk Mark Tax Invoice available
                      </span>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(order)}
                          className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#461D28] bg-[#461D28] px-4 py-2 text-[11px] font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>GST Tax Invoice</span>
                        </button>
                        <Link
                          href="/exchange-and-returns"
                          className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#874E2B] bg-white px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD]"
                        >
                          <span>Exchange / Return Info</span>
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : null}

        {/* Tab 3: Profile & Saved Address */}
        {activeTab === "profile" ? (
          <div className="mt-6 border border-[#E7DED2] bg-white p-5 sm:p-7">
            <div className="flex items-start gap-3 border-b border-[#E7DED2] pb-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-xl font-semibold text-[#461D28]">
                  Profile &amp; Saved Delivery Address
                </h2>
                <p className="text-xs text-[#695B53]">
                  Saved details automatically pre-fill at checkout for faster
                  trousseau reservations.
                </p>
              </div>
            </div>

            {profileFeedback ? (
              <div
                role={profileFeedback.type === "error" ? "alert" : "status"}
                className={cn(
                  "mt-4 flex items-start gap-2.5 border px-3.5 py-3 text-xs",
                  profileFeedback.type === "success"
                    ? "border-[#461D28]/35 bg-[#F3EADD] text-[#461D28]"
                    : "border-[#8C4A30] bg-[#F3EADD] text-[#31121B]"
                )}
              >
                {profileFeedback.type === "success" ? (
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#461D28]"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                )}
                <p className="min-w-0 flex-1">{profileFeedback.message}</p>
              </div>
            ) : null}

            <form
              onSubmit={handleSaveProfile}
              className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                >
                  Full Name *
                </label>
                <input
                  id="profile-full-name"
                  type="text"
                  required
                  maxLength={120}
                  value={profileForm.fullName}
                  onChange={(e) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      fullName: e.target.value,
                    }));
                    setProfileFeedback(null);
                  }}
                  placeholder="e.g. Kavya Malhotra"
                  className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                >
                  Email Address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  maxLength={254}
                  value={profileForm.email}
                  onChange={(e) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      email: e.target.value,
                    }));
                    setProfileFeedback(null);
                  }}
                  placeholder="patron@example.com"
                  className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <span className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase">
                  Verified Mobile Number
                </span>
                <div className="mt-1.5 flex min-h-11 items-center justify-between border border-[#E7DED2] bg-[#F3EADD]/60 px-3.5 text-sm">
                  <span className="font-mono font-semibold text-[#461D28]">
                    {formattedCustomerPhone}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    OTP Verified
                  </span>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="profile-line1"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                >
                  Address Line 1
                </label>
                <input
                  id="profile-line1"
                  type="text"
                  maxLength={240}
                  value={profileForm.line1}
                  onChange={(e) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      line1: e.target.value,
                    }));
                    setProfileFeedback(null);
                  }}
                  placeholder="House / Flat No., Building, Street"
                  className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="profile-line2"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                >
                  Address Line 2{" "}
                  <span className="font-normal text-[#695B53] lowercase">
                    (optional)
                  </span>
                </label>
                <input
                  id="profile-line2"
                  type="text"
                  maxLength={240}
                  value={profileForm.line2}
                  onChange={(e) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      line2: e.target.value,
                    }));
                    setProfileFeedback(null);
                  }}
                  placeholder="Apartment, Colony, or Landmark"
                  className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-city"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                >
                  City
                </label>
                <input
                  id="profile-city"
                  type="text"
                  maxLength={100}
                  value={profileForm.city}
                  onChange={(e) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      city: e.target.value,
                    }));
                    setProfileFeedback(null);
                  }}
                  placeholder="Mumbai"
                  className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-pincode"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                >
                  6-Digit PIN Code
                </label>
                <input
                  id="profile-pincode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={profileForm.pincode}
                  onChange={(e) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      pincode: e.target.value.replace(/\D/g, "").slice(0, 6),
                    }));
                    setProfileFeedback(null);
                  }}
                  placeholder="400001"
                  className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 font-mono text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="profile-state"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase"
                >
                  State / Union Territory
                </label>
                <select
                  id="profile-state"
                  value={profileForm.state}
                  onChange={(e) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      state: e.target.value,
                    }));
                    setProfileFeedback(null);
                  }}
                  className="mt-1.5 min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                >
                  <option value="">Select State / Union Territory</option>
                  {INDIAN_STATES_AND_UTS.map((stateName) => (
                    <option key={stateName} value={stateName}>
                      {stateName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="jiv-shimmer-btn inline-flex min-h-12 w-full items-center justify-center gap-2 bg-[#461D28] px-6 py-3 text-xs font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-60 sm:w-auto cursor-pointer"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSavingProfile
                      ? "Saving Details..."
                      : "Save Profile & Address"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </section>

      {/* GST Tax Invoice Breakdown Modal */}
      {invoiceOrder ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#31121B]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gst-invoice-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border border-[#5B323D] bg-[#FCF9F3] text-[#2D2020] shadow-2xl">
            <div className="flex items-start justify-between gap-3 bg-[#31121B] px-5 py-4 text-[#FCF9F3]">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#F8EDDA]/80 uppercase">
                  HSN 5007 • GST Tax Invoice
                </p>
                <h3
                  id="gst-invoice-modal-title"
                  className="mt-1 font-serif text-xl font-semibold text-[#FCF9F3] [overflow-wrap:anywhere]"
                >
                  {invoiceOrder.order_number}
                </h3>
                <p className="mt-0.5 text-xs text-[#F3EADD]/80">
                  Issued {formatIndianDate(invoiceOrder.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                aria-label="Close GST Tax Invoice modal"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[#F8EDDA]/85 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-sm">
              {/* Seller & Buyer */}
              <div className="grid grid-cols-1 gap-3 border border-[#E7DED2] bg-white p-3.5 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <div className="mb-1.5">
                    <Image
                      src={
                        !storeProfile?.logo_url?.trim() ||
                        storeProfile.logo_url.trim() ===
                          "/images/jiv-fashion-logo.jpg"
                          ? "/images/jiv-fashion-logo.png"
                          : storeProfile.logo_url.trim()
                      }
                      alt={storeProfile?.brand_name?.trim() || "JIV FASHION"}
                      width={160}
                      height={60}
                      unoptimized
                      className="h-8 w-auto object-contain"
                    />
                  </div>
                  <p className="text-[10px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                    Supplier
                  </p>
                  <p className="mt-1 font-semibold text-[#461D28]">
                    {storeProfile?.legal_name?.trim() ||
                      storeProfile?.brand_name?.trim() ||
                      "JIV FASHION Atelier Pvt. Ltd."}
                  </p>
                  <p className="mt-0.5 text-[#695B53]">
                    {storeProfile?.address_line?.trim() ||
                      "Kala Ghoda Flagship, Fort, Mumbai — Maharashtra"}
                  </p>
                  {storeProfile?.gstin?.trim() ? (
                    <p className="mt-0.5 font-mono text-[11px] text-[#695B53]">
                      GSTIN: {storeProfile.gstin.trim()}
                    </p>
                  ) : null}
                  {storeProfile?.support_email?.trim() ? (
                    <p className="mt-0.5 text-[#695B53]">
                      {storeProfile.support_email.trim()}
                    </p>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                    Billed &amp; Shipped To
                  </p>
                  <p className="mt-1 font-semibold text-[#2D2020]">
                    {invoiceOrder.shipping_address.full_name}
                  </p>
                  <p className="mt-0.5 text-[#695B53] [overflow-wrap:anywhere]">
                    {invoiceOrder.shipping_address.line1},{" "}
                    {invoiceOrder.shipping_address.city},{" "}
                    {invoiceOrder.shipping_address.state} —{" "}
                    {invoiceOrder.shipping_address.pincode}
                  </p>
                </div>
              </div>

              {/* Tax & Totals Breakdown */}
              <div className="border border-[#E7DED2] bg-white p-4">
                <dl className="space-y-2 text-xs sm:text-sm">
                  <div className="flex justify-between text-[#695B53]">
                    <dt>Sarees Subtotal</dt>
                    <dd className="font-medium text-[#2D2020] tabular-nums">
                      {formatINR(invoiceOrder.subtotal_inr)}
                    </dd>
                  </div>
                  {invoiceOrder.customization_total_inr > 0 ? (
                    <div className="flex justify-between text-[#695B53]">
                      <dt>Atelier Tailoring (Fall, Pico &amp; Blouse)</dt>
                      <dd className="font-medium text-[#2D2020] tabular-nums">
                        +{formatINR(invoiceOrder.customization_total_inr)}
                      </dd>
                    </div>
                  ) : null}
                  {invoiceOrder.discount_inr > 0 ? (
                    <div className="flex justify-between text-[#8C4A30]">
                      <dt>
                        Privilege Discount
                        {invoiceOrder.coupon_code
                          ? ` (${invoiceOrder.coupon_code})`
                          : ""}
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        -{formatINR(invoiceOrder.discount_inr)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-[#695B53]">
                    <dt>Insured Pan-India Shipping</dt>
                    <dd className="font-medium text-[#461D28] tabular-nums">
                      {invoiceOrder.shipping_fee_inr === 0
                        ? "Complimentary"
                        : formatINR(invoiceOrder.shipping_fee_inr)}
                    </dd>
                  </div>

                  <div className="border-t border-[#E7DED2] pt-2.5 text-xs text-[#695B53]">
                    <div className="flex justify-between">
                      <dt>Taxable Value (HSN 5007)</dt>
                      <dd className="font-medium text-[#2D2020] tabular-nums">
                        {formatINR(invoiceOrder.taxable_value_inr)}
                      </dd>
                    </div>
                    {invoiceOrder.cgst_inr > 0 || invoiceOrder.sgst_inr > 0 ? (
                      <>
                        <div className="mt-1 flex justify-between">
                          <dt>CGST (Maharashtra Intrastate)</dt>
                          <dd className="tabular-nums">
                            {formatINR(invoiceOrder.cgst_inr)}
                          </dd>
                        </div>
                        <div className="mt-1 flex justify-between">
                          <dt>SGST (Maharashtra Intrastate)</dt>
                          <dd className="tabular-nums">
                            {formatINR(invoiceOrder.sgst_inr)}
                          </dd>
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 flex justify-between">
                        <dt>
                          IGST (Interstate — {invoiceOrder.shipping_address.state})
                        </dt>
                        <dd className="tabular-nums">
                          {formatINR(invoiceOrder.igst_inr)}
                        </dd>
                      </div>
                    )}
                  </div>

                  <div className="flex items-baseline justify-between border-t border-[#E7DED2] pt-3">
                    <dt className="font-serif text-base font-semibold text-[#2D2020]">
                      Invoice Total (Inclusive of GST)
                    </dt>
                    <dd className="font-serif text-xl font-bold text-[#461D28] tabular-nums">
                      {formatINR(invoiceOrder.total_inr)}
                    </dd>
                  </div>
                </dl>

                {invoiceOrder.razorpay_payment_id ? (
                  <p className="mt-3 border-t border-[#E7DED2] pt-2.5 font-mono text-[11px] text-[#695B53] [overflow-wrap:anywhere]">
                    Payment Ref: {invoiceOrder.razorpay_payment_id}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href="/exchange-and-returns"
                  onClick={() => setInvoiceOrder(null)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center border border-[#874E2B] bg-white px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD]"
                >
                  Exchange / Return Info
                </Link>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] cursor-pointer"
                >
                  Close Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
