import './globals.css';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { TitleSync } from '@/components/TitleSync';
import { ToastProvider } from '@/components/Toast';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
    title: 'Printer Monitor',
    description: '局域网网络打印机实时状态与耗材监控系统',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="zh-CN">
            <body className={inter.className}>
                <ToastProvider>
                    <TitleSync />
                    {children}
                </ToastProvider>
            </body>
        </html>
    );
}
