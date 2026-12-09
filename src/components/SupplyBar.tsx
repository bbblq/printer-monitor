'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { getColorHex, normalizeColorName } from '@/lib/color';
import { isBinarySupply } from '@/lib/printerClient';

interface SupplyBarProps {
    colorName: string;
    level: number;
    max: number;
    percent: number;
    type: 'toner' | 'waste' | 'other';
    isBinary?: boolean;
    printerModel?: string;
    single?: boolean;
}

export function SupplyBar({
    colorName,
    percent,
    type,
    isBinary,
    printerModel,
    single = false,
}: SupplyBarProps) {
    const safePercent = Math.max(0, Math.min(100, percent));
    const displayName = type === 'waste' ? '废粉盒' : normalizeColorName(colorName);
    const barColor = getColorHex(displayName);
    const binaryMode = isBinarySupply(
        { color: colorName, is_binary: isBinary ? 1 : 0 },
        safePercent,
        printerModel
    );
    const isLow = type === 'toner' && safePercent <= 10;

    return (
        <div className={`flex flex-col items-center ${single ? 'w-14 shrink-0' : 'flex-1 min-w-0'}`}>
            {/* 顶部数值 / 状态：统一字号与固定行高 (h-4 = 16px) */}
            <div
                className={`h-4 flex items-center justify-center text-xs font-bold tabular-nums leading-none ${
                    binaryMode
                        ? safePercent > 0
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        : isLow
                        ? 'text-rose-600'
                        : 'text-slate-700'
                }`}
            >
                {binaryMode ? (safePercent > 0 ? '正常' : '耗尽') : `${safePercent}%`}
            </div>

            {/* 中间墨柱：h-24 (96px) 纯色扁平柱体 */}
            <div
                className={`mt-1 ${single ? 'w-10' : 'w-8 sm:w-9'} h-24 rounded-md relative overflow-hidden border flex items-center justify-center ${
                    binaryMode
                        ? safePercent > 0
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-rose-50 border-rose-200'
                        : isLow
                        ? 'bg-rose-50/70 border-rose-200'
                        : 'bg-slate-100 border-slate-200/80'
                }`}
            >
                {binaryMode ? (
                    safePercent > 0 ? (
                        <CheckCircle2 size={17} className="text-emerald-600" />
                    ) : (
                        <AlertTriangle size={17} className="text-rose-500" />
                    )
                ) : (
                    <div
                        className="absolute bottom-0 inset-x-0 transition-all duration-700 ease-out"
                        style={{
                            height: `${safePercent}%`,
                            backgroundColor: isLow && displayName === '黑色' ? '#ef4444' : barColor,
                        }}
                    />
                )}
            </div>

            {/* 底部色标：统一字号与固定行高 (h-4 = 16px) */}
            <div className="mt-1.5 h-4 flex items-center justify-center gap-1 w-full">
                <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: barColor }}
                />
                <span className="text-xs font-semibold text-slate-600 whitespace-nowrap leading-none">
                    {displayName}
                </span>
            </div>
        </div>
    );
}
