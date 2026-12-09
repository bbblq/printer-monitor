'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
    id: number;
    type: ToastType;
    message: string;
}

interface ToastContextValue {
    toast: {
        success: (message: string) => void;
        error: (message: string) => void;
        info: (message: string) => void;
    };
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);

    const removeToast = useCallback((id: number) => {
        setItems((prev) => prev.filter((item) => item.id !== id));
    }, []);

    const pushToast = useCallback(
        (type: ToastType, message: string) => {
            const id = nextToastId++;
            setItems((prev) => [...prev.slice(-4), { id, type, message }]);
            setTimeout(() => {
                removeToast(id);
            }, 3200);
        },
        [removeToast]
    );

    const value: ToastContextValue = {
        toast: {
            success: (msg) => pushToast('success', msg),
            error: (msg) => pushToast('error', msg),
            info: (msg) => pushToast('info', msg),
        },
    };

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none max-w-sm w-full px-4 sm:px-0">
                {items.map((item) => {
                    const styles =
                        item.type === 'success'
                            ? 'bg-emerald-950/95 text-emerald-50 border-emerald-700/60'
                            : item.type === 'error'
                            ? 'bg-rose-950/95 text-rose-50 border-rose-700/60'
                            : 'bg-slate-900/95 text-slate-50 border-slate-700/60';

                    const Icon =
                        item.type === 'success'
                            ? CheckCircle2
                            : item.type === 'error'
                            ? AlertCircle
                            : Info;

                    const iconColor =
                        item.type === 'success'
                            ? 'text-emerald-400'
                            : item.type === 'error'
                            ? 'text-rose-400'
                            : 'text-sky-400';

                    return (
                        <div
                            key={item.id}
                            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl backdrop-blur-md text-sm font-medium transition-all ${styles}`}
                        >
                            <Icon size={17} className={`shrink-0 ${iconColor}`} />
                            <span className="flex-1 leading-snug">{item.message}</span>
                            <button
                                type="button"
                                onClick={() => removeToast(item.id)}
                                className="text-white/50 hover:text-white transition-colors p-0.5"
                                aria-label="关闭提示"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast() {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        throw new Error('useToast must be used within ToastProvider');
    }
    return ctx.toast;
}
