import type {
  AccountingLedgerEntry,
  AdminActivityLog,
  AnalyticsEvent,
  BlockedNumber,
  BusinessExpense,
  Collection,
  Coupon,
  CustomerEnquiry,
  ExchangeReturnPolicy,
  ManualInvoice,
  NewsletterSubscriber,
  Order,
  Product,
  ReturnExchangeRequest,
  Review,
  SiteSettings,
  StoreConfig,
  StoreCourierAccountConfig,
} from "@/types/database";

export const DEFAULT_EXCHANGE_POLICY: ExchangeReturnPolicy = {
  return_window_days: 7,
  exchange_window_days: 14,
  reverse_pickup_fee_inr: 350,
  free_exchange_note:
    "Complimentary one-time insured exchange on uncustomized, unworn sarees within India.",
  refund_processing_days: 5,
  eligibility_points: [
    "Saree must be unworn, unwashed, unaltered, and returned in its original folded condition with the JIV FASHION muslin wrap, Silk Mark tag, and tamper-evident seal intact.",
    "Return or exchange requests must be raised within the respective window from the date of confirmed delivery.",
    "Accompanying unstitched blouse fabric, tassels, and luxury keepsake box must be included in original condition.",
    "Items received with manufacturing defects or transit damage qualify for 100% complimentary reverse pickup and priority replacement or full refund (unboxing video within 48 hours recommended).",
  ],
  non_returnable_points: [
    "Sarees customized with Fall & Pico finishing, custom blouse stitching, or bespoke sizing alterations are final sale unless a verified craftsmanship defect is present.",
    "Bridal Couture made-to-order weaves commissioned on special loom timelines cannot be returned for store refunds (eligible for atelier credit or drape assistance).",
    "Sarees showing perfume, makeup, pleat-pinning marks, or detached zari/silk tags will not pass quality inspection.",
    "International orders are eligible for store credit or exchange only; return customs duties and international courier charges are non-refundable.",
  ],
  how_it_works_steps: [
    {
      title: "1. Submit Request with Order ID",
      detail:
        "Share your JIV order number and reason for return or shade/weave exchange via our Concierge email or WhatsApp within the eligibility window.",
    },
    {
      title: "2. Insured Reverse Pickup",
      detail:
        "Our atelier schedules an insured BlueDart or Delhivery pickup from your doorstep within 48–72 hours. Reverse pickup is complimentary for exchanges and ₹350 for refunds.",
    },
    {
      title: "3. Master Karigar Quality Inspection",
      detail:
        "Once received at our Mumbai atelier, our quality team verifies the Silk Mark seal, zari integrity, and original packaging within 24 hours.",
    },
    {
      title: "4. Instant Exchange Dispatch or Refund",
      detail:
        "Replacement drapes dispatch immediately upon inspection. Refunds are credited to your original Razorpay payment method or bank account within 5 business days.",
    },
  ],
  support_email: "concierge@jivfashion.com",
  support_whatsapp: "+91 98200 11223",
  last_updated_label: "December 2026",
};

export function mergeExchangePolicyDefaults(
  policy?: Partial<ExchangeReturnPolicy> | null
): ExchangeReturnPolicy {
  if (!policy || typeof policy !== "object") {
    return {
      ...DEFAULT_EXCHANGE_POLICY,
      eligibility_points: [...DEFAULT_EXCHANGE_POLICY.eligibility_points],
      non_returnable_points: [...DEFAULT_EXCHANGE_POLICY.non_returnable_points],
      how_it_works_steps: DEFAULT_EXCHANGE_POLICY.how_it_works_steps.map(
        (step) => ({ ...step })
      ),
    };
  }

  return {
    return_window_days:
      typeof policy.return_window_days === "number" &&
      Number.isFinite(policy.return_window_days)
        ? policy.return_window_days
        : DEFAULT_EXCHANGE_POLICY.return_window_days,
    exchange_window_days:
      typeof policy.exchange_window_days === "number" &&
      Number.isFinite(policy.exchange_window_days)
        ? policy.exchange_window_days
        : DEFAULT_EXCHANGE_POLICY.exchange_window_days,
    reverse_pickup_fee_inr:
      typeof policy.reverse_pickup_fee_inr === "number" &&
      Number.isFinite(policy.reverse_pickup_fee_inr)
        ? policy.reverse_pickup_fee_inr
        : DEFAULT_EXCHANGE_POLICY.reverse_pickup_fee_inr,
    free_exchange_note:
      typeof policy.free_exchange_note === "string" &&
      policy.free_exchange_note.trim().length > 0
        ? policy.free_exchange_note
        : DEFAULT_EXCHANGE_POLICY.free_exchange_note,
    refund_processing_days:
      typeof policy.refund_processing_days === "number" &&
      Number.isFinite(policy.refund_processing_days)
        ? policy.refund_processing_days
        : DEFAULT_EXCHANGE_POLICY.refund_processing_days,
    eligibility_points:
      Array.isArray(policy.eligibility_points) &&
      policy.eligibility_points.length > 0
        ? [...policy.eligibility_points]
        : [...DEFAULT_EXCHANGE_POLICY.eligibility_points],
    non_returnable_points:
      Array.isArray(policy.non_returnable_points) &&
      policy.non_returnable_points.length > 0
        ? [...policy.non_returnable_points]
        : [...DEFAULT_EXCHANGE_POLICY.non_returnable_points],
    how_it_works_steps:
      Array.isArray(policy.how_it_works_steps) &&
      policy.how_it_works_steps.length > 0
        ? policy.how_it_works_steps.map((step) => ({
            title: step?.title ?? "",
            detail: step?.detail ?? "",
          }))
        : DEFAULT_EXCHANGE_POLICY.how_it_works_steps.map((step) => ({
            ...step,
          })),
    support_email:
      typeof policy.support_email === "string" &&
      policy.support_email.trim().length > 0
        ? policy.support_email
        : DEFAULT_EXCHANGE_POLICY.support_email,
    support_whatsapp:
      typeof policy.support_whatsapp === "string" &&
      policy.support_whatsapp.trim().length > 0
        ? policy.support_whatsapp
        : DEFAULT_EXCHANGE_POLICY.support_whatsapp,
    last_updated_label:
      typeof policy.last_updated_label === "string" &&
      policy.last_updated_label.trim().length > 0
        ? policy.last_updated_label
        : DEFAULT_EXCHANGE_POLICY.last_updated_label,
  };
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  home_sections: [
    { id: "hero", label: "Editorial Hero Banner", enabled: true, order: 1 },
    { id: "ticker", label: "Heritage Weave Ticker", enabled: true, order: 2 },
    { id: "popular_categories", label: "Popular Category Posters", enabled: true, order: 3 },
    { id: "featured_sarees", label: "Home Sarees Showcase (Up to 25)", enabled: true, order: 4 },
    { id: "lookbook", label: "Signature Collections Lookbook", enabled: true, order: 5 },
    { id: "video_reels", label: "Saree Drape Reels", enabled: false, order: 6 },
    { id: "craft_atelier", label: "Loom-to-Drape Craft", enabled: false, order: 7 },
    { id: "occasion_curation", label: "Curated by Occasion (Milestone Moments)", enabled: false, order: 8 },
    { id: "assurance", label: "Silk Mark & Buyer Assurance", enabled: true, order: 9 },
  ],
  popular_categories: [
    {
      id: "cat-poster-bridal",
      title: "Bridal Silk",
      subtitle: "Trousseau Couture",
      href: "/collections/bridal",
      imageUrl:
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85",
      frameTint: "#F3EADD",
      enabled: true,
      order: 1,
    },
    {
      id: "cat-poster-banarasi",
      title: "Banarasi Silk",
      subtitle: "Kadhua Brocade",
      href: "/collections/banarasi",
      imageUrl:
        "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85",
      frameTint: "#EEDBD8",
      enabled: true,
      order: 2,
    },
    {
      id: "cat-poster-kanjeevaram",
      title: "Kanjeevaram",
      subtitle: "Temple Korvai",
      href: "/collections/kanjeevaram",
      imageUrl:
        "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=85",
      frameTint: "#EFE2D6",
      enabled: true,
      order: 3,
    },
    {
      id: "cat-poster-organza",
      title: "Organza Silk",
      subtitle: "Featherweight Zari",
      href: "/collections/organza",
      imageUrl:
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85",
      frameTint: "#EBDCDA",
      enabled: true,
      order: 4,
    },
    {
      id: "cat-poster-party",
      title: "Party Couture",
      subtitle: "Evening Tissue",
      href: "/collections/party-wear",
      imageUrl:
        "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85",
      frameTint: "#F2E4D6",
      enabled: true,
      order: 5,
    },
    {
      id: "cat-poster-handloom",
      title: "All Handlooms",
      subtitle: "Karigar Archive",
      href: "/collections",
      imageUrl:
        "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=85",
      frameTint: "#E8DDD0",
      enabled: true,
      order: 6,
    },
  ],
  reels: [
    {
      id: "reel-bridal-katan",
      title: "Bridal Katan Drape",
      subtitle: "Varanasi Pit-Loom • 2G Antique Zari",
      collectionSlug: "bridal",
      imageUrl:
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85",
      videoUrl: null,
      durationLabel: "0:18",
      enabled: true,
    },
    {
      id: "reel-temple-fall",
      title: "Temple Border Fall",
      subtitle: "Kanchipuram Korvai • Three-Shuttle Silk",
      collectionSlug: "kanjeevaram",
      imageUrl:
        "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1000&q=85",
      videoUrl: null,
      durationLabel: "0:22",
      enabled: true,
    },
    {
      id: "reel-mulberry-organza",
      title: "Mulberry Organza Movement",
      subtitle: "Featherweight Couture • Hand-Scalloped Silk",
      collectionSlug: "organza",
      imageUrl:
        "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1000&q=85",
      videoUrl: null,
      durationLabel: "0:15",
      enabled: true,
    },
  ],
  header_menu: [
    { id: "nav-home", label: "Home", href: "/", enabled: true },
    { id: "nav-collections", label: "Collections", href: "/collections", enabled: true },
    { id: "nav-bridal", label: "Bridal", href: "/collections/bridal", enabled: true },
    { id: "nav-banarasi", label: "Banarasi", href: "/collections/banarasi", enabled: true },
    { id: "nav-kanjeevaram", label: "Kanjeevaram", href: "/collections/kanjeevaram", enabled: true },
    { id: "nav-organza", label: "Organza", href: "/collections/organza", enabled: true },
    {
      id: "nav-exchange",
      label: "Exchange & Return",
      href: "/exchange-and-returns",
      enabled: true,
    },
  ],
  footer_social: {
    instagram: "https://instagram.com/jivfashion",
    facebook: "https://facebook.com/jivfashion",
    youtube: "https://youtube.com/@jivfashion",
    whatsapp: "https://wa.me/919820011223",
  },
  store_profile: {
    logo_url: "/images/jiv-fashion-logo.png",
    brand_name: "JIV FASHION",
    brand_tagline: "Modern Indian Heritage Luxury",
    brand_description:
      "Preserving generational Indian handloom artistry through contemporary silhouettes, tested silver-gold zari, and museum-grade heirloom drapes.",
    legal_name: "JIV FASHION Atelier Pvt. Ltd.",
    gstin: "",
    hsn_code: "HSN 5007",
    address_line: "Kala Ghoda Flagship, Fort, Mumbai & Chowk Guild, Varanasi",
    city_state: "Mumbai, Maharashtra",
    pincode: "400001",
    support_email: "concierge@jivfashion.com",
    support_phone: "+91 98200 11223",
    business_hours: "10:30 AM – 7:30 PM IST",
    copyright_text:
      "© 2026 JIV FASHION Atelier Pvt. Ltd. All rights reserved. HSN 5007 Silk Mark Verified.",
  },
  home_showcase: {
    eyebrow: "Loom Archive Selection",
    title: "Signature Handloom Sarees",
    max_items: 25,
  },
  seo: {
    meta_title: "JIV FASHION — Designer Silk Sarees, Banarasi, Kanjeevaram & Bridal Couture",
    meta_description:
      "Official JIV FASHION (jivfashion.com) boutique. Shop Silk Mark certified Banarasi, Kanjeevaram, Organza, and Bridal designer sarees with complimentary pan-India insured delivery.",
    og_image_url:
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=85",
    robots_index: true,
  },
  languages: {
    default_lang: "en",
    enabled_languages: ["en", "hi"],
    show_switcher: false,
  },
  marketing: {
    meta_pixel_enabled: true,
    meta_pixel_id: "148920394811204",
    meta_capi_enabled: true,
    instagram_shop_enabled: true,
    google_shopping_enabled: true,
    google_merchant_id: "JIV-GMC-508412",
  },
  whatsapp: {
    broadcast_enabled: true,
    order_on_whatsapp_enabled: true,
    business_phone: "+91 98200 11223",
    order_alerts_enabled: true,
    alert_phone: "+91 98200 11223",
    customer_emails_enabled: true,
  },
  payments: {
    razorpay_enabled: true,
    upi_cod_to_prepaid_enabled: true,
    upi_prepaid_discount_inr: 500,
    upi_id: "gevariya19-7@okhdfcbank",
    upi_payee_name: "Sanjay Gevariya",
    upi_qr_image_url: "/images/upi-qr-sanjay-gevariya.jpg",
    cod_enabled: true,
    cod_otp_required: true,
    cod_whatsapp_confirm_enabled: true,
  },
  couriers: {
    primary_provider: "shipmozo",
    shiprocket: {
      enabled: true,
      connected: true,
      account_label: "JIV Atelier Shiprocket Pro",
      tracking_url_template: "https://shiprocket.co/tracking/{awb}",
    },
    shipmozo: {
      enabled: true,
      connected: true,
      account_label: "JIV Shipmozo Surface & Air",
      tracking_url_template: "https://app.shipmozo.com/track-order?awb={awb}",
    },
    delhivery: {
      enabled: true,
      connected: true,
      account_label: "Delhivery Insured Air",
      tracking_url_template: "https://www.delhivery.com/track/package/{awb}",
    },
    bluedart: {
      enabled: true,
      connected: true,
      account_label: "BlueDart Priority Silk",
      tracking_url_template:
        "https://www.bluedart.com/tracking?trackFor=0&trackNo={awb}",
    },
  },
};

function mergeCourierAccount(
  raw: Partial<StoreCourierAccountConfig> | undefined,
  fallback: StoreCourierAccountConfig
): StoreCourierAccountConfig {
  return {
    enabled: typeof raw?.enabled === "boolean" ? raw.enabled : fallback.enabled,
    connected: typeof raw?.connected === "boolean" ? raw.connected : fallback.connected,
    account_label:
      typeof raw?.account_label === "string"
        ? raw.account_label
        : fallback.account_label,
    tracking_url_template:
      typeof raw?.tracking_url_template === "string" &&
      raw.tracking_url_template.trim().length > 0
        ? raw.tracking_url_template
        : fallback.tracking_url_template,
  };
}

export function mergeStoreConfigDefaults(
  config?: Partial<StoreConfig> | null
): StoreConfig {
  const base = DEFAULT_STORE_CONFIG;
  if (!config || typeof config !== "object") {
    return structuredClone(base);
  }

  const rawSections =
    Array.isArray(config.home_sections) && config.home_sections.length > 0
      ? config.home_sections.map((s) => ({ ...s }))
      : base.home_sections.map((s) => ({ ...s }));

  if (!rawSections.some((s) => s.id === "popular_categories")) {
    rawSections.splice(2, 0, {
      id: "popular_categories",
      label: "Popular Category Posters",
      enabled: true,
      order: 3,
    });
  }

  if (!rawSections.some((s) => s.id === "featured_sarees")) {
    rawSections.splice(3, 0, {
      id: "featured_sarees",
      label: "Home Sarees Showcase (Up to 25)",
      enabled: true,
      order: 4,
    });
  }

  if (!rawSections.some((s) => s.id === "occasion_curation")) {
    rawSections.push({
      id: "occasion_curation",
      label: "Curated by Occasion (Milestone Moments)",
      enabled: false,
      order: rawSections.length + 1,
    });
  }

  const normalizedSections = rawSections.map((s, idx) => ({
    ...s,
    order: typeof s.order === "number" ? s.order : idx + 1,
  }));

  return {
    home_sections: normalizedSections,
    popular_categories:
      Array.isArray(config.popular_categories) &&
      config.popular_categories.length > 0
        ? config.popular_categories.map((p, idx) => ({
            ...p,
            frameTint:
              typeof p.frameTint === "string" && /^#[0-9A-Fa-f]{6}$/.test(p.frameTint)
                ? p.frameTint
                : "#F3EADD",
            order: typeof p.order === "number" ? p.order : idx + 1,
          }))
        : base.popular_categories.map((p) => ({ ...p })),
    reels:
      Array.isArray(config.reels) && config.reels.length > 0
        ? config.reels.map((r) => ({ ...r }))
        : base.reels.map((r) => ({ ...r })),
    header_menu:
      Array.isArray(config.header_menu) && config.header_menu.length > 0
        ? config.header_menu.map((m) => ({ ...m }))
        : base.header_menu.map((m) => ({ ...m })),
    footer_social: {
      instagram:
        typeof config.footer_social?.instagram === "string"
          ? config.footer_social.instagram
          : base.footer_social.instagram,
      facebook:
        typeof config.footer_social?.facebook === "string"
          ? config.footer_social.facebook
          : base.footer_social.facebook,
      youtube:
        typeof config.footer_social?.youtube === "string"
          ? config.footer_social.youtube
          : base.footer_social.youtube,
      whatsapp:
        typeof config.footer_social?.whatsapp === "string"
          ? config.footer_social.whatsapp
          : base.footer_social.whatsapp,
    },
    seo: {
      meta_title:
        typeof config.seo?.meta_title === "string" &&
        config.seo.meta_title.trim().length > 0
          ? config.seo.meta_title
          : base.seo.meta_title,
      meta_description:
        typeof config.seo?.meta_description === "string" &&
        config.seo.meta_description.trim().length > 0
          ? config.seo.meta_description
          : base.seo.meta_description,
      og_image_url:
        typeof config.seo?.og_image_url === "string"
          ? config.seo.og_image_url
          : base.seo.og_image_url,
      robots_index:
        typeof config.seo?.robots_index === "boolean"
          ? config.seo.robots_index
          : base.seo.robots_index,
    },
    languages: {
      default_lang:
        typeof config.languages?.default_lang === "string" &&
        config.languages.default_lang.trim().length > 0
          ? config.languages.default_lang
          : base.languages.default_lang,
      enabled_languages:
        Array.isArray(config.languages?.enabled_languages) &&
        config.languages.enabled_languages.length > 0
          ? [...config.languages.enabled_languages]
          : [...base.languages.enabled_languages],
      show_switcher:
        typeof config.languages?.show_switcher === "boolean"
          ? config.languages.show_switcher
          : base.languages.show_switcher,
    },
    marketing: {
      meta_pixel_enabled:
        typeof config.marketing?.meta_pixel_enabled === "boolean"
          ? config.marketing.meta_pixel_enabled
          : base.marketing.meta_pixel_enabled,
      meta_pixel_id:
        typeof config.marketing?.meta_pixel_id === "string"
          ? config.marketing.meta_pixel_id
          : base.marketing.meta_pixel_id,
      meta_capi_enabled:
        typeof config.marketing?.meta_capi_enabled === "boolean"
          ? config.marketing.meta_capi_enabled
          : base.marketing.meta_capi_enabled,
      instagram_shop_enabled:
        typeof config.marketing?.instagram_shop_enabled === "boolean"
          ? config.marketing.instagram_shop_enabled
          : base.marketing.instagram_shop_enabled,
      google_shopping_enabled:
        typeof config.marketing?.google_shopping_enabled === "boolean"
          ? config.marketing.google_shopping_enabled
          : base.marketing.google_shopping_enabled,
      google_merchant_id:
        typeof config.marketing?.google_merchant_id === "string"
          ? config.marketing.google_merchant_id
          : base.marketing.google_merchant_id,
    },
    whatsapp: {
      broadcast_enabled:
        typeof config.whatsapp?.broadcast_enabled === "boolean"
          ? config.whatsapp.broadcast_enabled
          : base.whatsapp.broadcast_enabled,
      order_on_whatsapp_enabled:
        typeof config.whatsapp?.order_on_whatsapp_enabled === "boolean"
          ? config.whatsapp.order_on_whatsapp_enabled
          : base.whatsapp.order_on_whatsapp_enabled,
      business_phone:
        typeof config.whatsapp?.business_phone === "string"
          ? config.whatsapp.business_phone
          : base.whatsapp.business_phone,
      order_alerts_enabled:
        typeof config.whatsapp?.order_alerts_enabled === "boolean"
          ? config.whatsapp.order_alerts_enabled
          : base.whatsapp.order_alerts_enabled,
      alert_phone:
        typeof config.whatsapp?.alert_phone === "string"
          ? config.whatsapp.alert_phone
          : base.whatsapp.alert_phone,
      customer_emails_enabled:
        typeof config.whatsapp?.customer_emails_enabled === "boolean"
          ? config.whatsapp.customer_emails_enabled
          : base.whatsapp.customer_emails_enabled,
    },
    payments: {
      razorpay_enabled:
        typeof config.payments?.razorpay_enabled === "boolean"
          ? config.payments.razorpay_enabled
          : base.payments.razorpay_enabled,
      upi_cod_to_prepaid_enabled:
        typeof config.payments?.upi_cod_to_prepaid_enabled === "boolean"
          ? config.payments.upi_cod_to_prepaid_enabled
          : base.payments.upi_cod_to_prepaid_enabled,
      upi_prepaid_discount_inr:
        typeof config.payments?.upi_prepaid_discount_inr === "number" &&
        Number.isFinite(config.payments.upi_prepaid_discount_inr)
          ? config.payments.upi_prepaid_discount_inr
          : base.payments.upi_prepaid_discount_inr,
      upi_id:
        typeof config.payments?.upi_id === "string" &&
        config.payments.upi_id.trim()
          ? config.payments.upi_id.trim()
          : base.payments.upi_id,
      upi_payee_name:
        typeof config.payments?.upi_payee_name === "string" &&
        config.payments.upi_payee_name.trim()
          ? config.payments.upi_payee_name.trim()
          : base.payments.upi_payee_name,
      upi_qr_image_url:
        typeof config.payments?.upi_qr_image_url === "string" &&
        config.payments.upi_qr_image_url.trim()
          ? config.payments.upi_qr_image_url.trim()
          : base.payments.upi_qr_image_url,
      cod_enabled:
        typeof config.payments?.cod_enabled === "boolean"
          ? config.payments.cod_enabled
          : base.payments.cod_enabled,
      cod_otp_required:
        typeof config.payments?.cod_otp_required === "boolean"
          ? config.payments.cod_otp_required
          : base.payments.cod_otp_required,
      cod_whatsapp_confirm_enabled:
        typeof config.payments?.cod_whatsapp_confirm_enabled === "boolean"
          ? config.payments.cod_whatsapp_confirm_enabled
          : base.payments.cod_whatsapp_confirm_enabled,
    },
    couriers: {
      primary_provider:
        config.couriers?.primary_provider === "shipmozo" ||
        config.couriers?.primary_provider === "shiprocket" ||
        config.couriers?.primary_provider === "delhivery" ||
        config.couriers?.primary_provider === "bluedart"
          ? config.couriers.primary_provider
          : base.couriers.primary_provider,
      shiprocket: mergeCourierAccount(
        config.couriers?.shiprocket,
        base.couriers.shiprocket
      ),
      shipmozo: mergeCourierAccount(
        config.couriers?.shipmozo,
        base.couriers.shipmozo
      ),
      delhivery: mergeCourierAccount(
        config.couriers?.delhivery,
        base.couriers.delhivery
      ),
      bluedart: mergeCourierAccount(
        config.couriers?.bluedart,
        base.couriers.bluedart
      ),
    },
    store_profile: {
      logo_url:
        typeof config.store_profile?.logo_url === "string"
          ? config.store_profile.logo_url === "/images/jiv-fashion-logo.jpg"
            ? "/images/jiv-fashion-logo.png"
            : config.store_profile.logo_url
          : base.store_profile.logo_url,
      brand_name:
        typeof config.store_profile?.brand_name === "string" &&
        config.store_profile.brand_name.trim().length > 0
          ? config.store_profile.brand_name
          : base.store_profile.brand_name,
      brand_tagline:
        typeof config.store_profile?.brand_tagline === "string"
          ? config.store_profile.brand_tagline
          : base.store_profile.brand_tagline,
      brand_description:
        typeof config.store_profile?.brand_description === "string"
          ? config.store_profile.brand_description
          : base.store_profile.brand_description,
      legal_name:
        typeof config.store_profile?.legal_name === "string"
          ? config.store_profile.legal_name
          : base.store_profile.legal_name,
      gstin:
        typeof config.store_profile?.gstin === "string"
          ? config.store_profile.gstin
          : base.store_profile.gstin,
      hsn_code:
        typeof config.store_profile?.hsn_code === "string"
          ? config.store_profile.hsn_code
          : base.store_profile.hsn_code,
      address_line:
        typeof config.store_profile?.address_line === "string"
          ? config.store_profile.address_line
          : base.store_profile.address_line,
      city_state:
        typeof config.store_profile?.city_state === "string"
          ? config.store_profile.city_state
          : base.store_profile.city_state,
      pincode:
        typeof config.store_profile?.pincode === "string"
          ? config.store_profile.pincode
          : base.store_profile.pincode,
      support_email:
        typeof config.store_profile?.support_email === "string"
          ? config.store_profile.support_email
          : base.store_profile.support_email,
      support_phone:
        typeof config.store_profile?.support_phone === "string"
          ? config.store_profile.support_phone
          : base.store_profile.support_phone,
      business_hours:
        typeof config.store_profile?.business_hours === "string"
          ? config.store_profile.business_hours
          : base.store_profile.business_hours,
      copyright_text:
        typeof config.store_profile?.copyright_text === "string"
          ? config.store_profile.copyright_text
          : base.store_profile.copyright_text,
    },
    home_showcase: {
      eyebrow:
        typeof config.home_showcase?.eyebrow === "string"
          ? config.home_showcase.eyebrow
          : base.home_showcase.eyebrow,
      title:
        typeof config.home_showcase?.title === "string" &&
        config.home_showcase.title.trim().length > 0
          ? config.home_showcase.title
          : base.home_showcase.title,
      max_items:
        typeof config.home_showcase?.max_items === "number" &&
        Number.isFinite(config.home_showcase.max_items)
          ? Math.min(50, Math.max(1, Math.round(config.home_showcase.max_items)))
          : base.home_showcase.max_items,
    },
  };
}

export function withSiteSettingsDefaults(
  raw?: Partial<SiteSettings> | null
): SiteSettings {
  if (!raw) {
    return {
      ...SEED_SITE_SETTINGS,
      exchange_policy: mergeExchangePolicyDefaults(
        SEED_SITE_SETTINGS.exchange_policy
      ),
      store_config: mergeStoreConfigDefaults(SEED_SITE_SETTINGS.store_config),
    };
  }

  return {
    ...SEED_SITE_SETTINGS,
    ...raw,
    exchange_policy: mergeExchangePolicyDefaults(raw.exchange_policy),
    store_config: mergeStoreConfigDefaults(raw.store_config),
  };
}

export const SEED_SITE_SETTINGS: SiteSettings = {
  id: "global",
  active_theme_id: "default",
  announcement_text:
    "Complimentary insured pan-India courier & custom muslin heirloom storage on orders above ₹15,000",
  hero_headline: "Woven in Gold. Draped in Heritage.",
  hero_subheadline:
    "Heirloom Katan Banarasi, Temple Kanjeevaram & Hand-Painted Organza couture crafted by fifth-generation master karigars.",
  hero_media_url:
    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1800&q=85",
  free_shipping_threshold_inr: 15000,
  fall_pico_fee_inr: 750,
  blouse_stitching_fee_inr: 2800,
  exchange_policy: DEFAULT_EXCHANGE_POLICY,
  store_config: DEFAULT_STORE_CONFIG,
  updated_at: "2026-12-01T10:00:00.000Z",
};

export const SEED_COLLECTIONS: Collection[] = [
  {
    id: "col-bridal",
    slug: "bridal",
    name: "Bridal Trousseau",
    subtitle: "The Pheras & Sindoor Edit",
    description:
      "Handwoven bridal Katan and real-zari Kanjeevaram heirloom drapes designed to pass across generations.",
    hero_image:
      "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1400&q=85",
    display_order: 1,
    is_featured: true,
    created_at: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "col-banarasi",
    slug: "banarasi",
    name: "Kadhua Banarasi",
    subtitle: "Varanasi Handloom Guild",
    description:
      "Intricate kadhua brocade and Jangla motifs woven over 240 loom hours in pure mulberry silk.",
    hero_image:
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1400&q=85",
    display_order: 2,
    is_featured: true,
    created_at: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "col-kanjeevaram",
    slug: "kanjeevaram",
    name: "Temple Kanjeevaram",
    subtitle: "Korvai & Pure Mulberry",
    description:
      "Three-shuttle korvai borders in deep temple hues and luminous antique gold zari.",
    hero_image:
      "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1400&q=85",
    display_order: 3,
    is_featured: true,
    created_at: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "col-organza",
    slug: "organza",
    name: "Hand-Painted Organza",
    subtitle: "Featherweight Couture",
    description:
      "Translucent mulberry organza finished with hand-scalloped zardozi and botanical brushwork.",
    hero_image:
      "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1400&q=85",
    display_order: 4,
    is_featured: true,
    created_at: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "col-party-wear",
    slug: "party-wear",
    name: "Soirée & Cocktail",
    subtitle: "Luminous Tissue & Sequin",
    description:
      "Liquid tissue silk and tonal micro-sequin drapes sculpted for evening receptions.",
    hero_image:
      "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1400&q=85",
    display_order: 5,
    is_featured: true,
    created_at: "2026-11-01T00:00:00.000Z",
  },
];

export const SEED_PRODUCTS: Product[] = [
  {
    id: "prod-1",
    slug: "maharani-kadhua-banarasi-katan",
    title: "Maharani Kadhua Banarasi Katan",
    subtitle: "Pure Mulberry Silk • Shikargah & Jangla Zari",
    description:
      "Woven over 280 artisan hours in Varanasi using pure two-ply mulberry katan silk and tested silver-gold zari. Features an heirloom shikargah pallu and scalloped kadhua border that drapes with effortless regal structure.",
    collection_id: "col-bridal",
    collection_slug: "bridal",
    collection_name: "Bridal Trousseau",
    fabric: "100% Pure Katan Mulberry Silk",
    weave_origin: "Varanasi, Uttar Pradesh",
    zari_grade: "2G Pure Silver-Dipped Antique Zari",
    length_meters: 5.5,
    blouse_included: true,
    blouse_length_meters: 0.95,
    care_instructions:
      "Dry Clean Only. Air out in shade after wear and wrap in unbleached cotton muslin.",
    hsn_code: "5007",
    gst_rate_percent: 5,
    base_price_inr: 68500,
    compare_at_price_inr: 76000,
    is_featured: true,
    is_bridal_couture: true,
    is_active: true,
    rating_avg: 4.95,
    review_count: 24,
    fabric_stories: [
      {
        title: "The Antique Zari Border",
        subtitle: "2G Silver-Core Gold Thread",
        description:
          "Hand-beaten metallic zari twisted around pure silk core for a muted heirloom sheen that never tarnishes.",
        image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=85",
      },
      {
        title: "Kadhua Pallu Weave",
        subtitle: "Zero Floating Threads",
        description:
          "Each floral motif is interlocked individually on the pit loom—leaving the reverse face completely snag-free.",
        image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&q=85",
      },
      {
        title: "Two-Ply Katan Silk",
        subtitle: "Luminous Breathable Drape",
        description:
          "High-twist mulberry filaments give crisp pleats that hold cleanly through long bridal ceremonies.",
        image:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1200&q=85",
      },
      {
        title: "Bespoke Brocade Blouse",
        subtitle: "0.95m Unstitched Silk Piece",
        description:
          "Paired with a coordinated butidar brocade blouse length ready for custom atelier tailoring.",
        image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    variants: [
      {
        id: "var-1-maroon",
        product_id: "prod-1",
        sku: "JIV-BNR-001-MRN",
        color_name: "Sindoor Maroon",
        color_hex: "#4A0E1C",
        price_inr: 68500,
        compare_at_price_inr: 76000,
        cogs_inr: 38200,
        stock_qty: 6,
        primary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        detail_images: [
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
        ],
        preview_video_url: null,
        is_default: true,
      },
      {
        id: "var-1-emerald",
        product_id: "prod-1",
        sku: "JIV-BNR-001-EMR",
        color_name: "Panna Emerald",
        color_hex: "#164A37",
        price_inr: 68500,
        compare_at_price_inr: 76000,
        cogs_inr: 38200,
        stock_qty: 4,
        primary_image:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: false,
      },
      {
        id: "var-1-gold",
        product_id: "prod-1",
        sku: "JIV-BNR-001-GLD",
        color_name: "Kundan Champagne",
        color_hex: "#C9A24D",
        price_inr: 71500,
        compare_at_price_inr: 79000,
        cogs_inr: 39800,
        stock_qty: 3,
        primary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: false,
      },
    ],
    created_at: "2026-11-05T00:00:00.000Z",
    updated_at: "2026-11-28T00:00:00.000Z",
  },
  {
    id: "prod-2",
    slug: "kanchipuram-korvai-temple-silk",
    title: "Kanchipuram Korvai Temple Silk",
    subtitle: "Hand-Interlocked Border • Rudraksha & Mayil Chakram",
    description:
      "Master-woven in Kanchipuram with three-shuttle korvai joining that binds a rich temple border seamlessly to a luminous mulberry body.",
    collection_id: "col-kanjeevaram",
    collection_slug: "kanjeevaram",
    collection_name: "Temple Kanjeevaram",
    fabric: "Heavy Three-Ply Mulberry Silk",
    weave_origin: "Kanchipuram, Tamil Nadu",
    zari_grade: "Pure Korvai Gold Zari",
    length_meters: 5.5,
    blouse_included: true,
    blouse_length_meters: 0.9,
    care_instructions: "Dry Clean Only. Refold every 3 months to preserve zari.",
    hsn_code: "5007",
    gst_rate_percent: 5,
    base_price_inr: 54000,
    compare_at_price_inr: 59500,
    is_featured: true,
    is_bridal_couture: true,
    is_active: true,
    rating_avg: 4.92,
    review_count: 19,
    fabric_stories: [],
    variants: [
      {
        id: "var-2-crimson",
        product_id: "prod-2",
        sku: "JIV-KNJ-002-CRM",
        color_name: "Kumkum Crimson",
        color_hex: "#7B1626",
        price_inr: 54000,
        compare_at_price_inr: 59500,
        cogs_inr: 31000,
        stock_qty: 7,
        primary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: true,
      },
      {
        id: "var-2-indigo",
        product_id: "prod-2",
        sku: "JIV-KNJ-002-IND",
        color_name: "Neelam Midnight",
        color_hex: "#192647",
        price_inr: 54000,
        compare_at_price_inr: null,
        cogs_inr: 31000,
        stock_qty: 5,
        primary_image:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: false,
      },
    ],
    created_at: "2026-11-07T00:00:00.000Z",
    updated_at: "2026-11-28T00:00:00.000Z",
  },
  {
    id: "prod-3",
    slug: "gulbahar-handpainted-organza",
    title: "Gulbahar Hand-Painted Organza",
    subtitle: "Pure Silk Organza • Cutdana & Gota Scallops",
    description:
      "Ethereal hand-painted rosewood florals layered over gossamer mulberry organza, framed with hand-embroidered antique cutdana scallops.",
    collection_id: "col-organza",
    collection_slug: "organza",
    collection_name: "Hand-Painted Organza",
    fabric: "Pure Mulberry Silk Organza",
    weave_origin: "Jaipur & Kolkata Atelier",
    zari_grade: "Hand-Embroidered Antique Kasab & Cutdana",
    length_meters: 5.5,
    blouse_included: true,
    blouse_length_meters: 0.9,
    care_instructions: "Steam press on low heat from reverse; Dry Clean Only.",
    hsn_code: "5007",
    gst_rate_percent: 5,
    base_price_inr: 28500,
    compare_at_price_inr: 32000,
    is_featured: true,
    is_bridal_couture: false,
    is_active: true,
    rating_avg: 4.88,
    review_count: 31,
    fabric_stories: [],
    variants: [
      {
        id: "var-3-blush",
        product_id: "prod-3",
        sku: "JIV-ORG-003-BLS",
        color_name: "Silk Blush",
        color_hex: "#E6C7BE",
        price_inr: 28500,
        compare_at_price_inr: 32000,
        cogs_inr: 14200,
        stock_qty: 11,
        primary_image:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: true,
      },
      {
        id: "var-3-ivory",
        product_id: "prod-3",
        sku: "JIV-ORG-003-IVR",
        color_name: "Warm Ivory",
        color_hex: "#F2E8D5",
        price_inr: 28500,
        compare_at_price_inr: null,
        cogs_inr: 14200,
        stock_qty: 8,
        primary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: false,
      },
    ],
    created_at: "2026-11-10T00:00:00.000Z",
    updated_at: "2026-11-28T00:00:00.000Z",
  },
  {
    id: "prod-4",
    slug: "noor-zari-tissue-soiree",
    title: "Noor Crushed Zari Tissue",
    subtitle: "Liquid Gold Tissue Silk • Hand-Knotted Tassels",
    description:
      "Fluid metallic tissue woven with ultra-fine silk warp and gold-toned weft that catches candlelight effortlessly at cocktail receptions.",
    collection_id: "col-party-wear",
    collection_slug: "party-wear",
    collection_name: "Soirée & Cocktail",
    fabric: "Silk Tissue Brocade",
    weave_origin: "Chanderi & Varanasi",
    zari_grade: "Molten Champagne Lurex-Zari",
    length_meters: 5.5,
    blouse_included: true,
    blouse_length_meters: 0.9,
    care_instructions: "Dry Clean Only. Avoid direct perfume spray on zari.",
    hsn_code: "5007",
    gst_rate_percent: 5,
    base_price_inr: 34500,
    compare_at_price_inr: 38500,
    is_featured: true,
    is_bridal_couture: false,
    is_active: true,
    rating_avg: 4.9,
    review_count: 15,
    fabric_stories: [],
    variants: [
      {
        id: "var-4-champagne",
        product_id: "prod-4",
        sku: "JIV-TIS-004-CHM",
        color_name: "Molten Gold",
        color_hex: "#C9A24D",
        price_inr: 34500,
        compare_at_price_inr: 38500,
        cogs_inr: 17800,
        stock_qty: 9,
        primary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: true,
      },
      {
        id: "var-4-obsidian",
        product_id: "prod-4",
        sku: "JIV-TIS-004-OBS",
        color_name: "Obsidian Wine",
        color_hex: "#2D1821",
        price_inr: 35500,
        compare_at_price_inr: null,
        cogs_inr: 18400,
        stock_qty: 5,
        primary_image:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: false,
      },
    ],
    created_at: "2026-11-12T00:00:00.000Z",
    updated_at: "2026-11-28T00:00:00.000Z",
  },
  {
    id: "prod-5",
    slug: "shahi-jangla-meenakari-banarasi",
    title: "Shahi Jangla Meenakari Banarasi",
    subtitle: "Resham & Gold Meenakari • Heritage Loom",
    description:
      "Rich jewel-toned meenakari resham accents nestled inside an all-over gold jangla trellis on pure Banarasi georgette-silk.",
    collection_id: "col-banarasi",
    collection_slug: "banarasi",
    collection_name: "Kadhua Banarasi",
    fabric: "Pure Khaddi Georgette Silk",
    weave_origin: "Varanasi, Uttar Pradesh",
    zari_grade: "Antique Gold & Resham Meenakari",
    length_meters: 5.5,
    blouse_included: true,
    blouse_length_meters: 0.9,
    care_instructions: "Dry Clean Only.",
    hsn_code: "5007",
    gst_rate_percent: 5,
    base_price_inr: 46500,
    compare_at_price_inr: 51000,
    is_featured: true,
    is_bridal_couture: true,
    is_active: true,
    rating_avg: 4.94,
    review_count: 14,
    fabric_stories: [],
    variants: [
      {
        id: "var-5-plum",
        product_id: "prod-5",
        sku: "JIV-BNR-005-PLM",
        color_name: "Jamun Plum",
        color_hex: "#4A153B",
        price_inr: 46500,
        compare_at_price_inr: 51000,
        cogs_inr: 25400,
        stock_qty: 6,
        primary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: true,
      },
      {
        id: "var-5-ruby",
        product_id: "prod-5",
        sku: "JIV-BNR-005-RBY",
        color_name: "Rani Ruby",
        color_hex: "#8F1D42",
        price_inr: 46500,
        compare_at_price_inr: null,
        cogs_inr: 25400,
        stock_qty: 4,
        primary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: false,
      },
    ],
    created_at: "2026-11-15T00:00:00.000Z",
    updated_at: "2026-11-28T00:00:00.000Z",
  },
  {
    id: "prod-6",
    slug: "devika-pastel-kanjeevaram-brocade",
    title: "Devika Pastel Kanjeevaram",
    subtitle: "Almond Ivory & Rose Gold Zari • Morning Muhurtham",
    description:
      "A luminous departure from heavy bridal reds—handwoven almond ivory silk kissed with rose-gold temple motifs for sunlit ceremonies.",
    collection_id: "col-kanjeevaram",
    collection_slug: "kanjeevaram",
    collection_name: "Temple Kanjeevaram",
    fabric: "Pure Mulberry Zari Silk",
    weave_origin: "Kanchipuram, Tamil Nadu",
    zari_grade: "Rose-Gold Silver Zari",
    length_meters: 5.5,
    blouse_included: true,
    blouse_length_meters: 0.9,
    care_instructions: "Dry Clean Only.",
    hsn_code: "5007",
    gst_rate_percent: 5,
    base_price_inr: 59000,
    compare_at_price_inr: 64000,
    is_featured: true,
    is_bridal_couture: true,
    is_active: true,
    rating_avg: 4.97,
    review_count: 11,
    fabric_stories: [],
    variants: [
      {
        id: "var-6-almond",
        product_id: "prod-6",
        sku: "JIV-KNJ-006-ALM",
        color_name: "Almond Ivory",
        color_hex: "#EFE6D8",
        price_inr: 59000,
        compare_at_price_inr: 64000,
        cogs_inr: 33400,
        stock_qty: 5,
        primary_image:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
        secondary_image:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
        detail_images: [],
        preview_video_url: null,
        is_default: true,
      },
    ],
    created_at: "2026-11-18T00:00:00.000Z",
    updated_at: "2026-11-28T00:00:00.000Z",
  },
];

export const SEED_COUPONS: Coupon[] = [
  {
    id: "cpn-1",
    code: "JIVHERITAGE10",
    description: "10% Privilege on Heritage Handlooms (up to ₹8,000)",
    discount_type: "percent",
    discount_value: 10,
    min_order_inr: 20000,
    max_discount_inr: 8000,
    usage_limit: 500,
    used_count: 42,
    is_active: true,
    expires_at: "2027-03-31T23:59:59.000Z",
  },
  {
    id: "cpn-2",
    code: "BRIDAL5000",
    description: "₹5,000 off on Bridal Trousseau orders above ₹50,000",
    discount_type: "flat",
    discount_value: 5000,
    min_order_inr: 50000,
    max_discount_inr: 5000,
    usage_limit: 200,
    used_count: 19,
    is_active: true,
    expires_at: "2027-03-31T23:59:59.000Z",
  },
];

export const SEED_REVIEWS: Review[] = [
  {
    id: "rev-1",
    product_id: "prod-1",
    user_name: "Ananya Singhania",
    city: "New Delhi",
    rating: 5,
    title: "An absolute heirloom for my pheras",
    comment:
      "The antique zari has the most regal muted glow in person—nothing gaudy, pure old-world Varanasi craftsmanship. Arrived in a cedar-scented muslin wrap.",
    verified_purchase: true,
    created_at: "2026-11-22T12:00:00.000Z",
  },
  {
    id: "rev-2",
    product_id: "prod-1",
    user_name: "Meera Deshmukh",
    city: "Mumbai",
    rating: 5,
    title: "Impeccable fall & pico finishing",
    comment:
      "Opted for the custom fall and pico service—every stitch was invisible and the drape fell like poetry.",
    verified_purchase: true,
    created_at: "2026-11-29T16:30:00.000Z",
  },
];

export const SEED_ORDERS: Order[] = [
  {
    id: "ord-1001",
    order_number: "JIV-2026-1001",
    user_id: null,
    customer_name: "Kavya Malhotra",
    customer_email: "kavya.m@example.com",
    customer_phone: "+91 98111 44556",
    shipping_address: {
      full_name: "Kavya Malhotra",
      email: "kavya.m@example.com",
      phone: "+91 98111 44556",
      line1: "14 Jor Bagh Road",
      city: "New Delhi",
      state: "Delhi",
      pincode: "110003",
      country: "India",
    },
    subtotal_inr: 68500,
    customization_total_inr: 750,
    discount_inr: 5000,
    coupon_code: "BRIDAL5000",
    shipping_fee_inr: 0,
    taxable_value_inr: 61190,
    cgst_inr: 0,
    sgst_inr: 0,
    igst_inr: 3060,
    total_inr: 64250,
    razorpay_order_id: "order_jiv_seed_1001",
    razorpay_payment_id: "pay_jiv_seed_1001",
    payment_method: "razorpay",
    cod_confirmation_status: null,
    payment_status: "captured",
    order_status: "shipped",
    items: [
      {
        id: "oi-1001",
        order_id: "ord-1001",
        product_id: "prod-1",
        variant_id: "var-1-maroon",
        title: "Maharani Kadhua Banarasi Katan",
        color_name: "Sindoor Maroon",
        sku: "JIV-BNR-001-MRN",
        quantity: 1,
        unit_price_inr: 68500,
        unit_cogs_inr: 38200,
        fall_pico_added: true,
        blouse_stitching_added: false,
        customization_fee_inr: 750,
        gst_rate_percent: 5,
        line_total_inr: 69250,
        image_url:
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80",
      },
    ],
    shipment: {
      id: "shp-1001",
      order_id: "ord-1001",
      provider: "shiprocket",
      shipment_id: "SR-908812",
      awb_code: "BLUEDART7749201",
      courier_name: "BlueDart Air Express (Insured)",
      tracking_url: "https://shiprocket.co/tracking/BLUEDART7749201",
      shipping_cost_inr: 420,
      status: "in_transit",
      estimated_delivery: "2026-12-08",
      updated_at: "2026-12-04T11:00:00.000Z",
    },
    created_at: "2026-12-02T14:20:00.000Z",
    updated_at: "2026-12-04T11:00:00.000Z",
  },
  {
    id: "ord-1002",
    order_number: "JIV-2026-1002",
    user_id: null,
    customer_name: "Rhea Kulkarni",
    customer_email: "rhea.k@example.com",
    customer_phone: "+91 98204 77889",
    shipping_address: {
      full_name: "Rhea Kulkarni",
      email: "rhea.k@example.com",
      phone: "+91 98204 77889",
      line1: "702 Seaface Residency, Worli",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400018",
      country: "India",
    },
    subtotal_inr: 54000,
    customization_total_inr: 3550,
    discount_inr: 0,
    coupon_code: null,
    shipping_fee_inr: 0,
    taxable_value_inr: 54810,
    cgst_inr: 1370,
    sgst_inr: 1370,
    igst_inr: 0,
    total_inr: 57550,
    razorpay_order_id: "order_jiv_seed_1002",
    razorpay_payment_id: "pay_jiv_seed_1002",
    payment_method: "razorpay",
    cod_confirmation_status: null,
    payment_status: "captured",
    order_status: "delivered",
    items: [
      {
        id: "oi-1002",
        order_id: "ord-1002",
        product_id: "prod-2",
        variant_id: "var-2-crimson",
        title: "Kanchipuram Korvai Temple Silk",
        color_name: "Kumkum Crimson",
        sku: "JIV-KNJ-002-CRM",
        quantity: 1,
        unit_price_inr: 54000,
        unit_cogs_inr: 31000,
        fall_pico_added: true,
        blouse_stitching_added: true,
        customization_fee_inr: 3550,
        gst_rate_percent: 5,
        line_total_inr: 57550,
        image_url:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80",
      },
    ],
    shipment: {
      id: "shp-1002",
      order_id: "ord-1002",
      provider: "shiprocket",
      shipment_id: "SR-908401",
      awb_code: "DLV44501928",
      courier_name: "Delhivery Priority Air",
      tracking_url: "https://shiprocket.co/tracking/DLV44501928",
      shipping_cost_inr: 360,
      status: "delivered",
      estimated_delivery: "2026-11-30",
      updated_at: "2026-11-30T17:45:00.000Z",
    },
    created_at: "2026-11-26T09:15:00.000Z",
    updated_at: "2026-11-30T17:45:00.000Z",
  },
  {
    id: "ord-1003",
    order_number: "JIV-2026-1003",
    user_id: null,
    customer_name: "Niharika Rao",
    customer_email: "niharika.r@example.com",
    customer_phone: "+91 99001 23456",
    shipping_address: {
      full_name: "Niharika Rao",
      email: "niharika.r@example.com",
      phone: "+91 99001 23456",
      line1: "42 Indiranagar 100ft Road",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      country: "India",
    },
    subtotal_inr: 28500,
    customization_total_inr: 750,
    discount_inr: 2925,
    coupon_code: "JIVHERITAGE10",
    shipping_fee_inr: 0,
    taxable_value_inr: 25071,
    cgst_inr: 0,
    sgst_inr: 0,
    igst_inr: 1254,
    total_inr: 26325,
    razorpay_order_id: "order_jiv_seed_1003",
    razorpay_payment_id: "pay_jiv_seed_1003",
    payment_method: "upi_prepaid",
    cod_confirmation_status: null,
    payment_status: "captured",
    order_status: "confirmed",
    items: [
      {
        id: "oi-1003",
        order_id: "ord-1003",
        product_id: "prod-3",
        variant_id: "var-3-blush",
        title: "Gulbahar Hand-Painted Organza",
        color_name: "Silk Blush",
        sku: "JIV-ORG-003-BLS",
        quantity: 1,
        unit_price_inr: 28500,
        unit_cogs_inr: 14200,
        fall_pico_added: true,
        blouse_stitching_added: false,
        customization_fee_inr: 750,
        gst_rate_percent: 5,
        line_total_inr: 29250,
        image_url:
          "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
      },
    ],
    shipment: null,
    created_at: "2026-12-05T08:10:00.000Z",
    updated_at: "2026-12-05T08:15:00.000Z",
  },
  {
    id: "ord-1004",
    order_number: "JIV-2026-1004",
    user_id: null,
    customer_name: "Ishita Chatterjee",
    customer_email: "ishita.c@example.com",
    customer_phone: "+91 98301 66712",
    shipping_address: {
      full_name: "Ishita Chatterjee",
      email: "ishita.c@example.com",
      phone: "+91 98301 66712",
      line1: "28 Ballygunge Circular Road",
      city: "Kolkata",
      state: "West Bengal",
      pincode: "700019",
      country: "India",
    },
    subtotal_inr: 34500,
    customization_total_inr: 0,
    discount_inr: 0,
    coupon_code: null,
    shipping_fee_inr: 0,
    taxable_value_inr: 32857,
    cgst_inr: 0,
    sgst_inr: 0,
    igst_inr: 1643,
    total_inr: 34500,
    razorpay_order_id: null,
    razorpay_payment_id: null,
    payment_method: "cod",
    cod_confirmation_status: "pending",
    payment_status: "pending",
    order_status: "pending",
    items: [
      {
        id: "oi-1004",
        order_id: "ord-1004",
        product_id: "prod-4",
        variant_id: "var-4-champagne",
        title: "Noor Crushed Zari Tissue",
        color_name: "Molten Gold",
        sku: "JIV-TIS-004-CHM",
        quantity: 1,
        unit_price_inr: 34500,
        unit_cogs_inr: 17800,
        fall_pico_added: false,
        blouse_stitching_added: false,
        customization_fee_inr: 0,
        gst_rate_percent: 5,
        line_total_inr: 34500,
        image_url:
          "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80",
      },
    ],
    shipment: null,
    created_at: "2026-12-06T09:30:00.000Z",
    updated_at: "2026-12-06T09:30:00.000Z",
  },
];

export const SEED_LEDGER: AccountingLedgerEntry[] = [
  {
    id: "led-1",
    entry_date: "2026-11-26",
    order_id: "ord-1002",
    order_number: "JIV-2026-1002",
    entry_type: "sale_revenue",
    category: "Retail Sales (Intrastate MH)",
    description: "Order JIV-2026-1002 — Kanchipuram Korvai + Tailoring",
    credit_inr: 57550,
    debit_inr: 0,
    gst_component_inr: 2740,
    payment_mode: "razorpay",
    reconciled: true,
    created_at: "2026-11-26T09:16:00.000Z",
  },
  {
    id: "led-2",
    entry_date: "2026-11-26",
    order_id: "ord-1002",
    order_number: "JIV-2026-1002",
    entry_type: "payment_gateway_fee",
    category: "Razorpay MDR (2% + GST)",
    description: "Gateway settlement fee on JIV-2026-1002",
    credit_inr: 0,
    debit_inr: 1358,
    gst_component_inr: 207,
    payment_mode: "razorpay",
    reconciled: true,
    created_at: "2026-11-26T09:16:00.000Z",
  },
  {
    id: "led-3",
    entry_date: "2026-11-26",
    order_id: "ord-1002",
    order_number: "JIV-2026-1002",
    entry_type: "cogs_inventory",
    category: "Cost of Goods Sold",
    description: "Handloom weave cost — JIV-KNJ-002-CRM",
    credit_inr: 0,
    debit_inr: 31000,
    gst_component_inr: 0,
    payment_mode: "internal",
    reconciled: true,
    created_at: "2026-11-26T09:16:00.000Z",
  },
  {
    id: "led-4",
    entry_date: "2026-12-02",
    order_id: "ord-1001",
    order_number: "JIV-2026-1001",
    entry_type: "sale_revenue",
    category: "Retail Sales (Interstate DL)",
    description: "Order JIV-2026-1001 — Maharani Banarasi Katan",
    credit_inr: 64250,
    debit_inr: 0,
    gst_component_inr: 3060,
    payment_mode: "razorpay",
    reconciled: true,
    created_at: "2026-12-02T14:21:00.000Z",
  },
  {
    id: "led-5",
    entry_date: "2026-12-02",
    order_id: "ord-1001",
    order_number: "JIV-2026-1001",
    entry_type: "payment_gateway_fee",
    category: "Razorpay MDR (2% + GST)",
    description: "Gateway settlement fee on JIV-2026-1001",
    credit_inr: 0,
    debit_inr: 1516,
    gst_component_inr: 231,
    payment_mode: "razorpay",
    reconciled: true,
    created_at: "2026-12-02T14:21:00.000Z",
  },
  {
    id: "led-6",
    entry_date: "2026-12-02",
    order_id: "ord-1001",
    order_number: "JIV-2026-1001",
    entry_type: "cogs_inventory",
    category: "Cost of Goods Sold",
    description: "Handloom weave cost — JIV-BNR-001-MRN",
    credit_inr: 0,
    debit_inr: 38200,
    gst_component_inr: 0,
    payment_mode: "internal",
    reconciled: true,
    created_at: "2026-12-02T14:21:00.000Z",
  },
  {
    id: "led-7",
    entry_date: "2026-12-05",
    order_id: "ord-1003",
    order_number: "JIV-2026-1003",
    entry_type: "sale_revenue",
    category: "Retail Sales (Interstate KA)",
    description: "Order JIV-2026-1003 — Gulbahar Organza",
    credit_inr: 26325,
    debit_inr: 0,
    gst_component_inr: 1254,
    payment_mode: "razorpay",
    reconciled: false,
    created_at: "2026-12-05T08:11:00.000Z",
  },
  {
    id: "led-8",
    entry_date: "2026-12-05",
    order_id: "ord-1003",
    order_number: "JIV-2026-1003",
    entry_type: "cogs_inventory",
    category: "Cost of Goods Sold",
    description: "Atelier print & embroidery cost — JIV-ORG-003-BLS",
    credit_inr: 0,
    debit_inr: 14200,
    gst_component_inr: 0,
    payment_mode: "internal",
    reconciled: false,
    created_at: "2026-12-05T08:11:00.000Z",
  },
];

export const SEED_EXPENSES: BusinessExpense[] = [
  {
    id: "exp-1",
    expense_date: "2026-11-28",
    vendor_name: "Haji Ismail Handloom Guild (Varanasi)",
    category: "Weaver / Karigar Payout",
    invoice_number: "VNS-2026-881",
    amount_inr: 112000,
    gst_input_credit_inr: 5600,
    status: "paid",
    notes: "Batch settlement for 3 Kadhua Katan bridal looms",
    created_at: "2026-11-28T10:00:00.000Z",
  },
  {
    id: "exp-2",
    expense_date: "2026-12-01",
    vendor_name: "Heritage Muslin & Rigid Box Co.",
    category: "Packaging & Luxury Boxes",
    invoice_number: "PKG-4490",
    amount_inr: 18500,
    gst_input_credit_inr: 3330,
    status: "paid",
    notes: "100 custom gold-foiled heirloom keepsake boxes + cedar bags",
    created_at: "2026-12-01T15:00:00.000Z",
  },
  {
    id: "exp-3",
    expense_date: "2026-12-03",
    vendor_name: "Aether Editorial Studios",
    category: "Marketing & Lookbook Shoot",
    invoice_number: "AES-119",
    amount_inr: 24000,
    gst_input_credit_inr: 4320,
    status: "pending_approval",
    notes: "Winter Bridal Lookbook campaign film & macro photography",
    created_at: "2026-12-03T12:00:00.000Z",
  },
];

export const SEED_ANALYTICS_EVENTS: AnalyticsEvent[] = [
  // Last 7 days (Dec 1 – Dec 6, 2026)
  {
    id: "evt-1",
    event_type: "page_view",
    product_id: null,
    collection_slug: "bridal",
    session_id: "sess-a1",
    revenue_inr: 0,
    utm_source: "instagram",
    utm_medium: "paid_social",
    utm_campaign: "bridal_trousseau_dec",
    click_id: "fbclid_IwAR3x9K2mQ",
    referrer: "https://l.instagram.com/",
    metadata: {
      path: "/",
      utm_source: "instagram",
      utm_medium: "paid_social",
      utm_campaign: "bridal_trousseau_dec",
      click_id: "fbclid_IwAR3x9K2mQ",
      referrer: "https://l.instagram.com/",
    },
    created_at: "2026-12-05T07:00:00.000Z",
  },
  {
    id: "evt-2",
    event_type: "product_view",
    product_id: "prod-1",
    collection_slug: "bridal",
    session_id: "sess-a1",
    revenue_inr: 0,
    utm_source: "instagram",
    utm_medium: "paid_social",
    utm_campaign: "bridal_trousseau_dec",
    click_id: "fbclid_IwAR3x9K2mQ",
    referrer: "https://l.instagram.com/",
    metadata: {
      utm_source: "instagram",
      utm_medium: "paid_social",
      utm_campaign: "bridal_trousseau_dec",
      click_id: "fbclid_IwAR3x9K2mQ",
    },
    created_at: "2026-12-05T07:02:00.000Z",
  },
  {
    id: "evt-3",
    event_type: "add_to_bag",
    product_id: "prod-1",
    collection_slug: "bridal",
    session_id: "sess-a1",
    revenue_inr: 68500,
    utm_source: "instagram",
    utm_medium: "paid_social",
    utm_campaign: "bridal_trousseau_dec",
    click_id: "fbclid_IwAR3x9K2mQ",
    referrer: "https://l.instagram.com/",
    metadata: {
      utm_source: "instagram",
      utm_medium: "paid_social",
      utm_campaign: "bridal_trousseau_dec",
    },
    created_at: "2026-12-05T07:04:00.000Z",
  },
  {
    id: "evt-4",
    event_type: "purchase",
    product_id: "prod-1",
    collection_slug: "bridal",
    session_id: "sess-a1",
    revenue_inr: 64250,
    utm_source: "instagram",
    utm_medium: "paid_social",
    utm_campaign: "bridal_trousseau_dec",
    click_id: "fbclid_IwAR3x9K2mQ",
    referrer: "https://l.instagram.com/",
    metadata: {
      order_number: "JIV-2026-1001",
      utm_source: "instagram",
      utm_medium: "paid_social",
      utm_campaign: "bridal_trousseau_dec",
      click_id: "fbclid_IwAR3x9K2mQ",
    },
    created_at: "2026-12-02T14:20:00.000Z",
  },
  {
    id: "evt-6",
    event_type: "purchase",
    product_id: "prod-3",
    collection_slug: "organza",
    session_id: "sess-c3",
    revenue_inr: 26325,
    utm_source: "google",
    utm_medium: "cpc",
    utm_campaign: "organza_couture_search",
    click_id: "gclid_Cj0KCQiA7f2b",
    referrer: "https://www.google.com/",
    metadata: {
      order_number: "JIV-2026-1003",
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "organza_couture_search",
      click_id: "gclid_Cj0KCQiA7f2b",
      referrer: "https://www.google.com/",
    },
    created_at: "2026-12-05T08:10:00.000Z",
  },
  {
    id: "evt-7",
    event_type: "page_view",
    product_id: null,
    collection_slug: "party-wear",
    session_id: "sess-d4",
    revenue_inr: 0,
    utm_source: "whatsapp",
    utm_medium: "broadcast",
    utm_campaign: "vip_winter_soiree",
    referrer: "https://wa.me/",
    metadata: {
      path: "/collections/party-wear",
      utm_source: "whatsapp",
      utm_medium: "broadcast",
      utm_campaign: "vip_winter_soiree",
      referrer: "https://wa.me/",
    },
    created_at: "2026-12-06T09:12:00.000Z",
  },
  {
    id: "evt-8",
    event_type: "begin_checkout",
    product_id: "prod-4",
    collection_slug: "party-wear",
    session_id: "sess-d4",
    revenue_inr: 34500,
    utm_source: "whatsapp",
    utm_medium: "broadcast",
    utm_campaign: "vip_winter_soiree",
    referrer: "https://wa.me/",
    metadata: {
      utm_source: "whatsapp",
      utm_medium: "broadcast",
      utm_campaign: "vip_winter_soiree",
    },
    created_at: "2026-12-06T09:24:00.000Z",
  },
  // 8 – 30 days ago (Nov 10 – Nov 29, 2026)
  {
    id: "evt-5",
    event_type: "purchase",
    product_id: "prod-2",
    collection_slug: "kanjeevaram",
    session_id: "sess-b2",
    revenue_inr: 57550,
    utm_source: "google",
    utm_medium: "cpc",
    utm_campaign: "kanjeevaram_korvai_shopping",
    click_id: "gclid_EAIaIQobChMI91",
    referrer: "https://www.google.com/",
    metadata: {
      order_number: "JIV-2026-1002",
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "kanjeevaram_korvai_shopping",
      click_id: "gclid_EAIaIQobChMI91",
      referrer: "https://www.google.com/",
    },
    created_at: "2026-11-26T09:15:00.000Z",
  },
  {
    id: "evt-9",
    event_type: "page_view",
    product_id: null,
    collection_slug: "kanjeevaram",
    session_id: "sess-b2",
    revenue_inr: 0,
    utm_source: "google",
    utm_medium: "cpc",
    utm_campaign: "kanjeevaram_korvai_shopping",
    click_id: "gclid_EAIaIQobChMI91",
    referrer: "https://www.google.com/",
    metadata: {
      path: "/collections/kanjeevaram",
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "kanjeevaram_korvai_shopping",
    },
    created_at: "2026-11-26T08:50:00.000Z",
  },
  {
    id: "evt-10",
    event_type: "product_view",
    product_id: "prod-5",
    collection_slug: "banarasi",
    session_id: "sess-e5",
    revenue_inr: 0,
    utm_source: "facebook",
    utm_medium: "paid_social",
    utm_campaign: "banarasi_meenakari_retarget",
    click_id: "fbclid_IwAR1pL82nV",
    referrer: "https://m.facebook.com/",
    metadata: {
      utm_source: "facebook",
      utm_medium: "paid_social",
      utm_campaign: "banarasi_meenakari_retarget",
      click_id: "fbclid_IwAR1pL82nV",
    },
    created_at: "2026-11-18T15:30:00.000Z",
  },
  {
    id: "evt-11",
    event_type: "swatch_switch",
    product_id: "prod-5",
    collection_slug: "banarasi",
    session_id: "sess-e5",
    revenue_inr: 0,
    utm_source: "facebook",
    utm_medium: "paid_social",
    utm_campaign: "banarasi_meenakari_retarget",
    referrer: "https://m.facebook.com/",
    metadata: {
      color_name: "Rani Ruby",
      utm_source: "facebook",
    },
    created_at: "2026-11-18T15:32:00.000Z",
  },
  // 31 – 60 days ago (Oct 12 – Nov 5, 2026)
  {
    id: "evt-12",
    event_type: "page_view",
    product_id: null,
    collection_slug: "bridal",
    session_id: "sess-f6",
    revenue_inr: 0,
    utm_source: "instagram",
    utm_medium: "organic",
    utm_campaign: "atelier_loom_story",
    referrer: "https://www.instagram.com/",
    metadata: {
      path: "/collections/bridal",
      utm_source: "instagram",
      utm_medium: "organic",
      utm_campaign: "atelier_loom_story",
      referrer: "https://www.instagram.com/",
    },
    created_at: "2026-10-28T11:10:00.000Z",
  },
  {
    id: "evt-13",
    event_type: "wishlist_add",
    product_id: "prod-6",
    collection_slug: "kanjeevaram",
    session_id: "sess-f6",
    revenue_inr: 59000,
    utm_source: "instagram",
    utm_medium: "organic",
    utm_campaign: "atelier_loom_story",
    referrer: "https://www.instagram.com/",
    metadata: {
      utm_source: "instagram",
      utm_medium: "organic",
    },
    created_at: "2026-10-28T11:18:00.000Z",
  },
  {
    id: "evt-14",
    event_type: "page_view",
    product_id: null,
    collection_slug: null,
    session_id: "sess-g7",
    revenue_inr: 0,
    utm_source: "direct",
    utm_medium: "none",
    referrer: "",
    metadata: {
      path: "/",
      utm_source: "direct",
    },
    created_at: "2026-10-16T18:05:00.000Z",
  },
];

export const SEED_RETURN_REQUESTS: ReturnExchangeRequest[] = [
  {
    id: "ret-1",
    order_id: "ord-1002",
    order_number: "JIV-2026-1002",
    customer_name: "Rhea Kulkarni",
    customer_phone: "+91 98204 77889",
    request_type: "exchange",
    reason: "Requesting shade exchange to Neelam Midnight (unopened seal intact)",
    status: "pickup_scheduled",
    refund_or_credit_inr: 54000,
    created_at: "2026-12-03T11:20:00.000Z",
  },
  {
    id: "ret-2",
    order_id: "ord-1001",
    order_number: "JIV-2026-1001",
    customer_name: "Kavya Malhotra",
    customer_phone: "+91 98111 44556",
    request_type: "return",
    reason: "Bride opted for Kanjeevaram Muhurtham weave instead; muslin wrap sealed",
    status: "requested",
    refund_or_credit_inr: 63900,
    created_at: "2026-12-05T14:40:00.000Z",
  },
];

export const SEED_MANUAL_INVOICES: ManualInvoice[] = [
  {
    id: "inv-1",
    invoice_number: "JIV-INV-2026-041",
    doc_type: "invoice",
    customer_name: "Radhika Birla",
    customer_phone: "+91 98210 33410",
    customer_email: "radhika.birla@example.com",
    shipping_state: "Maharashtra",
    items: [
      {
        title: "Maharani Kadhua Banarasi Katan (Sindoor Maroon)",
        sku: "JIV-BNR-001-MRN",
        qty: 1,
        unit_price_inr: 68500,
        gst_rate_percent: 5,
      },
      {
        title: "Custom Fall, Pico & Tassel Finishing",
        sku: "JIV-SVC-FP",
        qty: 1,
        unit_price_inr: 750,
        gst_rate_percent: 5,
      },
    ],
    subtotal_inr: 69250,
    discount_inr: 2500,
    gst_total_inr: 3338,
    total_inr: 66750,
    status: "paid",
    notes: "Bespoke bridal atelier fitting at Kala Ghoda studio; tax-inclusive GST.",
    created_at: "2026-12-01T13:15:00.000Z",
  },
  {
    id: "inv-2",
    invoice_number: "JIV-QUO-2026-019",
    doc_type: "quotation",
    customer_name: "Meenakshi Iyer",
    customer_phone: "+91 98400 90122",
    customer_email: "meenakshi.iyer@example.com",
    shipping_state: "Tamil Nadu",
    items: [
      {
        title: "Devika Pastel Kanjeevaram (Almond Ivory)",
        sku: "JIV-KNJ-006-ALM",
        qty: 2,
        unit_price_inr: 59000,
        gst_rate_percent: 5,
      },
    ],
    subtotal_inr: 118000,
    discount_inr: 5000,
    gst_total_inr: 5381,
    total_inr: 113000,
    status: "sent",
    notes: "Trousseau family pairing quote valid for 10 days.",
    created_at: "2026-12-04T16:45:00.000Z",
  },
];

export const SEED_ENQUIRIES: CustomerEnquiry[] = [
  {
    id: "enq-1",
    name: "Arundhati Menon",
    phone: "+91 98451 22019",
    email: "arundhati.m@example.com",
    message:
      "Can the Devika Pastel Kanjeevaram be customized with a 1.1m brocade blouse length for a February Muhurtham?",
    source: "pdp_concierge",
    status: "open",
    created_at: "2026-12-05T10:30:00.000Z",
  },
  {
    id: "enq-2",
    name: "Sonalika Kapoor",
    phone: "+91 98180 77341",
    email: "sonalika.k@example.com",
    message:
      "Looking for a private video call drape viewing of Maharani Kadhua Banarasi in Panna Emerald.",
    source: "whatsapp_widget",
    status: "open",
    created_at: "2026-12-06T08:15:00.000Z",
  },
  {
    id: "enq-3",
    name: "Priya Deshpande",
    phone: "+91 97654 11890",
    email: "priya.d@example.com",
    message:
      "Confirmed insured BlueDart delivery timeline to Pune 411004 for my sister's sangeet.",
    source: "contact_form",
    status: "resolved",
    created_at: "2026-11-30T14:10:00.000Z",
  },
];

export const SEED_SUBSCRIBERS: NewsletterSubscriber[] = [
  {
    id: "sub-1",
    email: "ananya.singhania@example.com",
    source: "footer",
    created_at: "2026-11-24T09:00:00.000Z",
  },
  {
    id: "sub-2",
    email: "kavya.malhotra@example.com",
    source: "bridal_lookbook",
    created_at: "2026-12-01T17:20:00.000Z",
  },
  {
    id: "sub-3",
    email: "divya.nair@example.com",
    source: "footer",
    created_at: "2026-12-04T12:05:00.000Z",
  },
  {
    id: "sub-4",
    email: "tara.mehta@example.com",
    source: "festive_popup",
    created_at: "2026-12-05T19:40:00.000Z",
  },
];

export const SEED_BLOCKED_NUMBERS: BlockedNumber[] = [
  {
    id: "blk-1",
    phone: "+91 91234 00099",
    reason: "Repeated unverified COD RTO across 2 high-value Banarasi dispatches",
    blocked_at: "2026-11-28T16:00:00.000Z",
  },
  {
    id: "blk-2",
    phone: "+91 99887 65432",
    reason: "Automated spam enquiry flood on WhatsApp concierge",
    blocked_at: "2026-12-02T11:30:00.000Z",
  },
];

export const SEED_ACTIVITY_LOGS: AdminActivityLog[] = [
  {
    id: "act-1",
    actor_email: "admin@jivfashion.com",
    action: "updated_settings",
    section: "Theme & Storefront",
    detail: "Verified seasonal theme manifest and free shipping threshold (₹15,000).",
    created_at: "2026-12-04T10:15:00.000Z",
  },
  {
    id: "act-2",
    actor_email: "merchandiser@jivfashion.com",
    action: "updated_inventory",
    section: "Catalog & Inventory",
    detail: "Updated stock count for JIV-BNR-001-MRN (Sindoor Maroon) to 6 units.",
    created_at: "2026-12-05T09:40:00.000Z",
  },
  {
    id: "act-3",
    actor_email: "accountant@jivfashion.com",
    action: "reconciled_ledger",
    section: "Accounting & GST",
    detail: "Reconciled Razorpay settlement entries for JIV-2026-1001 and JIV-2026-1002.",
    created_at: "2026-12-05T15:20:00.000Z",
  },
  {
    id: "act-4",
    actor_email: "admin@jivfashion.com",
    action: "scheduled_pickup",
    section: "Returns & Exchanges",
    detail: "Approved insured BlueDart reverse pickup for exchange request on JIV-2026-1002.",
    created_at: "2026-12-06T08:50:00.000Z",
  },
];
