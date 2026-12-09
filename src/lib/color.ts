const WASTE_TONER_LABEL = '废粉盒';

/**
 * 将不同打印机上报的颜色/耗材名称归一化为前端展示标签。
 */
export function normalizeColorName(name: string | null | undefined): string {
    const value = name?.trim() || '未知';
    const lower = value.toLowerCase();

    if (
        lower.includes('waste') ||
        value.includes('废弃碳粉') ||
        value.includes('废碳粉') ||
        value.includes('废粉盒') ||
        value.includes('废粉')
    ) {
        return WASTE_TONER_LABEL;
    }
    if (lower.includes('cyan') || value.includes('青')) return '青色';
    if (lower.includes('magenta') || value.includes('品红') || value.includes('洋红')) return '品红';
    if (lower.includes('yellow') || value.includes('黄')) return '黄色';
    if (lower.includes('black') || value.includes('黑')) return '黑色';

    // 单色机型常见描述，如 "Toner" / "Cartridge" / "Cartridge for LBP..."
    if (
        lower.includes('toner') ||
        lower.includes('cartridge') ||
        value.includes('碳粉') ||
        value.includes('墨盒') ||
        value.includes('墨粉')
    ) {
        return '黑色';
    }

    return value;
}

export function getColorHex(name: string | null | undefined): string {
    const normalized = normalizeColorName(name);
    const lower = normalized.toLowerCase();

    if (lower === '黑色' || lower.includes('black')) return '#1e293b';
    if (lower === '青色' || lower.includes('cyan')) return '#06b6d4';
    if (lower === '品红' || lower.includes('magenta')) return '#d946ef';
    if (lower === '黄色' || lower.includes('yellow')) return '#eab308';
    if (normalized === WASTE_TONER_LABEL) return '#94a3b8';
    return '#64748b';
}

export function getColorSortWeight(name: string | null | undefined): number {
    const normalized = normalizeColorName(name);
    if (normalized === '青色') return 1;
    if (normalized === '品红') return 2;
    if (normalized === '黄色') return 3;
    if (normalized === '黑色') return 4;
    if (normalized === WASTE_TONER_LABEL) return 99;
    return 50;
}
