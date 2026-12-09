import snmp from 'net-snmp';
import { getMatchingRule, ModelRule } from './modelRules';
import type { SupplyType } from './types';

export interface ParsedSupply {
    color: string;
    level: number;
    max: number;
    percent: number;
    type: SupplyType;
    isBinary?: boolean;
    rawLevel?: number;
    rawMax?: number;
}

export interface RawSupplyRow {
    index: string;
    desc: string;
    supplyClass?: number;
    supplyTypeCode?: number;
    level: string | number;
    max: string | number;
}

export interface PrinterSNMPData {
    isOnline: boolean;
    status: string;
    sysDescr: string;
    matchedRuleName?: string | null;
    supplies: ParsedSupply[];
}

export interface PrinterSNMPProbeResult extends PrinterSNMPData {
    ip: string;
    guessedBrand: string;
    guessedModel: string;
    raw: Record<string, string | number>;
    rows: RawSupplyRow[];
    usedPrivateMib: boolean;
}

const OIDS = {
    sysDescr: '1.3.6.1.2.1.1.1.0',
    hrPrinterDetectedErrorState: '1.3.6.1.2.1.25.3.5.1.1',
};

const TABLE_OID_PREFIX = '1.3.6.1.2.1.43.11.1.1';

const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
const gb18030Decoder = new TextDecoder('gb18030');

export function decodeSnmpValue(value: unknown): string {
    if (value == null) return '';
    if (Buffer.isBuffer(value)) {
        // 去除结尾空字节
        const end = value.indexOf(0);
        const sliced = end >= 0 ? value.subarray(0, end) : value;
        try {
            return utf8Decoder.decode(sliced).trim();
        } catch {
            try {
                return gb18030Decoder.decode(sliced).trim();
            } catch {
                return sliced.toString('utf8').trim();
            }
        }
    }
    return String(value).trim();
}

export function classifySupply(desc: string, supplyTypeCode?: number, supplyClass?: number): SupplyType {
    const lower = desc.toLowerCase();

    // 1. 优先识别废粉/废墨盒（class === 4 表示 receptacle，type 4/8/14 表示 waste*）
    if (
        supplyClass === 4 ||
        supplyTypeCode === 4 ||
        supplyTypeCode === 8 ||
        supplyTypeCode === 14 ||
        lower.includes('waste') ||
        desc.includes('废弃') ||
        desc.includes('废碳粉') ||
        desc.includes('废粉') ||
        desc.includes('废墨')
    ) {
        return 'waste';
    }

    // 2. 非碳粉的维护部件（感光鼓、显影器、定影器、转印带等）归为 other
    if (
        supplyTypeCode === 9 ||
        supplyTypeCode === 10 ||
        supplyTypeCode === 15 ||
        supplyTypeCode === 16 ||
        supplyTypeCode === 18 ||
        supplyTypeCode === 19 ||
        supplyTypeCode === 20 ||
        lower.includes('drum') ||
        lower.includes('opc') ||
        lower.includes('photoconductor') ||
        lower.includes('imaging') ||
        lower.includes('fuser') ||
        lower.includes('transfer') ||
        lower.includes('belt') ||
        lower.includes('developer') ||
        lower.includes('maintenance') ||
        lower.includes('cleaner') ||
        desc.includes('感光鼓') ||
        desc.includes('成像') ||
        desc.includes('定影') ||
        desc.includes('转印') ||
        desc.includes('显影') ||
        desc.includes('清洁') ||
        desc.includes('维护')
    ) {
        return 'other';
    }

    // 3. 碳粉/墨水盒（RFC 3805: 3=toner, 5=ink, 6=inkCartridge, 21=tonerCartridge）
    if (
        supplyTypeCode === 3 ||
        supplyTypeCode === 5 ||
        supplyTypeCode === 6 ||
        supplyTypeCode === 21 ||
        lower.includes('toner') ||
        lower.includes('cartridge') ||
        lower.includes('ink') ||
        lower.includes('black') ||
        lower.includes('cyan') ||
        lower.includes('magenta') ||
        lower.includes('yellow') ||
        desc.includes('碳粉') ||
        desc.includes('墨') ||
        desc.includes('黑') ||
        desc.includes('青') ||
        desc.includes('品红') ||
        desc.includes('黄')
    ) {
        return 'toner';
    }

    return 'other';
}

export function guessBrandAndModel(sysDescr: string): { brand: string; model: string } {
    const trimmed = sysDescr.trim();
    if (!trimmed) return { brand: '', model: '' };

    const lower = trimmed.toLowerCase();
    let brand = '';
    if (lower.includes('ricoh')) brand = '理光';
    else if (lower.includes('canon')) brand = '佳能';
    else if (lower.includes('hewlett-packard') || lower.includes('hp ')) brand = '惠普';
    else if (lower.includes('epson')) brand = '爱普生';
    else if (lower.includes('brother')) brand = '兄弟';
    else if (lower.includes('xerox') || lower.includes('fuji')) brand = '富士施乐';
    else if (lower.includes('kyocera')) brand = '京瓷';
    else if (lower.includes('lenovo')) brand = '联想';

    let model = '';
    const patterns = [
        /(?:RICOH|Aficio)\s+([A-Z0-9][A-Z0-9\-\s]{1,24}?)(?:,|;|\(|$)/i,
        /Canon\s+([A-Z0-9][A-Z0-9\-\s]{1,28}?)(?:\/|,|;|\(|$)/i,
        /HP\s+(?:LaserJet\s+)?([A-Z0-9][A-Z0-9\-\s]{1,28}?)(?:,|;|\(|$)/i,
    ];
    for (const pattern of patterns) {
        const match = trimmed.match(pattern);
        if (match?.[1]) {
            model = match[1].trim();
            break;
        }
    }

    return { brand, model };
}

function parseErrorState(buffer: Buffer): {
    explicitStatus: string;
    hasNoTonerError: boolean;
    hasLowTonerError: boolean;
} {
    let explicitStatus = '';
    let hasNoTonerError = false;
    let hasLowTonerError = false;

    if (buffer.length > 0) {
        const b0 = buffer[0];
        if (b0 & 0x04) explicitStatus = '卡纸';
        else if (b0 & 0x40) explicitStatus = '缺纸';
        else if (b0 & 0x08) explicitStatus = '仓门打开';
        else if (b0 & 0x10) {
            explicitStatus = '缺粉';
            hasNoTonerError = true;
        } else if ((b0 & 0x01) || (b0 & 0x02)) {
            explicitStatus = '故障';
        }

        if (b0 & 0x10) hasNoTonerError = true;
        if (b0 & 0x20) hasLowTonerError = true;

        if (!explicitStatus && buffer.length > 1) {
            const b1 = buffer[1];
            if (b1 & 0x04) explicitStatus = '缺纸';
        }
    }

    return { explicitStatus, hasNoTonerError, hasLowTonerError };
}

function normalizeStandardRow(
    row: { desc: string; level: number; max: number; supplyClass?: number; supplyTypeCode?: number },
    rule: ModelRule | null,
    errorFlags: { hasNoTonerError: boolean; hasLowTonerError: boolean }
): ParsedSupply {
    const desc = row.desc;
    const originalLevel = row.level;
    const originalMax = row.max;
    const type = classifySupply(desc, row.supplyTypeCode, row.supplyClass);

    const forceNoToner = rule?.quirks?.force_level_on_error?.no_toner;
    const forceLowToner = rule?.quirks?.force_level_on_error?.low_toner;
    const invMap = rule?.quirks?.invalid_value_mapping;

    let percent = 0;
    let level = originalLevel;
    let max = originalMax;
    let isBinary = false;

    if (
        type === 'toner' &&
        forceNoToner !== undefined &&
        forceLowToner !== undefined &&
        (originalLevel === -2 || originalLevel === -3)
    ) {
        percent = errorFlags.hasNoTonerError ? forceNoToner : forceLowToner;
        level = percent;
        max = 100;
        isBinary = true;
    } else if (originalLevel === -3) {
        percent = invMap?.some_remaining ?? 100;
        level = percent;
        max = 100;
        isBinary = true;
    } else if (originalLevel === -2 || originalMax === -2) {
        percent = invMap?.unknown ?? 50;
        level = percent;
        max = 100;
    } else if (originalLevel === -1) {
        percent = invMap?.other ?? 0;
        level = percent;
        max = 100;
    } else if (originalMax > 0 && originalLevel >= 0) {
        percent = Math.round((originalLevel / originalMax) * 100);
    } else if (originalMax <= 0 && originalLevel > 0 && originalLevel <= 100) {
        percent = originalLevel;
        level = percent;
        max = 100;
    } else if (originalLevel < 0) {
        percent = 0;
        level = 0;
        max = 100;
    }

    if (percent < 0) percent = 0;
    if (percent > 100) percent = 100;
    if (max <= 0) {
        level = percent;
        max = 100;
    }

    const isRicoh = rule?.brand?.toLowerCase() === 'ricoh';
    if (isRicoh && type === 'toner' && originalLevel === 0 && originalMax > 0) {
        isBinary = true;
    }

    return {
        color: desc,
        level,
        max,
        percent,
        type,
        isBinary,
        rawLevel: originalLevel,
        rawMax: originalMax,
    };
}

export async function probePrinterSnmp(
    ip: string,
    options?: { timeoutMs?: number; retries?: number; includeRaw?: boolean }
): Promise<PrinterSNMPProbeResult> {
    const timeoutMs = options?.timeoutMs ?? 2500;
    const retries = options?.retries ?? 1;
    const includeRaw = options?.includeRaw ?? false;

    return new Promise((resolve) => {
        const session = snmp.createSession(ip, 'public', {
            timeout: timeoutMs,
            retries,
            transport: 'udp4',
        });

        let closed = false;
        const safeClose = () => {
            if (!closed) {
                closed = true;
                try {
                    session.close();
                } catch {
                    // ignore close errors
                }
            }
        };

        const result: PrinterSNMPProbeResult = {
            ip,
            isOnline: false,
            status: 'Offline',
            sysDescr: '',
            matchedRuleName: null,
            guessedBrand: '',
            guessedModel: '',
            supplies: [],
            raw: {},
            rows: [],
            usedPrivateMib: false,
        };

        session.get([OIDS.sysDescr], (error, varbinds) => {
            if (error) {
                safeClose();
                console.error(`[SNMP] Connection failed to ${ip}: ${error.message}`);
                resolve(result);
                return;
            }

            result.isOnline = true;
            result.status = 'Running';

            const sysDescr = varbinds?.[0]?.value ? decodeSnmpValue(varbinds[0].value) : '';
            result.sysDescr = sysDescr;
            const guessed = guessBrandAndModel(sysDescr);
            result.guessedBrand = guessed.brand;
            result.guessedModel = guessed.model;

            if (!sysDescr) {
                safeClose();
                resolve(result);
                return;
            }

            const rule = getMatchingRule(sysDescr);
            result.matchedRuleName = rule?.name ?? null;

            session.get([OIDS.hrPrinterDetectedErrorState], (err, errorVarbinds) => {
                let errorFlags = {
                    explicitStatus: '',
                    hasNoTonerError: false,
                    hasLowTonerError: false,
                };

                if (!err && errorVarbinds && errorVarbinds.length > 0 && !snmp.isVarbindError(errorVarbinds[0])) {
                    const buf = errorVarbinds[0].value;
                    if (Buffer.isBuffer(buf)) {
                        errorFlags = parseErrorState(buf);
                    }
                }

                if (errorFlags.explicitStatus) {
                    result.status = errorFlags.explicitStatus;
                }

                const rows = new Map<
                    string,
                    { desc?: string; max?: number; level?: number; supplyClass?: number; supplyTypeCode?: number }
                >();

                session.subtree(
                    TABLE_OID_PREFIX,
                    20,
                    (subtreeVarbinds) => {
                        for (const vb of subtreeVarbinds) {
                            if (snmp.isVarbindError(vb)) continue;
                            const oid = vb.oid;
                            if (!oid.startsWith(TABLE_OID_PREFIX)) continue;

                            const parts = oid.split('.');
                            const prefixParts = TABLE_OID_PREFIX.split('.');
                            if (parts.length <= prefixParts.length + 1) continue;

                            const colId = parseInt(parts[prefixParts.length], 10);
                            const rowIdx = parts.slice(prefixParts.length + 1).join('.');

                            if (includeRaw) {
                                result.raw[oid] = Buffer.isBuffer(vb.value)
                                    ? decodeSnmpValue(vb.value)
                                    : (vb.value as string | number);
                            }

                            if (!rows.has(rowIdx)) rows.set(rowIdx, {});
                            const row = rows.get(rowIdx)!;

                            if (colId === 4) {
                                row.supplyClass = typeof vb.value === 'number' ? vb.value : parseInt(String(vb.value ?? ''), 10);
                            } else if (colId === 5) {
                                row.supplyTypeCode = typeof vb.value === 'number' ? vb.value : parseInt(String(vb.value ?? ''), 10);
                            } else if (colId === 6) {
                                row.desc = decodeSnmpValue(vb.value);
                            } else if (colId === 8) {
                                row.max = typeof vb.value === 'number' ? vb.value : parseInt(String(vb.value ?? '0'), 10);
                            } else if (colId === 9) {
                                row.level = typeof vb.value === 'number' ? vb.value : parseInt(String(vb.value ?? '0'), 10);
                            }
                        }
                    },
                    (subtreeErr) => {
                        if (subtreeErr) {
                            console.error(`[SNMP] Subtree error for ${ip}: ${subtreeErr.message}`);
                        }

                        for (const [idx, row] of rows.entries()) {
                            result.rows.push({
                                index: idx,
                                desc: row.desc || '-',
                                supplyClass: row.supplyClass,
                                supplyTypeCode: row.supplyTypeCode,
                                level: row.level ?? '-',
                                max: row.max ?? '-',
                            });

                            if (row.desc && row.level != null && row.max != null && !Number.isNaN(row.level) && !Number.isNaN(row.max)) {
                                const parsed = normalizeStandardRow(
                                    {
                                        desc: row.desc,
                                        level: row.level,
                                        max: row.max,
                                        supplyClass: row.supplyClass,
                                        supplyTypeCode: row.supplyTypeCode,
                                    },
                                    rule,
                                    errorFlags
                                );
                                result.supplies.push(parsed);
                            }
                        }

                        // 若同机存在任意 1..99% 的精确碳粉百分比（例如理光四色彩机仅某一色耗尽为 0%），
                        // 则把该机的 0% 保持为百分比模式，避免同台机器混用文字态与百分比柱。
                        const standardToners = result.supplies.filter((s) => s.type === 'toner');
                        const hasIntermediatePercentToner = standardToners.some(
                            (s) => !s.isBinary && s.percent > 0 && s.percent < 100
                        );
                        if (hasIntermediatePercentToner) {
                            for (const s of standardToners) {
                                if ((s.rawLevel ?? 0) === 0) {
                                    s.isBinary = false;
                                }
                            }
                        }

                        const hasAccurateStandardToner =
                            standardToners.length > 0 &&
                            standardToners.every((s) => !s.isBinary && (s.rawLevel ?? 0) >= 0 && (s.rawMax ?? 0) > 0);

                        if (!hasAccurateStandardToner && rule?.quirks?.use_private_mib && rule.quirks.private_mib_oid) {
                            const ricohTable = rule.quirks.private_mib_oid;
                            const invMap = rule.quirks.invalid_value_mapping;
                            const ricohRows = new Map<string, { name?: string; desc?: string; percent?: number }>();

                            session.subtree(
                                ricohTable,
                                10,
                                (ricohVarbinds) => {
                                    for (const vb of ricohVarbinds) {
                                        if (snmp.isVarbindError(vb)) continue;
                                        const oid = vb.oid;
                                        if (!oid.startsWith(ricohTable)) continue;

                                        if (includeRaw) {
                                            result.raw[oid] = Buffer.isBuffer(vb.value)
                                                ? decodeSnmpValue(vb.value)
                                                : (vb.value as string | number);
                                        }

                                        const parts = oid.split('.');
                                        const prefixParts = ricohTable.split('.');
                                        if (parts.length <= prefixParts.length + 1) continue;

                                        const colId = parseInt(parts[prefixParts.length], 10);
                                        const rowIdx = parts.slice(prefixParts.length + 1).join('.');
                                        if (!ricohRows.has(rowIdx)) ricohRows.set(rowIdx, {});
                                        const ricohRow = ricohRows.get(rowIdx)!;

                                        if (colId === 2) {
                                            ricohRow.name = decodeSnmpValue(vb.value);
                                        } else if (colId === 3) {
                                            ricohRow.desc = decodeSnmpValue(vb.value);
                                        } else if (colId === 5) {
                                            ricohRow.percent =
                                                typeof vb.value === 'number'
                                                    ? vb.value
                                                    : parseInt(String(vb.value ?? '0'), 10);
                                        }
                                    }
                                },
                                (ricohErr) => {
                                    if (ricohErr) {
                                        console.error(`[SNMP] Private MIB error ${ip}: ${ricohErr.message}`);
                                    }

                                    const privateSupplies: ParsedSupply[] = [];
                                    for (const [, ricohRow] of ricohRows.entries()) {
                                        if (ricohRow.percent == null || Number.isNaN(ricohRow.percent)) continue;
                                        const desc = ricohRow.desc || ricohRow.name || 'Unknown Toner';
                                        const type = classifySupply(desc);
                                        const rawPercent = ricohRow.percent;
                                        let percent = rawPercent;
                                        let isBinary = false;

                                        if (rawPercent === -3) {
                                            percent = invMap?.some_remaining ?? 100;
                                            isBinary = true;
                                        } else if (rawPercent === -2 || rawPercent === -100) {
                                            percent = invMap?.unknown ?? 50;
                                        } else if (rawPercent === -1) {
                                            percent = invMap?.other ?? 0;
                                        } else if (rawPercent === 0 && type === 'toner') {
                                            percent = 0;
                                            isBinary = true;
                                        } else if (rawPercent < 0) {
                                            percent = 0;
                                        } else if (rawPercent > 100) {
                                            percent = 100;
                                        }

                                        privateSupplies.push({
                                            color: desc,
                                            level: percent,
                                            max: 100,
                                            percent,
                                            type,
                                            isBinary,
                                            rawLevel: rawPercent,
                                            rawMax: 100,
                                        });
                                    }

                                    const privateToners = privateSupplies.filter((s) => s.type === 'toner');
                                    const hasPrivateIntermediate = privateToners.some(
                                        (s) => !s.isBinary && s.percent > 0 && s.percent < 100
                                    );
                                    if (hasPrivateIntermediate) {
                                        for (const s of privateToners) {
                                            if ((s.rawLevel ?? 0) === 0) {
                                                s.isBinary = false;
                                            }
                                        }
                                    }

                                    // 仅当私有 MIB 确实返回了有效数据时才替换标准 MIB 数据，避免清空有效结果
                                    if (privateToners.length > 0) {
                                        result.supplies = privateSupplies;
                                        result.usedPrivateMib = true;
                                    }

                                    safeClose();
                                    resolve(result);
                                }
                            );
                            return;
                        }

                        safeClose();
                        resolve(result);
                    }
                );
            });
        });
    });
}

export async function fetchPrinterStatus(ip: string): Promise<PrinterSNMPData> {
    const probed = await probePrinterSnmp(ip, { timeoutMs: 2500, retries: 1, includeRaw: false });
    return {
        isOnline: probed.isOnline,
        status: probed.status,
        sysDescr: probed.sysDescr,
        matchedRuleName: probed.matchedRuleName,
        supplies: probed.supplies,
    };
}
