import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { getPrinterDisplayName } from '@/lib/printerName';
import { requireAdmin } from '@/lib/auth';
import { isValidIPv4 } from '@/lib/validation';

type ImportedPrinter = {
    name?: string | null;
    brand?: string | null;
    model?: string | null;
    ip?: string | null;
    location?: string | null;
    display_order?: number | null;
    consumable_model?: string | null;
    driver_url?: string | null;
};

export async function POST(req: Request) {
    const unauthorized = requireAdmin(req);
    if (unauthorized) return unauthorized;

    try {
        const printers = (await req.json()) as unknown;

        if (!Array.isArray(printers)) {
            return NextResponse.json({ error: '数据格式无效，需要 JSON 数组' }, { status: 400 });
        }

        const upsertByIp = db.prepare(`
            INSERT INTO printers (name, brand, model, ip, location, display_order, consumable_model, driver_url)
            VALUES (@name, @brand, @model, @ip, @location, @display_order, @consumable_model, @driver_url)
            ON CONFLICT(ip) DO UPDATE SET
                name = excluded.name,
                brand = excluded.brand,
                model = excluded.model,
                location = excluded.location,
                display_order = excluded.display_order,
                consumable_model = excluded.consumable_model,
                driver_url = excluded.driver_url
        `);

        let importedCount = 0;
        let skippedCount = 0;

        const safeTransaction = db.transaction((items: ImportedPrinter[]) => {
            items.forEach((item, index) => {
                const ip = item.ip?.trim();
                if (!ip || !isValidIPv4(ip)) {
                    skippedCount++;
                    return;
                }

                upsertByIp.run({
                    name: getPrinterDisplayName(item),
                    brand: item.brand?.trim() || '',
                    model: item.model?.trim() || '',
                    ip,
                    location: item.location?.trim() || '',
                    display_order: typeof item.display_order === 'number' ? item.display_order : index,
                    consumable_model: item.consumable_model?.trim() || '',
                    driver_url: item.driver_url?.trim() || '',
                });
                importedCount++;
            });
        });

        safeTransaction(printers as ImportedPrinter[]);

        return NextResponse.json({ success: true, count: importedCount, skipped: skippedCount });
    } catch (error: unknown) {
        console.error('Import error:', error);
        const message = error instanceof Error ? error.message : '导入失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
