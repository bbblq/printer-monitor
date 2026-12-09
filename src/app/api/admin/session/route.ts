import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';

export async function GET(request: Request) {
    return NextResponse.json({ authenticated: isAdminAuthenticated(request) });
}
