import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { generateDailyReport } from '@/lib/report';
import { sendReportNow } from '@/lib/scheduler';
import { getFeishuConfig, getWecomConfig } from '@/lib/notification';

export async function GET(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    try {
        const report = generateDailyReport();
        const feishu = getFeishuConfig();
        const wecom = getWecomConfig();
        return NextResponse.json({
            report,
            feishuEnabled: feishu.enabled,
            wecomEnabled: wecom.enabled,
        });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '生成日报预览失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const unauthorized = requireAdmin(request);
    if (unauthorized) return unauthorized;

    const result = await sendReportNow();
    if (result.success) {
        return NextResponse.json(result);
    }
    return NextResponse.json({ ...result, error: result.message }, { status: 400 });
}
