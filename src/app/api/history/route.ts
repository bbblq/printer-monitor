import { NextResponse } from 'next/server';
import { reorderPrinters, getReplacementHistory, addReplacementHistory, deleteReplacementHistory } from '@/lib/printerService';
import { requireAdmin } from '@/lib/auth';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const printerId = searchParams.get('printerId');

    if (!printerId) {
        return NextResponse.json({ error: 'Printer ID required' }, { status: 400 });
    }

    const history = getReplacementHistory(parseInt(printerId, 10));
    return NextResponse.json(history);
}

export async function POST(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const body = (await request.json()) as {
            action?: string;
            orderedIds?: number[];
            printerId?: number;
            color?: string;
            remark?: string;
            level?: number;
            maxCapacity?: number;
            source?: 'auto' | 'manual';
            replacedAt?: string;
        };

        if (body.action === 'reorder') {
            if (!Array.isArray(body.orderedIds)) {
                return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
            }
            reorderPrinters(body.orderedIds);
            return NextResponse.json({ success: true });
        }

        if (body.action === 'add_history') {
            const { printerId, color, remark, level, maxCapacity, source, replacedAt } = body;
            if (!printerId || !color) {
                return NextResponse.json({ error: '缺少必填字段' }, { status: 400 });
            }
            addReplacementHistory(
                printerId,
                color,
                remark || '',
                level ?? 100,
                maxCapacity ?? 100,
                source || 'manual',
                replacedAt
            );
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ error: '无效操作' }, { status: 400 });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '操作失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 });

    deleteReplacementHistory(parseInt(id, 10));
    return NextResponse.json({ success: true });
}
