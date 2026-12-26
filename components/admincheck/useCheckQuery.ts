"use client";

import { useCallback, useEffect, useState } from "react";
import { checkApi, CheckApiError } from "@/lib/check/api";

type State<T> = { data: T | null; error: CheckApiError | null; loading: boolean };

/** يجلب `path` من خادم التشييك (GET). مرّر null لتعطيل الطلب مؤقتاً. */
export function useCheckQuery<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ data: null, error: null, loading: path !== null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (path === null) return;
    const ctrl = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- بدء التحميل قبل الطلب هو المقصود
    setState((s) => ({ ...s, loading: true, error: null }));
    checkApi<T>(path, { signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setState({
          data: null,
          error: e instanceof CheckApiError ? e : new CheckApiError("خطأ غير متوقع.", 0, "UNKNOWN"),
          loading: false,
        });
      });
    return () => ctrl.abort();
  }, [path, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}
