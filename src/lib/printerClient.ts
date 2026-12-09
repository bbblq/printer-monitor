import { getColorSortWeight, normalizeColorName } from './color';
import type { Printer, Supply } from './types';

export type PrinterHealthState = 'pending' | 'offline' | 'fault' | 'low' | 'healthy';

export function getTonerSupplies(supplies: Supply[]): Supply[] {
    return supplies
        .filter((s) => {
            if (s.supply_type === 'waste' || s.supply_type === 'other') return false;
            const norm = normalizeColorName(s.color);
            if (norm === '废粉盒') return false;
            return true;
        })
        .sort((a, b) => getColorSortWeight(a.color) - getColorSortWeight(b.color));
}

export function getSupplyPercent(supply: Supply): number {
    if (supply.max_capacity <= 0) {
        return Math.max(0, Math.min(100, supply.level));
    }
    return Math.max(0, Math.min(100, Math.round((supply.level / supply.max_capacity) * 100)));
}

export function isBinarySupply(
    supply: { color: string; is_binary?: number },
    percent: number,
    printerModel?: string
): boolean {
    if (supply.is_binary === 1) return true;
    const lowerName = supply.color.toLowerCase();
    const model = printerModel?.toLowerCase() || '';
    const isLBP = lowerName.includes('cartridge for lbp');
    const isStatusOnlyModel =
        model.includes('2014') || model.includes('3054') || model.includes('6300');

    return (
        isLBP ||
        (isStatusOnlyModel &&
            (lowerName.includes('cartridge') || lowerName.includes('toner') || supply.color.includes('碳粉')) &&
            (percent === 100 || percent === 0))
    );
}

export function isColorPrinter(printer: Printer): boolean {
    const toners = getTonerSupplies(printer.supplies);
    if (toners.length > 0) {
        if (toners.length > 1) return true;
        const onlyColor = normalizeColorName(toners[0].color);
        return onlyColor === '青色' || onlyColor === '品红' || onlyColor === '黄色';
    }

    const hint = `${printer.location || ''} ${printer.consumable_model || ''}`.toLowerCase();
    if (hint.includes('黑白') || hint.includes('（黑）') || hint.includes('(黑)')) {
        return false;
    }

    const text = `${printer.name} ${printer.model} ${printer.location}`.toLowerCase();
    return (
        text.includes('彩色') ||
        text.includes('im c') ||
        text.includes('imc') ||
        text.includes('mp c') ||
        text.includes('mpc') ||
        text.includes('621cw')
    );
}

export function getPrinterHealth(printer: Printer): {
    state: PrinterHealthState;
    label: string;
    toners: Supply[];
    minPercent: number | null;
} {
    const toners = getTonerSupplies(printer.supplies);

    if (!printer.last_updated) {
        return { state: 'pending', label: '待检测', toners, minPercent: null };
    }

    if (printer.is_online !== 1) {
        return { state: 'offline', label: '离线', toners, minPercent: null };
    }

    const percents = toners.map(getSupplyPercent);
    const minPercent = percents.length > 0 ? Math.min(...percents) : null;

    const hasHardwareFault =
        Boolean(printer.status) && printer.status !== 'Running' && printer.status !== 'Unknown';

    if (hasHardwareFault) {
        return { state: 'fault', label: printer.status, toners, minPercent };
    }

    if (minPercent !== null && minPercent <= 10) {
        return {
            state: 'low',
            label: minPercent === 0 ? '耗材耗尽' : '低墨预警',
            toners,
            minPercent,
        };
    }

    return { state: 'healthy', label: '在线就绪', toners, minPercent };
}

export function parseClientDbTimestamp(value?: string | null): Date | null {
    const raw = value?.trim();
    if (!raw) return null;

    let date: Date;
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) {
        date = new Date(`${raw.replace(' ', 'T')}Z`);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        date = new Date(`${raw}T00:00:00Z`);
    } else {
        const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
        date = new Date(hasTz ? raw : `${raw}Z`);
    }

    return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDbTimeForDisplay(
    dateStr: string | null | undefined,
    timezone = 'Asia/Shanghai',
    options?: { short?: boolean }
): string {
    if (!dateStr) return '-';
    const utcDate = parseClientDbTimestamp(dateStr);
    if (!utcDate) return dateStr;

    if (timezone === 'UTC') {
        const iso = utcDate.toISOString().replace('T', ' ');
        return options?.short ? `${iso.slice(5, 16)} UTC` : `${iso.slice(0, 16)} UTC`;
    }

    const fmtOptions: Intl.DateTimeFormatOptions = options?.short
        ? {
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
          }
        : {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
          };

    if (timezone === 'Asia/Shanghai') {
        fmtOptions.timeZone = 'Asia/Shanghai';
    }

    try {
        return new Intl.DateTimeFormat('zh-CN', fmtOptions).format(utcDate).replace(/\//g, options?.short ? '-' : '/');
    } catch {
        const y = utcDate.getFullYear();
        const m = String(utcDate.getMonth() + 1).padStart(2, '0');
        const d = String(utcDate.getDate()).padStart(2, '0');
        const hh = String(utcDate.getHours()).padStart(2, '0');
        const mm = String(utcDate.getMinutes()).padStart(2, '0');
        return options?.short ? `${m}-${d} ${hh}:${mm}` : `${y}/${m}/${d} ${hh}:${mm}`;
    }
}

export function formatRelativeTime(value?: string | null): string {
    if (!value) return '尚未检测';
    const date = parseClientDbTimestamp(value);
    if (!date) return '未知时间';

    const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (diffSec < 45) return '刚刚更新';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} 分钟前`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour} 小时前`;
    const diffDay = Math.floor(diffHour / 24);
    return `${diffDay} 天前`;
}

export function formatReplacedDate(
    value?: string | null,
    timezone = 'Asia/Shanghai'
): string {
    if (!value) return '暂无记录';
    const utcDate = parseClientDbTimestamp(value);
    if (!utcDate) return '暂无记录';

    if (timezone === 'UTC') {
        return utcDate.toISOString().slice(0, 10);
    }

    const fmtOptions: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    };
    if (timezone === 'Asia/Shanghai') {
        fmtOptions.timeZone = 'Asia/Shanghai';
    }

    try {
        return new Intl.DateTimeFormat('zh-CN', fmtOptions).format(utcDate).replace(/\//g, '-');
    } catch {
        const y = utcDate.getFullYear();
        const m = String(utcDate.getMonth() + 1).padStart(2, '0');
        const d = String(utcDate.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
}

export function getSmartPrinterSubtitle(printer: {
    name?: string | null;
    brand?: string | null;
    model?: string | null;
}): string {
    const brandModel = [printer.brand, printer.model]
        .map((v) => v?.trim())
        .filter(Boolean)
        .join(' ');
    const name = printer.name?.trim();
    if (!name) return brandModel || '未知型号';
    if (!brandModel || name === brandModel) return name;
    // 例如 name="惠普 MFP232", model="MFP226" -> "惠普 MFP232 · MFP226"
    if (printer.model?.trim() && !name.includes(printer.model.trim())) {
        return `${name} · ${printer.model.trim()}`;
    }
    return name;
}
