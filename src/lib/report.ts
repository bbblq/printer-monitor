import db from './db';
import { normalizeColorName } from './color';
import { printerDisplayNameSql } from './printerName';
import {
    formatBeijingDate,
    formatDbTimestampAsBeijingMonthDayTime,
    getCurrentBeijingMonthRangeUtc,
    getCurrentBeijingYearRangeUtc,
} from './time';

export interface PrinterInfo {
    id: number;
    name: string;
    brand: string;
    model: string;
    location: string;
    ip: string;
    status: string;
    is_online: number;
    last_updated?: string | null;
}

export interface SupplyInfo {
    printer_id: number;
    color: string;
    level: number;
    max_capacity: number;
    percent: number;
    supply_type?: string | null;
    is_binary?: number;
}

type SupplyRow = {
    printer_id: number;
    color: string;
    level: number;
    max_capacity: number;
    supply_type?: string | null;
    is_binary?: number;
};

export interface ReplacementInfo {
    id: number;
    printer_id: number;
    printer_name: string;
    printer_location: string | null;
    color: string;
    level: number;
    source: 'auto' | 'manual';
    replaced_at: string;
    recorded_at: string;
}

export function getAllPrinters(): PrinterInfo[] {
    return db.prepare(`
        SELECT
            p.id,
            ${printerDisplayNameSql('p')} as name,
            p.brand,
            p.model,
            p.location,
            p.ip,
            COALESCE(s.status, 'Unknown') as status,
            COALESCE(s.is_online, 0) as is_online,
            s.last_updated
        FROM printers p
        LEFT JOIN printer_status s ON p.id = s.printer_id
        ORDER BY p.display_order ASC, p.id ASC
    `).all() as PrinterInfo[];
}

export function getAllSupplies(): SupplyInfo[] {
    const rows = db.prepare('SELECT * FROM supplies_current').all() as SupplyRow[];
    return rows.map((row) => {
        const rawPercent = row.max_capacity > 0 ? Math.round((row.level / row.max_capacity) * 100) : 0;
        const percent = Math.max(0, Math.min(100, rawPercent));
        return {
            printer_id: row.printer_id,
            color: row.color,
            level: row.level,
            max_capacity: row.max_capacity,
            percent,
            supply_type: row.supply_type,
            is_binary: row.is_binary,
        };
    });
}

export function getReplacementsByMonth(): ReplacementInfo[] {
    const range = getCurrentBeijingMonthRangeUtc();

    return db.prepare(`
        SELECT h.*, ${printerDisplayNameSql('p')} as printer_name, p.location as printer_location
        FROM supplies_history h
        JOIN printers p ON h.printer_id = p.id
        WHERE COALESCE(h.replaced_at, h.recorded_at) >= ?
          AND COALESCE(h.replaced_at, h.recorded_at) < ?
        ORDER BY COALESCE(h.replaced_at, h.recorded_at) DESC
    `).all(range.start, range.end) as ReplacementInfo[];
}

export function getReplacementsByYear(): ReplacementInfo[] {
    const range = getCurrentBeijingYearRangeUtc();

    return db.prepare(`
        SELECT h.*, ${printerDisplayNameSql('p')} as printer_name, p.location as printer_location
        FROM supplies_history h
        JOIN printers p ON h.printer_id = p.id
        WHERE COALESCE(h.replaced_at, h.recorded_at) >= ?
          AND COALESCE(h.replaced_at, h.recorded_at) < ?
        ORDER BY COALESCE(h.replaced_at, h.recorded_at) DESC
    `).all(range.start, range.end) as ReplacementInfo[];
}

function formatPrinterLabel(printer: { name?: string | null; location?: string | null }): string {
    const name = printer.name?.trim() || '未命名打印机';
    const location = printer.location?.trim();

    if (location && location !== name) {
        return `${name} (${location})`;
    }

    return name;
}

export function generateDailyReport(): string {
    const printers = getAllPrinters();
    const supplies = getAllSupplies();
    const today = formatBeijingDate();

    const monthReplacements = getReplacementsByMonth();

    // 耗材不足或耗尽（10% 及以下），排除废粉盒与维护组件
    const lowSupplies = supplies.filter((s) => {
        if (s.supply_type === 'waste' || s.supply_type === 'other') return false;
        if (normalizeColorName(s.color) === '废粉盒') return false;
        return s.percent >= 0 && s.percent <= 10;
    });

    const onlinePrinters = printers.filter((p) => p.is_online === 1);
    const offlinePrinters = printers.filter((p) => p.is_online === 0);
    const faultPrinters = onlinePrinters.filter(
        (p) => p.status && p.status !== 'Running' && p.status !== 'Unknown'
    );

    let report = `**🗓️ 日报时间**: ${today}\n\n`;

    report += `**🔹 设备状态**\n`;
    report += `总计: ${printers.length} 台 | 🟢 在线: ${onlinePrinters.length} | 🔴 离线: ${offlinePrinters.length}\n`;
    if (offlinePrinters.length > 0) {
        offlinePrinters.forEach((p) => {
            report += `  - [离线] ${formatPrinterLabel(p)}\n`;
        });
    }
    if (faultPrinters.length > 0) {
        faultPrinters.forEach((p) => {
            report += `  - [${p.status}] ${formatPrinterLabel(p)}\n`;
        });
    }

    report += `\n**🔹 本月更换记录**\n`;
    if (monthReplacements.length === 0) {
        report += `(无)\n`;
    } else {
        for (const r of monthReplacements) {
            const displayDate = r.replaced_at || r.recorded_at;
            const srcTag = r.source === 'manual' ? '[手动]' : '';
            report += `- ${formatDbTimestampAsBeijingMonthDayTime(displayDate)} ${formatPrinterLabel({
                name: r.printer_name,
                location: r.printer_location,
            })} ${normalizeColorName(r.color)} ${srcTag}\n`;
        }
    }

    report += `\n**🔸 耗材不足/耗尽 (≤10%)**\n`;
    if (lowSupplies.length === 0) {
        report += `(全部正常)\n`;
    } else {
        for (const s of lowSupplies) {
            const printer = printers.find((p) => p.id === s.printer_id);
            const emoji = s.percent <= 5 ? '🔴' : '🟡';
            const status = s.percent === 0 ? '**已耗尽 (0%)**' : `**${s.percent}%**`;
            report += `${emoji} ${printer ? formatPrinterLabel(printer) : '未知打印机'} ${normalizeColorName(
                s.color
            )} ${status}\n`;
        }
    }

    return report;
}

export function generateAlertMessage(
    printer: PrinterInfo,
    supply: SupplyInfo,
    alertType: 'low' | 'empty'
): { title: string; content: string } {
    const title = alertType === 'empty' ? '🚨 耗材耗尽' : '⚠️ 耗材不足';
    const status = alertType === 'empty' ? '已耗尽，请立即更换' : '含量过低，请及时更换';

    const content = `打印机: ${printer.name}
位置: ${printer.location}
耗材: ${normalizeColorName(supply.color)}
剩余: ${supply.percent}%
状态: ${status}
型号: ${printer.brand} ${printer.model}`;

    return { title, content };
}

export function generateReplacementMessage(
    printer: PrinterInfo,
    supply: SupplyInfo,
    oldPercent: number,
    newPercent: number
): { title: string; content: string } {
    const content = `打印机: ${printer.name}
位置: ${printer.location}
耗材: ${normalizeColorName(supply.color)}
用量: ${oldPercent.toFixed(0)}% → ${newPercent.toFixed(0)}%
型号: ${printer.brand} ${printer.model}`;
    return { title: '🔄 耗材更换', content };
}
