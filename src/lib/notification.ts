import db from './db';
import { formatBeijingDateTime } from './time';

// ==================== 飞书 ====================

export interface FeishuConfig {
    webhookUrl: string;
    enabled: boolean;
    notifyLow: boolean;
    notifyReplacement: boolean;
    notifyDaily: boolean;
    dailyTime: string;
    footerUrl: string;
}

export interface NotificationSendOptions {
    webhookUrlOverride?: string;
    footerUrlOverride?: string;
    forceSend?: boolean;
}

export function getFeishuConfig(): FeishuConfig {
    const settings = db
        .prepare("SELECT key, value FROM settings WHERE key LIKE 'feishu_%'")
        .all() as { key: string; value: string }[];
    const config: Record<string, string> = {};
    for (const s of settings) {
        config[s.key] = s.value;
    }
    return {
        webhookUrl: config.feishu_webhook_url || '',
        enabled: config.feishu_enabled === '1',
        notifyLow: config.feishu_notify_low !== '0',
        notifyReplacement: config.feishu_notify_replacement !== '0',
        notifyDaily: config.feishu_notify_daily === '1',
        dailyTime: config.feishu_daily_time || '09:00',
        footerUrl: config.feishu_footer_url || '',
    };
}

export async function sendFeishuCard(
    title: string,
    markdownContent: string,
    color: 'blue' | 'red' | 'orange' | 'green' = 'blue',
    options?: NotificationSendOptions
): Promise<boolean> {
    const config = getFeishuConfig();
    const webhookUrl = options?.webhookUrlOverride?.trim() || config.webhookUrl;
    const footerUrl =
        options?.footerUrlOverride !== undefined ? options.footerUrlOverride.trim() : config.footerUrl;

    if ((!config.enabled && !options?.forceSend) || !webhookUrl) {
        console.log('[Feishu] Disabled or no webhook URL');
        return false;
    }

    const timeStr = formatBeijingDateTime();

    const elements: Array<Record<string, unknown>> = [
        {
            tag: 'div',
            text: {
                tag: 'lark_md',
                content: markdownContent,
            },
        },
    ];

    if (footerUrl) {
        elements.push({
            tag: 'div',
            text: {
                tag: 'lark_md',
                content: `[🔗 查看监控看板](${footerUrl})`,
            },
        });
    }

    elements.push({
        tag: 'note',
        elements: [
            {
                tag: 'plain_text',
                content: `时间: ${timeStr}`,
            },
        ],
    });

    const card = {
        msg_type: 'interactive',
        card: {
            header: {
                title: {
                    tag: 'plain_text',
                    content: title,
                },
                template: color,
            },
            elements,
        },
    };

    try {
        const res = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(card),
        });
        const result = (await res.json()) as { code?: number };
        if (result.code !== 0) {
            console.error('[Feishu] Error:', result);
            return false;
        }
        return true;
    } catch (e) {
        console.error('[Feishu] Exception:', e);
        return false;
    }
}

// ==================== 企业微信 ====================

export interface WecomConfig {
    webhookUrl: string;
    enabled: boolean;
    notifyLow: boolean;
    notifyReplacement: boolean;
    notifyDaily: boolean;
    dailyTime: string;
    footerUrl: string;
}

export function getWecomConfig(): WecomConfig {
    const settings = db
        .prepare("SELECT key, value FROM settings WHERE key LIKE 'wecom_%'")
        .all() as { key: string; value: string }[];
    const config: Record<string, string> = {};
    for (const s of settings) {
        config[s.key] = s.value;
    }
    return {
        webhookUrl: config.wecom_webhook_url || '',
        enabled: config.wecom_enabled === '1',
        notifyLow: config.wecom_notify_low !== '0',
        notifyReplacement: config.wecom_notify_replacement !== '0',
        notifyDaily: config.wecom_notify_daily === '1',
        dailyTime: config.wecom_daily_time || '09:00',
        footerUrl: config.wecom_footer_url || '',
    };
}

export async function sendWecomMessage(
    title: string,
    markdownContent: string,
    options?: NotificationSendOptions
): Promise<boolean> {
    const config = getWecomConfig();
    const webhookUrl = options?.webhookUrlOverride?.trim() || config.webhookUrl;
    const footerUrl =
        options?.footerUrlOverride !== undefined ? options.footerUrlOverride.trim() : config.footerUrl;

    if ((!config.enabled && !options?.forceSend) || !webhookUrl) {
        console.log('[Wecom] Disabled or no webhook URL');
        return false;
    }

    const timeStr = formatBeijingDateTime();

    let content = `### ${title}\n${markdownContent}\n> 时间: ${timeStr}`;
    if (footerUrl) {
        content += `\n> [🔗 查看详情](${footerUrl})`;
    }

    const payload = {
        msgtype: 'markdown',
        markdown: {
            content,
        },
    };

    try {
        const res = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const result = (await res.json()) as { errcode?: number };
        if (result.errcode !== 0) {
            console.error('[Wecom] Error:', result);
            return false;
        }
        return true;
    } catch (e) {
        console.error('[Wecom] Exception:', e);
        return false;
    }
}
