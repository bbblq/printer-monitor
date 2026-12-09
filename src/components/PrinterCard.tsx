'use client';

import React from 'react';
import { Printer } from '@/lib/types';
import { SupplyBar } from './SupplyBar';
import {
    AlertTriangle,
    Calendar,
    CheckCircle2,
    Clock,
    Download,
    History,
    RefreshCw,
    WifiOff,
    Wrench,
} from 'lucide-react';
import {
    formatRelativeTime,
    formatReplacedDate,
    getPrinterHealth,
    getSmartPrinterSubtitle,
    getSupplyPercent,
    isBinarySupply,
} from '@/lib/printerClient';

interface PrinterCardProps {
    printer: Printer;
    timezone?: string;
    onViewHistory: (printer: Printer) => void;
    onRefreshPrinter: (printerId: number) => Promise<void> | void;
    refreshing?: boolean;
}

export function PrinterCard({
    printer,
    timezone = 'Asia/Shanghai',
    onViewHistory,
    onRefreshPrinter,
    refreshing = false,
}: PrinterCardProps) {
    const health = getPrinterHealth(printer);
    const subtitle = getSmartPrinterSubtitle(printer);
    const toners = health.toners;

    const singleToner = toners.length === 1 ? toners[0] : null;
    const singlePercent = singleToner ? getSupplyPercent(singleToner) : 0;
    const isSingleBinary = singleToner
        ? isBinarySupply(singleToner, singlePercent, printer.model)
        : false;
    const lastReplacedText = formatReplacedDate(printer.last_replaced_at, timezone);

    const cardBorderStyle =
        health.state === 'offline'
            ? 'border-rose-200/90 bg-gradient-to-b from-rose-50/40 to-white'
            : health.state === 'fault' || health.state === 'low'
            ? 'border-amber-300/90 bg-gradient-to-b from-amber-50/30 to-white'
            : 'border-slate-200/90 bg-white hover:border-slate-300';

    const statusBadge = (() => {
        switch (health.state) {
            case 'healthy':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        在线就绪
                    </span>
                );
            case 'fault':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                        <Wrench size={11} />
                        {health.label}
                    </span>
                );
            case 'low':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200 shrink-0">
                        <AlertTriangle size={11} />
                        {health.label}
                    </span>
                );
            case 'offline':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200 shrink-0">
                        <WifiOff size={11} />
                        离线
                    </span>
                );
            default:
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                        <Clock size={11} />
                        待检测
                    </span>
                );
        }
    })();

    return (
        <div
            className={`relative rounded-xl border p-3.5 sm:p-4 transition-all duration-200 shadow-xs hover:shadow-md flex flex-col justify-between ${cardBorderStyle}`}
        >
            {/* 头部：第1行位置+状态，第2行完整显示打印机名称 */}
            <div>
                <div className="flex items-center justify-between gap-2 min-h-[24px]">
                    <h3
                        className="font-extrabold text-base text-slate-900 leading-snug truncate"
                        title={printer.location || printer.name}
                    >
                        {printer.location || printer.name}
                    </h3>
                    {statusBadge}
                </div>

                <p className="mt-0.5 min-h-[18px] text-xs font-medium text-slate-500 leading-4 break-words">
                    {subtitle}
                </p>

                {/* 固定两行独立对齐的 IP 与耗材型号（纯文本便于直接选中） */}
                <div className="mt-2 mb-3 space-y-1">
                    <div className="h-5 flex items-center text-xs font-mono text-slate-500">
                        {printer.ip}
                    </div>

                    <div className="h-5 flex items-center text-xs text-slate-500">
                        {printer.consumable_model ? (
                            <span className="truncate" title={printer.consumable_model}>
                                <span className="text-slate-400">耗材: </span>
                                <span className="font-semibold text-slate-600">
                                    {printer.consumable_model}
                                </span>
                            </span>
                        ) : (
                            <span className="text-slate-300">耗材: -</span>
                        )}
                    </div>
                </div>
            </div>

            {/* 耗材主体区域：h-[138px] 统一基准线（h-4 + mt-1 + h-24 + mt-1.5 + h-4 = 138px） */}
            <div className="h-[138px] flex items-center justify-center">
                {health.state === 'pending' ? (
                    <div className="w-full h-full rounded-lg border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center gap-1.5 text-slate-400">
                        <Clock size={18} className="text-slate-300" />
                        <span className="text-xs font-medium">等待首次 SNMP 采集</span>
                        <button
                            type="button"
                            onClick={() => onRefreshPrinter(printer.id)}
                            disabled={refreshing}
                            className="text-xs font-bold text-blue-600 hover:text-blue-700 px-2.5 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 transition-colors disabled:opacity-50"
                        >
                            {refreshing ? '正在检测...' : '立即检测'}
                        </button>
                    </div>
                ) : printer.is_online !== 1 ? (
                    <div className="w-full h-full rounded-lg border border-rose-200/70 bg-rose-50/50 flex flex-col items-center justify-center gap-1 text-rose-500">
                        <WifiOff size={20} className="opacity-70" />
                        <div className="text-xs font-black tracking-wide">设备离线</div>
                        <div className="text-[11px] text-rose-400">请检查电源或网络连接</div>
                    </div>
                ) : singleToner ? (
                    isSingleBinary ? (
                        <div className="w-full h-full flex items-center justify-center gap-3 px-1">
                            <SupplyBar
                                colorName={singleToner.color}
                                level={singleToner.level}
                                max={singleToner.max_capacity}
                                percent={singlePercent}
                                type="toner"
                                isBinary={singleToner.is_binary === 1}
                                printerModel={printer.model}
                                single={true}
                            />
                            <div className="flex flex-col justify-center gap-1 rounded-lg bg-slate-50/90 border border-slate-200/70 px-2.5 py-2 min-w-[92px]">
                                <div className="flex items-center gap-1 text-[11px] font-medium text-slate-400 leading-none">
                                    <Calendar size={11} className="shrink-0" />
                                    <span>上次更换</span>
                                </div>
                                <div
                                    className={`text-xs leading-tight whitespace-nowrap ${
                                        printer.last_replaced_at
                                            ? 'font-bold font-mono text-slate-700'
                                            : 'font-medium text-slate-400'
                                    }`}
                                >
                                    {lastReplacedText}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="w-full flex items-center justify-center">
                            <SupplyBar
                                colorName={singleToner.color}
                                level={singleToner.level}
                                max={singleToner.max_capacity}
                                percent={singlePercent}
                                type="toner"
                                isBinary={singleToner.is_binary === 1}
                                printerModel={printer.model}
                                single={true}
                            />
                        </div>
                    )
                ) : toners.length > 1 ? (
                    <div className="w-full flex items-center justify-between gap-1.5 px-0.5">
                        {toners.map((supply, i) => (
                            <SupplyBar
                                key={`${supply.color}-${i}`}
                                colorName={supply.color}
                                level={supply.level}
                                max={supply.max_capacity}
                                percent={getSupplyPercent(supply)}
                                type="toner"
                                isBinary={supply.is_binary === 1}
                                printerModel={printer.model}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="w-full h-full rounded-lg border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center gap-1 text-slate-400 text-xs">
                        <CheckCircle2 size={18} className="text-emerald-400" />
                        <span>设备在线，暂未上报碳粉余量</span>
                    </div>
                )}
            </div>

            {/* 卡片底栏：紧凑排布 */}
            <div className="pt-2.5 mt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium min-w-0">
                    <span className="truncate" title={printer.last_updated || '尚未检测'}>
                        {formatRelativeTime(printer.last_updated)}
                    </span>
                    <button
                        type="button"
                        onClick={() => onRefreshPrinter(printer.id)}
                        disabled={refreshing}
                        className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors disabled:opacity-50"
                        title="单独刷新此设备"
                    >
                        <RefreshCw size={11} className={refreshing ? 'animate-spin text-blue-600' : ''} />
                    </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    {printer.driver_url && (
                        <a
                            href={printer.driver_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold border border-blue-200/80 transition-colors"
                            title="下载打印机驱动"
                        >
                            <Download size={11} />
                            驱动
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={() => onViewHistory(printer)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold transition-colors"
                        title="查看耗材更换记录"
                    >
                        <History size={11} />
                        记录
                    </button>
                </div>
            </div>
        </div>
    );
}
