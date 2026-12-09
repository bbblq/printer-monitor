import { NextResponse } from 'next/server';
import { attachAdminSessionCookie, getAdminPassword } from '@/lib/auth';

export async function POST(req: Request) {
    try {
        const { password } = (await req.json()) as { password?: string };
        const storedPassword = getAdminPassword();

        if (typeof password === 'string' && password === storedPassword) {
            const response = NextResponse.json({ success: true });
            attachAdminSessionCookie(response, req, storedPassword);
            return response;
        }

        return NextResponse.json({ success: false, error: '密码错误，请重试' }, { status: 401 });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : '登录失败';
        return NextResponse.json({ success: false, error: message }, { status: 500 });
    }
}
