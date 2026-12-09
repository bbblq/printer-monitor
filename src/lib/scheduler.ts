import { getFeishuConfig, sendFeishuCard, getWecomConfig, sendWecomMessage } from './notification';
import { generateDailyReport } from './report';
import { getBeijingClock, getBeijingDateKey } from './time';

const globalForScheduler = globalThis as typeof globalThis & {
    __printerSchedulerInterval?: NodeJS.Timeout | null;
    __printerLastSentFeishuDate?: string | null;
    __printerLastSentWecomDate?: string | null;
};

function matchesTime(currentHour: number, currentMinute: number, targetTime: string): boolean {
    const [targetHour, targetMinute] = (targetTime || '09:00').split(':').map(Number);
    return currentHour === targetHour && currentMinute === targetMinute;
}

export function startReportScheduler() {
    if (globalForScheduler.__printerSchedulerInterval) {
        return;
    }

    console.log('[Scheduler] Started');
    globalForScheduler.__printerSchedulerInterval = setInterval(() => {
        try {
            const feishu = getFeishuConfig();
            const wecom = getWecomConfig();

            const feishuWantsDaily = feishu.enabled && feishu.notifyDaily;
            const wecomWantsDaily = wecom.enabled && wecom.notifyDaily;

            if (!feishuWantsDaily && !wecomWantsDaily) return;

            const { hour: currentHour, minute: currentMinute } = getBeijingClock();
            const currentDate = getBeijingDateKey();

            const sendFeishuNow =
                feishuWantsDaily &&
                globalForScheduler.__printerLastSentFeishuDate !== currentDate &&
                matchesTime(currentHour, currentMinute, feishu.dailyTime);

            const sendWecomNow =
                wecomWantsDaily &&
                globalForScheduler.__printerLastSentWecomDate !== currentDate &&
                matchesTime(currentHour, currentMinute, wecom.dailyTime);

            if (!sendFeishuNow && !sendWecomNow) return;

            const report = generateDailyReport();

            if (sendFeishuNow) {
                console.log('[Scheduler] Sending daily report to Feishu...');
                globalForScheduler.__printerLastSentFeishuDate = currentDate;
                sendFeishuCard('📊 每日耗材报表', report, 'blue').catch(console.error);
            }

            if (sendWecomNow) {
                console.log('[Scheduler] Sending daily report to WeCom...');
                globalForScheduler.__printerLastSentWecomDate = currentDate;
                sendWecomMessage('📊 每日耗材报表', report).catch(console.error);
            }
        } catch (e) {
            console.error('[Scheduler] Error checking schedule:', e);
        }
    }, 60 * 1000);
}

export function stopReportScheduler() {
    if (globalForScheduler.__printerSchedulerInterval) {
        clearInterval(globalForScheduler.__printerSchedulerInterval);
        globalForScheduler.__printerSchedulerInterval = null;
        console.log('[Scheduler] Stopped');
    }
}

export async function sendReportNow(): Promise<{
    success: boolean;
    message: string;
    channels: { feishu: boolean; wecom: boolean };
}> {
    try {
        const report = generateDailyReport();
        const feishu = getFeishuConfig();
        const wecom = getWecomConfig();

        if (!feishu.enabled && !wecom.enabled) {
            return {
                success: false,
                message: '请先启用并配置至少一个通知渠道（飞书或企业微信）',
                channels: { feishu: false, wecom: false },
            };
        }

        let feishuResult = false;
        let wecomResult = false;

        if (feishu.enabled) {
            feishuResult = await sendFeishuCard('📊 每日耗材报表 (手动推送)', report, 'blue');
        }
        if (wecom.enabled) {
            wecomResult = await sendWecomMessage('📊 每日耗材报表 (手动推送)', report);
        }

        const anySuccess = feishuResult || wecomResult;
        return {
            success: anySuccess,
            message: anySuccess ? '日报推送成功' : '日报推送失败，请检查 Webhook 地址',
            channels: { feishu: feishuResult, wecom: wecomResult },
        };
    } catch (e: unknown) {
        return {
            success: false,
            message: e instanceof Error ? e.message : '推送失败',
            channels: { feishu: false, wecom: false },
        };
    }
}
