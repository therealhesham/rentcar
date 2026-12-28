/** مدد صلاحية رابط الدفع بالأيام — مشتركة بين النموذج والتحقق في الخادم. */
export const PAYMENT_LINK_VALID_DAYS = [1, 3, 7, 14, 30] as const;
export const PAYMENT_LINK_DEFAULT_DAYS = 7;
/** سقف وقائي ضد خطأ كتابة المبلغ (أصفار زائدة). */
export const PAYMENT_LINK_MAX_AMOUNT_SAR = 1_000_000;
export const PAYMENT_LINK_DESCRIPTION_MAX = 200;
export const PAYMENT_LINK_NAME_MAX = 100;
