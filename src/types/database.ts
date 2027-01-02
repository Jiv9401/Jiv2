import type { SeasonalThemeId } from "@/themes/types";

export type UserRole = "customer" | "admin" | "accountant" | "merchandiser";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Collection {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  hero_image: string;
  display_order: number;
  is_featured: boolean;
  created_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  color_name: string;
  color_hex: string;
  price_inr: number;
  compare_at_price_inr: number | null;
  cogs_inr?: number; // Cost of Goods Sold for Admin Accounting & margin analysis (omitted from public storefront reads)
  stock_qty: number;
  primary_image: string;
  secondary_image: string;
  detail_images: string[];
  preview_video_url: string | null;
  is_default: boolean;
}

export interface FabricDetailStory {
  title: string;
  subtitle: string;
  description: string;
  image: string;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  collection_id: string;
  collection_slug?: string;
  collection_name?: string;
  fabric: string;
  weave_origin: string;
  zari_grade: string;
  length_meters: number;
  blouse_included: boolean;
  blouse_length_meters: number;
  care_instructions: string;
  hsn_code: string; // e.g. 5007 for Silk Sarees (Indian GST)
  gst_rate_percent: number; // e.g. 5 or 12
  base_price_inr: number;
  compare_at_price_inr: number | null;
  is_featured: boolean;
  is_bridal_couture: boolean;
  is_active: boolean;
  rating_avg: number;
  review_count: number;
  fabric_stories: FabricDetailStory[];
  variants: ProductVariant[];
  created_at: string;
  updated_at: string;
}

export type OrderStatus =
  | "pending"
  | "paid"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type PaymentStatus = "pending" | "captured" | "failed" | "refunded";

export interface ShippingAddress {
  full_name: string;
  email: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  variant_id: string;
  title: string;
  color_name: string;
  sku: string;
  quantity: number;
  unit_price_inr: number;
  unit_cogs_inr: number;
  fall_pico_added: boolean;
  blouse_stitching_added: boolean;
  customization_fee_inr: number;
  gst_rate_percent: number;
  line_total_inr: number;
  image_url: string;
}

export interface Shipment {
  id: string;
  order_id: string;
  provider: "shiprocket" | "shipmozo" | "delhivery" | "bluedart" | "manual";
  shipment_id: string | null;
  awb_code: string | null;
  courier_name: string | null;
  tracking_url: string | null;
  shipping_cost_inr: number;
  status:
    | "label_pending"
    | "manifested"
    | "in_transit"
    | "out_for_delivery"
    | "delivered"
    | "rto";
  estimated_delivery: string | null;
  updated_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  user_id: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: ShippingAddress;
  subtotal_inr: number;
  customization_total_inr: number;
  discount_inr: number;
  coupon_code: string | null;
  shipping_fee_inr: number;
  taxable_value_inr: number;
  cgst_inr: number;
  sgst_inr: number;
  igst_inr: number;
  total_inr: number;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_method?: "razorpay" | "upi_prepaid" | "cod";
  cod_confirmation_status?: "pending" | "confirmed" | "cancelled" | null;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  items: OrderItem[];
  shipment: Shipment | null;
  created_at: string;
  updated_at: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: "percent" | "flat";
  discount_value: number;
  min_order_inr: number;
  max_discount_inr: number | null;
  usage_limit: number | null;
  used_count: number;
  is_active: boolean;
  expires_at: string | null;
}

export interface Review {
  id: string;
  product_id: string;
  user_name: string;
  city: string;
  rating: number;
  title: string;
  comment: string;
  verified_purchase: boolean;
  created_at: string;
}

export type LedgerEntryType =
  | "sale_revenue"
  | "gst_collected"
  | "cogs_inventory"
  | "payment_gateway_fee"
  | "courier_expense"
  | "refund_outflow"
  | "weaver_payout"
  | "operating_expense";

export interface AccountingLedgerEntry {
  id: string;
  entry_date: string;
  order_id: string | null;
  order_number: string | null;
  entry_type: LedgerEntryType;
  category: string;
  description: string;
  credit_inr: number;
  debit_inr: number;
  gst_component_inr: number;
  payment_mode: "razorpay" | "bank_transfer" | "upi" | "cash" | "internal";
  reconciled: boolean;
  created_at: string;
}

export interface BusinessExpense {
  id: string;
  expense_date: string;
  vendor_name: string;
  category:
    | "Weaver / Karigar Payout"
    | "Packaging & Luxury Boxes"
    | "Marketing & Lookbook Shoot"
    | "Logistics & Insurance"
    | "Atelier Operations";
  invoice_number: string | null;
  amount_inr: number;
  gst_input_credit_inr: number;
  status: "paid" | "pending_approval";
  notes: string | null;
  created_at: string;
}

export type AnalyticsEventType =
  | "page_view"
  | "product_view"
  | "swatch_switch"
  | "wishlist_add"
  | "add_to_bag"
  | "begin_checkout"
  | "purchase";

export interface AnalyticsEvent {
  id: string;
  event_type: AnalyticsEventType;
  product_id: string | null;
  collection_slug: string | null;
  session_id: string;
  revenue_inr: number;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  click_id?: string;
  referrer?: string;
  metadata: Record<string, string | number | boolean>;
  created_at: string;
}

export type HomeSectionId =
  | "hero"
  | "ticker"
  | "popular_categories"
  | "featured_sarees"
  | "video_reels"
  | "craft_atelier"
  | "occasion_curation"
  | "lookbook"
  | "assurance";

export interface HomeSectionConfig {
  id: HomeSectionId;
  label: string;
  enabled: boolean;
  order: number;
}

export interface PopularCategoryPosterConfig {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  imageUrl: string;
  frameTint: string;
  enabled: boolean;
  order: number;
}

export interface SareeReelConfig {
  id: string;
  title: string;
  subtitle: string;
  collectionSlug: string;
  imageUrl: string;
  videoUrl: string | null;
  durationLabel: string;
  enabled: boolean;
}

export interface MenuLinkItem {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
}

export interface StoreCourierAccountConfig {
  enabled: boolean;
  connected: boolean;
  account_label: string;
  tracking_url_template?: string;
}

export interface StoreProfileConfig {
  logo_url: string;
  brand_name: string;
  brand_tagline: string;
  brand_description: string;
  legal_name: string;
  gstin: string;
  hsn_code: string;
  address_line: string;
  city_state: string;
  pincode: string;
  support_email: string;
  support_phone: string;
  business_hours: string;
  copyright_text: string;
}

export interface HomeShowcaseConfig {
  eyebrow: string;
  title: string;
  max_items: number;
}

export type PrimaryCourierKey =
  | "shipmozo"
  | "shiprocket"
  | "delhivery"
  | "bluedart";

export interface StoreConfig {
  home_sections: HomeSectionConfig[];
  popular_categories: PopularCategoryPosterConfig[];
  reels: SareeReelConfig[];
  header_menu: MenuLinkItem[];
  footer_social: {
    instagram: string;
    facebook: string;
    youtube: string;
    whatsapp: string;
  };
  store_profile: StoreProfileConfig;
  home_showcase: HomeShowcaseConfig;
  seo: {
    meta_title: string;
    meta_description: string;
    og_image_url: string;
    robots_index: boolean;
  };
  languages: {
    default_lang: string;
    enabled_languages: string[];
    show_switcher: boolean;
  };
  marketing: {
    meta_pixel_enabled: boolean;
    meta_pixel_id: string;
    meta_capi_enabled: boolean;
    instagram_shop_enabled: boolean;
    google_shopping_enabled: boolean;
    google_merchant_id: string;
  };
  whatsapp: {
    broadcast_enabled: boolean;
    order_on_whatsapp_enabled: boolean;
    business_phone: string;
    order_alerts_enabled: boolean;
    alert_phone: string;
    customer_emails_enabled: boolean;
  };
  payments: {
    razorpay_enabled: boolean;
    upi_cod_to_prepaid_enabled: boolean;
    upi_prepaid_discount_inr: number;
    upi_id: string;
    upi_payee_name: string;
    upi_qr_image_url: string;
    cod_enabled: boolean;
    cod_otp_required: boolean;
    cod_whatsapp_confirm_enabled: boolean;
  };
  couriers: {
    primary_provider: PrimaryCourierKey;
    shiprocket: StoreCourierAccountConfig;
    shipmozo: StoreCourierAccountConfig;
    delhivery: StoreCourierAccountConfig;
    bluedart: StoreCourierAccountConfig;
  };
}

export interface ExchangeReturnPolicy {
  return_window_days: number;
  exchange_window_days: number;
  reverse_pickup_fee_inr: number;
  free_exchange_note: string;
  refund_processing_days: number;
  eligibility_points: string[];
  non_returnable_points: string[];
  how_it_works_steps: { title: string; detail: string }[];
  support_email: string;
  support_whatsapp: string;
  last_updated_label: string;
}

export interface SiteSettings {
  id: string;
  active_theme_id: SeasonalThemeId;
  announcement_text: string | null;
  hero_headline: string;
  hero_subheadline: string;
  hero_media_url: string;
  free_shipping_threshold_inr: number;
  fall_pico_fee_inr: number;
  blouse_stitching_fee_inr: number;
  exchange_policy: ExchangeReturnPolicy;
  store_config: StoreConfig;
  updated_at: string;
}

export interface ReturnExchangeRequest {
  id: string;
  order_id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  request_type: "exchange" | "return";
  reason: string;
  status: "requested" | "approved" | "pickup_scheduled" | "completed" | "rejected";
  refund_or_credit_inr: number;
  created_at: string;
}

export interface ManualInvoiceItem {
  title: string;
  sku: string;
  qty: number;
  unit_price_inr: number;
  gst_rate_percent: number;
}

export interface ManualInvoice {
  id: string;
  invoice_number: string;
  doc_type: "invoice" | "quotation";
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  shipping_state: string;
  items: ManualInvoiceItem[];
  subtotal_inr: number;
  discount_inr: number;
  gst_total_inr: number;
  total_inr: number;
  status: "draft" | "sent" | "paid";
  notes: string;
  created_at: string;
}

export interface CustomerEnquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  source: string;
  status: "open" | "resolved";
  created_at: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  source: string;
  created_at: string;
}

export interface BlockedNumber {
  id: string;
  phone: string;
  reason: string;
  blocked_at: string;
}

export interface AdminActivityLog {
  id: string;
  actor_email: string;
  action: string;
  section: string;
  detail: string;
  created_at: string;
}

export interface SignedInCustomerRecord {
  id: string;
  user_id: string | null;
  phone_e164: string;
  phone_last10: string;
  email: string | null;
  full_name: string | null;
  auth_channel: "sms" | "email";
  phone_verified: boolean;
  email_verified: boolean;
  saved_address: ShippingAddress | null;
  status: "active" | "signed_out";
  sign_in_count: number;
  first_signed_in_at: string;
  last_signed_in_at: string;
  signed_out_at: string | null;
}
