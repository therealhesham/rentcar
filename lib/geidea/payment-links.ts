import "server-only";
import { geideaFetch, getGeideaConfig } from "@/lib/geidea/client";

/**
 * روابط دفع جيديا (Pay by Link): https://docs.geidea.net/reference/create-payment-link
 *
 * جلسة الـ HPP العادية تنتهي بعد ١٥ دقيقة فلا تصلح لرابط يُرسل لعميل؛ هذه الروابط لها
 * تاريخ انتهاء نحدده. جيديا هي مصدر الحقيقة للقائمة والحالة — لا جدول محلي.
 *
 * المرجع يبدأ بـ `paylink-` عمداً: لا يطابق `booking-{id}-{ts}` فلا يمكن لدفعة رابط أن
 * تعلّم حجزاً مدفوعاً بالخطأ.
 */

const PATH = "/payment-intent/api/v1/direct/eInvoice";
const LIST_WINDOW_DAYS = 30;
const LIST_PAGE_SIZE = 100;
const LIST_MAX_PAGES = 5;
const DAY_MS = 86_400_000;

type RawLinkOrder = { orderId?: string; status?: string; detailedStatus?: string };

type RawPaymentIntent = {
  paymentIntentId?: string;
  link?: string | null;
  amount?: number;
  currency?: string;
  status?: string;
  createdDate?: string | null;
  expiryDate?: string | null;
  customer?: { name?: string | null; email?: string | null; phoneNumber?: string | null } | null;
  eInvoiceDetails?: {
    merchantReferenceId?: string | null;
    eInvoiceItems?: Array<{ description?: string | null }> | null;
  } | null;
  orders?: RawLinkOrder[] | null;
};

type Envelope = {
  responseCode?: string;
  responseMessage?: string;
  detailedResponseMessage?: string;
};

export type GeideaPaymentLinkState = "PAID" | "EXPIRED" | "OPEN" | "OTHER";

export type GeideaPaymentLink = {
  id: string;
  url: string | null;
  amount: number;
  currency: string;
  /** الحالة كما تعيدها جيديا (Created / SentToCustomer / …). */
  rawStatus: string;
  state: GeideaPaymentLinkState;
  /** جيديا لا تسمح بالحذف إلا في حالة Created. */
  canDelete: boolean;
  createdAt: string | null;
  expiresAt: string | null;
  customerName: string | null;
  customerContact: string | null;
  description: string | null;
  reference: string | null;
};

function assertSuccess(data: Envelope, action: string): void {
  if (data.responseCode !== "000") {
    throw new Error(
      `Geidea ${action} failed: ${data.responseCode ?? "—"} ${data.detailedResponseMessage ?? data.responseMessage ?? ""}`.trim(),
    );
  }
}

function linkState(p: RawPaymentIntent): GeideaPaymentLinkState {
  const status = (p.status ?? "").trim().toLowerCase();
  const paidOrder = (p.orders ?? []).some(
    (o) => (o.detailedStatus ?? "").trim().toLowerCase() === "paid",
  );
  if (status === "paid" || paidOrder) return "PAID";
  const expiry = p.expiryDate ? Date.parse(p.expiryDate) : NaN;
  if (status === "expired" || (Number.isFinite(expiry) && expiry < Date.now())) return "EXPIRED";
  if (status === "created" || status === "senttocustomer") return "OPEN";
  return "OTHER";
}

function normalize(p: RawPaymentIntent): GeideaPaymentLink {
  const state = linkState(p);
  const url = p.link?.trim() ?? "";
  return {
    id: p.paymentIntentId ?? "",
    url: url.startsWith("https://") ? url : null,
    amount: Number(p.amount ?? 0),
    currency: p.currency ?? "",
    rawStatus: p.status ?? "",
    state,
    canDelete: state !== "PAID" && (p.status ?? "").trim().toLowerCase() === "created",
    createdAt: p.createdDate ?? null,
    expiresAt: p.expiryDate ?? null,
    customerName: p.customer?.name?.trim() || null,
    customerContact: p.customer?.phoneNumber?.trim() || p.customer?.email?.trim() || null,
    description: p.eInvoiceDetails?.eInvoiceItems?.[0]?.description?.trim() || null,
    reference: p.eInvoiceDetails?.merchantReferenceId ?? null,
  };
}

function requireConfig() {
  const cfg = getGeideaConfig();
  if (!cfg) throw new Error("Geidea غير مهيّأة — أضف مفاتيح البيئة.");
  return cfg;
}

export async function createGeideaPaymentLink(args: {
  amountSar: number;
  description: string;
  customerName: string;
  /** ٩ أرقام محلية (5XXXXXXXX). مطلوب أحد الاثنين: الجوال أو البريد. */
  phoneLocalNine: string | null;
  email: string | null;
  validDays: number;
  language: "ar" | "en";
}): Promise<GeideaPaymentLink & { url: string }> {
  const cfg = requireConfig();
  const amount = Math.round(args.amountSar * 100) / 100;

  const data = await geideaFetch<Envelope & { paymentIntent?: RawPaymentIntent }>(cfg, PATH, {
    method: "POST",
    quiet: true,
    body: {
      amount,
      currency: "SAR",
      customer: {
        name: args.customerName,
        ...(args.phoneLocalNine
          ? { phoneCountryCode: "+966", phoneNumber: args.phoneLocalNine }
          : {}),
        ...(args.email ? { email: args.email } : {}),
      },
      eInvoiceDetails: {
        type: "Detailed",
        language: args.language === "en" ? "EN" : "AR",
        merchantReferenceId: `paylink-${Date.now()}`,
        subtotal: amount,
        grandTotal: amount,
        eInvoiceItems: [
          { description: args.description, price: amount, quantity: 1, total: amount },
        ],
      },
      expiryDate: new Date(Date.now() + args.validDays * DAY_MS).toISOString(),
    },
  });

  assertSuccess(data, "payment link");
  const link = normalize(data.paymentIntent ?? {});
  if (!link.id || !link.url) throw new Error("Geidea payment link failed: الرد لا يحتوي على رابط.");
  return { ...link, url: link.url };
}

/** روابط آخر ٣٠ يوماً — تشمل ما أُنشئ من بوابة جيديا نفسها — الأحدث أولاً. */
export async function listGeideaPaymentLinks(): Promise<GeideaPaymentLink[]> {
  const cfg = requireConfig();
  const from = new Date(Date.now() - LIST_WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10);
  const byId = new Map<string, GeideaPaymentLink>();

  for (let page = 0; page < LIST_MAX_PAGES; page++) {
    const query = `?FromDate=${from}&SortOrder=DESC&Skip=${page * LIST_PAGE_SIZE}&Take=${LIST_PAGE_SIZE}`;
    const data = await geideaFetch<Envelope & { paymentIntents?: RawPaymentIntent[] }>(
      cfg,
      `${PATH}${query}`,
      { method: "GET", quiet: true },
    );
    const batch = data.paymentIntents ?? [];
    for (const raw of batch) {
      const link = normalize(raw);
      if (link.id) byId.set(link.id, link);
    }
    if (batch.length < LIST_PAGE_SIZE) break;
  }

  return [...byId.values()].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

export async function deleteGeideaPaymentLink(id: string): Promise<void> {
  const cfg = requireConfig();
  const data = await geideaFetch<Envelope>(cfg, `${PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    quiet: true,
  });
  assertSuccess(data, "payment link delete");
}
