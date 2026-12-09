'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, Cpu, History, Plus, Save, Trash2, User, X } from 'lucide-react';
import { getColorHex, normalizeColorName } from '@/lib/color';
import { formatDbTimeForDisplay } from '@/lib/printerClient';
import { useToast } from '@/components/Toast';

interface PrinterItem {
    id: number;
    name: string;
    brand: string;
    model: string;
    location: string;
}

interface HistoryRecord {
    id: number;
    color: string;
    remark?: string;
    level: number;
    max_capacity: number;
    source: 'auto' | 'manual';
    replaced_at: string;
    recorded_at: string;
}

export default function HistoryManagementPage({ params }: { params: Promise<{ id: string }> }) {
    const router = useRouter();
    const toast = useToast();
    const { id } = use(params);
    const printerId = parseInt(id, 10);

    const [printer, setPrinter] = useState<PrinterItem | null>(null);
    const [history, setHistory] = useState<HistoryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAddModal, setShowAddModal] = useState(false);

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

    const fetchData = useCallback(async () => {
        try {
            const [settingsRes, printersRes, historyRes] = await Promise.all([
                fetch('/api/settings'),
                fetch('/api/printers'),
                fetch(`/api/printers/${printerId}/history`),
            ]);

            if (settingsRes.ok) {
                const s = await settingsRes.json();
                if (s.timezone) setTimezone(s.timezone);
            }
            if (printersRes.ok) {
                const printers = (await printersRes.json()) as PrinterItem[];
                setPrinter(printers.find((p) => p.id === printerId) || null);
            }
            if (historyRes.ok) {
                const historyData = await historyRes.json();
                setHistory(Array.isArray(historyData) ? historyData : []);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, [printerId]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleAdd = async () => {
        setSubmitting(true);
        try {
            const res = await fetch('/api/history', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'add_history',
                    printerId,
                    color: newColor,
                    remark: newRemark,
                    level: 100,
                    maxCapacity: 100,
                    source: 'manual',
                    replacedAt: newReplacedAt,
                }),
            });
            if (res.status === 401) {
                router.replace('/admin/login');
                return;
            }
            if (!res.ok) throw new Error('添加失败');

            toast.success('更换记录已添加');
            setShowAddModal(false);
            setNewRemark('');
            fetchData();
        } catch (e: unknown) {
            toast.error(e instanceof Error ? e.message : '添加失败');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (historyId: number) => {
        if (!confirm('确认删除该记录吗？')) return;
        const res = await fetch(`/api/history?id=${historyId}`, { method: 'DELETE' });
        if (res.status === 401) {
            router.replace('/admin/login');
            return;
        }
        if (res.ok) {
            toast.success('记录已删除');
            fetchData();
        } else {
            toast.error('删除失败');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#f1f5f9] flex items-center justify-center text-slate-500 text-sm">
                加载中...
            </div>
        );
    }

    if (!printer) {
        return (
            <div className="min-h-screen bg-[#f1f5f9] flex items-center justify-center text-slate-500 text-sm">
                打印机不存在
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#f1f5f9]">
            <div className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-10 w-full">
                <div className="max-w-5xl mx-auto flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => router.push('/admin')}
                            className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-600"
                        >
                            <ArrowLeft size={19} />
                        </button>
                        <div>
                            <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                                <History size={20} className="text-blue-600" />
                                更换记录管理
                            </h1>
                            <p className="text-xs text-slate-500 mt-0.5">
                                {printer.location || printer.name} · {printer.brand} {printer.model}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors shadow-xs"
                    >
                        <Plus size={15} />
                        添加记录
                    </button>
                </div>
            </div>

            <div className="max-w-5xl mx-auto p-6">
                {history.length === 0 ? (
                    <div className="text-center py-16 bg-white rounded-2xl border-2 border-dashed border-slate-200">
                        <p className="text-slate-600 font-bold text-sm">暂无更换记录</p>
                        <p className="text-xs text-slate-400 mt-1">
                            当墨粉更换或系统检测到余量恢复时会自动增加
                        </p>
                    </div>
                ) : (
                    <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold text-xs">
                                <tr>
                                    <th className="px-6 py-3.5">颜色</th>
                                    <th className="px-6 py-3.5">来源</th>
                                    <th className="px-6 py-3.5">备注</th>
                                    <th className="px-6 py-3.5">换墨日期</th>
                                    <th className="px-6 py-3.5">录入时间</th>
                                    <th className="px-6 py-3.5 text-right">操作</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {history.map((record) => (
                                    <tr key={record.id} className="hover:bg-slate-50/70 transition-colors">
                                        <td className="px-6 py-3.5 font-bold text-slate-900 flex items-center gap-2">
                                            <span
                                                className="w-3 h-3 rounded-full border border-slate-200"
                                                style={{ backgroundColor: getColorHex(record.color) }}
                                            />
                                            {normalizeColorName(record.color)}
                                        </td>
                                        <td className="px-6 py-3.5">
                                            {record.source === 'auto' ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md text-xs font-bold border border-emerald-200">
                                                    <Cpu size={13} />
                                                    系统扫描
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md text-xs font-bold border border-blue-200">
                                                    <User size={13} />
                                                    手动添加
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-3.5 text-xs text-slate-600">
                                            {record.remark || <span className="text-slate-300">-</span>}
                                        </td>
                                        <td className="px-6 py-3.5 text-slate-600 font-mono text-xs">
                                            <span className="inline-flex items-center gap-1">
                                                <Calendar size={12} className="text-blue-400" />
                                                {formatDbTimeForDisplay(record.replaced_at || record.recorded_at, timezone)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-3.5 text-slate-400 font-mono text-xs">
                                            {formatDbTimeForDisplay(record.recorded_at, timezone)}
                                        </td>
                                        <td className="px-6 py-3.5 text-right">
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(record.id)}
                                                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                title="删除"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
                        <div className="p-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                            <h3 className="font-extrabold text-slate-900 text-base">手动添加更换记录</h3>
                            <button
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-200/60"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-slate-600 text-xs font-bold mb-1.5">更换颜色</label>
                                <select
                                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/20 outline-none bg-white"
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
                                <label className="block text-slate-600 text-xs font-bold mb-1.5">换墨日期</label>
                                <input
                                    type="date"
                                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/20 outline-none bg-white"
                                    value={newReplacedAt}
                                    onChange={(e) => setNewReplacedAt(e.target.value)}
                                />
                            </div>

                            <div>
                                <label className="block text-slate-600 text-xs font-bold mb-1.5">备注 (选填)</label>
                                <input
                                    type="text"
                                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/20 outline-none"
                                    placeholder="例如：原装墨粉 / 报修单号"
                                    value={newRemark}
                                    onChange={(e) => setNewRemark(e.target.value)}
                                />
                            </div>

                            <div className="flex gap-2 justify-end pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowAddModal(false)}
                                    className="px-4 py-2 text-slate-600 rounded-xl hover:bg-slate-100 text-xs font-bold"
                                >
                                    取消
                                </button>
                                <button
                                    type="button"
                                    onClick={handleAdd}
                                    disabled={submitting}
                                    className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    <Save size={14} />
                                    {submitting ? '提交中...' : '确认添加'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
