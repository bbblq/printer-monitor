import db from './db';
import { fetchPrinterStatus } from './snmp';
import { sendFeishuCard, getFeishuConfig, sendWecomMessage, getWecomConfig } from './notification';
import { getPrinterDisplayName } from './printerName';
import { normalizeColorName } from './color';
import { beijingDateInputToUtcSql } from './time';
import type { Supply } from './types';

export type PrinterRow = {
    id: number;
    name: string;
    brand: string;
    model: string;
    ip: string;
    location: string;
    added_at: string;
    display_order?: number;
    consumable_model?: string;
    driver_url?: string;
};

export type PrinterStatusRow = {
    printer_id: number;
    status: string;
    is_online: number;
    sys_descr?: string | null;
    last_updated: string | null;
    last_replaced_at?: string | null;
};

const LAST_REPLACED_AT_SQL = `(
    SELECT COALESCE(h.replaced_at, h.recorded_at)
    FROM supplies_history h
    WHERE h.printer_id = p.id
      AND LOWER(COALESCE(h.color, '')) NOT LIKE '%waste%'
      AND COALESCE(h.color, '') NOT LIKE '%废%'
    ORDER BY COALESCE(h.replaced_at, h.recorded_at) DESC, h.id DESC
    LIMIT 1
) as last_replaced_at`;

const globalForRefresh = globalThis as typeof globalThis & {
    __printerRefreshPromise?: Promise<void> | null;
};

export function seedPrinters() {
    // 表与字段已在 db.ts 中统一创建并迁移，此处仅保留兼容空方法或初始校验
    db.prepare('SELECT count(*) as c FROM printers').get();
}

export function getAllPrinters() {
    const printers = db.prepare(`
        SELECT
            p.*,
            COALESCE(s.status, 'Unknown') as status,
            COALESCE(s.is_online, 0) as is_online,
            s.sys_descr,
            s.last_updated,
            ${LAST_REPLACED_AT_SQL}
        FROM printers p
        LEFT JOIN printer_status s ON p.id = s.printer_id
        ORDER BY p.display_order ASC, p.id ASC
    `).all() as (PrinterRow & PrinterStatusRow)[];

    return printers.map((printer) => ({
        ...printer,
        name: getPrinterDisplayName(printer),
    }));
}

export function getPrinterById(id: number) {
    const printer = db.prepare(`
        SELECT
            p.*,
            COALESCE(s.status, 'Unknown') as status,
            COALESCE(s.is_online, 0) as is_online,
            s.sys_descr,
            s.last_updated,
            ${LAST_REPLACED_AT_SQL}
        FROM printers p
        LEFT JOIN printer_status s ON p.id = s.printer_id
        WHERE p.id = ?
    `).get(id) as (PrinterRow & PrinterStatusRow) | undefined;

    if (!printer) return null;
    return {
        ...printer,
        name: getPrinterDisplayName(printer),
    };
}

export function getPrinterSupplies(printerId: number): Supply[] {
    return db.prepare('SELECT * FROM supplies_current WHERE printer_id = ?').all(printerId) as Supply[];
}

export function getAllSuppliesMap(): Map<number, Supply[]> {
    const rows = db.prepare('SELECT * FROM supplies_current').all() as Supply[];
    const map = new Map<number, Supply[]>();
    for (const row of rows) {
        const list = map.get(row.printer_id);
        if (list) {
            list.push(row);
        } else {
            map.set(row.printer_id, [row]);
        }
    }
    return map;
}

export function addPrinter(data: {
    name?: string;
    brand: string;
    model?: string;
    ip: string;
    location?: string;
    consumable_model?: string;
    driver_url?: string;
}) {
    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(display_order), -1) as max_order FROM printers').get() as {
        max_order: number;
    };
    const nextOrder = (maxOrderRow?.max_order ?? -1) + 1;

    const stmt = db.prepare(`
        INSERT INTO printers (location, brand, model, ip, name, consumable_model, driver_url, display_order)
        VALUES (@location, @brand, @model, @ip, @name, @consumable_model, @driver_url, @display_order)
    `);
    return stmt.run({
        name: getPrinterDisplayName(data),
        brand: data.brand || '',
        model: data.model || '',
        ip: data.ip.trim(),
        location: data.location || '',
        consumable_model: data.consumable_model || '',
        driver_url: data.driver_url || '',
        display_order: nextOrder,
    });
}

export function updatePrinter(id: number, data: Partial<PrinterRow>) {
    const nextData = { ...data };

    if ('name' in nextData) {
        const current = db.prepare('SELECT brand, model, location, ip FROM printers WHERE id = ?').get(id) as
            | Partial<PrinterRow>
            | undefined;
        nextData.name = getPrinterDisplayName({ ...current, ...nextData });
    } else if ('brand' in nextData || 'model' in nextData || 'location' in nextData || 'ip' in nextData) {
        const current = db.prepare('SELECT name, brand, model, location, ip FROM printers WHERE id = ?').get(id) as
            | Partial<PrinterRow>
            | undefined;
        if (current) {
            const currentAutoName = getPrinterDisplayName({ ...current, name: '' });
            const currentName = current.name?.trim();
            if (!currentName || currentName === currentAutoName) {
                nextData.name = getPrinterDisplayName({ ...current, ...nextData, name: '' });
            }
        }
    }

    const allowedKeys = new Set([
        'name',
        'brand',
        'model',
        'ip',
        'location',
        'display_order',
        'consumable_model',
        'driver_url',
    ]);
    const filteredEntries = Object.entries(nextData).filter(([k, v]) => allowedKeys.has(k) && v !== undefined);
    if (filteredEntries.length === 0) return;

    const fields = filteredEntries.map(([k]) => `${k} = @${k}`).join(', ');
    const payload = Object.fromEntries(filteredEntries);
    const stmt = db.prepare(`UPDATE printers SET ${fields} WHERE id = @id`);
    return stmt.run({ ...payload, id });
}

export function deletePrinter(id: number) {
    const deleteTransaction = db.transaction((printerId: number) => {
        db.prepare('DELETE FROM printer_status WHERE printer_id = ?').run(printerId);
        db.prepare('DELETE FROM supplies_current WHERE printer_id = ?').run(printerId);
        db.prepare('DELETE FROM supplies_history WHERE printer_id = ?').run(printerId);
        db.prepare('DELETE FROM printers WHERE id = ?').run(printerId);
    });
    return deleteTransaction(id);
}

export function getReplacementHistory(printerId: number) {
    return db
        .prepare('SELECT * FROM supplies_history WHERE printer_id = ? ORDER BY COALESCE(replaced_at, recorded_at) DESC')
        .all(printerId);
}

export function reorderPrinters(orderedIds: number[]) {
    const update = db.prepare('UPDATE printers SET display_order = ? WHERE id = ?');
    const updateMany = db.transaction((ids: number[]) => {
        for (let i = 0; i < ids.length; i++) {
            update.run(i, ids[i]);
        }
    });
    updateMany(orderedIds);
}

export function addReplacementHistory(
    printerId: number,
    color: string,
    remark = '',
    level = 100,
    maxCapacity = 100,
    source: 'auto' | 'manual' = 'manual',
    replacedAt?: string
) {
    const stmt = db.prepare(`
        INSERT INTO supplies_history (printer_id, color, level, max_capacity, source, remark, replaced_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const replacedAtValue = beijingDateInputToUtcSql(replacedAt);
    return stmt.run(printerId, color, level, maxCapacity, source, remark, replacedAtValue);
}

export function deleteReplacementHistory(id: number) {
    return db.prepare('DELETE FROM supplies_history WHERE id = ?').run(id);
}

async function refreshSinglePrinterRecord(
    p: PrinterRow & { name: string },
    feishu: ReturnType<typeof getFeishuConfig>,
    wecom: ReturnType<typeof getWecomConfig>
) {
    const data = await fetchPrinterStatus(p.ip);

    db.prepare(`
        INSERT INTO printer_status (printer_id, status, is_online, sys_descr, last_updated)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(printer_id) DO UPDATE SET
            status = excluded.status,
            is_online = excluded.is_online,
            sys_descr = COALESCE(NULLIF(excluded.sys_descr, ''), printer_status.sys_descr),
            last_updated = excluded.last_updated
    `).run(p.id, data.status, data.isOnline ? 1 : 0, data.sysDescr || null);

    if (!data.isOnline || data.supplies.length === 0) {
        return;
    }

    // 仅记录碳粉与废粉盒，过滤感光鼓/定影器等维护耗材以免前台重复显示多个黑色条
    const relevantSupplies = data.supplies.filter((s) => s.type === 'toner' || s.type === 'waste');
    if (relevantSupplies.length === 0) {
        return;
    }

    const pendingNotifications: Array<{
        kind: 'replace' | 'empty' | 'low';
        title: string;
        content: string;
        color: 'green' | 'red' | 'orange';
    }> = [];

    const tx = db.transaction(() => {
        const existing = db
            .prepare('SELECT color, level, max_capacity, supply_type FROM supplies_current WHERE printer_id = ?')
            .all(p.id) as { color: string; level: number; max_capacity: number; supply_type?: string }[];

        const currentByNormalized = new Map<string, { level: number; max: number }>();
        for (const s of existing) {
            currentByNormalized.set(normalizeColorName(s.color), { level: s.level, max: s.max_capacity });
        }

        db.prepare('DELETE FROM supplies_current WHERE printer_id = ?').run(p.id);

        const insertSupply = db.prepare(`
            INSERT INTO supplies_current (printer_id, color, level, max_capacity, is_binary, supply_type)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(printer_id, color) DO UPDATE SET
                level = excluded.level,
                max_capacity = excluded.max_capacity,
                is_binary = excluded.is_binary,
                supply_type = excluded.supply_type
        `);

        const insertHistory = db.prepare(`
            INSERT INTO supplies_history (printer_id, color, level, max_capacity, is_binary, source, remark, replaced_at)
            VALUES (?, ?, ?, ?, ?, 'auto', '系统自动检测', CURRENT_TIMESTAMP)
        `);

        for (const supply of relevantSupplies) {
            const normColor = normalizeColorName(supply.color);
            const old = currentByNormalized.get(normColor);
            const newPercent = supply.percent;

            if (old && supply.type === 'toner') {
                const oldPercent = old.max > 0 ? Math.max(0, Math.min(100, Math.round((old.level / old.max) * 100))) : 0;
                const percentJump = newPercent - oldPercent;

                // 1. 更换检测（仅针对碳粉，排除废粉盒）
                if (percentJump > 40 && newPercent >= 90 && oldPercent < 100) {
                    console.log(
                        `[Replacement Detected] ${p.name} - ${supply.color}: ${oldPercent}% -> ${newPercent}%`
                    );
                    insertHistory.run(p.id, supply.color, supply.level, supply.max, supply.isBinary ? 1 : 0);

                    pendingNotifications.push({
                        kind: 'replace',
                        title: `🟢 耗材已更换 - ${p.name}`,
                        content: `**打印机**: ${p.name}\n**位置**: ${p.location}\n**耗材**: ${normColor}\n**变化**: ${oldPercent}% ➔ ${newPercent}%`,
                        color: 'green',
                    });
                }

                // 2. 低墨 / 耗尽预警
                if (newPercent === 0 && oldPercent > 0) {
                    pendingNotifications.push({
                        kind: 'empty',
                        title: `🔴 耗材耗尽 - ${p.name}`,
                        content: `**打印机**: ${p.name}\n**位置**: ${p.location}\n**耗材**: ${normColor} 已耗尽，请及时更换！`,
                        color: 'red',
                    });
                } else if (newPercent <= 10 && newPercent > 0 && oldPercent > 10) {
                    pendingNotifications.push({
                        kind: 'low',
                        title: `🟠 耗材不足 - ${p.name}`,
                        content: `**打印机**: ${p.name}\n**位置**: ${p.location}\n**耗材**: ${normColor} 剩余 **${newPercent}%**，请准备更换。`,
                        color: 'orange',
                    });
                }
            }

            insertSupply.run(p.id, supply.color, supply.level, supply.max, supply.isBinary ? 1 : 0, supply.type);
        }
    });

    tx();

    // 事务提交后再异步发送外部通知
    for (const item of pendingNotifications) {
        const wantsFeishu =
            feishu.enabled && (item.kind === 'replace' ? feishu.notifyReplacement : feishu.notifyLow);
        const wantsWecom =
            wecom.enabled && (item.kind === 'replace' ? wecom.notifyReplacement : wecom.notifyLow);

        if (wantsFeishu) {
            sendFeishuCard(item.title, item.content, item.color).catch(console.error);
        }
        if (wantsWecom) {
            sendWecomMessage(item.title, item.content).catch(console.error);
        }
    }
}

export async function refreshSinglePrinter(printerId: number) {
    const row = db.prepare('SELECT * FROM printers WHERE id = ?').get(printerId) as PrinterRow | undefined;
    if (!row) {
        throw new Error('打印机不存在');
    }

    const feishu = getFeishuConfig();
    const wecom = getWecomConfig();
    await refreshSinglePrinterRecord({ ...row, name: getPrinterDisplayName(row) }, feishu, wecom);
}

export async function refreshAllPrinters(): Promise<void> {
    if (globalForRefresh.__printerRefreshPromise) {
        return globalForRefresh.__printerRefreshPromise;
    }

    const run = async () => {
        const printers = (db.prepare('SELECT * FROM printers').all() as PrinterRow[]).map((printer) => ({
            ...printer,
            name: getPrinterDisplayName(printer),
        }));
        const feishu = getFeishuConfig();
        const wecom = getWecomConfig();

        const BATCH_SIZE = 5;
        for (let i = 0; i < printers.length; i += BATCH_SIZE) {
            const batch = printers.slice(i, i + BATCH_SIZE);
            await Promise.all(
                batch.map((printer) =>
                    refreshSinglePrinterRecord(printer, feishu, wecom).catch((e) => {
                        console.error(`刷新打印机 ${printer.ip} 失败:`, e);
                    })
                )
            );
        }
    };

    const promise = run().finally(() => {
        globalForRefresh.__printerRefreshPromise = null;
    });
    globalForRefresh.__printerRefreshPromise = promise;
    return promise;
}

export function getSetting(key: string): string | null {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? row.value : null;
}

export function getAllSettings() {
    return db.prepare('SELECT * FROM settings').all() as { key: string; value: string }[];
}

export function updateSetting(key: string, value: string) {
    db.prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    ).run(key, value);
}
