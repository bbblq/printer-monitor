'use client';

import React, { useEffect, useState } from 'react';
import {
    Box,
    CheckCircle2,
    Link as LinkIcon,
    Loader2,
    MapPin,
    Plus,
    Printer as PrinterIcon,
    Radar,
    Save,
    Server,
    Tag,
    X,
} from 'lucide-react';
import { Printer } from '@/lib/types';
import { normalizeColorName } from '@/lib/color';
import { useToast } from './Toast';

interface ProbeResult {
    isOnline: boolean;
    status: string;
    sysDescr: string;
    guessedBrand: string;
    guessedModel: string;
    supplies: Array<{ color: string; percent: number; type: string; isBinary?: boolean }>;
}

interface PrinterFormModalProps {
    mode: 'add' | 'edit';
    isOpen: boolean;
    printer?: Printer | null;
    onClose: () => void;
    onSuccess: () => void;
}

const EMPTY_FORM = {
    name: '',
    brand: '',
    model: '',
    ip: '',
    location: '',
    consumable_model: '',
    driver_url: '',
};

export function PrinterFormModal({
    mode,
    isOpen,
    printer,
    onClose,
    onSuccess,
}: PrinterFormModalProps) {
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [probing, setProbing] = useState(false);
    const [error, setError] = useState('');
    const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);
    const [formData, setFormData] = useState(EMPTY_FORM);

    useEffect(() => {
        if (!isOpen) return;
        setError('');
        setProbeResult(null);
        if (mode === 'edit' && printer) {
            setFormData({
                name: printer.name || '',
                brand: printer.brand || '',
                model: printer.model || '',
                ip: printer.ip || '',
                location: printer.location || '',
                consumable_model: printer.consumable_model || '',
                driver_url: printer.driver_url || '',
            });
        } else {
            setFormData(EMPTY_FORM);
        }
    }, [isOpen, mode, printer]);

    if (!isOpen) return null;
    if (mode === 'edit' && !printer) return null;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleProbe = async () => {
        const ip = formData.ip.trim();
        if (!ip) {
            setError('请先填写设备 IP 地址再进行自动探测');
            return;
        }
        setProbing(true);
        setError('');
        setProbeResult(null);

        try {
            const res = await fetch(`/api/admin/probe-snmp?ip=${encodeURIComponent(ip)}`);
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || '探测失败');
            }
            setProbeResult(data);
            if (!data.isOnline) {
                toast.error('未收到设备 SNMP 响应，请检查网络或 SNMP 开关');
            } else {
                setFormData((prev) => ({
                    ...prev,
                    brand: prev.brand || data.guessedBrand || '',
                    model: prev.model || data.guessedModel || '',
                    name:
                        prev.name ||
                        [prev.brand || data.guessedBrand, prev.model || data.guessedModel]
                            .filter(Boolean)
                            .join(' '),
                }));
                toast.success('SNMP 探测成功，已自动识别机型信息');
            }
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'SNMP 探测失败';
            setError(msg);
        } finally {
            setProbing(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const res =
                mode === 'add'
                    ? await fetch('/api/printers', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(formData),
                      })
                    : await fetch('/api/admin/printers', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                              action: 'update',
                              id: printer!.id,
                              ...formData,
                          }),
                      });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || (mode === 'add' ? '添加失败' : '保存失败'));
            }

            toast.success(mode === 'add' ? '打印机已添加' : '打印机配置已更新');
            onSuccess();
            onClose();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : '提交失败');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm" onClick={onClose} />

            <div className="relative bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80">
                    <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                        <span className="p-1.5 bg-blue-100 text-blue-600 rounded-lg">
                            {mode === 'add' ? <Plus size={17} /> : <PrinterIcon size={17} />}
                        </span>
                        {mode === 'add' ? '添加打印机' : '编辑打印机'}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 hover:bg-slate-200/70 rounded-full transition-colors text-slate-400 hover:text-slate-700"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
                    {error && (
                        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                            <X size={14} className="shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* IP + 自动探测 */}
                    <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">IP 地址 *</label>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Server className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                                <input
                                    name="ip"
                                    required
                                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    placeholder="例如 192.168.20.46"
                                    value={formData.ip}
                                    onChange={handleChange}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={handleProbe}
                                disabled={probing || !formData.ip.trim()}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors disabled:opacity-50 shrink-0"
                                title="通过 SNMP 自动识别品牌型号与耗材"
                            >
                                {probing ? <Loader2 size={14} className="animate-spin" /> : <Radar size={14} />}
                                {probing ? '探测中...' : 'SNMP 探测'}
                            </button>
                        </div>
                    </div>

                    {probeResult && (
                        <div
                            className={`rounded-xl border p-3 text-xs ${
                                probeResult.isOnline
                                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                    : 'bg-rose-50/70 border-rose-200 text-rose-800'
                            }`}
                        >
                            {probeResult.isOnline ? (
                                <div className="space-y-1.5">
                                    <div className="font-bold flex items-center gap-1.5">
                                        <CheckCircle2 size={14} className="text-emerald-600" />
                                        设备在线 ({probeResult.status})
                                    </div>
                                    <div className="text-[11px] text-slate-600 break-all font-mono">
                                        {probeResult.sysDescr}
                                    </div>
                                    {probeResult.supplies.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {probeResult.supplies
                                                .filter((s) => s.type === 'toner')
                                                .map((s, i) => (
                                                    <span
                                                        key={i}
                                                        className="px-2 py-0.5 rounded bg-white border border-emerald-200 font-semibold text-[11px]"
                                                    >
                                                        {normalizeColorName(s.color)}:{' '}
                                                        {s.isBinary ? (s.percent > 0 ? '正常' : '耗尽') : `${s.percent}%`}
                                                    </span>
                                                ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="font-semibold">未能连接到该设备的 SNMP 服务（UDP 161）</div>
                            )}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1.5">品牌 *</label>
                            <div className="relative">
                                <Tag className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                                <input
                                    name="brand"
                                    required
                                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    placeholder="例如 理光 / 惠普"
                                    value={formData.brand}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1.5">型号 *</label>
                            <div className="relative">
                                <Box className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                                <input
                                    name="model"
                                    required
                                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    placeholder="例如 IM C3000"
                                    value={formData.model}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1.5">位置 *</label>
                            <div className="relative">
                                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                                <input
                                    name="location"
                                    required
                                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    placeholder="例如 财务室门口彩色"
                                    value={formData.location}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1.5">显示名称</label>
                            <div className="relative">
                                <PrinterIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                                <input
                                    name="name"
                                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    placeholder="不填自动使用品牌+型号"
                                    value={formData.name}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">耗材型号 (选填)</label>
                        <div className="relative">
                            <Box className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                            <input
                                name="consumable_model"
                                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                placeholder="例如 C3500 / 88A (CC388A)"
                                value={formData.consumable_model}
                                onChange={handleChange}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">驱动下载地址 (选填)</label>
                        <div className="relative">
                            <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                            <input
                                name="driver_url"
                                type="url"
                                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                placeholder="http://..."
                                value={formData.driver_url}
                                onChange={handleChange}
                            />
                        </div>
                    </div>

                    <div className="pt-4 flex justify-end gap-2.5 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl transition-colors text-xs font-bold"
                        >
                            取消
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95 disabled:opacity-60 flex items-center gap-1.5"
                        >
                            {mode === 'add' ? <Plus size={15} /> : <Save size={15} />}
                            {loading ? '提交中...' : mode === 'add' ? '添加并保存' : '保存更改'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
