'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Eye, EyeOff, Lock, Monitor } from 'lucide-react';

export default function AdminLogin() {
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const res = await fetch('/api/admin/verify-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password }),
            });

            if (res.ok) {
                router.push('/admin');
                router.refresh();
            } else {
                const data = await res.json().catch(() => ({}));
                setError(data.error || '密码错误，请重试');
            }
        } catch {
            setError('网络请求失败，请检查服务是否正常运行');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/60 px-4">
            <div className="w-full max-w-sm bg-white p-8 rounded-2xl shadow-xl border border-slate-200/80">
                <div className="flex flex-col items-center mb-7">
                    <div className="p-3.5 bg-slate-900 rounded-2xl text-white mb-4 shadow-md">
                        <Lock size={22} />
                    </div>
                    <h1 className="text-xl font-black text-slate-900">管理后台登录</h1>
                    <p className="text-slate-500 text-xs mt-1.5">请输入管理员密码以继续操作</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">管理员密码</label>
                        <div className="relative">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="请输入密码（默认 admin）"
                                autoFocus
                                className="w-full pl-4 pr-10 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono text-sm"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                                title={showPassword ? '隐藏密码' : '显示密码'}
                            >
                                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1.5 text-right">初始默认密码: admin</p>
                    </div>

                    {error && (
                        <div className="bg-rose-50 border border-rose-200 text-rose-600 text-xs px-3 py-2 rounded-lg text-center font-semibold">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading || !password}
                        className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold text-sm hover:bg-slate-800 transition-all active:scale-[0.98] disabled:opacity-50"
                    >
                        {loading ? '正在验证...' : '登录后台'}
                    </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-100 flex justify-center">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
                    >
                        <ArrowLeft size={14} />
                        <Monitor size={14} />
                        返回监控看板
                    </Link>
                </div>
            </div>
        </div>
    );
}
