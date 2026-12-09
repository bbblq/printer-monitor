import { NextResponse } from 'next/server';
import { getAllPrinters, addPrinter, getAllSuppliesMap } from '@/lib/printerService';
import { initializeApp } from '@/lib/init';
import { requireAdmin } from '@/lib/auth';
import { isValidIPv4 } from '@/lib/validation';

export async function GET() {
    initializeApp();

    const printers = getAllPrinters();
    const suppliesMap = getAllSuppliesMap();
    const result = printers.map((p) => ({
        ...p,
        supplies: suppliesMap.get(p.id) || [],
    }));
    return NextResponse.json(result);
}

export async function POST(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const body = (await request.json()) as {
            name?: string;
            brand?: string;
            model?: string;
            ip?: string;
            location?: string;
            consumable_model?: string;
            driver_url?: string;
        };

        const ip = body.ip?.trim() || '';
        const brand = body.brand?.trim() || '';

        if (!ip || !brand) {
            return NextResponse.json({ error: '缺少必填字段（品牌和 IP 地址）' }, { status: 400 });
        }

        if (!isValidIPv4(ip)) {
            return NextResponse.json({ error: 'IP 地址格式无效' }, { status: 400 });
        }

        addPrinter({
            name: body.name?.trim(),
            brand,
            model: body.model?.trim(),
            ip,
            location: body.location?.trim(),
            consumable_model: body.consumable_model?.trim(),
            driver_url: body.driver_url?.trim(),
        });
        return NextResponse.json({ success: true });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '添加打印机失败';
        if (message.includes('UNIQUE') || message.includes('SQLITE_CONSTRAINT')) {
            return NextResponse.json({ error: '该 IP 地址已存在，请勿重复添加' }, { status: 409 });
        }
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
