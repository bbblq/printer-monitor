import { startAutoRefresh } from './autoRefresh';
import { seedPrinters } from './printerService';
import { seedDefaultSettings } from './db';
import { initModelRulesTable } from './modelRules';
import { startReportScheduler } from './scheduler';

const globalForInit = globalThis as typeof globalThis & {
    __printerMonitorInitialized?: boolean;
};

export function initializeApp() {
    if (globalForInit.__printerMonitorInitialized) {
        return;
    }
    if (process.env.NEXT_PHASE === 'phase-production-build') {
        return;
    }

    globalForInit.__printerMonitorInitialized = true;
    console.log('[App Init] Initializing printer monitoring system...');

    seedDefaultSettings();
    initModelRulesTable();
    seedPrinters();
    startReportScheduler();
    startAutoRefresh();

    console.log('[App Init] Initialization complete');
}
