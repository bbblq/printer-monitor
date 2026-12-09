import { refreshAllPrinters, getSetting } from './printerService';

const globalForAutoRefresh = globalThis as typeof globalThis & {
    __printerAutoRefreshIntervalId?: NodeJS.Timeout | null;
    __printerAutoRefreshIntervalMs?: number | null;
};

export function startAutoRefresh() {
    const intervalStr = getSetting('refresh_interval') || '15';
    const intervalMinutes = parseInt(intervalStr, 10) || 15;
    const intervalMs = intervalMinutes * 60 * 1000;

    if (
        globalForAutoRefresh.__printerAutoRefreshIntervalId &&
        globalForAutoRefresh.__printerAutoRefreshIntervalMs === intervalMs
    ) {
        return;
    }

    if (globalForAutoRefresh.__printerAutoRefreshIntervalId) {
        stopAutoRefresh();
    }

    globalForAutoRefresh.__printerAutoRefreshIntervalMs = intervalMs;
    console.log(`[Auto-Refresh] Starting automatic printer status refresh every ${intervalMinutes} minutes`);

    globalForAutoRefresh.__printerAutoRefreshIntervalId = setInterval(async () => {
        const now = new Date().toISOString();
        console.log(`[Auto-Refresh] Running scheduled refresh at ${now}`);

        try {
            await refreshAllPrinters();
            console.log('[Auto-Refresh] Refresh completed successfully');
        } catch (error) {
            console.error('[Auto-Refresh] Error during scheduled refresh:', error);
        }
    }, intervalMs);

    console.log('[Auto-Refresh] Running initial refresh...');
    refreshAllPrinters().catch((err) => {
        console.error('[Auto-Refresh] Error during initial refresh:', err);
    });
}

export function stopAutoRefresh() {
    if (globalForAutoRefresh.__printerAutoRefreshIntervalId) {
        clearInterval(globalForAutoRefresh.__printerAutoRefreshIntervalId);
        globalForAutoRefresh.__printerAutoRefreshIntervalId = null;
        globalForAutoRefresh.__printerAutoRefreshIntervalMs = null;
        console.log('[Auto-Refresh] Stopped automatic printer status refresh');
    }
}

export function restartAutoRefresh() {
    stopAutoRefresh();
    startAutoRefresh();
}

export function isAutoRefreshRunning(): boolean {
    return globalForAutoRefresh.__printerAutoRefreshIntervalId != null;
}
