import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { probePrinterSnmp } from '@/lib/snmp';
import { isValidIPv4 } from '@/lib/validation';

export async function GET(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    const { searchParams } = new URL(request.url);
    const ip = searchParams.get('ip')?.trim() || '';

    if (!ip) {
        return NextResponse.json({ error: '缺少 IP 地址' }, { status: 400 });
    }
    if (!isValidIPv4(ip)) {
        return NextResponse.json({ error: 'IP 地址格式无效' }, { status: 400 });
    }

    try {
        const result = await probePrinterSnmp(ip, { timeoutMs: 5000, retries: 1, includeRaw: true });
        return NextResponse.json(result);
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'SNMP 请求失败';
        return NextResponse.json({ error: `SNMP 请求失败: ${message}` }, { status: 500 });
    }
}
