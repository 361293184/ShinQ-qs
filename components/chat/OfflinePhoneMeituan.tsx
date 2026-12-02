import React, { useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import type { PhoneListEntry } from '../../utils/offlineMode/phoneContent';

/**
 * 他的手机 · 美团（方案 §5.20）。
 *
 * 两块：订单（外卖 / 堂食 / 买菜 / 跑腿）与地址簿。
 * 文档点名的是**订单详情**：点进去要能看到点了哪几样、备注（"不要香菜""放前台"）、
 * 收货人是谁 —— 所以这里刻意把 body 放在详情页正中，不折叠成一行摘要。
 */

interface Props {
    orders?: PhoneListEntry[];
    addresses?: PhoneListEntry[];
    emptyHint?: string;
}

type Tab = 'orders' | 'addresses';

const TABS: [Tab, string][] = [['orders', '订单'], ['addresses', '地址']];

export default function OfflinePhoneMeituan({ orders, addresses, emptyHint }: Props) {
    const [tab, setTab] = useState<Tab>('orders');
    const [active, setActive] = useState<PhoneListEntry | null>(null);

    const list = tab === 'orders' ? (orders || []) : (addresses || []);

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
                    <span className="text-[12px] font-bold text-slate-700">
                        {tab === 'addresses' ? '地址簿' : '订单详情'}
                    </span>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-4">
                    <div className="flex items-start gap-2">
                        <div className="flex-1 text-[13px] font-bold text-slate-800 leading-5">{active.title}</div>
                        {active.amount && <span className="text-[13px] font-bold text-slate-900">{active.amount}</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
                        {active.sub && <span>{active.sub}</span>}
                        {active.meta && <span>{active.meta}</span>}
                    </div>
                    {active.body && (
                        <div className="mt-4 text-[11px] leading-6 text-slate-600 whitespace-pre-wrap">{active.body}</div>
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
                        {tab === key && <span className="absolute left-0 right-0 -bottom-px h-0.5 bg-yellow-400 rounded" />}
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
                        className="w-full text-left px-4 py-3 border-b border-slate-50 active:bg-slate-50"
                    >
                        <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[12px] font-medium text-slate-800 truncate">{item.title}</span>
                                    {item.sub && (
                                        <span className="shrink-0 rounded bg-amber-50 px-1 py-0.5 text-[9px] text-amber-600">{item.sub}</span>
                                    )}
                                </div>
                                {item.body && (
                                    <div
                                        className="mt-1 text-[10px] text-slate-500 leading-4"
                                        style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                                    >
                                        {item.body}
                                    </div>
                                )}
                                {item.meta && <div className="mt-1 text-[10px] text-slate-400">{item.meta}</div>}
                            </div>
                            {item.amount && (
                                <span className="text-[12px] font-bold text-slate-900 shrink-0">{item.amount}</span>
                            )}
                        </div>
                    </button>
                ))}
            </div>
        </div>
    );
}
