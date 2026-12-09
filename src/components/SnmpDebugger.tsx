'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Radar, Search, Wifi, WifiOff } from 'lucide-react';
import { Printer } from '@/lib/types';
import { normalizeColorName, getColorHex } from '@/lib/color';

interface SnmpDebugResponse {
    ip: string;
    isOnline: boolean;
    status: string;
    sysDescr: string;
    matchedRuleName?: string | null;
    usedPrivateMib?: boolean;
    supplies: Array<{
        color: string;
        level: number;
        max: number;
        percent: number;
        type: string;
        isBinary?: boolean;
    }>;
    rows: Array<{
        index: string;
        desc: string;
        supplyClass?: number;
        supplyTypeCode?: number;
        level: string | number;
        max: string | number;
    }>;
    raw: Record<string, string | number>;
    error?: string;
}

interface SnmpDebuggerProps {
    printers?: Printer[];
    initialIp?: string;
}

export function SnmpDebugger({ printers = [], initialIp = '' }: SnmpDebuggerProps) {
    const [ip, setIp] = useState(initialIp);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState<SnmpDebugResponse | null>(null);
    const [showRaw, setShowRaw] = useState(false);

    const runDebug = useCallback(async (targetIp: string) => {
        const cleanIp = targetIp.trim();
        if (!cleanIp) return;
        setLoading(true);
        setError('');
        setResult(null);

        try {
            const res = await fetch(`/api/admin/debug-snmp/raw?ip=${encodeURIComponent(cleanIp)}`);
            const data = (await res.json()) as SnmpDebugResponse;
            if (!res.ok || data.error) {
                setError(data.error || `请求失败 (${res.status})`);
            } else {
                setResult(data);
            }
        } catch (e: unknown) {
            setError(`请求失败: ${e instanceof Error ? e.message : '未知错误'}`);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (initialIp) {
            setIp(initialIp);
            runDebug(initialIp);
        }
    }, [initialIp, runDebug]);

    return (
        <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                        <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                            <Radar size={18} />
                        </span>
                        <div>
                            <h2 className="text-base font-extrabold text-slate-900">SNMP 协议调试与诊断</h2>
                            <p className="text-xs text-slate-500">
                                实时读取打印机 MIB 原始数据并验证耗材解析规则
                            </p>
                        </div>
                    </div>

                    {printers.length > 0 && (
                        <select
                            value=""
                            onChange={(e) => {
                                const val = e.target.value;
                                if (val) {
                                    setIp(val);
                                    runDebug(val);
                                }
                            }}
                            className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        >
                            <option value="">快速选择已配置打印机...</option>
                            {printers.map((p) => (
                                <option key={p.id} value={p.ip}>
                                    {p.location || p.name} ({p.ip})
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="flex gap-3">
                    <input
                        type="text"
                        placeholder="输入打印机 IP 地址，例如 192.168.20.46"
                        className="flex-1 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-2.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        value={ip}
                        onChange={(e) => setIp(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && runDebug(ip)}
                    />
                    <button
                        type="button"
                        onClick={() => runDebug(ip)}
                        disabled={loading || !ip.trim()}
                        className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-colors shrink-0"
                    >
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                        {loading ? '探测中...' : '获取 SNMP 数据'}
                    </button>
                </div>
            </div>

            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm font-medium">
                    {error}
                </div>
            )}

            {result && (
                <div className="space-y-5">
                    {/* 设备概览 & 匹配规则 */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
                            <div className="flex items-center gap-2">
                                {result.isOnline ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                                        <Wifi size={13} /> 在线 ({result.status})
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                                        <WifiOff size={13} /> 离线无响应
                                    </span>
                                )}
                                {result.matchedRuleName && (
                                    <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                                        命中规则: {result.matchedRuleName}
                                    </span>
                                )}
                                {result.usedPrivateMib && (
                                    <span className="px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold">
                                        已启用私有 MIB
                                    </span>
                                )}
                            </div>
                        </div>
                        <div className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl p-3 break-all">
                            <span className="text-slate-400 font-sans font-bold mr-2">sysDescr:</span>
                            {result.sysDescr || '(空)'}
                        </div>
                    </div>

                    {/* 解析后耗材结果 */}
                    {result.supplies.length > 0 && (
                        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                            <h3 className="font-extrabold text-slate-800 text-sm mb-3">系统解析结果预览</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                {result.supplies.map((s, idx) => (
                                    <div
                                        key={idx}
                                        className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/70 space-y-1"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center gap-1.5 font-bold text-sm text-slate-800">
                                                <span
                                                    className="w-2.5 h-2.5 rounded-full"
                                                    style={{ backgroundColor: getColorHex(s.color) }}
                                                />
                                                {normalizeColorName(s.color)}
                                            </span>
                                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600">
                                                {s.type}
                                            </span>
                                        </div>
                                        <div className="text-xs text-slate-500 truncate" title={s.color}>
                                            {s.color}
                                        </div>
                                        <div className="text-sm font-black text-slate-900 font-mono pt-1">
                                            {s.isBinary
                                                ? s.percent > 0
                                                    ? '二元: 正常 (100%)'
                                                    : '二元: 耗尽 (0%)'
                                                : `${s.percent}% (${s.level}/${s.max})`}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 标准 MIB 行表 */}
                    {result.rows.length > 0 && (
                        <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
                            <div className="bg-slate-50 px-5 py-3 border-b border-slate-200">
                                <h3 className="font-extrabold text-slate-800 text-sm">
                                    标准 Printer-MIB 耗材表 (1.3.6.1.2.1.43.11.1.1)
                                </h3>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 font-bold">
                                        <tr>
                                            <th className="px-4 py-2.5">Index</th>
                                            <th className="px-4 py-2.5">描述 (Col 6)</th>
                                            <th className="px-4 py-2.5">Class (Col 4)</th>
                                            <th className="px-4 py-2.5">Type (Col 5)</th>
                                            <th className="px-4 py-2.5">当前值 (Col 9)</th>
                                            <th className="px-4 py-2.5">最大值 (Col 8)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-mono">
                                        {result.rows.map((row) => (
                                            <tr key={row.index} className="hover:bg-slate-50/80">
                                                <td className="px-4 py-2.5 text-slate-500">{row.index}</td>
                                                <td className="px-4 py-2.5 font-sans font-semibold text-slate-800">
                                                    {row.desc}
                                                </td>
                                                <td className="px-4 py-2.5 text-slate-600">{row.supplyClass ?? '-'}</td>
                                                <td className="px-4 py-2.5 text-slate-600">{row.supplyTypeCode ?? '-'}</td>
                                                <td className="px-4 py-2.5 text-blue-700 font-bold">{row.level}</td>
                                                <td className="px-4 py-2.5 text-slate-600">{row.max}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* 折叠 Raw OID JSON */}
                    {Object.keys(result.raw || {}).length > 0 && (
                        <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
                            <button
                                type="button"
                                onClick={() => setShowRaw((v) => !v)}
                                className="w-full bg-slate-50 px-5 py-3 flex items-center justify-between text-sm font-extrabold text-slate-700 hover:bg-slate-100/80 transition-colors"
                            >
                                <span>原始 OID 键值对 ({Object.keys(result.raw).length} 项)</span>
                                {showRaw ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            </button>
                            {showRaw && (
                                <div className="p-4 max-h-[60vh] overflow-auto">
                                    <pre className="bg-slate-900 text-emerald-400 rounded-xl p-4 text-xs font-mono whitespace-pre-wrap break-all">
                                        {JSON.stringify(result.raw, null, 2)}
                                    </pre>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
