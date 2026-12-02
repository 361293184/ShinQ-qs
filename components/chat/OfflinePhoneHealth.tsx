import React, { useState } from 'react';
import { ArrowLeft, Heartbeat } from '@phosphor-icons/react';
import type { PhoneHealthReport } from '../../utils/offlineMode/phoneContent';

/**
 * 他的手机 · 健康（方案 §5.23）。
 *
 * 体检报告要"像真报告"：分项、参考范围、异常标红。
 * 最会说话的是**异常项和他自己写的批注**（"再说吧""过阵子去"），
 * 以及两份报告之间某项的变化 —— 所以这里把 note 直接挂在项目下面，不藏。
 */

interface Props {
    reports?: PhoneHealthReport[];
    emptyHint?: string;
}

export default function OfflinePhoneHealth({ reports, emptyHint }: Props) {
    const [active, setActive] = useState<PhoneHealthReport | null>(null);
    const list = reports || [];

    if (active) {
        const items = active.items || [];
        const abnormalCount = items.filter((item) => item.abnormal).length;
        return (
            <div className="absolute inset-0 bg-white flex flex-col">
                <div className="h-10 shrink-0 flex items-center gap-1 px-2 border-b border-slate-100">
                    <button
                        onClick={() => setActive(null)}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 active:bg-slate-100"
                    >
                        <ArrowLeft className="w-4 h-4" weight="bold" />
                    </button>
                    <span className="text-[12px] font-bold text-slate-700">体检报告</span>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-4">
                    <div className="text-[13px] font-bold text-slate-800">{active.date}</div>
                    {active.org && <div className="mt-0.5 text-[10px] text-slate-400">{active.org}</div>}
                    <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[10px] leading-5 text-amber-700">
                        {active.summary || '—'}
                        {abnormalCount > 0 && <span className="ml-1 font-bold">（{abnormalCount} 项异常）</span>}
                    </div>
                    <div className="mt-3 divide-y divide-slate-100">
                        {items.map((item, index) => (
                            <div key={`${item.name}-${index}`} className="py-2">
                                <div className="flex items-start gap-2">
                                    <span className="text-[11px] text-slate-600 flex-1">{item.name}</span>
                                    <span className={`text-[11px] font-bold ${item.abnormal ? 'text-rose-500' : 'text-slate-700'}`}>
                                        {item.value || '—'}
                                    </span>
                                </div>
                                {item.ref && <div className="mt-0.5 text-[9px] text-slate-400">参考 {item.ref}</div>}
                                {item.abnormal && (
                                    <div className="mt-1 rounded bg-rose-50 px-2 py-1 text-[10px] leading-4 text-rose-500">
                                        异常
                                        {item.note ? ` · ${item.note}` : ''}
                                    </div>
                                )}
                                {!item.abnormal && item.note && (
                                    <div className="mt-1 text-[10px] leading-4 text-slate-400">{item.note}</div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-white flex flex-col">
            <div className="flex-1 overflow-y-auto">
                {!list.length && (
                    <div className="p-8 text-center text-[11px] text-slate-400">{emptyHint || '这里还没有内容'}</div>
                )}
                {list.map((report, index) => {
                    const abnormal = (report.items || []).filter((item) => item.abnormal).length;
                    return (
                        <button
                            key={`${report.date}-${index}`}
                            onClick={() => setActive(report)}
                            className="w-full text-left px-4 py-3 border-b border-slate-50 active:bg-slate-50 flex items-start gap-2"
                        >
                            <Heartbeat className="w-4 h-4 mt-0.5 text-rose-400 shrink-0" weight="duotone" />
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[12px] font-bold text-slate-800">{report.date}</span>
                                    {abnormal > 0 && (
                                        <span className="rounded bg-rose-50 px-1 py-0.5 text-[9px] text-rose-500">
                                            {abnormal} 项异常
                                        </span>
                                    )}
                                </div>
                                {report.org && <div className="mt-0.5 text-[10px] text-slate-400">{report.org}</div>}
                                {report.summary && (
                                    <div className="mt-1 text-[10px] leading-4 text-slate-500 truncate">{report.summary}</div>
                                )}
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
