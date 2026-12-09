import { NextResponse } from 'next/server';
import { getAllSettings, updateSetting } from '@/lib/printerService';
import { restartAutoRefresh } from '@/lib/autoRefresh';
import { attachAdminSessionCookie, requireAdmin } from '@/lib/auth';

const SENSITIVE_KEYS = new Set(['admin_password', 'auth_secret']);

export async function GET(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const settings = getAllSettings();
        const settingsMap = settings.reduce((acc, curr) => {
            if (!SENSITIVE_KEYS.has(curr.key)) {
                acc[curr.key] = curr.value;
            }
            return acc;
        }, {} as Record<string, string>);
        return NextResponse.json(settingsMap);
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '获取配置失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const body = (await request.json()) as Record<string, unknown>;
        let updatedPassword: string | null = null;

        for (const [key, value] of Object.entries(body)) {
            if (key === 'auth_secret' || key === 'admin_password') {
                continue;
            }
            if (key === 'new_password') {
                if (typeof value === 'string' && value.trim().length > 0) {
                    updatedPassword = value.trim();
                    updateSetting('admin_password', updatedPassword);
                }
                continue;
            }
            if (value !== undefined && value !== null) {
                updateSetting(key, String(value));
            }
        }

        if (body.refresh_interval) {
            restartAutoRefresh();
        }

        const response = NextResponse.json({ success: true });
        if (updatedPassword) {
            attachAdminSessionCookie(response, request, updatedPassword);
        }
        return response;
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '保存配置失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
