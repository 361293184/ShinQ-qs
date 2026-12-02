import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChatCircle, Heart } from '@phosphor-icons/react';
import type { PhoneListEntry } from '../../utils/offlineMode/phoneContent';

/**
 * 他的手机 · 微博（方案 §5.15）。
 *
 * 一个人的两张脸：大号克制体面、小号更丧更碎。
 * 小号才是核心 —— 没几个人知道、深夜发、有时删了又发。
 * 所以默认落在小号上（如果他建过小号），而不是大号。
 */

interface Props {
    entries?: PhoneListEntry[];
    emptyHint?: string;
}

type Tab = 'alt' | 'main';

/**
 * 生成结果里 likes / comments 的类型是模型说了算：约定是数组，实际经常给出
 * `"likes": "12"`（点赞数文字）或干脆一个字符串。直接 `.join` / `.map` 会当场白屏，
 * 所以这里把「数组 / 字符串 / 数字」都压成可渲染的文字。
 */
const likeText = (value: unknown): string => {
    if (Array.isArray(value)) {
        const parts = value
            .map((item) => (typeof item === 'string' ? item : item == null ? '' : String(item)))
            .filter(Boolean);
        return parts.length ? parts.join('、') : '0';
    }
    if (typeof value === 'string' || typeof value === 'number') return String(value) || '0';
    return '0';
};

/** 评论：约定是字符串数组，实际可能是 `{from,text}` 对象数组 */
const commentList = (value: unknown): string[] => {
    if (!Array.isArray(value)) return [];
    return value
        .map((item) => {
            if (typeof item === 'string') return item;
            if (item && typeof item === 'object') {
                const from = (item as { from?: string }).from;
                const text = (item as { text?: string }).text;
                return from && text ? `${from}：${text}` : String(text ?? from ?? '');
            }
            return item == null ? '' : String(item);
        })
        .filter(Boolean);
};

export default function OfflinePhoneWeibo({ entries, emptyHint }: Props) {
    const all = entries || [];
    const hasAlt = useMemo(() => all.some((item) => item.category === '小号'), [all]);
    const [tab, setTab] = useState<Tab>(hasAlt ? 'alt' : 'main');
    const [active, setActive] = useState<PhoneListEntry | null>(null);

    const list = useMemo(
        () => all.filter((item) => (tab === 'alt' ? item.category === '小号' : item.category !== '小号')),
        [all, tab],
    );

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
                        {active.category === '小号' ? '小号' : '微博'}
                    </span>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-4">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        {active.sub && <span>{active.sub}</span>}
                        {active.meta && <span>· {active.meta}</span>}
                    </div>
                    <div className="mt-2 whitespace-pre-wrap text-[12px] leading-6 text-slate-700">
                        {active.body || active.title}
                    </div>
                    <div className="mt-3 flex items-center gap-4 text-[10px] text-slate-400">
                        <span className="flex items-center gap-1">
                            <Heart className="w-3 h-3" weight="fill" />
                            {likeText(active.likes)}
                        </span>
                        <span className="flex items-center gap-1">
                            <ChatCircle className="w-3 h-3" weight="bold" />
                            {commentList(active.comments).length}
                        </span>
                    </div>
                    {commentList(active.comments).length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                            {commentList(active.comments).map((comment, index) => (
                                <div key={`${comment}-${index}`} className="text-[11px] leading-5 text-slate-600">
                                    {comment}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-white flex flex-col">
            <div className="h-9 shrink-0 flex items-center gap-4 px-4 border-b border-slate-100 text-[11px]">
                {hasAlt && (
                    <button
                        onClick={() => setTab('alt')}
                        className={`relative py-2 ${tab === 'alt' ? 'font-bold text-slate-800' : 'text-slate-400'}`}
                    >
                        小号
                        {tab === 'alt' && <span className="absolute left-0 right-0 -bottom-px h-0.5 bg-sky-500 rounded" />}
                    </button>
                )}
                <button
                    onClick={() => setTab('main')}
                    className={`relative py-2 ${tab === 'main' ? 'font-bold text-slate-800' : 'text-slate-400'}`}
                >
                    大号
                    {tab === 'main' && <span className="absolute left-0 right-0 -bottom-px h-0.5 bg-sky-500 rounded" />}
                </button>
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
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                            <span className="font-bold text-slate-600">{item.sub || '他'}</span>
                            {item.meta && <span>· {item.meta}</span>}
                        </div>
                        <div
                            className="mt-1 text-[11px] leading-5 text-slate-700"
                            style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                        >
                            {item.body || item.title}
                        </div>
                        <div className="mt-1.5 flex items-center gap-3 text-[9px] text-slate-400">
                            <span className="flex items-center gap-0.5">
                                <Heart className="w-2.5 h-2.5" weight="fill" />
                                {likeText(item.likes)}
                            </span>
                            <span className="flex items-center gap-0.5">
                                <ChatCircle className="w-2.5 h-2.5" weight="bold" />
                                {commentList(item.comments).length}
                            </span>
                        </div>
                    </button>
                ))}
            </div>
        </div>
    );
}
