import { NextResponse } from 'next/server';
import { getAllSettings } from '@/lib/printerService';

export async function GET() {
    try {
        const settingsArr = getAllSettings();
        const settings = settingsArr.reduce((acc, curr) => {
            acc[curr.key] = curr.value;
            return acc;
        }, {} as Record<string, string>);

        return NextResponse.json({
            system_title: settings['system_title'] || 'Printer Monitor',
            system_logo: settings['system_logo'] || '',
            timezone: settings['timezone'] || 'Asia/Shanghai',
            refresh_interval: settings['refresh_interval'] || '15',
        });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Failed to load settings';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
