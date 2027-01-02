import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  extractPhoneLast10,
  normalizeIndianPhone,
} from "@/lib/auth/customer-session";
import {
  getBlockedNumbers,
  getCustomerEnquiries,
  getDemoStoreMutable,
  getOrders,
  recordAdminActivity,
} from "@/lib/data/store";
import { deleteSignedInCustomer } from "@/lib/data/customer-signins";
import { isValidUuid } from "@/lib/security/sanitize";
import {
  AdminCustomerActionSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { BlockedNumber, CustomerEnquiry } from "@/types/database";

function formatNormalizedPhone(raw: string): {
  displayPhone: string;
  last10: string;
} {
  const normalized = normalizeIndianPhone(raw);
  if (normalized.valid) {
    return {
      displayPhone: `+91 ${normalized.last10.slice(0, 5)} ${normalized.last10.slice(5)}`,
      last10: normalized.last10,
    };
  }
  return {
    displayPhone: raw.trim(),
    last10: extractPhoneLast10(raw),
  };
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole(["admin"]);
    const actorEmail = session.email ?? "admin@jivfashion.in";

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminCustomerActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (data.action === "block_number") {
      const { displayPhone, last10 } = formatNormalizedPhone(data.phone);
      if (last10.length < 10) {
        return NextResponse.json(
          { error: "Enter a valid 10-digit mobile number to block." },
          { status: 400 }
        );
      }

      const reason =
        data.reason && data.reason.length > 0
          ? data.reason
          : "Blocked by Atelier Admin";
      const nowIso = new Date().toISOString();

      let blockedNumber: BlockedNumber;

      if (isSupabaseConfigured()) {
        const admin = createSupabaseAdminClient();
        if (!admin) {
          return NextResponse.json(
            { error: "Storage service is not configured." },
            { status: 500 }
          );
        }

        const existing = await getBlockedNumbers();
        const duplicate = existing.find(
          (b) => extractPhoneLast10(b.phone) === last10
        );

        if (duplicate) {
          const { data: updated, error } = await admin
            .from("blocked_numbers")
            .update({ reason, blocked_at: nowIso })
            .eq("id", duplicate.id)
            .select("*")
            .single();
          if (error || !updated) {
            console.error("[admin/customers] block update error:", error);
            return NextResponse.json(
              { error: "Failed to update blocked number." },
              { status: 500 }
            );
          }
          blockedNumber = updated as BlockedNumber;
        } else {
          const { data: inserted, error } = await admin
            .from("blocked_numbers")
            .insert({
              phone: displayPhone,
              reason,
              blocked_at: nowIso,
            })
            .select("*")
            .single();
          if (error || !inserted) {
            console.error("[admin/customers] block insert error:", error);
            return NextResponse.json(
              { error: "Failed to block phone number." },
              { status: 500 }
            );
          }
          blockedNumber = inserted as BlockedNumber;
        }
      } else {
        const demoStore = getDemoStoreMutable();
        const existing = demoStore.blockedNumbers.find(
          (b) => extractPhoneLast10(b.phone) === last10
        );
        if (existing) {
          existing.reason = reason;
          existing.blocked_at = nowIso;
          blockedNumber = existing;
        } else {
          blockedNumber = {
            id: `blk-${randomUUID().slice(0, 8)}`,
            phone: displayPhone,
            reason,
            blocked_at: nowIso,
          };
          demoStore.blockedNumbers.unshift(blockedNumber);
        }
      }

      await recordAdminActivity({
        actor_email: actorEmail,
        action: "blocked_number",
        section: "Customers & Fraud Shield",
        detail: `Blocked ${blockedNumber.phone} (${reason}).`,
      });

      return NextResponse.json({ blockedNumber }, { status: 201 });
    }

    if (data.action === "unblock_number") {
      const id = data.id ?? "";
      const rawPhone = data.phone ?? "";
      const targetLast10 = rawPhone ? extractPhoneLast10(rawPhone) : "";

      if (!id && targetLast10.length < 10) {
        return NextResponse.json(
          { error: "Valid id or 10-digit phone is required to unblock." },
          { status: 400 }
        );
      }

      let removedPhone = rawPhone || id;

      if (isSupabaseConfigured()) {
        const admin = createSupabaseAdminClient();
        if (!admin) {
          return NextResponse.json(
            { error: "Storage service is not configured." },
            { status: 500 }
          );
        }

        if (id) {
          const { data: existing, error: fetchErr } = await admin
            .from("blocked_numbers")
            .select("id, phone")
            .eq("id", id)
            .maybeSingle();

          if (fetchErr) {
            console.error("[admin/customers] unblock fetch error:", fetchErr);
            return NextResponse.json(
              { error: "Failed to look up blocked number." },
              { status: 500 }
            );
          }
          if (!existing) {
            return NextResponse.json(
              { error: "Blocked number not found." },
              { status: 404 }
            );
          }

          removedPhone = existing.phone as string;
          const { error: deleteErr } = await admin
            .from("blocked_numbers")
            .delete()
            .eq("id", id);
          if (deleteErr) {
            console.error("[admin/customers] unblock delete error:", deleteErr);
            return NextResponse.json(
              { error: "Failed to unblock phone number." },
              { status: 500 }
            );
          }
        } else {
          const allBlocked = await getBlockedNumbers();
          const match = allBlocked.find(
            (b) => extractPhoneLast10(b.phone) === targetLast10
          );
          if (!match) {
            return NextResponse.json(
              { error: "Blocked number not found." },
              { status: 404 }
            );
          }
          removedPhone = match.phone;
          const { error: deleteErr } = await admin
            .from("blocked_numbers")
            .delete()
            .eq("id", match.id);
          if (deleteErr) {
            console.error("[admin/customers] unblock delete error:", deleteErr);
            return NextResponse.json(
              { error: "Failed to unblock phone number." },
              { status: 500 }
            );
          }
        }
      } else {
        const demoStore = getDemoStoreMutable();
        const index = demoStore.blockedNumbers.findIndex((b) =>
          id ? b.id === id : extractPhoneLast10(b.phone) === targetLast10
        );
        if (index === -1) {
          return NextResponse.json(
            { error: "Blocked number not found." },
            { status: 404 }
          );
        }
        removedPhone = demoStore.blockedNumbers[index].phone;
        demoStore.blockedNumbers.splice(index, 1);
      }

      await recordAdminActivity({
        actor_email: actorEmail,
        action: "unblocked_number",
        section: "Customers & Fraud Shield",
        detail: `Unblocked ${removedPhone}.`,
      });

      return NextResponse.json({ unblocked: true, phone: removedPhone });
    }

    if (data.action === "resolve_enquiry") {
      const { id, status: nextStatus } = data;
      let updated: CustomerEnquiry;

      if (isSupabaseConfigured()) {
        const admin = createSupabaseAdminClient();
        if (!admin) {
          return NextResponse.json(
            { error: "Storage service is not configured." },
            { status: 500 }
          );
        }

        const { data: row, error } = await admin
          .from("customer_enquiries")
          .update({ status: nextStatus })
          .eq("id", id)
          .select("*")
          .maybeSingle();

        if (error) {
          console.error("[admin/customers] resolve_enquiry error:", error);
          return NextResponse.json(
            { error: "Failed to update enquiry." },
            { status: 500 }
          );
        }
        if (!row) {
          return NextResponse.json(
            { error: "Enquiry not found." },
            { status: 404 }
          );
        }
        updated = row as CustomerEnquiry;
      } else {
        const demoStore = getDemoStoreMutable();
        const found = demoStore.enquiries.find((e) => e.id === id);
        if (!found) {
          return NextResponse.json(
            { error: "Enquiry not found." },
            { status: 404 }
          );
        }
        found.status = nextStatus;
        updated = found;
      }

      await recordAdminActivity({
        actor_email: actorEmail,
        action: "resolved_enquiry",
        section: "Customer Enquiries",
        detail: `Marked enquiry from ${updated.name} (${updated.phone}) as ${nextStatus}.`,
      });

      return NextResponse.json({ enquiry: updated });
    }

    if (data.action === "delete_enquiry") {
      if (isSupabaseConfigured()) {
        if (!isValidUuid(data.id)) {
          return NextResponse.json({ error: "Invalid enquiry UUID." }, { status: 400 });
        }
        const admin = createSupabaseAdminClient();
        if (!admin) {
          return NextResponse.json({ error: "Storage service is not configured." }, { status: 500 });
        }
        const { error } = await admin
          .from("customer_enquiries")
          .delete()
          .eq("id", data.id);
        if (error) {
          return NextResponse.json({ error: "Failed to delete enquiry." }, { status: 500 });
        }
      } else {
        const demoStore = getDemoStoreMutable();
        const before = demoStore.enquiries.length;
        demoStore.enquiries = demoStore.enquiries.filter((e) => e.id !== data.id);
        if (demoStore.enquiries.length === before) {
          return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
        }
      }
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "enquiry_deleted",
        section: "customers",
        detail: `Deleted customer enquiry (${data.id}).`,
      });
      return NextResponse.json({ deleted: true, id: data.id });
    }

    if (data.action === "delete_subscriber") {
      if (isSupabaseConfigured()) {
        if (!isValidUuid(data.id)) {
          return NextResponse.json({ error: "Invalid subscriber UUID." }, { status: 400 });
        }
        const admin = createSupabaseAdminClient();
        if (!admin) {
          return NextResponse.json({ error: "Storage service is not configured." }, { status: 500 });
        }
        const { error } = await admin
          .from("newsletter_subscribers")
          .delete()
          .eq("id", data.id);
        if (error) {
          return NextResponse.json({ error: "Failed to delete newsletter subscriber." }, { status: 500 });
        }
      } else {
        const demoStore = getDemoStoreMutable();
        const before = demoStore.subscribers.length;
        demoStore.subscribers = demoStore.subscribers.filter((s) => s.id !== data.id);
        if (demoStore.subscribers.length === before) {
          return NextResponse.json({ error: "Subscriber not found." }, { status: 404 });
        }
      }
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "subscriber_deleted",
        section: "customers",
        detail: `Deleted newsletter subscriber (${data.id}).`,
      });
      return NextResponse.json({ deleted: true, id: data.id });
    }

    if (data.action === "delete_signin") {
      const removed = await deleteSignedInCustomer(data.id);
      if (!removed) {
        return NextResponse.json({ error: "Sign-in record not found." }, { status: 404 });
      }
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "customer_signin_deleted",
        section: "signed-in-customers",
        detail: `Deleted customer sign-in record (${data.id}).`,
      });
      return NextResponse.json({ deleted: true, id: data.id });
    }

    if (data.action === "delete_customer") {
      const targetLast10 = data.phone ? extractPhoneLast10(data.phone) : "";
      const targetEmail = data.email?.trim().toLowerCase() ?? "";
      const allOrders = await getOrders();
      const matchingOrderIds = allOrders
        .filter((order) => {
          const ordLast10 = extractPhoneLast10(order.customer_phone);
          const ordEmail = order.customer_email?.trim().toLowerCase() ?? "";
          const matchPhone = Boolean(targetLast10 && ordLast10 === targetLast10);
          const matchEmail = Boolean(targetEmail && ordEmail === targetEmail);
          return matchPhone || matchEmail;
        })
        .map((order) => order.id);

      if (matchingOrderIds.length > 0) {
        if (isSupabaseConfigured()) {
          const admin = createSupabaseAdminClient();
          if (!admin) {
            return NextResponse.json({ error: "Storage service is not configured." }, { status: 500 });
          }
          await admin.from("accounting_ledger").delete().in("order_id", matchingOrderIds);
          await admin.from("return_requests").delete().in("order_id", matchingOrderIds);
          await admin.from("shipments").delete().in("order_id", matchingOrderIds);
          await admin.from("order_items").delete().in("order_id", matchingOrderIds);
          const { error: deleteOrdersErr } = await admin
            .from("orders")
            .delete()
            .in("id", matchingOrderIds);
          if (deleteOrdersErr) {
            return NextResponse.json(
              { error: deleteOrdersErr.message || "Failed to delete customer orders." },
              { status: 500 }
            );
          }
        } else {
          const idSet = new Set(matchingOrderIds);
          const demoStore = getDemoStoreMutable();
          demoStore.orders = demoStore.orders.filter((o) => !idSet.has(o.id));
          demoStore.ledger = demoStore.ledger.filter(
            (l) => !l.order_id || !idSet.has(l.order_id)
          );
          demoStore.returnRequests = demoStore.returnRequests.filter(
            (r) => !idSet.has(r.order_id)
          );
        }
      }

      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "customer_deleted",
        section: "customers",
        detail: `Deleted customer (${targetLast10 || targetEmail}) and ${matchingOrderIds.length} associated order(s).`,
      });

      return NextResponse.json({
        deleted: true,
        deletedOrdersCount: matchingOrderIds.length,
      });
    }

    // whatsapp_broadcast
    const messageText = data.message;
    const audience = data.audience;

    const [orders, enquiries, blocked] = await Promise.all([
      getOrders(),
      getCustomerEnquiries(),
      getBlockedNumbers(),
    ]);

    const blockedSet = new Set(
      blocked.map((b) => extractPhoneLast10(b.phone)).filter(Boolean)
    );
    const recipients = new Set<string>();

    const orderCountsByPhone = new Map<string, number>();
    for (const order of orders) {
      const last10 = extractPhoneLast10(order.customer_phone);
      if (!last10 || blockedSet.has(last10)) continue;
      orderCountsByPhone.set(
        last10,
        (orderCountsByPhone.get(last10) ?? 0) + 1
      );
    }

    if (audience === "repeat") {
      for (const [phone, count] of orderCountsByPhone.entries()) {
        if (count > 1) recipients.add(phone);
      }
    } else if (audience === "enquiries") {
      for (const enq of enquiries) {
        const last10 = extractPhoneLast10(enq.phone);
        if (last10 && !blockedSet.has(last10)) recipients.add(last10);
      }
    } else {
      for (const phone of orderCountsByPhone.keys()) {
        recipients.add(phone);
      }
      if (audience === "all") {
        for (const enq of enquiries) {
          const last10 = extractPhoneLast10(enq.phone);
          if (last10 && !blockedSet.has(last10)) recipients.add(last10);
        }
      }
    }

    const recipientCount = recipients.size;
    const previewSnippet =
      messageText.length > 72
        ? `${messageText.slice(0, 72)}...`
        : messageText;

    await recordAdminActivity({
      actor_email: actorEmail,
      action: "whatsapp_broadcast",
      section: "WhatsApp & Alerts",
      detail: `Queued WhatsApp broadcast to ${recipientCount} ${audience} recipient${recipientCount === 1 ? "" : "s"}: "${previewSnippet}"`,
    });

    return NextResponse.json({
      sent: true,
      mode: session.mode,
      audience,
      recipientCount,
      message: messageText,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    console.error("[admin/customers] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to process customer action." },
      { status: 500 }
    );
  }
}
