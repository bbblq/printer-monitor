'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Droplet,
    FileSpreadsheet,
    History,
    Loader2,
    Monitor,
    Printer as PrinterIcon,
    Search,
    Settings,
} from 'lucide-react';
import { getColorHex, normalizeColorName } from '@/lib/color';
import { formatDbTimeForDisplay } from '@/lib/printerClient';
import { useToast } from '@/components/Toast';

interface HistoryRecord {
    id: number;
    printer_id: number;
    color: string;
    level: number;
    max_capacity: number;
    source: 'auto' | 'manual';
    remark: string;
    replaced_at: string;
    recorded_at: string;
    printer_name?: string | null;
    brand?: string | null;
    model?: string | null;
    location?: string | null;
    printer_ip?: string | null;
}

export default function HistoryPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [history, setHistory] = useState<HistoryRecord[]>([]);
    const [settings, setSettings] = useState({
        system_title: 'Printer Monitor',
        system_logo: '',
        timezone: 'Asia/Shanghai',
    });
    const [exporting, setExporting] = useState(false);

    const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
    const [yearOnly, setYearOnly] = useState(false);
    const [keyword, setKeyword] = useState('');
    const [sourceFilter, setSourceFilter] = useState<'all' | 'auto' | 'manual'>('all');

    // 动态年份列表，确保即使向左翻到更早年份也能在下拉框中正确显示
    const years = useMemo(() => {
        const currentYear = new Date().getFullYear();
        const minYear = Math.min(currentYear - 4, selectedYear);
        const list: number[] = [];
        for (let y = currentYear; y >= minYear; y--) {
            list.push(y);
        }
        return list;
    }, [selectedYear]);

    const months = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}月` }));

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const url = yearOnly
                ? `/api/history/all?year=${selectedYear}`
                : `/api/history/all?year=${selectedYear}&month=${selectedMonth}`;
            const [res, settingsRes] = await Promise.all([fetch(url), fetch('/api/settings')]);
            if (res.ok) {
                const data = await res.json();
                setHistory(Array.isArray(data) ? data : []);
            }
            if (settingsRes.ok) {
                const s = await settingsRes.json();
                setSettings((prev) => ({
                    system_title: s.system_title || prev.system_title,
                    system_logo: s.system_logo || '',
                    timezone: s.timezone || prev.timezone,
                }));
            }
        } catch (err) {
            console.error(err);
            toast.error('获取历史统计数据失败');
        } finally {
            setLoading(false);
        }
    }, [selectedYear, selectedMonth, yearOnly, toast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleExportExcel = async () => {
        if (exporting || history.length === 0) return;
        setExporting(true);
        try {
            const url = yearOnly
                ? `/api/history/export-excel?year=${selectedYear}`
                : `/api/history/export-excel?year=${selectedYear}&month=${selectedMonth}`;
            const res = await fetch(url);
            if (!res.ok) {
                const text = await res.text();
                throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
            }
            const blob = await res.blob();
            if (blob.size === 0) throw new Error('下载文件为空');

            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = yearOnly
                ? `耗材更换记录_${selectedYear}年.xlsx`
                : `耗材更换记录_${selectedYear}年${selectedMonth}月.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
            toast.success('Excel 导出成功');
        } catch (e: unknown) {
            toast.error(`导出失败: ${e instanceof Error ? e.message : '未知错误'}`);
        } finally {
            setExporting(false);
        }
    };

    const totalCount = history.length;
    const autoCount = history.filter((h) => h.source === 'auto').length;
    const manualCount = history.filter((h) => h.source === 'manual').length;
    const printerCount = new Set(history.map((h) => h.printer_id)).size;

    const byPrinter = useMemo(() => {
        const grouped = history.reduce((acc, record) => {
            const key = `${record.printer_id}-${getRecordPrinterName(record)}`;
            if (!acc[key]) acc[key] = [];
            acc[key].push(record);
            return acc;
        }, {} as Record<string, HistoryRecord[]>);
        return Object.entries(grouped).sort((a, b) => b[1].length - a[1].length);
    }, [history]);

    const byColor = useMemo(() => {
        const grouped = history.reduce((acc, record) => {
            const key = normalizeColorName(record.color);
            acc[key] = (acc[key] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);
        return Object.entries(grouped).sort((a, b) => b[1] - a[1]);
    }, [history]);

    const filteredHistory = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        return history.filter((r) => {
            if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
            if (q) {
                const text = `${getRecordPrinterName(r)} ${r.location || ''} ${normalizeColorName(r.color)} ${
                    r.remark || ''
                } ${r.printer_ip || ''}`.toLowerCase();
                if (!text.includes(q)) return false;
            }
            return true;
        });
    }, [history, keyword, sourceFilter]);

    const setQuickPreset = (preset: 'thisMonth' | 'lastMonth' | 'thisYear') => {
        const now = new Date();
        if (preset === 'thisMonth') {
            setYearOnly(false);
            setSelectedYear(now.getFullYear());
            setSelectedMonth(now.getMonth() + 1);
        } else if (preset === 'lastMonth') {
            setYearOnly(false);
            if (now.getMonth() === 0) {
                setSelectedYear(now.getFullYear() - 1);
                setSelectedMonth(12);
            } else {
                setSelectedYear(now.getFullYear());
                setSelectedMonth(now.getMonth());
            }
        } else {
            setYearOnly(true);
            setSelectedYear(now.getFullYear());
        }
    };

    const goToPrev = () => {
        if (yearOnly) {
            setSelectedYear((y) => y - 1);
        } else if (selectedMonth === 1) {
            setSelectedMonth(12);
            setSelectedYear((y) => y - 1);
        } else {
            setSelectedMonth((m) => m - 1);
        }
    };

    const goToNext = () => {
        const now = new Date();
        if (yearOnly) {
            if (selectedYear < now.getFullYear()) setSelectedYear((y) => y + 1);
        } else if (selectedMonth === 12) {
            setSelectedMonth(1);
            setSelectedYear((y) => y + 1);
        } else {
            setSelectedMonth((m) => m + 1);
        }
    };

    const isAtLatest = () => {
        const now = new Date();
        if (yearOnly) return selectedYear >= now.getFullYear();
        return selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1;
    };

    const maxPrinterCount = byPrinter[0]?.[1].length || 1;
    const maxColorCount = byColor[0]?.[1] || 1;

    return (
        <div className="min-h-screen bg-[#f1f5f9]">
            {/* 顶部导航 */}
            <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 py-3.5 sticky top-0 z-20 shadow-xs">
                <div className="max-w-[1600px] mx-auto flex justify-between items-center gap-3">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/"
                            className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-600"
                            title="返回监控看板"
                        >
                            <ArrowLeft size={19} />
                        </Link>
                        {settings.system_logo ? (
                            <img src={settings.system_logo} alt="Logo" className="w-9 h-9 object-contain rounded-lg" />
                        ) : (
                            <div className="bg-slate-900 text-white p-2 rounded-xl shadow-sm">
                                <Monitor size={19} />
                            </div>
                        )}
                        <div>
                            <h1 className="text-xl font-black text-slate-900 leading-none">耗材更换统计</h1>
                            <div className="text-xs font-semibold text-slate-400 mt-1">{settings.system_title}</div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href="/"
                            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all text-sm font-bold text-slate-700"
                        >
                            返回看板
                        </Link>
                        <Link
                            href="/admin"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-all text-sm font-bold"
                        >
                            <Settings size={15} />
                            <span className="hidden sm:inline">管理后台</span>
                        </Link>
                    </div>
                </div>
            </header>

            {/* 时间选择器 */}
            <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-3">
                <div className="max-w-[1600px] mx-auto flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={goToPrev}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors text-slate-600"
                            title="上一周期"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <select
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                            className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none"
                        >
                            {years.map((year) => (
                                <option key={year} value={year}>
                                    {year}年
                                </option>
                            ))}
                        </select>
                        {!yearOnly && (
                            <select
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                                className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none"
                            >
                                {months.map((m) => (
                                    <option key={m.value} value={m.value}>
                                        {m.label}
                                    </option>
                                ))}
                            </select>
                        )}
                        <button
                            type="button"
                            onClick={goToNext}
                            disabled={isAtLatest()}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed text-slate-600"
                            title="下一周期"
                        >
                            <ChevronRight size={18} />
                        </button>

                        <div className="ml-1 inline-flex bg-slate-100 rounded-lg p-1">
                            <button
                                type="button"
                                onClick={() => setYearOnly(false)}
                                className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${
                                    !yearOnly ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                按月
                            </button>
                            <button
                                type="button"
                                onClick={() => setYearOnly(true)}
                                className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${
                                    yearOnly ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                整年
                            </button>
                        </div>

                        <div className="hidden md:flex items-center gap-1.5 ml-2 pl-2 border-l border-slate-200">
                            <button
                                type="button"
                                onClick={() => setQuickPreset('thisMonth')}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md"
                            >
                                本月
                            </button>
                            <button
                                type="button"
                                onClick={() => setQuickPreset('lastMonth')}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md"
                            >
                                上月
                            </button>
                            <button
                                type="button"
                                onClick={() => setQuickPreset('thisYear')}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md"
                            >
                                今年全年
                            </button>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={exporting || history.length === 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
                        {exporting ? '导出中...' : '导出 Excel'}
                    </button>
                </div>
            </div>

            <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
                {/* 统计指标卡 */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                        <div className="flex items-center gap-2.5 text-slate-500 text-xs font-bold mb-2">
                            <History size={16} className="text-blue-600" />
                            总更换次数
                        </div>
                        <div className="text-3xl font-black text-slate-900 tabular-nums">{totalCount}</div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                        <div className="flex items-center gap-2.5 text-slate-500 text-xs font-bold mb-2">
                            <Droplet size={16} className="text-emerald-600" />
                            系统自动检测
                        </div>
                        <div className="text-3xl font-black text-emerald-600 tabular-nums">{autoCount}</div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                        <div className="flex items-center gap-2.5 text-slate-500 text-xs font-bold mb-2">
                            <Calendar size={16} className="text-amber-500" />
                            人工补录
                        </div>
                        <div className="text-3xl font-black text-amber-600 tabular-nums">{manualCount}</div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                        <div className="flex items-center gap-2.5 text-slate-500 text-xs font-bold mb-2">
                            <PrinterIcon size={16} className="text-purple-600" />
                            涉及设备台数
                        </div>
                        <div className="text-3xl font-black text-purple-600 tabular-nums">{printerCount}</div>
                    </div>
                </div>

                {/* 可视化分布 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* 按设备排行 */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                        <h3 className="font-extrabold text-slate-800 mb-4 flex items-center gap-2 text-sm">
                            <PrinterIcon size={17} className="text-blue-600" />
                            按设备统计
                        </h3>
                        {loading ? (
                            <div className="animate-pulse space-y-3">
                                {[1, 2, 3].map((i) => (
                                    <div key={i} className="h-11 bg-slate-100 rounded-xl" />
                                ))}
                            </div>
                        ) : byPrinter.length === 0 ? (
                            <p className="text-slate-400 text-sm py-10 text-center">本周期暂无更换记录</p>
                        ) : (
                            <div className="space-y-3">
                                {byPrinter.map(([key, records]) => {
                                    const pct = Math.round((records.length / maxPrinterCount) * 100);
                                    return (
                                        <div key={key} className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                                            <div className="flex items-center justify-between text-sm mb-1.5">
                                                <div className="min-w-0">
                                                    <span className="font-bold text-slate-800">
                                                        {records[0].location || getRecordPrinterName(records[0])}
                                                    </span>
                                                    <span className="text-xs text-slate-400 ml-2">
                                                        {getRecordPrinterMeta(records[0])}
                                                    </span>
                                                </div>
                                                <span className="font-black text-blue-600 tabular-nums shrink-0 ml-2">
                                                    {records.length} 次
                                                </span>
                                            </div>
                                            <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-blue-500 transition-all duration-500"
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* 按颜色统计 */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                        <h3 className="font-extrabold text-slate-800 mb-4 flex items-center gap-2 text-sm">
                            <Droplet size={17} className="text-emerald-600" />
                            按颜色统计
                        </h3>
                        {loading ? (
                            <div className="animate-pulse space-y-3">
                                {[1, 2, 3, 4].map((i) => (
                                    <div key={i} className="h-11 bg-slate-100 rounded-xl" />
                                ))}
                            </div>
                        ) : byColor.length === 0 ? (
                            <p className="text-slate-400 text-sm py-10 text-center">本周期暂无更换记录</p>
                        ) : (
                            <div className="space-y-3">
                                {byColor.map(([color, count]) => {
                                    const pct = Math.round((count / maxColorCount) * 100);
                                    const share = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                                    const hex = getColorHex(color);
                                    return (
                                        <div key={color} className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                                            <div className="flex items-center justify-between text-sm mb-1.5">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className="w-3 h-3 rounded-full ring-2 ring-white shadow-xs"
                                                        style={{ backgroundColor: hex }}
                                                    />
                                                    <span className="font-bold text-slate-800">{color}</span>
                                                </div>
                                                <div className="text-xs font-bold text-slate-500 tabular-nums">
                                                    <span className="text-sm font-black text-slate-800 mr-1">{count}</span>
                                                    次 ({share}%)
                                                </div>
                                            </div>
                                            <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full transition-all duration-500"
                                                    style={{ width: `${pct}%`, backgroundColor: hex }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* 明细表 */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                        <h3 className="font-extrabold text-slate-800 flex items-center gap-2 text-sm">
                            <History size={17} className="text-slate-500" />
                            更换明细
                            <span className="text-xs font-semibold text-slate-400">({filteredHistory.length} 条)</span>
                        </h3>

                        <div className="flex items-center gap-2 flex-wrap">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={keyword}
                                    onChange={(e) => setKeyword(e.target.value)}
                                    placeholder="搜索设备/位置/颜色/备注"
                                    className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                />
                            </div>
                            <div className="inline-flex bg-slate-100 rounded-lg p-0.5 text-xs font-bold">
                                {(
                                    [
                                        { key: 'all', label: '全部' },
                                        { key: 'auto', label: '自动' },
                                        { key: 'manual', label: '手动' },
                                    ] as const
                                ).map((s) => (
                                    <button
                                        key={s.key}
                                        type="button"
                                        onClick={() => setSourceFilter(s.key)}
                                        className={`px-2.5 py-1 rounded-md transition-colors ${
                                            sourceFilter === s.key
                                                ? 'bg-white text-slate-900 shadow-xs'
                                                : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {loading ? (
                        <div className="animate-pulse space-y-2.5">
                            {[1, 2, 3, 4].map((i) => (
                                <div key={i} className="h-12 bg-slate-100 rounded-lg" />
                            ))}
                        </div>
                    ) : filteredHistory.length === 0 ? (
                        <div className="text-center py-12 text-slate-400 text-sm">
                            <History size={28} className="mx-auto mb-2 opacity-30" />
                            暂无匹配的更换记录
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                                        <th className="pb-3 pl-2">换墨时间</th>
                                        <th className="pb-3">打印机</th>
                                        <th className="pb-3">位置</th>
                                        <th className="pb-3">颜色</th>
                                        <th className="pb-3">来源</th>
                                        <th className="pb-3 pr-2">备注</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {filteredHistory.map((record) => (
                                        <tr key={record.id} className="hover:bg-slate-50/70 transition-colors">
                                            <td className="py-3 pl-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                                                {formatDbTimeForDisplay(
                                                    record.replaced_at || record.recorded_at,
                                                    settings.timezone,
                                                    { short: true }
                                                )}
                                            </td>
                                            <td className="py-3 font-bold text-slate-800">
                                                {getRecordPrinterName(record)}
                                            </td>
                                            <td className="py-3 text-slate-600">{record.location?.trim() || '-'}</td>
                                            <td className="py-3">
                                                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full"
                                                        style={{ backgroundColor: getColorHex(record.color) }}
                                                    />
                                                    {normalizeColorName(record.color)}
                                                </span>
                                            </td>
                                            <td className="py-3">
                                                {record.source === 'auto' ? (
                                                    <span className="inline-flex items-center px-2 py-0.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-md border border-emerald-200/70">
                                                        自动
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-bold rounded-md border border-blue-200/70">
                                                        手动
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3 pr-2 text-slate-500 max-w-[220px] truncate">
                                                {record.remark || '-'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}

function getRecordPrinterName(record: HistoryRecord) {
    const explicitName = record.printer_name?.trim();
    if (explicitName) return explicitName;

    const modelName = [record.brand, record.model]
        .map((value) => value?.trim())
        .filter(Boolean)
        .join(' ');
    if (modelName) return modelName;

    const location = record.location?.trim();
    if (location) return location;

    const ip = record.printer_ip?.trim();
    if (ip) return ip;

    return '未命名打印机';
}

function getRecordPrinterMeta(record: HistoryRecord) {
    const modelName = [record.brand, record.model]
        .map((value) => value?.trim())
        .filter(Boolean)
        .join(' ');
    const location = record.location?.trim();

    if (modelName && modelName !== getRecordPrinterName(record) && location) {
        return `${modelName} · ${location}`;
    }
    if (modelName && modelName !== getRecordPrinterName(record)) return modelName;
    if (record.printer_ip?.trim()) return record.printer_ip.trim();
    return '';
}
