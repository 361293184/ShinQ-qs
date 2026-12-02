import React from 'react';
import { CloudSun } from '@phosphor-icons/react';
import type { PhoneWeatherCity } from '../../utils/offlineMode/phoneContent';

/**
 * 他的手机 · 天气（方案 §5.24）。
 *
 * 真正的价值不在今天几度，而在**关注的城市列表**：
 * 为什么他会关心一座不在的城市（她老家 / 下周出差 / 想去看雪）。
 * 所以这里把 note 抬到大字号，天气本身反而是副标题。
 */

interface Props {
    cities?: PhoneWeatherCity[];
    emptyHint?: string;
}

export default function OfflinePhoneWeather({ cities, emptyHint }: Props) {
    const list = cities || [];
    const current = list.find((item) => item.current) || list[0];

    return (
        <div className="absolute inset-0 bg-gradient-to-b from-sky-400 to-sky-200 flex flex-col text-white">
            {current && (
                <div className="px-5 pt-6 pb-5 text-center">
                    <div className="text-[12px] font-medium text-white/80">{current.city}</div>
                    <div className="mt-1 text-[40px] font-light leading-none">{current.temp || '--'}</div>
                    <div className="mt-1 text-[11px] text-white/90">
                        {[current.condition, current.note].filter(Boolean).join(' · ')}
                    </div>
                </div>
            )}
            <div className="flex-1 overflow-y-auto rounded-t-2xl bg-white/95 px-3 pt-3 text-slate-700">
                <div className="px-1 pb-2 text-[10px] font-bold text-slate-400">关注的城市</div>
                {!list.length && (
                    <div className="p-8 text-center text-[11px] text-slate-400">{emptyHint || '这里还没有内容'}</div>
                )}
                {list.map((item, index) => (
                    <div
                        key={`${item.city}-${index}`}
                        className="flex items-start gap-2 rounded-xl px-2.5 py-2.5 active:bg-slate-50"
                    >
                        <CloudSun className="w-4 h-4 mt-0.5 text-sky-500 shrink-0" weight="duotone" />
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-[12px] font-bold text-slate-800">{item.city}</span>
                                {item.current && (
                                    <span className="rounded bg-sky-50 px-1 py-0.5 text-[9px] text-sky-600">当前</span>
                                )}
                                <span className="ml-auto text-[11px] text-slate-500">
                                    {[item.condition, item.temp].filter(Boolean).join(' ')}
                                </span>
                            </div>
                            {item.note && <div className="mt-0.5 text-[10px] leading-4 text-slate-500">{item.note}</div>}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
