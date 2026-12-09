import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
    const pathname = request.nextUrl.pathname;

    if (pathname.startsWith('/admin')) {
        if (pathname === '/admin/login') {
            return NextResponse.next();
        }

        // Edge Runtime 无法直接访问 better-sqlite3，这里校验签名 Cookie 是否存在，
        // 真正的 HMAC 签名校验在所有后台 Node API Route 的 requireAdmin 中完成。
        const sessionCookie = request.cookies.get('admin_session');
        if (!sessionCookie || !sessionCookie.value || sessionCookie.value.split('.').length !== 4) {
            return NextResponse.redirect(new URL('/admin/login', request.url));
        }
    }

    return NextResponse.next();
}

export const config = {
    matcher: '/admin/:path*',
};
