import { NextResponse } from 'next/server';
import { refreshAllPrinters } from '@/lib/printerService';

export async function POST() {
    try {
        await refreshAllPrinters();
        return NextResponse.json({ success: true });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '刷新失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
