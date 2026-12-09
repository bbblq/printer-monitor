import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { normalizeColorName } from '@/lib/color';
import db from '@/lib/db';
import { printerDisplayNameSql } from '@/lib/printerName';
import { getBeijingMonthRangeUtc, getBeijingYearRangeUtc, parseDbUtcTimestamp } from '@/lib/time';

type ExportHistoryRow = {
    id: number;
    printer_id: number;
    printer_name: string | null;
    printer_ip: string | null;
    brand: string | null;
    model: string | null;
    location: string | null;
    color: string;
    source: string;
    remark: string | null;
    replaced_at: string | null;
    recorded_at: string | null;
};

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const yearParam = searchParams.get('year');
        const monthParam = searchParams.get('month');

        let dateFilter = '';
        const params: string[] = [];

        if (yearParam && monthParam) {
            const yearNum = parseInt(yearParam, 10);
            const monthNum = parseInt(monthParam, 10);
            if (Number.isFinite(yearNum) && Number.isFinite(monthNum) && monthNum >= 1 && monthNum <= 12) {
                const range = getBeijingMonthRangeUtc(yearNum, monthNum);
                dateFilter = 'WHERE COALESCE(h.replaced_at, h.recorded_at) >= ? AND COALESCE(h.replaced_at, h.recorded_at) < ?';
                params.push(range.start, range.end);
            }
        } else if (yearParam) {
            const yearNum = parseInt(yearParam, 10);
            if (Number.isFinite(yearNum)) {
                const range = getBeijingYearRangeUtc(yearNum);
                dateFilter = 'WHERE COALESCE(h.replaced_at, h.recorded_at) >= ? AND COALESCE(h.replaced_at, h.recorded_at) < ?';
                params.push(range.start, range.end);
            }
        }

        const history = db.prepare(`
            SELECT 
                h.id,
                h.printer_id,
                ${printerDisplayNameSql('p')} as printer_name,
                p.ip as printer_ip,
                p.brand,
                p.model,
                p.location,
                h.color,
                h.source,
                h.remark,
                h.replaced_at,
                h.recorded_at
            FROM supplies_history h
            LEFT JOIN printers p ON h.printer_id = p.id
            ${dateFilter}
            ORDER BY COALESCE(h.replaced_at, h.recorded_at) DESC
        `).all(...params) as ExportHistoryRow[];

        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Printer Monitor';
        workbook.created = new Date();

        const sheet = workbook.addWorksheet('耗材更换记录', {
            views: [{ state: 'frozen', ySplit: 1 }],
        });

        sheet.columns = [
            { header: '序号', key: 'index', width: 8 },
            { header: '更换日期', key: 'replaced_at', width: 22 },
            { header: '打印机', key: 'printer_name', width: 24 },
            { header: '位置', key: 'location', width: 20 },
            { header: '品牌', key: 'brand', width: 14 },
            { header: '型号', key: 'model', width: 22 },
            { header: 'IP 地址', key: 'printer_ip', width: 16 },
            { header: '颜色', key: 'color', width: 14 },
            { header: '类型', key: 'source', width: 10 },
            { header: '备注', key: 'remark', width: 30 },
        ];

        const cjkFont = { name: 'Microsoft YaHei', size: 11 };

        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Microsoft YaHei', size: 11 };
        sheet.getRow(1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF1E40AF' },
        };
        sheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
        sheet.getRow(1).height = 24;

        history.forEach((row, idx) => {
            const replacedAt = row.replaced_at || row.recorded_at || '';
            const source = row.source === 'auto' ? '自动' : '手动';
            const colorName = normalizeColorName(row.color);

            sheet.addRow({
                index: idx + 1,
                replaced_at: formatExcelDate(replacedAt),
                printer_name: row.printer_name || '',
                location: row.location || '',
                brand: row.brand || '',
                model: row.model || '',
                printer_ip: row.printer_ip || '',
                color: colorName,
                source,
                remark: row.remark || '',
            });
        });

        sheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return;
            row.font = cjkFont;
            row.alignment = { vertical: 'middle' };
            row.getCell('source').alignment = { vertical: 'middle', horizontal: 'center' };
            row.getCell('index').alignment = { vertical: 'middle', horizontal: 'center' };

            const colorCell = row.getCell('color');
            const bg = colorBgMap(typeof colorCell.value === 'string' ? colorCell.value : null);
            if (bg) {
                colorCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
                colorCell.font = { ...cjkFont, color: { argb: 'FFFFFFFF' }, bold: true };
            }

            if (rowNumber % 2 === 0) {
                for (let i = 1; i <= sheet.columnCount; i++) {
                    const cell = row.getCell(i);
                    if (!cell.fill || cell.fill.type !== 'pattern') {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
                    }
                }
            }
        });

        const buffer = await workbook.xlsx.writeBuffer();
        const fileName = buildFileName(yearParam, monthParam);
        const asciiName = fileName.replace(/[^\x20-\x7E]/g, '_');
        const encodedName = encodeURIComponent(fileName);

        return new NextResponse(buffer, {
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
            },
        });
    } catch (error: unknown) {
        console.error('[ExportExcel] Error:', error);
        const message = error instanceof Error ? error.message : 'Export failed';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

function buildFileName(year: string | null, month: string | null): string {
    if (year && month) {
        return `耗材更换记录_${year}年${parseInt(month, 10)}月.xlsx`;
    }
    if (year) {
        return `耗材更换记录_${year}年.xlsx`;
    }
    return `耗材更换记录_${new Date().toISOString().split('T')[0]}.xlsx`;
}

function formatExcelDate(value: string): string {
    if (!value) return '';
    const utcDate = parseDbUtcTimestamp(value);
    if (!utcDate) return value;
    return new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Shanghai',
    })
        .format(utcDate)
        .replace(/\//g, '-');
}

function colorBgMap(name: string | null | undefined): string | null {
    if (!name) return null;
    const normalized = normalizeColorName(name);
    const lower = normalized.toLowerCase();
    if (lower.includes('black') || lower.includes('黑')) return 'FF1E293B';
    if (lower.includes('cyan') || lower.includes('青')) return 'FF06B6D4';
    if (lower.includes('magenta') || lower.includes('品红') || lower.includes('洋红')) return 'FFD946EF';
    if (lower.includes('yellow') || lower.includes('黄')) return 'FFEAB308';
    if (normalized === '废粉盒') return 'FF9CA3AF';
    return null;
}
