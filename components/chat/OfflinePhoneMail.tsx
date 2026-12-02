import React, { useState } from 'react';
import { ArrowLeft, EnvelopeSimple, PencilSimple } from '@phosphor-icons/react';
import type { PhoneListEntry } from '../../utils/offlineMode/phoneContent';

/**
 * 他的手机 · 邮件（方案 §5.16）。
 *
 * 收件箱是工作面；**草稿箱才是这台手机上最私密的东西** ——
 * 写了没发的辞职信、道歉、一句只有两行的话。
 * 所以草稿单独一个 tab，且默认就放在那里，不用翻。
 */

interface Props {
    inbox?: PhoneListEntry[];
    drafts?: PhoneListEntry[];
    emptyHint?: string;
}

type Tab = 'inbox' | 'drafts';

export default function OfflinePhoneMail({ inbox, drafts, emptyHint }: Props) {
    const [tab, setTab] = useState<Tab>('inbox');
    const [active, setActive] = useState<PhoneListEntry | null>(null);

    const list = tab === 'inbox' ? (inbox || []) : (drafts || []);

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
                    <span className="text-[12px] font-bold text-slate-700">{tab === 'drafts' ? '草稿' : '邮件'}</span>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-4">
                    <div className="text-[13px] font-bold text-slate-800 leading-5">{active.title}</div>
                    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
                        {active.sub && <span>{active.sub}</span>}
                        {active.meta && <span>{active.meta}</span>}
                    </div>
                    {active.body && (
                        <div className="mt-4 whitespace-pre-wrap text-[11px] leading-6 text-slate-600">{active.body}</div>
                    )}
                    {tab === 'drafts' && (
                        <div className="mt-3 text-[10px] text-amber-600">未发送</div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-white flex flex-col">
            <div className="h-9 shrink-0 flex items-center gap-4 px-4 border-b border-slate-100 text-[11px]">
                {([['inbox', '收件箱'], ['drafts', '草稿']] as [Tab, string][]).map(([key, label]) => (
                    <button
                        key={key}
                        onClick={() => setTab(key)}
                        className={`relative py-2 ${tab === key ? 'font-bold text-slate-800' : 'text-slate-400'}`}
                    >
                        {label}
                        {tab === key && <span className="absolute left-0 right-0 -bottom-px h-0.5 bg-indigo-500 rounded" />}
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
                        {tab === 'drafts' ? (
                            <PencilSimple className="w-3.5 h-3.5 mt-0.5 text-amber-500 shrink-0" weight="bold" />
                        ) : (
                            <EnvelopeSimple className="w-3.5 h-3.5 mt-0.5 text-indigo-400 shrink-0" weight="fill" />
                        )}
                        <div className="flex-1 min-w-0">
                            <div className="text-[11px] font-bold text-slate-800 truncate">{item.title}</div>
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
