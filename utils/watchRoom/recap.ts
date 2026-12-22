import { mergeSimilarShots } from './visualTimeline';
import type { TimelineLine, WatchRecord } from './types';

const RECAP_WORDS = /(刚才|刚刚|前面|之前|先前|前情|上一段|更早|开头|前面那|前面演|前面讲|讲了什么|演了什么|那个人|这人|他是谁|她是谁|为什么|为啥)/;

export function wantsRecap(text: string): boolean {
    return RECAP_WORDS.test(text);
}

export function fmtRecapClock(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function pickEvenly<T>(items: T[], limit: number): T[] {
    if (items.length <= limit) return items;
    const stride = Math.max(1, Math.ceil(items.length / limit));
    return items.filter((_, i) => i % stride === 0 || i === items.length - 1).slice(-limit);
}

export function buildResumeRecap(
    rec: Pick<WatchRecord, 'at' | 'visual' | 'transcript'>,
    span = 240,
    limit = 6,
): string {
    const at = rec.at || 0;
    if (at < 30) return '';
    const allShots = mergeSimilarShots(
        (rec.visual || []).filter(l => l.text && l.text !== l.sub && l.start <= at),
    );
    const recentShots = allShots.filter(l => l.start >= at - span);
    const shots = recentShots.length ? recentShots : allShots.slice(-limit);
    if (shots.length) {
        const lines = pickEvenly(shots, limit).map(l => `[${fmtRecapClock(l.start)}] ${l.text}`);
        return `你们之前已经看到 ${fmtRecapClock(at)}，上次停下前最后几分钟的画面是（方括号是播放位置，不是现在）：\n${lines.join('\n')}`;
    }
    const allSubs: TimelineLine[] = (rec.transcript || []).filter(l => l.text && l.start <= at);
    const recentSubs = allSubs.filter(l => l.start >= at - span);
    const subs = (recentSubs.length ? recentSubs : allSubs).slice(-4);
    if (!subs.length) return '';
    const lines = subs.map(l => `[${fmtRecapClock(l.start)}] ${l.text}`);
    return `你们之前已经看到 ${fmtRecapClock(at)}，上次停下前最后几句台词是（方括号是播放位置，不是现在）：\n${lines.join('\n')}`;
}
