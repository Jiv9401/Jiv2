# JIV FASHION — Indian Heritage Saree E-Commerce & Admin CMS

Production-ready Next.js (App Router, TypeScript, Tailwind CSS) e-commerce platform and remote Admin CMS for **JIV FASHION**.

## Core Architecture
- **Framework:** Next.js 16.5 (App Router, Turbopack, Cache Components), TypeScript, Tailwind CSS v4
- **Motion & Scroll:** GSAP (`ScrollTrigger`), Framer Motion, Lenis smooth scroll (`prefers-reduced-motion` compliant)
- **Modular Seasonal Theme Engine:** Lazy-loaded theme plugins (`src/themes/plugins/*`) controlled exclusively from `/admin`
- **Database, Auth & Storage:** Supabase (PostgreSQL, Row Level Security, Auth, `saree-media` Storage bucket) with built-in catalog fallback so storefront checkout, `/order-confirmed`, parcel tracking, and reviews work even before Supabase keys are added
- **Payments:** Razorpay server-side order creation (`/api/checkout/create-order`), HMAC-SHA256 verification (`/api/checkout/verify`), webhook handler (`/api/webhooks/razorpay`), UPI Prepaid incentive, and COD + OTP safety
- **Shipping & Tracking:** Native courier adapters (`src/lib/shipping/providers/`) for **Shipmozo**, **Shiprocket**, **Delhivery**, and **BlueDart** + live `/track-order` and post-purchase `/order-confirmed` tracking & verified review submission (`POST /api/reviews`)
- **Customer Portal (`/account`):** Mobile OTP login, Current & Previous Orders, GST Tax Invoice breakdown, and saved addresses
- **Remote Admin CMS (`/admin`):** 17 sticky side sections including Overview, 7/30/60-day Analytics & UTM attribution, Meta/Google Shopping Pixels & XML feed (`/api/feeds/google-shopping`), Orders, Manual Invoices & Quotations, Repeat Orders, Returns & Exchanges, Double-Entry Accounting & GST CSV Export, 1,000+ SKU Catalog & Excel/CSV Bulk Import, Customers/Enquiries/Newsletter/Blocked Numbers, Home Page Builder, Branding & SEO, WhatsApp/COD Safety, Couriers, and Activity Log

## Quick Local Run
```bash
npm install
cp .env.example .env.local   # Optional: add Supabase, Razorpay & Shipmozo keys
npm run build
npm run start
```

Open `http://localhost:3000`, `http://localhost:3000/collections`, `http://localhost:3000/account`, `http://localhost:3000/track-order`, or `http://localhost:3000/admin`.

## Connecting Live Razorpay & Shipmozo

### 1. Razorpay Online Payments & Webhook
1. Open [Razorpay Dashboard → Account & Settings → API Keys](https://dashboard.razorpay.com/app/keys) and generate your **Key ID** (`rzp_live_...` or `rzp_test_...`) and **Key Secret**.
2. Set environment variables on your host:
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID` = your Key ID
   - `RAZORPAY_KEY_ID` = your Key ID
   - `RAZORPAY_KEY_SECRET` = your Key Secret
   - `RAZORPAY_WEBHOOK_SECRET` = your Webhook Signing Secret
   - Optional: `REQUIRE_LIVE_RAZORPAY=true` once live keys are active.
3. In **Razorpay Dashboard → Webhooks**, add `https://<your-domain>/api/webhooks/razorpay` and subscribe to `payment.captured`, `payment.failed`, and `refund.processed`.

### 2. Shipmozo Aggregator Dispatch
1. Log in to **Shipmozo** (`https://app.shipmozo.com`) → **Settings → API Keys & Warehouse**.
2. Set environment variables on your host:
   - `COURIER_PROVIDER=shipmozo`
   - `SHIPMOZO_PUBLIC_KEY` = your Shipmozo Public Key
   - `SHIPMOZO_PRIVATE_KEY` = your Shipmozo Private Key
   - `SHIPMOZO_API_KEY` = your Shipmozo API Key (if issued)
   - `SHIPMOZO_WAREHOUSE_ID` = your active Warehouse ID
3. In `/admin` → **Courier Partners**, verify **Shipmozo** is connected & enabled, then click **Generate AWB & Dispatch** on any confirmed order in `/admin` → **Orders**.

## Production Deployment (Vercel / Node Host)
1. **Supabase Setup (Optional for built-in mode, recommended for live scale):**
   - Create a Supabase project and run `supabase/migrations/001_initial_schema.sql` in the SQL Editor.
   - Sign up your admin user via Supabase Auth and set `role = 'admin'` in `public.profiles`.
2. **Environment Variables:**
   - Configure keys from `.env.example` in your hosting provider (`NEXT_PUBLIC_SITE_URL`, `CUSTOMER_SESSION_SECRET`, Supabase, Razorpay, and Shipmozo credentials).
   - If you also want to preview `/admin` before configuring Supabase Auth, temporarily set `ALLOW_DEMO_MODE=true`.
3. **Build & Start:**
   - Build command: `npm run build`
   - Start command: `npm run start`
