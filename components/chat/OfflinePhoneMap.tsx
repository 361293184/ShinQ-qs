import React, { useMemo, useState } from 'react';
import { ArrowLeft, MapPin } from '@phosphor-icons/react';
import type { PhoneListEntry } from '../../utils/offlineMode/phoneContent';

/**
 * 他的手机 · 地图（方案 §5.22）。
 *
 * 灵魂不在坐标，在**备注**：他给这个世界起的名字（"她公司楼下那家"），
 * 以及"收藏了但没去过"——和购物车同一个结构：想要 ≠ 已经发生。
 */

interface Props {
    entries?: PhoneListEntry[];
    emptyHint?: string;
}

type Tab = 'all' | 'been' | 'wish';

const TABS: [Tab, string][] = [['all', '全部'], ['been', '去过'], ['wish', '没去过']];

export default function OfflinePhoneMap({ entries, emptyHint }: Props) {
    const [tab, setTab] = useState<Tab>('all');
    const [active, setActive] = useState<PhoneListEntry | null>(null);

    const list = useMemo(() => {
        const all = entries || [];
        if (tab === 'been') return all.filter((item) => item.category === '去过');
        if (tab === 'wish') return all.filter((item) => item.category && item.category !== '去过');
        return all;
    }, [entries, tab]);

    if (active) {
        return (
            <div className="absolute inset-0 bg-white flex flex-col">
                <div className="h-10 shrink-0 flex items-center gap-1 px-2 border-b border-slate-100">
                    <button
                        onClick={() => setActive(null)}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 active:bg-slate-100"
                    >
                        <ArrowLeft className="w-4 h-4" weight="bold" />
                    </button>
                    <span className="text-[12px] font-bold text-slate-700">地点</span>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-4">
                    <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-emerald-500" weight="fill" />
                        <span className="text-[14px] font-bold text-slate-800">{active.title}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
                        {active.sub && <span>{active.sub}</span>}
                        {active.meta && <span>收藏于 {active.meta}</span>}
                        {active.category && <span>{active.category}</span>}
                    </div>
                    {active.body && (
                        <div className="mt-4 rounded-lg bg-slate-50 px-3 py-3 text-[11px] leading-6 text-slate-600 whitespace-pre-wrap">
                            {active.body}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-white flex flex-col">
            <div className="h-9 shrink-0 flex items-center gap-4 px-4 border-b border-slate-100 text-[11px]">
                {TABS.map(([key, label]) => (
                    <button
                        key={key}
                        onClick={() => setTab(key)}
                        className={`relative py-2 ${tab === key ? 'font-bold text-slate-800' : 'text-slate-400'}`}
                    >
                        {label}
                        {tab === key && <span className="absolute left-0 right-0 -bottom-px h-0.5 bg-emerald-500 rounded" />}
                    </button>
                ))}
            </div>
            <div className="flex-1 overflow-y-auto">
                {!list.length && (
                    <div className="p-8 text-center text-[11px] text-slate-400">{emptyHint || '这里还没有内容'}</div>
                )}
                {list.map((item, index) => (
                    <button
                        key={`${item.title}-${index}`}
                        onClick={() => setActive(item)}
                        className="w-full text-left px-4 py-3 border-b border-slate-50 active:bg-slate-50 flex items-start gap-2"
                    >
                        <MapPin className="w-3.5 h-3.5 mt-0.5 text-emerald-500 shrink-0" weight="fill" />
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-[12px] font-medium text-slate-800 truncate">{item.title}</span>
                                {item.category && item.category !== '去过' && (
                                    <span className="shrink-0 rounded bg-slate-100 px-1 py-0.5 text-[9px] text-slate-400">没去过</span>
                                )}
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                                {[item.sub, item.meta].filter(Boolean).join(' · ')}
                            </div>
                            {item.body && (
                                <div
                                    className="mt-1 text-[10px] text-slate-500 leading-4"
                                    style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                                >
                                    {item.body}
                                </div>
                            )}
                        </div>
                    </button>
                ))}
            </div>
        </div>
    );
}
