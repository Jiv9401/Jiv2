-- ============================================================================
-- JIV FASHION — Complete PostgreSQL Schema, RLS Policies & Storage Setup
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Helper Functions
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Profiles & Role Management
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'admin', 'accountant', 'merchandiser')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin', 'accountant', 'merchandiser')
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.current_profile_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Only admins may change profile roles'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_prevent_role_escalation on public.profiles;
create trigger trg_profiles_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_profile_role_escalation();

-- ----------------------------------------------------------------------------
-- 3. Collections, Products & Variants (Color Swatches)
-- ----------------------------------------------------------------------------
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  subtitle text not null default '',
  description text not null default '',
  hero_image text not null default '',
  display_order int not null default 0,
  is_featured boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  collection_id uuid not null references public.collections(id) on delete restrict,
  fabric text not null,
  weave_origin text not null,
  zari_grade text not null default 'Pure Tested Zari',
  length_meters numeric(4,2) not null default 5.50,
  blouse_included boolean not null default true,
  blouse_length_meters numeric(4,2) not null default 0.90,
  care_instructions text not null default 'Dry Clean Only. Store wrapped in pure muslin.',
  hsn_code text not null default '5007',
  gst_rate_percent numeric(4,2) not null default 5.00,
  base_price_inr numeric(12,2) not null,
  compare_at_price_inr numeric(12,2),
  is_featured boolean not null default false,
  is_bridal_couture boolean not null default false,
  is_active boolean not null default true,
  rating_avg numeric(3,2) not null default 4.90,
  review_count int not null default 0,
  fabric_stories jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique,
  color_name text not null,
  color_hex text not null,
  price_inr numeric(12,2) not null,
  compare_at_price_inr numeric(12,2),
  cogs_inr numeric(12,2) not null default 0,
  stock_qty int not null default 0 check (stock_qty >= 0),
  primary_image text not null,
  secondary_image text not null,
  detail_images jsonb not null default '[]'::jsonb,
  preview_video_url text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Coupons, Wishlists & Reviews
-- ----------------------------------------------------------------------------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text not null default '',
  discount_type text not null check (discount_type in ('percent', 'flat')),
  discount_value numeric(10,2) not null,
  min_order_inr numeric(12,2) not null default 0,
  max_discount_inr numeric(12,2),
  usage_limit int,
  used_count int not null default 0 check (used_count >= 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  user_name text not null,
  city text not null default 'Mumbai',
  rating int not null check (rating between 1 and 5),
  title text not null,
  comment text not null,
  verified_purchase boolean not null default false,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. Orders, Order Items & Shipments
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_address jsonb not null,
  subtotal_inr numeric(12,2) not null,
  customization_total_inr numeric(12,2) not null default 0,
  discount_inr numeric(12,2) not null default 0,
  coupon_code text,
  shipping_fee_inr numeric(12,2) not null default 0,
  taxable_value_inr numeric(12,2) not null default 0,
  cgst_inr numeric(12,2) not null default 0,
  sgst_inr numeric(12,2) not null default 0,
  igst_inr numeric(12,2) not null default 0,
  total_inr numeric(12,2) not null,
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  payment_method text not null default 'razorpay' check (payment_method in ('razorpay', 'upi_prepaid', 'cod')),
  cod_confirmation_status text check (cod_confirmation_status in ('pending', 'confirmed', 'cancelled')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'captured', 'failed', 'refunded')),
  order_status text not null default 'pending' check (order_status in ('pending', 'paid', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  title text not null,
  color_name text not null,
  sku text not null,
  quantity int not null check (quantity > 0),
  unit_price_inr numeric(12,2) not null,
  unit_cogs_inr numeric(12,2) not null default 0,
  fall_pico_added boolean not null default false,
  blouse_stitching_added boolean not null default false,
  customization_fee_inr numeric(12,2) not null default 0,
  gst_rate_percent numeric(4,2) not null default 5.00,
  line_total_inr numeric(12,2) not null,
  image_url text not null default ''
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  provider text not null default 'shiprocket' check (provider in ('shiprocket', 'shipmozo', 'delhivery', 'bluedart', 'manual')),
  shipment_id text,
  awb_code text,
  courier_name text,
  tracking_url text,
  shipping_cost_inr numeric(10,2) not null default 0,
  status text not null default 'label_pending' check (status in ('label_pending', 'manifested', 'in_transit', 'out_for_delivery', 'delivered', 'rto')),
  estimated_delivery date,
  updated_at timestamptz not null default now()
);

create trigger trg_shipments_updated_at
  before update on public.shipments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Accounting Ledger, Expenses & Analytics Events (Admin CMS High Features)
-- ----------------------------------------------------------------------------
create table if not exists public.accounting_ledger (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null default current_date,
  order_id uuid references public.orders(id) on delete set null,
  order_number text,
  entry_type text not null check (
    entry_type in (
      'sale_revenue',
      'gst_collected',
      'cogs_inventory',
      'payment_gateway_fee',
      'courier_expense',
      'refund_outflow',
      'weaver_payout',
      'operating_expense'
    )
  ),
  category text not null,
  description text not null,
  credit_inr numeric(12,2) not null default 0,
  debit_inr numeric(12,2) not null default 0,
  gst_component_inr numeric(12,2) not null default 0,
  payment_mode text not null default 'razorpay' check (payment_mode in ('razorpay', 'bank_transfer', 'upi', 'cash', 'internal')),
  reconciled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.business_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  vendor_name text not null,
  category text not null,
  invoice_number text,
  amount_inr numeric(12,2) not null,
  gst_input_credit_inr numeric(12,2) not null default 0,
  status text not null default 'paid' check (status in ('paid', 'pending_approval')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in (
      'page_view',
      'product_view',
      'swatch_switch',
      'wishlist_add',
      'add_to_bag',
      'begin_checkout',
      'purchase'
    )
  ),
  product_id uuid references public.products(id) on delete set null,
  collection_slug text,
  session_id text not null,
  revenue_inr numeric(12,2) not null default 0,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  click_id text,
  referrer text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. Remote Site Settings (Seasonal Theme Switcher & Storefront Config)
-- ----------------------------------------------------------------------------
create table if not exists public.site_settings (
  id text primary key default 'global',
  active_theme_id text not null default 'default' check (active_theme_id in ('default', 'diwali', 'wedding', 'navratri', 'festive-sale')),
  announcement_text text,
  hero_headline text not null default 'Woven in Gold. Draped in Heritage.',
  hero_subheadline text not null default 'Heirloom Banarasi, Kanjeevaram & Bridal Couture crafted by master karigars.',
  hero_media_url text not null default '',
  free_shipping_threshold_inr numeric(10,2) not null default 15000,
  fall_pico_fee_inr numeric(10,2) not null default 750,
  blouse_stitching_fee_inr numeric(10,2) not null default 2800,
  exchange_policy jsonb not null default '{}'::jsonb,
  store_config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create trigger trg_site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();

insert into public.site_settings (id) values ('global') on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 7b. Expanded Admin CMS Operations Tables
-- ----------------------------------------------------------------------------
create table if not exists public.return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  order_number text not null,
  customer_name text not null,
  customer_phone text not null,
  request_type text not null check (request_type in ('exchange', 'return')),
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'pickup_scheduled', 'completed', 'rejected')),
  refund_or_credit_inr numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.manual_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  doc_type text not null default 'invoice' check (doc_type in ('invoice', 'quotation')),
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null default '',
  shipping_state text not null default 'Maharashtra',
  items jsonb not null default '[]'::jsonb,
  subtotal_inr numeric(12,2) not null default 0,
  discount_inr numeric(12,2) not null default 0,
  gst_total_inr numeric(12,2) not null default 0,
  total_inr numeric(12,2) not null default 0,
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.customer_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text not null default '',
  message text not null,
  source text not null default 'storefront',
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  source text not null default 'footer',
  created_at timestamptz not null default now()
);

create table if not exists public.blocked_numbers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  reason text not null default '',
  blocked_at timestamptz not null default now()
);

create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  action text not null,
  section text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. Performance Indexes
-- ----------------------------------------------------------------------------
create index if not exists idx_products_collection on public.products(collection_id);
create index if not exists idx_products_active on public.products(is_active);
create index if not exists idx_variants_product on public.product_variants(product_id);
create index if not exists idx_orders_user on public.orders(user_id);
create index if not exists idx_orders_created on public.orders(created_at desc);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_ledger_date on public.accounting_ledger(entry_date desc);
create index if not exists idx_analytics_type_created on public.analytics_events(event_type, created_at desc);
create index if not exists idx_return_requests_created on public.return_requests(created_at desc);
create index if not exists idx_manual_invoices_created on public.manual_invoices(created_at desc);
create index if not exists idx_customer_enquiries_created on public.customer_enquiries(created_at desc);
create index if not exists idx_admin_activity_logs_created on public.admin_activity_logs(created_at desc);

-- ----------------------------------------------------------------------------
-- 9. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.collections enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.coupons enable row level security;
alter table public.wishlists enable row level security;
alter table public.reviews enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.shipments enable row level security;
alter table public.accounting_ledger enable row level security;
alter table public.business_expenses enable row level security;
alter table public.analytics_events enable row level security;
alter table public.site_settings enable row level security;
alter table public.return_requests enable row level security;
alter table public.manual_invoices enable row level security;
alter table public.customer_enquiries enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.blocked_numbers enable row level security;
alter table public.admin_activity_logs enable row level security;

-- Public storefront read access
-- Security note: Storefront queries MUST use explicit column projections that
-- omit internal fields such as product_variants.cogs_inr. Sensitive tables
-- (orders, order_items, shipments, accounting_ledger, business_expenses,
-- return_requests, manual_invoices, customer_enquiries, newsletter_subscribers,
-- blocked_numbers, admin_activity_logs) remain locked down to staff or owning user.
create policy "Public read collections" on public.collections for select using (true);
create policy "Public read active products" on public.products for select using (is_active = true or public.is_staff());
create policy "Public read variants" on public.product_variants
  for select
  using (
    public.is_staff()
    or exists (
      select 1 from public.products p
      where p.id = product_id
        and p.is_active = true
    )
  );
create policy "Public read reviews" on public.reviews for select using (true);
create policy "Public read site settings" on public.site_settings for select using (true);
create policy "Public read active coupons" on public.coupons
  for select
  using (
    public.is_staff()
    or (
      is_active = true
      and (expires_at is null or expires_at > now())
      and (usage_limit is null or used_count < usage_limit)
    )
  );

-- Profiles
create policy "Users view own profile" on public.profiles for select using (auth.uid() = id or public.is_staff());
create policy "Users update own profile" on public.profiles
  for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and (
      public.is_admin()
      or role = public.current_profile_role()
    )
  );
create policy "Admins manage profiles" on public.profiles
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- Wishlists
create policy "Users manage own wishlist" on public.wishlists for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Reviews
create policy "Authenticated users create reviews" on public.reviews
  for insert
  with check (
    auth.uid() is not null
    and auth.uid() = user_id
    and char_length(trim(title)) > 0
    and char_length(trim(comment)) > 0
  );
create policy "Staff manage reviews" on public.reviews
  for all
  using (public.is_staff())
  with check (public.is_staff());

-- Orders & Order Items & Shipments
-- Security note: Never grant anon/customer INSERT/UPDATE on orders; checkout writes
-- occur exclusively via server-side service_role after authoritative pricing & verification.
create policy "Users read own orders" on public.orders for select using (auth.uid() = user_id or public.is_staff());
create policy "Users read own order items" on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_staff()))
);
create policy "Users read own shipments" on public.shipments for select using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_staff()))
);
create policy "Staff manage orders" on public.orders
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage order items" on public.order_items
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage shipments" on public.shipments
  for all
  using (public.is_staff())
  with check (public.is_staff());

-- CMS catalog mutations (Staff)
create policy "Staff manage collections" on public.collections
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage products" on public.products
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage variants" on public.product_variants
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage coupons" on public.coupons
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage site settings" on public.site_settings
  for all
  using (public.is_staff())
  with check (public.is_staff());

-- Accounting & Expenses (Staff / Accountant)
create policy "Staff manage ledger" on public.accounting_ledger
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage expenses" on public.business_expenses
  for all
  using (public.is_staff())
  with check (public.is_staff());

-- Analytics events: anonymous storefront can insert non-empty telemetry; only staff can read aggregates
create policy "Storefront insert analytics" on public.analytics_events
  for insert
  with check (
    char_length(trim(session_id)) > 0
    and revenue_inr >= 0
  );
create policy "Staff read analytics" on public.analytics_events for select using (public.is_staff());

-- Expanded Admin CMS Operations Tables (Staff)
create policy "Staff manage return requests" on public.return_requests
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage manual invoices" on public.manual_invoices
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Storefront insert customer enquiries" on public.customer_enquiries
  for insert
  with check (
    char_length(trim(name)) > 0
    and char_length(trim(phone)) >= 6
    and char_length(trim(message)) > 0
  );
create policy "Staff manage customer enquiries" on public.customer_enquiries
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Storefront insert newsletter subscribers" on public.newsletter_subscribers
  for insert
  with check (char_length(trim(email)) > 3);
create policy "Staff manage newsletter subscribers" on public.newsletter_subscribers
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage blocked numbers" on public.blocked_numbers
  for all
  using (public.is_staff())
  with check (public.is_staff());
create policy "Staff manage admin activity logs" on public.admin_activity_logs
  for all
  using (public.is_staff())
  with check (public.is_staff());

-- ----------------------------------------------------------------------------
-- 9b. Atomic Inventory & Coupon RPCs (Service Role Only)
-- ----------------------------------------------------------------------------
create or replace function public.decrement_variant_stock(
  p_variant_id uuid,
  p_qty int
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_id uuid;
begin
  if p_variant_id is null or p_qty is null or p_qty <= 0 then
    return false;
  end if;

  update public.product_variants
  set stock_qty = stock_qty - p_qty
  where id = p_variant_id
    and stock_qty >= p_qty
  returning id into v_updated_id;

  return v_updated_id is not null;
end;
$$;

revoke all on function public.decrement_variant_stock(uuid, int) from public, anon, authenticated;
grant execute on function public.decrement_variant_stock(uuid, int) to service_role;

create or replace function public.increment_coupon_usage(
  p_code text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_id uuid;
  v_clean_code text;
begin
  v_clean_code := upper(trim(coalesce(p_code, '')));
  if v_clean_code = '' then
    return false;
  end if;

  update public.coupons
  set used_count = used_count + 1
  where upper(code) = v_clean_code
    and is_active = true
    and (expires_at is null or expires_at > now())
    and (usage_limit is null or used_count < usage_limit)
  returning id into v_updated_id;

  return v_updated_id is not null;
end;
$$;

revoke all on function public.increment_coupon_usage(text) from public, anon, authenticated;
grant execute on function public.increment_coupon_usage(text) to service_role;

-- ----------------------------------------------------------------------------
-- 10. Storage Bucket for Saree Drape Images, Macro Shots & Silent Preview Videos
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'saree-media',
  'saree-media',
  true,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm']
)
on conflict (id) do nothing;

create policy "Public read saree media"
  on storage.objects for select
  using (bucket_id = 'saree-media');

create policy "Staff upload saree media"
  on storage.objects for insert
  with check (bucket_id = 'saree-media' and public.is_staff());

create policy "Staff update saree media"
  on storage.objects for update
  using (bucket_id = 'saree-media' and public.is_staff());

create policy "Staff delete saree media"
  on storage.objects for delete
  using (bucket_id = 'saree-media' and public.is_staff());

-- ----------------------------------------------------------------------------
-- 11. Role Privileges (Required for Supabase API & service_role access)
-- ----------------------------------------------------------------------------
grant usage on schema public to postgres, anon, authenticated, service_role;

grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant all privileges on all functions in schema public to postgres, service_role;

alter default privileges in schema public
  grant all on tables to postgres, service_role;
alter default privileges in schema public
  grant all on sequences to postgres, service_role;
alter default privileges in schema public
  grant all on functions to postgres, service_role;

grant select on public.collections,
  public.products,
  public.product_variants,
  public.reviews,
  public.site_settings,
  public.coupons
to anon, authenticated;

grant insert on public.analytics_events,
  public.customer_enquiries,
  public.newsletter_subscribers
to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
