'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    ArrowDown,
    ArrowUp,
    Bell,
    Database,
    Download,
    Edit,
    FileSpreadsheet,
    FileText,
    GripVertical,
    History,
    Loader2,
    LogOut,
    Monitor,
    Plus,
    Radar,
    RefreshCw,
    Search,
    Send,
    Settings,
    Trash2,
    Upload,
} from 'lucide-react';
import { AddPrinterModal } from '@/components/AddPrinterModal';
import { EditPrinterModal } from '@/components/EditPrinterModal';
import { HistoryModal } from '@/components/HistoryModal';
import { SystemSettings } from '@/components/SystemSettings';
import { FeishuSettings } from '@/components/FeishuSettings';
import { WecomSettings } from '@/components/WecomSettings';
import { SnmpDebugger } from '@/components/SnmpDebugger';
import { useToast } from '@/components/Toast';
import { Printer } from '@/lib/types';
import { getColorHex, normalizeColorName } from '@/lib/color';
import {
    formatRelativeTime,
    getPrinterHealth,
    getSupplyPercent,
    isBinarySupply,
} from '@/lib/printerClient';

type AdminTab = 'devices' | 'notifications' | 'system' | 'snmp';

export default function AdminDashboard() {
    const router = useRouter();
    const toast = useToast();

    const [activeTab, setActiveTab] = useState<AdminTab>('devices');
    const [printers, setPrinters] = useState<Printer[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingPrinter, setEditingPrinter] = useState<Printer | null>(null);
    const [historyPrinter, setHistoryPrinter] = useState<Printer | null>(null);
    const [deletingPrinter, setDeletingPrinter] = useState<Printer | null>(null);

    const [dragStartIndex, setDragStartIndex] = useState<number | null>(null);
    const [dragBackup, setDragBackup] = useState<Printer[] | null>(null);

    const [refreshingAll, setRefreshingAll] = useState(false);
    const [refreshingId, setRefreshingId] = useState<number | null>(null);
    const [exporting, setExporting] = useState(false);

    const [debugIp, setDebugIp] = useState('');
    const [reportPreview, setReportPreview] = useState('');
    const [loadingReport, setLoadingReport] = useState(false);
    const [sendingReport, setSendingReport] = useState(false);

    const checkSession = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/session');
            const data = await res.json();
            if (!data.authenticated) {
                router.replace('/admin/login');
                return false;
            }
            return true;
        } catch {
            return true;
        }
    }, [router]);

    const fetchPrinters = useCallback(async () => {
        try {
            const res = await fetch('/api/printers');
            if (res.status === 401) {
                router.replace('/admin/login');
                return;
            }
            const data = await res.json();
            setPrinters(Array.isArray(data) ? data : []);
        } catch (e) {
            console.error('加载打印机列表失败:', e);
            toast.error('加载设备列表失败');
        } finally {
            setLoading(false);
        }
    }, [router, toast]);

    const fetchReportPreview = useCallback(async () => {
        setLoadingReport(true);
        try {
            const res = await fetch('/api/admin/report');
            if (res.status === 401) {
                router.replace('/admin/login');
                return;
            }
            if (res.ok) {
                const data = await res.json();
                setReportPreview(data.report || '');
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingReport(false);
        }
    }, [router]);

    useEffect(() => {
        checkSession().then((ok) => {
            if (ok) fetchPrinters();
        });
    }, [checkSession, fetchPrinters]);

    useEffect(() => {
        if (activeTab === 'notifications') {
            fetchReportPreview();
        }
    }, [activeTab, fetchReportPreview]);

    const handleLogout = async () => {
        await fetch('/api/admin/logout', { method: 'POST' });
        router.push('/admin/login');
        router.refresh();
    };

    const handleConfirmDelete = async () => {
        if (!deletingPrinter) return;
        try {
            const res = await fetch('/api/admin/printers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'delete', id: deletingPrinter.id }),
            });
            if (res.status === 401) {
                router.replace('/admin/login');
                return;
            }
            if (!res.ok) throw new Error('删除失败');
            toast.success(`已删除设备: ${deletingPrinter.location || deletingPrinter.name}`);
            setDeletingPrinter(null);
            fetchPrinters();
        } catch (e: unknown) {
            toast.error(e instanceof Error ? e.message : '删除失败');
        }
    };

    const persistOrder = async (orderedList: Printer[], rollbackList: Printer[]) => {
        try {
            const res = await fetch('/api/printers/reorder', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderedIds: orderedList.map((p) => p.id) }),
            });
            if (res.status === 401) {
                router.replace('/admin/login');
                return;
            }
            if (!res.ok) throw new Error('排序保存失败');
            toast.success('设备排序已保存');
        } catch {
            setPrinters(rollbackList);
            toast.error('排序保存失败，已恢复原顺序');
        }
    };

    const handleMove = async (index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= printers.length) return;

        const prevList = [...printers];
        const nextList = [...printers];
        [nextList[index], nextList[targetIndex]] = [nextList[targetIndex], nextList[index]];
        setPrinters(nextList);
        await persistOrder(nextList, prevList);
    };

    const handleRefreshAll = async () => {
        if (refreshingAll) return;
        setRefreshingAll(true);
        try {
            const res = await fetch('/api/printers/refresh', { method: 'POST' });
            await fetchPrinters();
            if (res.ok) {
                toast.success('全部设备 SNMP 状态已更新');
            } else {
                toast.error('部分设备刷新失败');
            }
        } catch {
            toast.error('刷新请求失败');
        } finally {
            setRefreshingAll(false);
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
                const d = await res.json().catch(() => ({}));
                toast.error(d.error || '刷新失败');
            }
        } catch {
            toast.error('刷新请求失败');
        } finally {
            setRefreshingId(null);
        }
    };

    const downloadBlob = async (url: string, filename: string) => {
        if (exporting) return;
        setExporting(true);
        try {
            const res = await fetch(url);
            if (res.status === 401) {
                router.replace('/admin/login');
                return;
            }
            if (!res.ok) throw new Error(`导出失败 (${res.status})`);
            const blob = await res.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
            toast.success(`已导出 ${filename}`);
        } catch (e: unknown) {
            toast.error(e instanceof Error ? e.message : '导出失败');
        } finally {
            setExporting(false);
        }
    };

    const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const json = event.target?.result;
                if (typeof json !== 'string') return;

                const res = await fetch('/api/admin/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: json,
                });

                if (res.status === 401) {
                    router.replace('/admin/login');
                    return;
                }

                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    toast.success(`导入成功，共处理 ${data.count ?? 0} 台设备`);
                    fetchPrinters();
                } else {
                    toast.error(`导入失败: ${data.error || '格式错误'}`);
                }
            } catch {
                toast.error('文件解析失败，请检查 JSON 格式');
            } finally {
                e.target.value = '';
            }
        };
        reader.readAsText(file, 'utf-8');
    };

    const handleSendReportNow = async () => {
        setSendingReport(true);
        try {
            const res = await fetch('/api/admin/report', { method: 'POST' });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success) {
                toast.success(data.message || '日报已推送');
            } else {
                toast.error(data.error || data.message || '日报推送失败');
            }
        } catch {
            toast.error('日报推送请求失败');
        } finally {
            setSendingReport(false);
        }
    };

    const filteredPrinters = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return printers;
        return printers.filter((p) =>
            `${p.location} ${p.name} ${p.brand} ${p.model} ${p.ip} ${p.consumable_model || ''}`
                .toLowerCase()
                .includes(q)
        );
    }, [printers, searchQuery]);

    const isSearchFiltering = searchQuery.trim() !== '';

    return (
        <div className="min-h-screen bg-[#f1f5f9]">
            {/* 顶部导航栏 */}
            <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 py-3.5 sticky top-0 z-20 shadow-xs">
                <div className="max-w-[1600px] mx-auto flex justify-between items-center gap-4 flex-wrap">
                    <div className="flex items-center gap-3">
                        <div className="bg-slate-900 text-white p-2 rounded-xl shadow-sm">
                            <Monitor size={19} />
                        </div>
                        <div>
                            <h1 className="text-lg font-black text-slate-900 leading-none">打印机后台管理</h1>
                            <p className="text-[11px] font-semibold text-slate-400 mt-1">
                                共托管 {printers.length} 台网络打印机
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href="/"
                            className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors"
                        >
                            返回监控看板
                        </Link>
                        <Link
                            href="/history"
                            className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors hidden sm:inline-flex"
                        >
                            更换统计
                        </Link>
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors"
                        >
                            <LogOut size={14} />
                            退出登录
                        </button>
                    </div>
                </div>

                {/* Tab 栏 */}
                <div className="max-w-[1600px] mx-auto mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
                    {(
                        [
                            { id: 'devices', label: '设备管理', icon: Monitor },
                            { id: 'notifications', label: '通知与日报', icon: Bell },
                            { id: 'system', label: '系统与备份', icon: Settings },
                            { id: 'snmp', label: 'SNMP 调试', icon: Radar },
                        ] as const
                    ).map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                                    active
                                        ? 'bg-slate-900 text-white shadow-xs'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                }`}
                            >
                                <Icon size={15} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </header>

            <main className="max-w-[1600px] mx-auto px-4 sm:px-8 py-6">
                {/* Tab 1: 设备管理 */}
                {activeTab === 'devices' && (
                    <div className="space-y-4">
                        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="relative flex-1 max-w-md">
                                <Search
                                    size={15}
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="搜索位置、名称、型号、耗材或 IP..."
                                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                />
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <button
                                    type="button"
                                    onClick={handleRefreshAll}
                                    disabled={refreshingAll}
                                    className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-60"
                                >
                                    <RefreshCw size={14} className={refreshingAll ? 'animate-spin' : ''} />
                                    {refreshingAll ? '刷新中...' : '刷新全部'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => downloadBlob('/api/admin/export', 'printers_export.json')}
                                    disabled={exporting}
                                    className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
                                >
                                    <Download size={14} />
                                    导出配置
                                </button>
                                <label className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer">
                                    <Upload size={14} />
                                    导入配置
                                    <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setIsAddModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95"
                                >
                                    <Plus size={15} />
                                    添加打印机
                                </button>
                            </div>
                        </div>

                        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/90 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold text-xs">
                                        <tr>
                                            <th className="px-4 py-3.5 w-28">排序</th>
                                            <th className="px-4 py-3.5">状态</th>
                                            <th className="px-4 py-3.5">位置 / 设备名称</th>
                                            <th className="px-4 py-3.5">型号 / 耗材</th>
                                            <th className="px-4 py-3.5">实时余量</th>
                                            <th className="px-4 py-3.5">IP 地址</th>
                                            <th className="px-4 py-3.5 text-right">快捷操作</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {loading ? (
                                            <tr>
                                                <td colSpan={7} className="p-10 text-center text-slate-400">
                                                    正在加载设备列表...
                                                </td>
                                            </tr>
                                        ) : filteredPrinters.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="p-12 text-center text-slate-400">
                                                    {printers.length === 0
                                                        ? '暂无打印机配置，请点击右上角「添加打印机」或「导入配置」。'
                                                        : '没有找到匹配的打印机。'}
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredPrinters.map((p, index) => {
                                                const health = getPrinterHealth(p);
                                                const statusColor =
                                                    health.state === 'healthy'
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                        : health.state === 'fault' || health.state === 'low'
                                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                        : health.state === 'offline'
                                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                        : 'bg-slate-100 text-slate-600 border-slate-200';

                                                return (
                                                    <tr
                                                        key={p.id}
                                                        draggable={!isSearchFiltering}
                                                        onDragStart={() => {
                                                            if (isSearchFiltering) return;
                                                            setDragStartIndex(index);
                                                            setDragBackup([...printers]);
                                                        }}
                                                        onDragOver={(e) => {
                                                            if (isSearchFiltering) return;
                                                            e.preventDefault();
                                                            if (dragStartIndex !== null && dragStartIndex !== index) {
                                                                const next = [...printers];
                                                                const [moved] = next.splice(dragStartIndex, 1);
                                                                next.splice(index, 0, moved);
                                                                setPrinters(next);
                                                                setDragStartIndex(index);
                                                            }
                                                        }}
                                                        onDragEnd={() => {
                                                            setDragStartIndex(null);
                                                        }}
                                                        onDrop={async (e) => {
                                                            if (isSearchFiltering) return;
                                                            e.preventDefault();
                                                            const backup = dragBackup || [...printers];
                                                            setDragBackup(null);
                                                            setDragStartIndex(null);
                                                            await persistOrder(printers, backup);
                                                        }}
                                                        className={`hover:bg-slate-50/80 transition-colors ${
                                                            dragStartIndex === index ? 'opacity-50 bg-blue-50/40' : ''
                                                        }`}
                                                    >
                                                        <td className="px-4 py-3.5">
                                                            <div className="flex items-center gap-1">
                                                                <span
                                                                    className={`p-1 rounded text-slate-400 ${
                                                                        isSearchFiltering
                                                                            ? 'opacity-30 cursor-not-allowed'
                                                                            : 'cursor-grab active:cursor-grabbing hover:bg-slate-100'
                                                                    }`}
                                                                    title={isSearchFiltering ? '清空搜索后可拖拽排序' : '拖拽排序'}
                                                                >
                                                                    <GripVertical size={15} />
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    disabled={isSearchFiltering || index === 0}
                                                                    onClick={() => handleMove(index, -1)}
                                                                    className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded disabled:opacity-25"
                                                                    title="上移"
                                                                >
                                                                    <ArrowUp size={13} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={
                                                                        isSearchFiltering || index === printers.length - 1
                                                                    }
                                                                    onClick={() => handleMove(index, 1)}
                                                                    className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded disabled:opacity-25"
                                                                    title="下移"
                                                                >
                                                                    <ArrowDown size={13} />
                                                                </button>
                                                            </div>
                                                        </td>

                                                        <td className="px-4 py-3.5 whitespace-nowrap">
                                                            <div className="flex flex-col gap-0.5">
                                                                <span
                                                                    className={`inline-flex w-fit items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusColor}`}
                                                                >
                                                                    {health.label}
                                                                </span>
                                                                <span className="text-[10px] text-slate-400">
                                                                    {formatRelativeTime(p.last_updated)}
                                                                </span>
                                                            </div>
                                                        </td>

                                                        <td className="px-4 py-3.5">
                                                            <div className="font-bold text-slate-900">
                                                                {p.location || p.name}
                                                            </div>
                                                            <div className="text-xs text-slate-500">{p.name}</div>
                                                        </td>

                                                        <td className="px-4 py-3.5">
                                                            <div className="text-xs font-bold text-slate-700 font-mono">
                                                                {p.brand} {p.model}
                                                            </div>
                                                            <div className="text-[11px] text-slate-400 mt-0.5">
                                                                耗材: {p.consumable_model || '-'}
                                                            </div>
                                                        </td>

                                                        <td className="px-4 py-3.5">
                                                            {p.is_online === 1 && health.toners.length > 0 ? (
                                                                <div className="flex items-center gap-1.5 flex-wrap max-w-[200px]">
                                                                    {health.toners.map((t, i) => {
                                                                        const pct = getSupplyPercent(t);
                                                                        const isBin = isBinarySupply(t, pct, p.model);
                                                                        return (
                                                                            <span
                                                                                key={i}
                                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-[11px] font-mono font-bold text-slate-700"
                                                                                title={`${normalizeColorName(t.color)}: ${pct}%`}
                                                                            >
                                                                                <span
                                                                                    className="w-2 h-2 rounded-full"
                                                                                    style={{
                                                                                        backgroundColor: getColorHex(t.color),
                                                                                    }}
                                                                                />
                                                                                {isBin ? (pct > 0 ? '正常' : '耗尽') : `${pct}%`}
                                                                            </span>
                                                                        );
                                                                    })}
                                                                </div>
                                                            ) : (
                                                                <span className="text-xs text-slate-300">-</span>
                                                            )}
                                                        </td>

                                                        <td className="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                                                            <a
                                                                href={`http://${p.ip}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="hover:text-blue-600 hover:underline"
                                                                title="打开设备 Web 管理界面"
                                                            >
                                                                {p.ip}
                                                            </a>
                                                        </td>

                                                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                                            <div className="inline-flex items-center justify-end gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRefreshSingle(p.id)}
                                                                    disabled={refreshingId === p.id}
                                                                    className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                                                                    title="立即刷新此设备"
                                                                >
                                                                    <RefreshCw
                                                                        size={15}
                                                                        className={
                                                                            refreshingId === p.id ? 'animate-spin text-emerald-600' : ''
                                                                        }
                                                                    />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setHistoryPrinter(p)}
                                                                    className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                                                                    title="更换记录（支持补录/删除）"
                                                                >
                                                                    <History size={15} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setDebugIp(p.ip);
                                                                        setActiveTab('snmp');
                                                                    }}
                                                                    className="p-2 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition-colors"
                                                                    title="SNMP 原始数据调试"
                                                                >
                                                                    <Radar size={15} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEditingPrinter(p)}
                                                                    className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                                    title="编辑设备信息"
                                                                >
                                                                    <Edit size={15} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setDeletingPrinter(p)}
                                                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                                    title="删除设备"
                                                                >
                                                                    <Trash2 size={15} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab 2: 通知与日报 */}
                {activeTab === 'notifications' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <FeishuSettings />
                            <WecomSettings />
                        </div>

                        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/90 p-6">
                            <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                                <div className="flex items-center gap-2.5">
                                    <span className="p-2 rounded-xl bg-amber-50 text-amber-600">
                                        <FileText size={18} />
                                    </span>
                                    <div>
                                        <h2 className="text-base font-extrabold text-slate-900">每日耗材日报预览与推送</h2>
                                        <p className="text-xs text-slate-500">
                                            实时汇总设备在线率、本月换墨次数与 ≤10% 低墨预警
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={fetchReportPreview}
                                        disabled={loadingReport}
                                        className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
                                    >
                                        {loadingReport ? '刷新中...' : '刷新预览'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleSendReportNow}
                                        disabled={sendingReport}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                                    >
                                        {sendingReport ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                        {sendingReport ? '推送中...' : '立即推送日报'}
                                    </button>
                                </div>
                            </div>

                            <pre className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed max-h-80 overflow-auto">
                                {loadingReport ? '正在生成日报预览...' : reportPreview || '(暂无内容)'}
                            </pre>
                        </div>
                    </div>
                )}

                {/* Tab 3: 系统与备份 */}
                {activeTab === 'system' && (
                    <div className="space-y-6">
                        <SystemSettings />

                        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/90 p-6">
                            <div className="flex items-center gap-2.5 mb-5">
                                <span className="p-2 rounded-xl bg-purple-50 text-purple-600">
                                    <Database size={18} />
                                </span>
                                <div>
                                    <h2 className="text-base font-extrabold text-slate-900">数据导入与备份中心</h2>
                                    <p className="text-xs text-slate-500">
                                        备份设备清单配置或导出全部耗材更换台账
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <button
                                    type="button"
                                    onClick={() => downloadBlob('/api/admin/export', 'printers_export.json')}
                                    disabled={exporting}
                                    className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-all text-left"
                                >
                                    <Download size={18} className="text-blue-600 shrink-0" />
                                    <div>
                                        <div className="text-xs font-extrabold text-slate-800">导出设备配置</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">printers_export.json</div>
                                    </div>
                                </button>

                                <label className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-all text-left cursor-pointer">
                                    <Upload size={18} className="text-indigo-600 shrink-0" />
                                    <div>
                                        <div className="text-xs font-extrabold text-slate-800">导入设备配置</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">按 IP 智能新增/覆盖</div>
                                    </div>
                                    <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                                </label>

                                <button
                                    type="button"
                                    onClick={() =>
                                        downloadBlob(
                                            '/api/admin/export-history',
                                            `consumables_history_${new Date().toISOString().split('T')[0]}.json`
                                        )
                                    }
                                    disabled={exporting}
                                    className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-purple-300 hover:bg-purple-50/40 transition-all text-left"
                                >
                                    <History size={18} className="text-purple-600 shrink-0" />
                                    <div>
                                        <div className="text-xs font-extrabold text-slate-800">导出更换历史 (JSON)</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">完整全量原始记录</div>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        downloadBlob(
                                            '/api/history/export-excel',
                                            `耗材更换记录_${new Date().toISOString().split('T')[0]}.xlsx`
                                        )
                                    }
                                    disabled={exporting}
                                    className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 transition-all text-left"
                                >
                                    <FileSpreadsheet size={18} className="text-emerald-600 shrink-0" />
                                    <div>
                                        <div className="text-xs font-extrabold text-slate-800">导出全部 Excel 台账</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">适配 Excel / WPS</div>
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab 4: SNMP 调试 */}
                {activeTab === 'snmp' && <SnmpDebugger printers={printers} initialIp={debugIp} />}
            </main>

            {/* 弹窗：添加 / 编辑 / 更换记录 / 删除确认 */}
            <AddPrinterModal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                onAdd={fetchPrinters}
            />

            <EditPrinterModal
                isOpen={!!editingPrinter}
                printer={editingPrinter}
                onClose={() => setEditingPrinter(null)}
                onUpdated={fetchPrinters}
            />

            {historyPrinter && (
                <HistoryModal
                    printer={historyPrinter}
                    onClose={() => {
                        setHistoryPrinter(null);
                        fetchPrinters();
                    }}
                    readOnly={false}
                />
            )}

            {deletingPrinter && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <span className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
                                <Trash2 size={20} />
                            </span>
                            <div>
                                <h3 className="text-base font-extrabold text-slate-900">确认删除打印机？</h3>
                                <p className="text-xs text-slate-500 mt-0.5">删除后该设备的历史换墨记录将一并清理</p>
                            </div>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-700 border border-slate-200/70">
                            <div className="font-bold">{deletingPrinter.location || deletingPrinter.name}</div>
                            <div className="font-mono text-slate-500 mt-0.5">
                                {deletingPrinter.brand} {deletingPrinter.model} · {deletingPrinter.ip}
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setDeletingPrinter(null)}
                                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                            >
                                取消
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
                            >
                                确认删除
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
