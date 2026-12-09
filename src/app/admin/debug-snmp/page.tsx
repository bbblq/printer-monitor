'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Monitor } from 'lucide-react';
import { SnmpDebugger } from '@/components/SnmpDebugger';
import { Printer } from '@/lib/types';

export default function DebugSNMPPage() {
    const [printers, setPrinters] = useState<Printer[]>([]);

    useEffect(() => {
        fetch('/api/printers')
            .then((r) => (r.ok ? r.json() : []))
            .then((data) => {
                if (Array.isArray(data)) setPrinters(data);
            })
            .catch(console.error);
    }, []);

    return (
        <div className="min-h-screen bg-[#f1f5f9]">
            <header className="bg-white border-b border-slate-200 px-6 py-3.5 sticky top-0 z-10">
                <div className="max-w-6xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/admin"
                            className="p-2 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors"
                            title="返回管理后台"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <h1 className="text-lg font-extrabold text-slate-900">SNMP 调试工具</h1>
                    </div>
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg"
                    >
                        <Monitor size={14} />
                        返回看板
                    </Link>
                </div>
            </header>

            <main className="max-w-6xl mx-auto p-6">
                <SnmpDebugger printers={printers} />
            </main>
        </div>
    );
}
