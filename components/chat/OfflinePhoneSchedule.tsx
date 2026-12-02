import React, { useEffect, useState } from 'react';
import { getDailyScheduleForChar } from '../../utils/dailySchedule';
import { nowInTimeZone } from '../../utils/timezone';

/**
 * 他的手机 · 日程（方案 §5.2 "日历/日程：项目已有日程数据可接"）。
 *
 * 这个 App **不生成** —— 直接读项目已有的当日日程。
 * 和别处一样只读，不在手机里触发生成（否则打开手机又烧一次调用）。
 */

interface Props {
    char?: any;
    charTimeZone?: string;
    emptyHint?: string;
}

interface Slot {
    startTime?: string;
    activity?: string;
    emoji?: string;
    location?: string;
    description?: string;
    innerThought?: string;
}

export default function OfflinePhoneSchedule({ char, charTimeZone, emptyHint }: Props) {
    const [slots, setSlots] = useState<Slot[]>([]);
    const [date, setDate] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        if (!char?.id) {
            setLoading(false);
            return;
        }
        getDailyScheduleForChar(char)
            .then((schedule) => {
                if (cancelled) return;
                setSlots((schedule?.slots || []) as Slot[]);
                setDate(schedule?.date || '');
            })
            .catch(() => { /* 读不到就当今天没安排 */ })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [char?.id]);

    const clock = (() => {
        try {
            const d = nowInTimeZone(charTimeZone);
            return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
        } catch {
            return '';
        }
    })();

    return (
        <div className="absolute inset-0 bg-white flex flex-col">
            <div className="px-4 pt-3 pb-2 border-b border-slate-100">
                <div className="text-[13px] font-bold text-slate-800">今天</div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                    {[date, clock && `现在 ${clock}`].filter(Boolean).join(' · ')}
                </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
                {loading && <div className="p-8 text-center text-[11px] text-slate-400">读取中…</div>}
                {!loading && !slots.length && (
                    <div className="p-8 text-center text-[11px] text-slate-400">{emptyHint || '今天还没有安排'}</div>
                )}
                {slots.map((slot, index) => (
                    <div key={`${slot.startTime}-${index}`} className="flex gap-2.5">
                        <div className="w-10 shrink-0 pt-0.5 text-[10px] font-bold text-slate-400">{slot.startTime}</div>
                        <div className="relative flex-1 pb-3">
                            <span className="absolute left-[-7px] top-1 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {index < slots.length - 1 && <span className="absolute left-[-6.5px] top-3 bottom-0 w-px bg-slate-100" />}
                            <div className="text-[11px] font-medium text-slate-700">
                                {slot.emoji ? `${slot.emoji} ` : ''}{slot.activity || '—'}
                            </div>
                            {(slot.location || slot.description) && (
                                <div className="mt-0.5 text-[10px] leading-4 text-slate-400">
                                    {[slot.location, slot.description].filter(Boolean).join(' · ')}
                                </div>
                            )}
                            {slot.innerThought && (
                                <div className="mt-1 rounded bg-slate-50 px-2 py-1 text-[10px] leading-4 text-slate-500">
                                    {slot.innerThought}
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
