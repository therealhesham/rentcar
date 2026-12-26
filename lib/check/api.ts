/**
 * عميل خادم التشييك (Nest) للمتصفح. المسار `/api/check/*` يُمرَّر بـ rewrite في next.config.ts إلى
 * `${CHECK_API_INTERNAL_URL}/v1/*` على نفس النطاق، فيصل كوكي admin_session تلقائياً.
 * لا server actions ولا route handlers هنا: الخادم يتحقق من الكوكي ويقرأ الصلاحيات من القاعدة.
 */
export class CheckApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "CheckApiError";
  }
}

/** الرأس الذي يشترطه خادم التشييك للطلبات المغيِّرة (حماية CSRF إضافية). نرسله دائماً. */
const CHECK_HEADER = "x-admincheck";

export async function checkApi<T>(
  path: string,
  init: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/check/${path.replace(/^\/+/, "")}`, {
      method: init.method ?? "GET",
      headers: {
        Accept: "application/json",
        [CHECK_HEADER]: "1",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
      signal: init.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new CheckApiError("تعذّر الاتصال بخادم التشييك.", 0, "NETWORK");
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      /* غير JSON: يحدث عند غياب الـ rewrite فيعود html من الموقع نفسه */
    }
  }
  if (!res.ok) {
    const body = (json ?? {}) as { code?: string; message?: string };
    const message =
      res.status === 404 && json == null
        ? "خادم التشييك غير مربوط (CHECK_API_INTERNAL_URL)."
        : (body.message ?? `خطأ ${res.status}`);
    throw new CheckApiError(message, res.status, body.code ?? `HTTP_${res.status}`);
  }
  if (json == null && text) throw new CheckApiError("رد غير متوقع من خادم التشييك.", res.status, "BAD_RESPONSE");
  return json as T;
}

export type CheckMe = {
  user: {
    id: number;
    name: string | null;
    emId: number | null;
    role: string;
    branch: string | null;
    branches: string[];
  };
  permissions: Record<string, boolean> | string[];
};

export type CashBranchSummary = {
  id: number;
  name: string;
  balance: number;
  status: "active" | "frozen";
  pendingRequests: number;
  hasReviewIssue: boolean;
};

export type CashTx = {
  id: number;
  branch: string;
  type: "feed" | "handover" | string;
  status: "pending" | "accepted" | "rejected" | string;
  amount: number;
  notes: string | null;
  rejectionReason: string | null;
  requiresReview: boolean;
  createdAt: string;
  processedAt: string | null;
  sender: { id: number; name: string } | null;
  receiver: { id: number; name: string } | null;
  expenses: { id: number; notes: string; amount: number; contractNumber: string | null }[];
};

export type CashHistory = {
  items: CashTx[];
  total: number;
  page: number;
  totalPages: number;
  summary: {
    total: number;
    acceptedCount: number;
    pendingCount: number;
    rejectedCount: number;
    reviewCount: number;
    feedAcceptedTotal: number;
    handoverAcceptedTotal: number;
    pendingTotal: number;
    expensesTotal: number;
  };
};

export type VehicleHit = {
  id: number;
  plate: string;
  carModel: string;
  color: string | null;
  status: string;
  statusLabel: string;
  currentBranch: string | null;
};

export type VehicleDetail = VehicleHit & {
  openMovement: null | {
    movementId: number;
    contractNumber: number | null;
    openedAt: string;
    branchOut: string | null;
    clientName: string | null;
    clientId: string | null;
    meterReadingOut: number | null;
    fuelLevelOut: string | null;
  };
};

export type VehicleDamage = {
  id: number;
  partCode: string;
  kind: string;
  /** موضع العلامة على الكروكي، من 0 إلى 1 من عرضه وارتفاعه */
  posX: number;
  posY: number;
  description: string | null;
  origin: string;
  recordedAt: string;
  recordedByName: string;
  photos: string[];
};

export const CHECK_ROLE_LABELS: Record<string, string> = {
  employee: "موظف",
  accountant: "محاسب",
  admin: "مشرف",
  super_admin: "مدير نظام",
  owner: "مالك",
};
