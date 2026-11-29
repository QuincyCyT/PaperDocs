import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastTone = 'success' | 'info';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const nextIdRef = useRef(0);

  const showToast = useCallback((text: string, tone: ToastTone = 'success') => {
    nextIdRef.current += 1;
    setToast({ id: nextIdRef.current, text, tone });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return { toast, showToast, dismissToast };
}
