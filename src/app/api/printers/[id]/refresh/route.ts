import { NextResponse } from 'next/server';
import { refreshSinglePrinter } from '@/lib/printerService';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const printerId = parseInt(id, 10);
        if (!Number.isFinite(printerId) || printerId <= 0) {
            return NextResponse.json({ error: '无效的打印机 ID' }, { status: 400 });
        }

        await refreshSinglePrinter(printerId);
        return NextResponse.json({ success: true });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '刷新失败';
        const status = message === '打印机不存在' ? 404 : 500;
        return NextResponse.json({ error: message }, { status });
    }
}
