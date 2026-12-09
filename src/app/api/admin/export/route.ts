import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

export async function GET(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const printers = db.prepare('SELECT * FROM printers ORDER BY display_order ASC, id ASC').all();
        return new NextResponse(JSON.stringify(printers, null, 2), {
            headers: {
                'Content-Type': 'application/json',
                'Content-Disposition': 'attachment; filename="printers_export.json"',
            },
        });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : '导出失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
