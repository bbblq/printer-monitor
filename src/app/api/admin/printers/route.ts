import { NextResponse } from 'next/server';
import { deletePrinter, updatePrinter, reorderPrinters } from '@/lib/printerService';
import { requireAdmin } from '@/lib/auth';
import { isValidIPv4 } from '@/lib/validation';

export async function POST(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const body = (await request.json()) as {
            action?: string;
            id?: number;
            updates?: Array<{ id: number; display_order: number }>;
            orderedIds?: number[];
            ip?: string;
            name?: string;
            brand?: string;
            model?: string;
            location?: string;
            consumable_model?: string;
            driver_url?: string;
            display_order?: number;
        };

        const { action, id, updates, orderedIds, ...data } = body;

        if (action === 'delete' && id) {
            deletePrinter(id);
            return NextResponse.json({ success: true });
        }

        if (action === 'update' && id) {
            if (data.ip !== undefined && !isValidIPv4(data.ip)) {
                return NextResponse.json({ error: 'IP 地址格式无效' }, { status: 400 });
            }
            updatePrinter(id, {
                ...data,
                ip: data.ip?.trim(),
                name: data.name?.trim(),
                brand: data.brand?.trim(),
                model: data.model?.trim(),
                location: data.location?.trim(),
                consumable_model: data.consumable_model?.trim(),
                driver_url: data.driver_url?.trim(),
            });
            return NextResponse.json({ success: true });
        }

        if (action === 'reorder') {
            if (Array.isArray(orderedIds)) {
                reorderPrinters(orderedIds);
                return NextResponse.json({ success: true });
            }
            if (Array.isArray(updates)) {
                for (const update of updates) {
                    updatePrinter(update.id, { display_order: update.display_order });
                }
                return NextResponse.json({ success: true });
            }
        }

        return NextResponse.json({ error: '无效的操作类型' }, { status: 400 });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '操作失败';
        if (message.includes('UNIQUE') || message.includes('SQLITE_CONSTRAINT')) {
            return NextResponse.json({ error: '该 IP 地址已被其他设备占用' }, { status: 409 });
        }
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
