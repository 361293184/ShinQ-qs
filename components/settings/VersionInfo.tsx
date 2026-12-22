import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { querySwVersion } from '../../utils/swVersion';
import { APP_VERSION, BUILD_LABEL, BUILD_TIME_LABEL } from '../../utils/buildInfo';
import { IS_IOS_PACKAGE } from '../../utils/iosPackage';
import { isDevDebugAvailable, subscribeDevDebugAvailability, unlockDevDebug } from '../../utils/devDebug';
import { trackEvent } from '../../utils/analytics';
import { checkForUpdate, reloadToLatest, type UpdateCheckResult } from '../../utils/checkUpdate';
import AndroidUpdateControl from './AndroidUpdateControl';
import CanaryChannelControl from './CanaryChannelControl';
import DatabaseDiagnosticDetails from '../DatabaseDiagnosticDetails';
import StartupDiagnosticDetails from '../StartupDiagnosticDetails';
import SystemErrorDiagnosticDetails from '../SystemErrorDiagnosticDetails';

/**
 * Settings 底部的版本信息脚注。
 *
 * 与右下角的 BuildBadge 不同：BuildBadge 只在 dev / fork 构建可见（正式版树摇掉），
 * 这里在**所有**构建（含正式版）里都低调显示，方便用户截图报障时附带版本上下文：
 *   - APP_VERSION：手工维护的产品版本名，发版前改 utils/buildInfo.ts
 *   - 平台：网页版 / 安卓 / iOS TF
 *   - 构建号：安装包才有，原生壳报的「版本 (构建号)」，iOS 即 Xcode 的 MARKETING_VERSION 与 CURRENT_PROJECT_VERSION
 *   - 离线缓存：运行时向 Service Worker 查询的 SW_VERSION
 *   - 代码：vite.config 注入的 __BUILD_BRANCH__@__BUILD_COMMIT__
 *   - 打包于：vite.config 注入的 UTC+8 构建时间
 *
 * iOS 包没有 Service Worker（WKWebView 不支持），不显示离线缓存、也不查询不上报：
 * 查了只会得到「无应答」，把这项统计的分母冲淡。
 * iOS 的平台写「iOS TF」：目前只走 TestFlight 分发；Xcode 直装的开发包分不出来，同样显示 TF。
 *
 * 构建全局（__BUILD_BRANCH__ 等）由 vite define 始终注入，prod 也有值，
 * 所以无需任何 dev 条件判断。SW 未注册 / 未响应时 sw 显示 '?'。
 *
 * 彩蛋（dev 附加）：连点 APP_VERSION 5 下手动解锁 DevDebug 面板——正式版默认隐藏，
 * 这是在正式版上临时调出调试工具排障的入口（会话级，刷新即关；面板内有「关闭」按钮可随时强制关掉）。
 * 面板已可用时（非 prod / 已解锁）再点不计数。iOS 包不认这个手势，入口在设置「关于 → 调试工具」。
 */

const UNLOCK_TAP_COUNT = 5;
const TAP_RESET_MS = 2000;

const IS_NATIVE = (() => {
    try { return Capacitor.isNativePlatform(); } catch { return false; }
})();
const PLATFORM_LABEL = IS_IOS_PACKAGE ? 'iOS TF' : IS_NATIVE ? '安卓' : '网页版';

const InfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <>
        <dt className="text-slate-400">{label}</dt>
        <dd className="min-w-0 truncate font-mono text-slate-500" title={value}>{value}</dd>
    </>
);

// 「SW 有没有应答」每次会话只报一次：设置页反复开关会重复查询，重复上报会把
// 这项的分母冲淡。标记只存内存变量，标签页一关就没了（跟 utils/analytics.ts 同口径）。
let swVersionResultReported = false;

const VersionInfo: React.FC = () => {
    const [swVersion, setSwVersion] = useState<string>('…');
    const [nativeBuild, setNativeBuild] = useState<string>('…');
    // available = 面板当前是否可用（非 prod 默认 true；prod 解锁后 true；强制关闭后 false）。
    const [available, setAvailable] = useState<boolean>(() => isDevDebugAvailable());
    const [hint, setHint] = useState<string | null>(null);
    // 版本更新检查：idle = 未检查 / 检查中；available = 有新版本；none = 已是最新；
    // behind = 线上比本机还旧（这次推送还没部署上去）；error = 检查失败。
    const [update, setUpdate] = useState<'idle' | 'checking' | 'available' | 'none' | 'behind' | 'error'>('idle');
    const [updateLabel, setUpdateLabel] = useState<string | null>(null);
    const [updateTime, setUpdateTime] = useState<string | null>(null);
    const tapCountRef = useRef(0);
    const tapTimerRef = useRef<number | null>(null);
    const hintTimerRef = useRef<number | null>(null);

    const handleCheckUpdate = async () => {
        if (update === 'checking') return;
        setUpdate('checking');
        const result: UpdateCheckResult = await checkForUpdate();
        if (result.status === 'update-available') {
            setUpdate('available');
            setUpdateLabel(result.latest.label);
            setUpdateTime(result.latest.time || null);
            trackEvent('检查到新版本', { 目标: result.latest.label });
        } else if (result.status === 'live-behind') {
            // 本机比线上新：多半是这次推送还没部署成功。不能说「最新」，也不能让人刷新降级。
            setUpdate('behind');
            setUpdateLabel(result.latest.label);
            setUpdateTime(result.latest.time || null);
        } else if (result.status === 'up-to-date') {
            setUpdate('none');
            setUpdateLabel(result.latest.label);
            setUpdateTime(result.latest.time || null);
        } else {
            setUpdate('error');
        }
    };

    useEffect(() => {
        if (!IS_NATIVE) return;
        let cancelled = false;
        CapApp.getInfo()
            .then((info) => { if (!cancelled) setNativeBuild(`${info.version} (${info.build})`); })
            .catch(() => { if (!cancelled) setNativeBuild('?'); });
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (IS_IOS_PACKAGE) return;
        let cancelled = false;
        querySwVersion().then((v) => {
            if (!cancelled) setSwVersion(v);
            if (!swVersionResultReported) {
                swVersionResultReported = true;
                // 只报「SW 有没有回话」。'?' = 没注册 / 被禁用 / 1.5 秒内没回包，
                // 版本号字符串本身不上报。
                trackEvent('查询 Service Worker 版本', { 结果: v === '?' ? '无应答' : '已应答' });
            }
        });
        return () => { cancelled = true; };
    }, []);

    useEffect(() => subscribeDevDebugAvailability(setAvailable), []);

    // 卸载时清掉计时器，避免内存泄漏 / 卸载后 setState。
    useEffect(() => () => {
        if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
        if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    }, []);

    const showHint = (text: string, ms: number) => {
        setHint(text);
        if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
        hintTimerRef.current = window.setTimeout(() => setHint(null), ms);
    };

    const handleVersionTap = () => {
        if (available) return; // 面板已经开着（非 prod 或已解锁），不用再数
        if (IS_IOS_PACKAGE) return; // iOS 包不留隐藏手势，入口在「关于 → 调试工具」（DevDebugAboutRow）
        if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
        tapCountRef.current += 1;
        const remaining = UNLOCK_TAP_COUNT - tapCountRef.current;

        if (remaining <= 0) {
            tapCountRef.current = 0;
            unlockDevDebug();
            showHint('🔧 调试面板已解锁（刷新即关闭）', 2600);
            return;
        }
        if (remaining <= 2) showHint(`还差 ${remaining} 下…`, TAP_RESET_MS);
        // 间隔超过 TAP_RESET_MS 没继续点就重置计数。
        tapTimerRef.current = window.setTimeout(() => { tapCountRef.current = 0; }, TAP_RESET_MS);
    };

    return (
        <div className="flex flex-col items-center gap-1.5 pt-2 pb-8 select-none">
            <button
                type="button"
                onClick={handleVersionTap}
                className="text-[10px] text-slate-400 font-mono tracking-wider"
            >
                {APP_VERSION.replace(' (', ' · ').replace(/\)$/, '')}
            </button>
            <dl className="grid w-full max-w-[17rem] grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[10px] leading-relaxed">
                <InfoRow label="平台" value={PLATFORM_LABEL} />
                {IS_NATIVE && <InfoRow label="构建号" value={nativeBuild} />}
                {!IS_IOS_PACKAGE && <InfoRow label="离线缓存" value={`sw ${swVersion}`} />}
                <InfoRow label="代码" value={BUILD_LABEL} />
                <InfoRow label="打包于" value={BUILD_TIME_LABEL} />
            </dl>
            {hint && (
                <div className="text-[9px] font-mono text-amber-500/80 tracking-normal normal-case">
                    {hint}
                </div>
            )}

            {/* 检查更新 + 一键刷新 */}
            <div className="mt-1 flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={handleCheckUpdate}
                    disabled={update === 'checking'}
                    className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-slate-800/70 text-white/80 active:scale-95 transition-all disabled:opacity-60"
                >
                    {update === 'checking' ? '检查中…' : '检查更新'}
                </button>
                {update === 'available' && (
                    <button
                        type="button"
                        onClick={reloadToLatest}
                        className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-400 text-amber-950 active:scale-95 transition-all"
                    >
                        有新版本 · 立即刷新
                    </button>
                )}
                {!IS_NATIVE && (
                    <button
                        type="button"
                        onClick={reloadToLatest}
                        title="清除离线缓存并重新加载（不会删除聊天记录）"
                        className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 active:scale-95 transition-all"
                    >
                        强制刷新
                    </button>
                )}
            </div>
            {update === 'none' && (
                <div className="text-[9px] font-mono text-emerald-500/80 tracking-normal normal-case">
                    ✓ 已是最新版本{updateLabel ? ` · 线上 ${updateLabel}` : ''}
                    {updateTime ? ` · ${updateTime.slice(0, 16)}` : ''}
                </div>
            )}
            {update === 'available' && (
                <div className="text-[9px] font-mono text-amber-500/80 tracking-normal normal-case">
                    线上 {updateLabel} ≠ 当前 {BUILD_LABEL}
                    {updateTime ? ` · ${updateTime.slice(0, 16)}` : ''}
                </div>
            )}
            {update === 'behind' && (
                <div className="text-[9px] font-mono text-sky-500/80 tracking-normal normal-case text-center leading-relaxed">
                    线上还停在 {updateLabel}
                    {updateTime ? ` · ${updateTime.slice(0, 16)}` : ''}
                    <br />
                    本机这份比线上新，不用刷新：这次改动还没部署上去
                </div>
            )}
            {update === 'error' && (
                <div className="text-[9px] font-mono text-rose-500/80 tracking-normal normal-case">
                    检查失败，请检查网络后重试
                </div>
            )}
            <CanaryChannelControl unlocked={available} />
            <AndroidUpdateControl />
            {/* 三项诊断收进一张卡片，用分隔线隔开，间距一致 */}
            <div className="mt-3 w-full max-w-md rounded-2xl border border-slate-100 bg-white px-4 text-xs text-slate-500 divide-y divide-slate-100">
                <SystemErrorDiagnosticDetails />
                <DatabaseDiagnosticDetails />
                <StartupDiagnosticDetails />
            </div>
        </div>
    );
};

export default VersionInfo;
