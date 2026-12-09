import { NextResponse } from 'next/server';
import { reorderPrinters } from '@/lib/printerService';
import { requireAdmin } from '@/lib/auth';

export async function POST(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const { orderedIds } = (await request.json()) as { orderedIds?: unknown };
        if (!Array.isArray(orderedIds) || !orderedIds.every((id) => typeof id === 'number')) {
            return NextResponse.json({ error: '排序参数格式无效' }, { status: 400 });
        }
        reorderPrinters(orderedIds);
        return NextResponse.json({ success: true });
    } catch (e) {
        console.error(e);
        return NextResponse.json({ error: '保存排序失败' }, { status: 500 });
    }
}
