import { NextResponse } from 'next/server';
import { getReplacementHistory, addReplacementHistory, deleteReplacementHistory } from '@/lib/printerService';
import { requireAdmin } from '@/lib/auth';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const printerId = parseInt(id, 10);
    if (!Number.isFinite(printerId) || printerId <= 0) {
        return NextResponse.json({ error: '无效的打印机 ID' }, { status: 400 });
    }
    const history = getReplacementHistory(printerId);
    return NextResponse.json(history);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const { id } = await params;
        const printerId = parseInt(id, 10);
        if (!Number.isFinite(printerId) || printerId <= 0) {
            return NextResponse.json({ error: '无效的打印机 ID' }, { status: 400 });
        }

        const body = (await request.json()) as {
            action?: string;
            color?: string;
            remark?: string;
            level?: number;
            maxCapacity?: number;
            historyId?: number;
            replacedAt?: string;
        };
        const { action, color, remark, level, maxCapacity, historyId, replacedAt } = body;

        if (action === 'add') {
            if (!color || level == null || maxCapacity == null) {
                return NextResponse.json({ error: '缺少必填字段' }, { status: 400 });
            }
            addReplacementHistory(printerId, color, remark || '', level, maxCapacity, 'manual', replacedAt);
            return NextResponse.json({ success: true });
        } else if (action === 'delete' && historyId) {
            deleteReplacementHistory(historyId);
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ error: '无效操作' }, { status: 400 });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '操作失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
