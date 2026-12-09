'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { X, History, Droplet, Save, Plus, Calendar, Trash2, Cpu, User } from 'lucide-react';
import { Printer } from '@/lib/types';
import { getColorHex, normalizeColorName } from '@/lib/color';
import { formatDbTimeForDisplay } from '@/lib/printerClient';
import { useToast } from './Toast';

interface HistoryRecord {
    id: number;
    color: string;
    remark: string;
    source: 'auto' | 'manual';
    replaced_at: string;
    recorded_at: string;
}

interface HistoryModalProps {
    printer: Printer;
    onClose: () => void;
    readOnly?: boolean;
}

export function HistoryModal({ printer, onClose, readOnly = false }: HistoryModalProps) {
    const toast = useToast();
    const [history, setHistory] = useState<HistoryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [isAdding, setIsAdding] = useState(false);

    const [newColor, setNewColor] = useState('Black');
    const [newRemark, setNewRemark] = useState('');
    const [newReplacedAt, setNewReplacedAt] = useState(() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
            now.getDate()
        ).padStart(2, '0')}`;
    });
    const [submitting, setSubmitting] = useState(false);
    const [timezone, setTimezone] = useState('Asia/Shanghai');

    const fetchHistory = useCallback(async () => {
        setLoading(true);
        try {
            const [settingsRes, res] = await Promise.all([
                fetch('/api/settings'),
                fetch(`/api/history?printerId=${printer.id}`),
            ]);
            if (settingsRes.ok) {
                const settings = await settingsRes.json();
                if (settings.timezone) setTimezone(settings.timezone);
            }
            if (res.ok) {
                const data = await res.json();
                setHistory(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error(err);
            toast.error('加载更换记录失败');
        } finally {
            setLoading(false);
        }
    }, [printer.id, toast]);

    useEffect(() => {
        fetchHistory();
    }, [fetchHistory]);

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await fetch('/api/history', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'add_history',
                    printerId: printer.id,
                    color: newColor,
                    remark: newRemark,
                    level: 100,
                    maxCapacity: 100,
                    source: 'manual',
                    replacedAt: newReplacedAt,
                }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || '添加失败');
            }

            toast.success('已添加更换记录');
            setIsAdding(false);
            setNewRemark('');
            fetchHistory();
        } catch (e: unknown) {
            toast.error(e instanceof Error ? e.message : '添加失败');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm('确认删除这条记录吗？')) return;
        try {
            const res = await fetch(`/api/history?id=${id}`, { method: 'DELETE' });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || '删除失败');
            }
            toast.success('记录已删除');
            fetchHistory();
        } catch (e: unknown) {
            toast.error(e instanceof Error ? e.message : '删除失败');
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
            <div className="bg-white w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl rounded-2xl border border-slate-200">
                {/* Header */}
                <div className="p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50/90">
                    <div>
                        <h2 className="text-lg font-extrabold flex items-center gap-2 text-slate-900">
                            <History className="text-blue-600" size={20} />
                            耗材更换记录
                        </h2>
                        <p className="text-slate-500 text-xs font-medium mt-1">
                            {printer.location || printer.name} · {printer.brand} {printer.model} ({printer.ip})
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 hover:bg-slate-200/80 rounded-full transition-colors text-slate-500 hover:text-slate-900"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-5 bg-slate-50/40">
                    {!readOnly &&
                        (!isAdding ? (
                            <div className="mb-4 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setIsAdding(true)}
                                    className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-bold shadow-sm active:scale-95 transition-all text-xs"
                                >
                                    <Plus size={15} />
                                    手动补录更换记录
                                </button>
                            </div>
                        ) : (
                            <form
                                onSubmit={handleAdd}
                                className="mb-5 bg-white p-4 rounded-xl border border-blue-200 shadow-sm"
                            >
                                <h3 className="font-bold text-slate-800 mb-3 text-xs uppercase tracking-wider">
                                    新增更换记录
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                                    <div>
                                        <label className="block text-slate-600 text-xs font-bold mb-1">
                                            更换耗材颜色
                                        </label>
                                        <select
                                            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                            value={newColor}
                                            onChange={(e) => setNewColor(e.target.value)}
                                        >
                                            <option value="Black">黑色 (Black)</option>
                                            <option value="Cyan">青色 (Cyan)</option>
                                            <option value="Magenta">品红 (Magenta)</option>
                                            <option value="Yellow">黄色 (Yellow)</option>
                                            <option value="Waste Toner">废粉盒</option>
                                            <option value="Other">其他</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-slate-600 text-xs font-bold mb-1">
                                            换墨日期
                                        </label>
                                        <input
                                            type="date"
                                            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                            value={newReplacedAt}
                                            onChange={(e) => setNewReplacedAt(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="mb-3">
                                    <label className="block text-slate-600 text-xs font-bold mb-1">
                                        备注 (选填)
                                    </label>
                                    <input
                                        type="text"
                                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                        placeholder="例如：更换原装碳粉 / 报修单号"
                                        value={newRemark}
                                        onChange={(e) => setNewRemark(e.target.value)}
                                    />
                                </div>
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setIsAdding(false)}
                                        className="px-3 py-1.5 text-slate-500 hover:bg-slate-100 rounded-lg text-xs font-bold transition-colors"
                                    >
                                        取消
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition-all"
                                    >
                                        <Save size={14} />
                                        {submitting ? '提交中...' : '确认添加'}
                                    </button>
                                </div>
                            </form>
                        ))}

                    {loading ? (
                        <div className="flex justify-center items-center h-32 text-slate-400 text-sm">
                            加载中...
                        </div>
                    ) : history.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 border-2 border-dashed border-slate-200 rounded-xl bg-white/70">
                            <p className="font-semibold text-sm">暂无更换记录</p>
                            <p className="text-xs text-slate-400 mt-1">
                                当系统检测到碳粉余量恢复或管理员手动补录后将在此显示
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {history.map((record) => (
                                <div
                                    key={record.id}
                                    className="relative group flex items-center justify-between gap-4 p-3.5 rounded-xl bg-white border border-slate-200/80 hover:border-blue-200 hover:shadow-sm transition-all"
                                >
                                    <div className="flex items-center gap-3.5 min-w-0">
                                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 shrink-0">
                                            <Droplet size={18} style={{ color: getColorHex(record.color) }} />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-bold text-slate-800 text-sm flex items-center gap-2 flex-wrap">
                                                <span>{normalizeColorName(record.color)}</span>
                                                {record.source === 'auto' ? (
                                                    <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] px-2 py-0.5 rounded-md border border-emerald-200/70 font-bold">
                                                        <Cpu size={10} />
                                                        自动检测
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 text-[10px] px-2 py-0.5 rounded-md border border-blue-200/70 font-bold">
                                                        <User size={10} />
                                                        手动补录
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                                <span className="flex items-center gap-1 font-mono" title="换墨日期">
                                                    <Calendar size={12} className="text-slate-400" />
                                                    {formatDbTimeForDisplay(
                                                        record.replaced_at || record.recorded_at,
                                                        timezone
                                                    )}
                                                </span>
                                                {record.source === 'manual' &&
                                                    record.replaced_at !== record.recorded_at && (
                                                        <span className="text-slate-400 text-[11px]" title="系统录入时间">
                                                            录入于 {formatDbTimeForDisplay(record.recorded_at, timezone)}
                                                        </span>
                                                    )}
                                                {record.remark && (
                                                    <span
                                                        className="text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px] border border-slate-200/70 max-w-[240px] truncate"
                                                        title={record.remark}
                                                    >
                                                        {record.remark}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {!readOnly && (
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(record.id)}
                                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                                            title="删除记录"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
