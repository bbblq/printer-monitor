import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { printerDisplayNameSql } from '@/lib/printerName';
import { requireAdmin } from '@/lib/auth';

export async function GET(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const history = db.prepare(`
            SELECT 
                h.id,
                h.printer_id,
                ${printerDisplayNameSql('p')} as printer_name,
                p.ip as printer_ip,
                p.location as printer_location,
                p.model as printer_model,
                h.color,
                h.level,
                h.max_capacity,
                h.source,
                h.remark,
                h.replaced_at,
                h.recorded_at
            FROM supplies_history h
            LEFT JOIN printers p ON h.printer_id = p.id
            ORDER BY COALESCE(h.replaced_at, h.recorded_at) DESC
        `).all();

        return new NextResponse(JSON.stringify(history, null, 2), {
            headers: {
                'Content-Type': 'application/json',
                'Content-Disposition': `attachment; filename="consumables_history_${new Date().toISOString().split('T')[0]}.json"`,
            },
        });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : '导出失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
