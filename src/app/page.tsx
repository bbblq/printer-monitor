'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle,
    History,
    Monitor,
    RefreshCw,
    Search,
    Settings,
    X,
} from 'lucide-react';
import { Printer } from '@/lib/types';
import { PrinterCard } from '@/components/PrinterCard';
import { HistoryModal } from '@/components/HistoryModal';
import { useToast } from '@/components/Toast';
import { getPrinterHealth, isColorPrinter } from '@/lib/printerClient';

type StatusFilter = 'all' | 'healthy' | 'warning' | 'offline';
type TypeFilter = 'all' | 'color' | 'mono';

export default function Dashboard() {
    const toast = useToast();
    const [printers, setPrinters] = useState<Printer[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshingId, setRefreshingId] = useState<number | null>(null);
    const [selectedPrinter, setSelectedPrinter] = useState<Printer | null>(null);
    const [settings, setSettings] = useState({
        system_title: 'Printer Monitor',
        system_logo: '',
        timezone: 'Asia/Shanghai',
    });

    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');

    const fetchPrinters = useCallback(async () => {
        try {
            const res = await fetch('/api/printers');
            if (res.ok) {
                const data = await res.json();
                setPrinters(Array.isArray(data) ? data : []);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchSettings = useCallback(async () => {
        try {
            const res = await fetch('/api/settings');
            if (res.ok) {
                const data = await res.json();
                setSettings((prev) => ({
                    system_title: data.system_title || prev.system_title,
                    system_logo: data.system_logo || '',
                    timezone: data.timezone || prev.timezone,
                }));
            }
        } catch (e) {
            console.error(e);
        }
    }, []);

    const handleRefreshAll = async () => {
        if (refreshing) return;
        setRefreshing(true);
        const start = Date.now();
        try {
            const res = await fetch('/api/printers/refresh', { method: 'POST' });
            await fetchPrinters();
            const sec = ((Date.now() - start) / 1000).toFixed(1);
            if (res.ok) {
                toast.success(`全部设备状态已刷新 (${sec}s)`);
            } else {
                toast.error('部分设备刷新失败');
            }
        } catch {
            toast.error('刷新请求失败');
        } finally {
            setRefreshing(false);
        }
    };

    const handleRefreshSingle = async (printerId: number) => {
        if (refreshingId !== null) return;
        setRefreshingId(printerId);
        try {
            const res = await fetch(`/api/printers/${printerId}/refresh`, { method: 'POST' });
            await fetchPrinters();
            if (res.ok) {
                toast.success('设备状态已更新');
            } else {
                const data = await res.json().catch(() => ({}));
                toast.error(data.error || '设备刷新失败');
            }
        } catch {
            toast.error('刷新请求失败');
        } finally {
            setRefreshingId(null);
        }
    };

    useEffect(() => {
        fetchPrinters();
        fetchSettings();
        const interval = setInterval(fetchPrinters, 60000);
        return () => clearInterval(interval);
    }, [fetchPrinters, fetchSettings]);

    const stats = useMemo(() => {
        let healthy = 0;
        let warning = 0;
        let offline = 0;
        for (const p of printers) {
            const h = getPrinterHealth(p);
            if (h.state === 'healthy') healthy++;
            else if (h.state === 'fault' || h.state === 'low') warning++;
            else offline++;
        }
        return { total: printers.length, healthy, warning, offline };
    }, [printers]);

    const filteredPrinters = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return printers.filter((p) => {
            const h = getPrinterHealth(p);
            if (statusFilter === 'healthy' && h.state !== 'healthy') return false;
            if (statusFilter === 'warning' && h.state !== 'fault' && h.state !== 'low') return false;
            if (statusFilter === 'offline' && h.state !== 'offline' && h.state !== 'pending') return false;

            if (typeFilter === 'color' && !isColorPrinter(p)) return false;
            if (typeFilter === 'mono' && isColorPrinter(p)) return false;

            if (q) {
                const haystack = `${p.location} ${p.name} ${p.brand} ${p.model} ${p.ip} ${
                    p.consumable_model || ''
                }`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }, [printers, searchQuery, statusFilter, typeFilter]);

    const hasActiveFilters = statusFilter !== 'all' || typeFilter !== 'all' || searchQuery.trim() !== '';

    return (
        <div className="min-h-screen bg-[#f1f5f9] flex flex-col">
            {/* 紧凑顶部导航栏 */}
            <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 py-2.5 sticky top-0 z-20 shadow-xs">
                <div className="max-w-[1440px] mx-auto flex justify-between items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                        {settings.system_logo ? (
                            <img src={settings.system_logo} alt="Logo" className="w-8 h-8 object-contain rounded-lg" />
                        ) : (
                            <div className="bg-slate-900 text-white p-2 rounded-lg shadow-xs">
                                <Monitor size={17} className="stroke-[2.5px]" />
                            </div>
                        )}
                        <div>
                            <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-none">
                                {settings.system_title}
                            </h1>
                            <div className="text-[11px] font-semibold text-slate-500 mt-0.5 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                <span>实时监控 &bull; {printers.length} 台设备</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href="/history"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-all text-xs font-bold text-slate-700"
                        >
                            <History size={14} />
                            <span>更换统计</span>
                        </Link>
                        <button
                            type="button"
                            onClick={handleRefreshAll}
                            disabled={refreshing}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-all active:scale-95 text-xs font-bold disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                            {refreshing ? '刷新中...' : '刷新全部'}
                        </button>
                        <Link
                            href="/admin"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-all text-xs font-bold"
                        >
                            <Settings size={14} />
                            <span>管理后台</span>
                        </Link>
                    </div>
                </div>
            </header>

            <main className="max-w-[1440px] w-full mx-auto px-4 py-4 flex-1">
                {/* 单行紧凑筛选工具栏（融合状态 KPI、机型过滤与搜索） */}
                <div className="bg-white rounded-xl border border-slate-200/90 px-3 py-2 mb-4 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                            type="button"
                            onClick={() => setStatusFilter('all')}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                                statusFilter === 'all'
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                            }`}
                        >
                            <span>全部</span>
                            <span className="tabular-nums opacity-85">{stats.total}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter(statusFilter === 'healthy' ? 'all' : 'healthy')}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                                statusFilter === 'healthy'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                        >
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    statusFilter === 'healthy' ? 'bg-white' : 'bg-emerald-500'
                                }`}
                            />
                            <span>正常</span>
                            <span className="tabular-nums">{stats.healthy}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter(statusFilter === 'warning' ? 'all' : 'warning')}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                                statusFilter === 'warning'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                            }`}
                        >
                            <AlertTriangle size={12} />
                            <span>预警</span>
                            <span className="tabular-nums">{stats.warning}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter(statusFilter === 'offline' ? 'all' : 'offline')}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                                statusFilter === 'offline'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                        >
                            <span>离线</span>
                            <span className="tabular-nums">{stats.offline}</span>
                        </button>

                        <div className="h-4 w-px bg-slate-200 mx-1 hidden sm:block" />

                        <div className="inline-flex bg-slate-100 rounded-lg p-0.5">
                            {(
                                [
                                    { key: 'all', label: '全部机型' },
                                    { key: 'color', label: '彩机' },
                                    { key: 'mono', label: '黑白' },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setTypeFilter(tab.key)}
                                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                                        typeFilter === tab.key
                                            ? 'bg-white text-slate-900 shadow-xs'
                                            : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                        <div className="relative flex-1 sm:w-56">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="搜索位置、型号、IP、耗材..."
                                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchQuery('');
                                    setStatusFilter('all');
                                    setTypeFilter('all');
                                }}
                                className="px-2.5 py-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap"
                            >
                                重置
                            </button>
                        )}
                    </div>
                </div>

                {/* 紧凑自适应网格：半屏 3 列、大屏 5 列 */}
                {loading ? (
                    <div className="grid [grid-template-columns:repeat(auto-fill,minmax(228px,1fr))] gap-3.5">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                            <div
                                key={i}
                                className="h-64 bg-white rounded-xl border border-slate-200 p-4 animate-pulse flex flex-col justify-between"
                            >
                                <div className="space-y-2">
                                    <div className="h-4 bg-slate-100 rounded w-2/3" />
                                    <div className="h-3 bg-slate-100 rounded w-1/2" />
                                    <div className="h-5 bg-slate-100 rounded w-1/3" />
                                </div>
                                <div className="flex gap-2 justify-between pt-4">
                                    {[1, 2, 3, 4].map((j) => (
                                        <div key={j} className="h-24 flex-1 bg-slate-100 rounded-md" />
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : filteredPrinters.length > 0 ? (
                    <div className="grid [grid-template-columns:repeat(auto-fill,minmax(228px,1fr))] gap-3.5">
                        {filteredPrinters.map((printer) => (
                            <PrinterCard
                                key={printer.id}
                                printer={printer}
                                timezone={settings.timezone}
                                onViewHistory={setSelectedPrinter}
                                onRefreshPrinter={handleRefreshSingle}
                                refreshing={refreshingId === printer.id}
                            />
                        ))}
                    </div>
                ) : printers.length === 0 ? (
                    <div className="bg-white rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center py-20 text-slate-400">
                        <Monitor size={40} className="mb-3 opacity-30" />
                        <p className="font-bold text-slate-600 text-sm">暂无打印机配置</p>
                        <p className="text-xs mt-1 mb-4">请前往管理后台添加或导入打印机设备</p>
                        <Link
                            href="/admin"
                            className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors"
                        >
                            前往管理后台
                        </Link>
                    </div>
                ) : (
                    <div className="bg-white rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center py-16 text-slate-400">
                        <Search size={32} className="mb-2 opacity-30" />
                        <p className="font-bold text-slate-600 text-sm">没有符合筛选条件的设备</p>
                        <button
                            type="button"
                            onClick={() => {
                                setSearchQuery('');
                                setStatusFilter('all');
                                setTypeFilter('all');
                            }}
                            className="mt-3 px-4 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold hover:bg-blue-100"
                        >
                            显示全部 {printers.length} 台设备
                        </button>
                    </div>
                )}
            </main>

            <footer className="max-w-[1440px] w-full mx-auto px-4 py-4 text-center">
                <a
                    href="https://github.com/bbblq/printer-monitor"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-slate-400 font-medium hover:text-slate-600 transition-colors"
                >
                    &copy; 2026 {settings.system_title} by bbblq
                </a>
            </footer>

            {selectedPrinter && (
                <HistoryModal
                    printer={selectedPrinter}
                    onClose={() => setSelectedPrinter(null)}
                    readOnly={true}
                />
            )}
        </div>
    );
}
