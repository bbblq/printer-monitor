'use client';

import React, { useEffect, useState } from 'react';
import { Clock, Image as ImageIcon, Lock, Monitor, Save, Settings, Tag } from 'lucide-react';
import { useToast } from './Toast';

export function SystemSettings() {
    const toast = useToast();
    const [settings, setSettings] = useState({
        system_title: 'Printer Monitor',
        system_logo: '',
        refresh_interval: '15',
        timezone: 'Asia/Shanghai',
    });
    const [newPassword, setNewPassword] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [version, setVersion] = useState('');

    useEffect(() => {
        Promise.all([fetch('/api/admin/settings'), fetch('/api/version')])
            .then(async ([sRes, vRes]) => {
                if (sRes.ok) {
                    const data = await sRes.json();
                    setSettings({
                        system_title: data.system_title || 'Printer Monitor',
                        system_logo: data.system_logo || '',
                        refresh_interval: data.refresh_interval || '15',
                        timezone: data.timezone || 'Asia/Shanghai',
                    });
                }
                if (vRes.ok) {
                    const vData = await vRes.json();
                    setVersion(vData.version || '');
                }
            })
            .catch(console.error)
            .finally(() => setLoading(false));
    }, []);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);

        try {
            const payload: Record<string, string> = { ...settings };
            if (newPassword.trim()) {
                payload.new_password = newPassword.trim();
            }

            const res = await fetch('/api/admin/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || '保存失败');
            }

            setNewPassword('');
            toast.success(
                payload.new_password ? '系统设置与新密码已保存' : '系统设置已保存'
            );
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : '保存失败');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="bg-white rounded-2xl border border-slate-200 p-6 animate-pulse h-64" />;
    }

    return (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/90 p-6">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                        <Settings size={18} />
                    </span>
                    <div>
                        <h2 className="text-base font-extrabold text-slate-900">系统基础配置</h2>
                        <p className="text-xs text-slate-500">自定义系统品牌展示、轮询频率与后台安全密码</p>
                    </div>
                </div>
                {version && (
                    <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg">
                        <Tag size={13} />
                        v{version}
                    </div>
                )}
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">系统标题</label>
                    <input
                        type="text"
                        value={settings.system_title}
                        onChange={(e) => setSettings({ ...settings, system_title: e.target.value })}
                        className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                        placeholder="例如: Printer Monitor"
                    />
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                        <ImageIcon size={14} className="text-slate-400" />
                        Logo 图片地址
                    </label>
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={settings.system_logo}
                            onChange={(e) => setSettings({ ...settings, system_logo: e.target.value })}
                            className="flex-1 px-3.5 py-2.5 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                            placeholder="http://... 或 data:image/..."
                        />
                        <div className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden">
                            {settings.system_logo ? (
                                <img
                                    src={settings.system_logo}
                                    alt="Logo 预览"
                                    className="w-full h-full object-contain"
                                />
                            ) : (
                                <Monitor size={16} className="text-slate-400" />
                            )}
                        </div>
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                        <Clock size={14} className="text-slate-400" />
                        后台自动轮询频率
                    </label>
                    <select
                        value={settings.refresh_interval}
                        onChange={(e) => setSettings({ ...settings, refresh_interval: e.target.value })}
                        className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                    >
                        <option value="5">每 5 分钟</option>
                        <option value="10">每 10 分钟</option>
                        <option value="15">每 15 分钟</option>
                        <option value="30">每 30 分钟</option>
                        <option value="60">每 60 分钟</option>
                        <option value="120">每 120 分钟</option>
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                        <Clock size={14} className="text-slate-400" />
                        前端显示时区
                    </label>
                    <select
                        value={settings.timezone}
                        onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                        className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                    >
                        <option value="Asia/Shanghai">北京时间 (UTC+8)</option>
                        <option value="browser">浏览器本地时间</option>
                        <option value="UTC">协调世界时 (UTC)</option>
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                        <Lock size={14} className="text-slate-400" />
                        修改后台密码
                    </label>
                    <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl text-sm font-mono focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                        placeholder="留空则保持当前密码不变"
                        autoComplete="new-password"
                    />
                </div>

                <div className="md:col-span-2 lg:col-span-3 flex justify-end pt-3 border-t border-slate-100">
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 disabled:opacity-50"
                    >
                        <Save size={15} />
                        {saving ? '正在保存...' : '保存系统配置'}
                    </button>
                </div>
            </form>
        </div>
    );
}
