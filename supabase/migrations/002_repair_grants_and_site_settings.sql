-- ============================================================================
-- JIV FASHION — Repair Table Grants, Default Privileges & Global Site Settings
-- Run this idempotently in Supabase SQL Editor if Admin/Storefront sees
-- 42501 (permission denied) or missing site_settings columns/row.
-- ============================================================================

-- 1. Ensure schema usage for Supabase API roles
grant usage on schema public to postgres, anon, authenticated, service_role;

-- 2. Ensure site_settings has all required columns and the singleton 'global' row
alter table if exists public.site_settings
  add column if not exists active_theme_id text not null default 'default',
  add column if not exists announcement_text text,
  add column if not exists hero_headline text not null default 'Woven in Gold. Draped in Heritage.',
  add column if not exists hero_subheadline text not null default 'Heirloom Banarasi, Kanjeevaram & Bridal Couture crafted by master karigars.',
  add column if not exists hero_media_url text not null default '',
  add column if not exists free_shipping_threshold_inr numeric(10,2) not null default 15000,
  add column if not exists fall_pico_fee_inr numeric(10,2) not null default 750,
  add column if not exists blouse_stitching_fee_inr numeric(10,2) not null default 2800,
  add column if not exists exchange_policy jsonb not null default '{}'::jsonb,
  add column if not exists store_config jsonb not null default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

insert into public.site_settings (id)
values ('global')
on conflict (id) do nothing;

-- 3. Grant full server/admin service_role privileges across all public tables & sequences
grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant all privileges on all functions in schema public to postgres, service_role;

alter default privileges in schema public
  grant all on tables to postgres, service_role;
alter default privileges in schema public
  grant all on sequences to postgres, service_role;
alter default privileges in schema public
  grant all on functions to postgres, service_role;

-- 4. Grant table privileges for anon & authenticated (protected by Row Level Security policies)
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

grant select, insert, update, delete on
  public.profiles,
  public.wishlists,
  public.reviews,
  public.orders,
  public.order_items,
  public.shipments,
  public.collections,
  public.products,
  public.product_variants,
  public.coupons,
  public.site_settings,
  public.accounting_ledger,
  public.business_expenses,
  public.analytics_events,
  public.return_requests,
  public.manual_invoices,
  public.customer_enquiries,
  public.newsletter_subscribers,
  public.blocked_numbers,
  public.admin_activity_logs
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- 5. Ask PostgREST to reload schema cache
notify pgrst, 'reload schema';
git commit -m "Initial commit"