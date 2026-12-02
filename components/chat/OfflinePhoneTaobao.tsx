import React, { useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import type { PhoneListEntry } from '../../utils/offlineMode/phoneContent';

/**
 * 他的手机 · 淘宝（方案 §5.19）。
 *
 * 三个区块：订单 / 购物车 / 收货地址。
 * 文档里最有价值的是**购物车**（想要但没买）和**收货地址**（谁家、父母家、公司），
 * 所以这两块不是附属，是和订单平级的 tab。
 *
 * 只做展示层：内容全部来自副 API 生成（shopping 块）。
 */

interface Props {
    orders?: PhoneListEntry[];
    cart?: PhoneListEntry[];
    addresses?: PhoneListEntry[];
    emptyHint?: string;
}

type Tab = 'orders' | 'cart' | 'addresses';

const TABS: [Tab, string][] = [['orders', '订单'], ['cart', '购物车'], ['addresses', '地址']];

export default function OfflinePhoneTaobao({ orders, cart, addresses, emptyHint }: Props) {
    const [tab, setTab] = useState<Tab>('orders');
    const [active, setActive] = useState<PhoneListEntry | null>(null);

    const list = tab === 'orders' ? (orders || []) : tab === 'cart' ? (cart || []) : (addresses || []);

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
                        {tab === 'cart' ? '购物车' : tab === 'addresses' ? '收货地址' : '订单详情'}
                    </span>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-4">
                    <div className="flex items-start gap-2">
                        <div className="flex-1 text-[13px] font-bold text-slate-800 leading-5">{active.title}</div>
                        {active.amount && <span className="text-[13px] font-bold text-orange-600">{active.amount}</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
                        {active.sub && <span>{active.sub}</span>}
                        {active.meta && <span>{active.meta}</span>}
                        {active.category && <span>{active.category}</span>}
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
                        {tab === key && <span className="absolute left-0 right-0 -bottom-px h-0.5 bg-orange-500 rounded" />}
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
                                <div className="text-[12px] font-medium text-slate-800 truncate">{item.title}</div>
                                <div className="mt-1 text-[10px] text-slate-400 truncate">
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
