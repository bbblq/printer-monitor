import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { printerDisplayNameSql } from '@/lib/printerName';
import { getBeijingMonthRangeUtc, getBeijingYearRangeUtc } from '@/lib/time';

export async function GET(request: Request) {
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
            h.*,
            ${printerDisplayNameSql('p')} as printer_name,
            p.brand,
            p.model,
            p.location,
            p.ip as printer_ip
        FROM supplies_history h
        LEFT JOIN printers p ON h.printer_id = p.id
        ${dateFilter}
        ORDER BY COALESCE(h.replaced_at, h.recorded_at) DESC
    `).all(...params);

    return NextResponse.json(history);
}
