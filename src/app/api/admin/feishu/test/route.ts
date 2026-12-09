import { NextResponse } from 'next/server';
import { sendFeishuCard } from '@/lib/notification';
import { requireAdmin } from '@/lib/auth';

export async function POST(req: Request) {
    const unauthorized = requireAdmin(req);
    if (unauthorized) return unauthorized;

    try {
        let body: { webhookUrl?: string; footerUrl?: string } = {};
        try {
            body = (await req.json()) as { webhookUrl?: string; footerUrl?: string };
        } catch {
            // 允许空请求体，回退使用数据库配置
        }

        const result = await sendFeishuCard(
            '飞书机器人测试',
            '**这是一条测试消息**\n\n- 如果您收到此消息，说明机器人配置成功！\n- 目前打印机监控系统运行正常。',
            'green',
            {
                webhookUrlOverride: body.webhookUrl,
                footerUrlOverride: body.footerUrl,
                forceSend: true,
            }
        );

        if (result) {
            return NextResponse.json({ success: true });
        }
        return NextResponse.json({ success: false, error: '发送失败，请检查 Webhook 地址是否正确' }, { status: 400 });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '测试发送失败';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
