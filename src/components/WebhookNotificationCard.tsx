'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Calendar, Eye, EyeOff, MessageSquare, RefreshCw, Save, Send } from 'lucide-react';
import { useToast } from './Toast';

interface WebhookNotificationCardProps {
    channel: 'feishu' | 'wecom';
}

const CHANNEL_META = {
    feishu: {
        title: '飞书机器人通知',
        subtitle: '支持交互式卡片推送低墨预警、更换记录与每日报表',
        toggleLabel: '启用飞书机器人',
        placeholder: 'https://open.feishu.cn/open-apis/bot/v2/hook/...',
        hint: '请在飞书群组设置中添加「自定义机器人」，并复制 Webhook 地址。',
        testEndpoint: '/api/admin/feishu/test',
        accentBg: 'bg-blue-600 hover:bg-blue-700',
        badgeBg: 'bg-blue-100 text-blue-600',
        toggleOn: 'bg-blue-600',
        ring: 'focus:ring-blue-500/20 focus:border-blue-500',
        icon: Send,
    },
    wecom: {
        title: '企业微信机器人通知',
        subtitle: '支持 Markdown 消息推送低墨预警、更换记录与每日报表',
        toggleLabel: '启用企业微信机器人',
        placeholder: 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...',
        hint: '请在企业微信群聊设置中添加「群机器人」，并复制 Webhook 地址。',
        testEndpoint: '/api/admin/wecom/test',
        accentBg: 'bg-emerald-600 hover:bg-emerald-700',
        badgeBg: 'bg-emerald-100 text-emerald-600',
        toggleOn: 'bg-emerald-600',
        ring: 'focus:ring-emerald-500/20 focus:border-emerald-500',
        icon: MessageSquare,
    },
} as const;

export function WebhookNotificationCard({ channel }: WebhookNotificationCardProps) {
    const toast = useToast();
    const meta = CHANNEL_META[channel];
    const Icon = meta.icon;

    const [config, setConfig] = useState({
        webhook: '',
        enabled: false,
        notify_low: true,
        notify_replacement: true,
        notify_daily: false,
        daily_time: '09:00',
        footer_url: '',
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [showWebhook, setShowWebhook] = useState(false);

    useEffect(() => {
        fetch('/api/admin/settings')
            .then((res) => (res.ok ? res.json() : {}))
            .then((data: Record<string, string>) => {
                setConfig({
                    webhook: data[`${channel}_webhook_url`] || '',
                    enabled: data[`${channel}_enabled`] === '1',
                    notify_low: data[`${channel}_notify_low`] !== '0',
                    notify_replacement: data[`${channel}_notify_replacement`] !== '0',
                    notify_daily: data[`${channel}_notify_daily`] === '1',
                    daily_time: data[`${channel}_daily_time`] || '09:00',
                    footer_url: data[`${channel}_footer_url`] || '',
                });
            })
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [channel]);

    const handleSave = async () => {
        setSaving(true);
        try {
            const body = {
                [`${channel}_webhook_url`]: config.webhook.trim(),
                [`${channel}_enabled`]: config.enabled ? '1' : '0',
                [`${channel}_notify_low`]: config.notify_low ? '1' : '0',
                [`${channel}_notify_replacement`]: config.notify_replacement ? '1' : '0',
                [`${channel}_notify_daily`]: config.notify_daily ? '1' : '0',
                [`${channel}_daily_time`]: config.daily_time,
                [`${channel}_footer_url`]: config.footer_url.trim(),
            };

            const res = await fetch('/api/admin/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            if (res.ok) {
                toast.success(`${meta.title}配置已保存`);
            } else {
                const err = await res.json().catch(() => ({}));
                toast.error(err.error || '保存配置失败');
            }
        } catch {
            toast.error('保存请求失败');
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async () => {
        if (!config.webhook.trim()) {
            toast.error('请先输入 Webhook 地址');
            return;
        }
        setTesting(true);
        try {
            const res = await fetch(meta.testEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    webhookUrl: config.webhook.trim(),
                    footerUrl: config.footer_url.trim(),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success) {
                toast.success('测试消息已发送，请检查群组消息');
            } else {
                toast.error(data.error || '测试发送失败，请检查 Webhook 地址');
            }
        } catch {
            toast.error('测试请求失败');
        } finally {
            setTesting(false);
        }
    };

    if (loading) {
        return (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 animate-pulse h-80" />
        );
    }

    return (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/90 p-6 flex flex-col justify-between">
            <div>
                <div className="flex items-start justify-between gap-3 mb-5">
                    <div className="flex items-center gap-3">
                        <span className={`${meta.badgeBg} p-2 rounded-xl`}>
                            <Icon size={18} />
                        </span>
                        <div>
                            <h2 className="text-base font-extrabold text-slate-900">{meta.title}</h2>
                            <p className="text-xs text-slate-500 mt-0.5">{meta.subtitle}</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            config.enabled ? meta.toggleOn : 'bg-slate-200'
                        }`}
                        title={meta.toggleLabel}
                    >
                        <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                config.enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                        />
                    </button>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">Webhook 地址</label>
                        <div className="relative">
                            <input
                                type={showWebhook ? 'text' : 'password'}
                                value={config.webhook}
                                onChange={(e) => setConfig({ ...config, webhook: e.target.value })}
                                placeholder={meta.placeholder}
                                className={`w-full pl-3.5 pr-10 py-2.5 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl focus:outline-none focus:ring-2 ${meta.ring} font-mono text-xs`}
                            />
                            <button
                                type="button"
                                onClick={() => setShowWebhook((v) => !v)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-md"
                                title={showWebhook ? '隐藏地址' : '显示地址'}
                            >
                                {showWebhook ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1.5">{meta.hint}</p>
                    </div>

                    <div className="border-t border-slate-100 pt-4 space-y-2.5">
                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">通知订阅</h3>

                        <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={config.notify_low}
                                onChange={(e) => setConfig({ ...config, notify_low: e.target.checked })}
                                className="w-4 h-4 rounded border-slate-300"
                            />
                            <Bell size={15} className="text-amber-500" />
                            <span>低墨 / 耗尽预警（≤ 10%）</span>
                        </label>

                        <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={config.notify_replacement}
                                onChange={(e) => setConfig({ ...config, notify_replacement: e.target.checked })}
                                className="w-4 h-4 rounded border-slate-300"
                            />
                            <RefreshCw size={15} className="text-emerald-500" />
                            <span>耗材自动更换通知</span>
                        </label>

                        <div className="flex items-center justify-between gap-3 flex-wrap">
                            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={config.notify_daily}
                                    onChange={(e) => setConfig({ ...config, notify_daily: e.target.checked })}
                                    className="w-4 h-4 rounded border-slate-300"
                                />
                                <Calendar size={15} className="text-blue-500" />
                                <span>每日自动推送报表</span>
                            </label>

                            {config.notify_daily && (
                                <div className="flex items-center gap-1.5">
                                    <span className="text-xs text-slate-500">发送时间</span>
                                    <input
                                        type="time"
                                        value={config.daily_time}
                                        onChange={(e) => setConfig({ ...config, daily_time: e.target.value })}
                                        className="px-2 py-1 border border-slate-200 rounded-lg text-xs font-mono"
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                            底部「查看看板」跳转链接 (选填)
                        </label>
                        <input
                            type="url"
                            value={config.footer_url}
                            onChange={(e) => setConfig({ ...config, footer_url: e.target.value })}
                            placeholder="http://192.168.20.231:3000"
                            className={`w-full px-3.5 py-2 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl focus:outline-none focus:ring-2 ${meta.ring} text-xs`}
                        />
                    </div>
                </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-5 mt-5 border-t border-slate-100">
                <button
                    type="button"
                    onClick={handleTest}
                    disabled={testing || !config.webhook.trim()}
                    className="px-4 py-2 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                >
                    {testing ? '发送中...' : '发送测试消息'}
                </button>
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className={`flex items-center gap-1.5 px-4 py-2 ${meta.accentBg} text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50`}
                >
                    <Save size={14} />
                    {saving ? '保存中...' : '保存配置'}
                </button>
            </div>
        </div>
    );
}
