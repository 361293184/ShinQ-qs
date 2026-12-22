import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveTranscript } from './liveTranscript';
import { VisualTimeline, type VisualApi } from './visualTimeline';
import { buildResumeRecap, wantsRecap } from './recap';

const seg = { start: 0, end: 15, blob: new Blob(['wav'], { type: 'audio/wav' }) };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('LiveTranscript', () => {
    it('drops in-flight ASR results after clear', async () => {
        let resolveFetch: (value: any) => void = () => undefined;
        const fetchMock = vi.fn(() => new Promise(resolve => { resolveFetch = resolve; }));
        vi.stubGlobal('fetch', fetchMock);

        const tr = new LiveTranscript();
        (tr as any).apiKey = 'key';
        const seen: any[] = [];
        tr.onLine = line => seen.push(line);

        (tr as any).enqueue(seg);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        tr.clear();
        resolveFetch({ ok: true, status: 200, json: async () => ({ text: '旧片台词' }) });
        await tick();

        expect(tr.lines).toEqual([]);
        expect(seen.filter(l => l.text)).toEqual([]);
        expect(tr.heardUntil).toBe(0);
    });

    it('keeps working after clear', async () => {
        let calls = 0;
        const fetchMock = vi.fn(() => {
            calls++;
            if (calls === 1) return new Promise(() => undefined);
            return Promise.resolve({ ok: true, status: 200, json: async () => ({ text: '新片台词' }) });
        });
        vi.stubGlobal('fetch', fetchMock);

        const tr = new LiveTranscript();
        (tr as any).apiKey = 'key';
        (tr as any).enqueue(seg);
        tr.clear();
        (tr as any).enqueue({ ...seg, start: 15, end: 30 });
        await tick();

        expect(tr.lines.map(l => l.text)).toEqual(['新片台词']);
        expect(tr.heardUntil).toBe(30);
    });

    it('aborts in-flight ASR requests on stop', async () => {
        let signal: AbortSignal | undefined;
        const fetchMock = vi.fn((_url: string, init: RequestInit) => {
            signal = init.signal || undefined;
            return new Promise((_resolve, reject) => {
                init.signal?.addEventListener('abort', () => {
                    const err: any = new Error('aborted');
                    err.name = 'AbortError';
                    reject(err);
                });
            });
        });
        vi.stubGlobal('fetch', fetchMock);

        const tr = new LiveTranscript();
        (tr as any).apiKey = 'key';
        (tr as any).enqueue(seg);
        await Promise.resolve();
        expect(signal?.aborted).toBe(false);
        tr.stop();
        expect(signal?.aborted).toBe(true);
        await tick();
        expect(tr.lines).toEqual([]);
    });

    it('times out a stalled ASR request', async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
                const err: any = new Error('aborted');
                err.name = 'AbortError';
                reject(err);
            });
        }));
        vi.stubGlobal('fetch', fetchMock);

        const tr = new LiveTranscript();
        (tr as any).apiKey = 'key';
        const errors: string[] = [];
        tr.onError = m => errors.push(m);
        (tr as any).enqueue(seg);
        await vi.advanceTimersByTimeAsync(45000);

        expect(errors.some(m => m.includes('超时'))).toBe(true);
        expect(tr.heardUntil).toBe(15);
    });
});

describe('VisualTimeline', () => {
    it('ignores subtitle-only lines when computing parsedUntil', () => {
        const vis = new VisualTimeline();
        vis.lines = [
            { start: 0, end: 2.5, text: '男人坐在沙发上' },
            { start: 2.5, end: 3.3, text: '', sub: '嗯' },
        ];
        expect(vis.parsedUntil).toBe(2.5);
    });

    it('fills a subtitle-only line when a visual frame arrives', () => {
        const vis = new VisualTimeline();
        vis.lines = [
            { start: 0, end: 2.5, text: '男人坐在沙发上' },
            { start: 2.5, end: 3.3, text: '', sub: '嗯' },
        ];
        const gen = (vis as any).gen;
        (vis as any).commitTiles('1: 画面=男人站起来；字幕=等等', [2.5], 2.5, gen);
        expect(vis.lines).toHaveLength(2);
        expect(vis.lines[1].text).toBe('男人站起来');
        expect(vis.lines[1].sub).toBe('等等');
        expect(vis.lines[1].end).toBe(5);
        expect(vis.parsedUntil).toBe(5);
    });

    it('merges similar consecutive visual descriptions when reading', () => {
        const vis = new VisualTimeline();
        vis.lines = [
            { start: 0, end: 2.5, text: '男人坐在沙发上看电视' },
            { start: 2.5, end: 5, text: '男人坐在沙发上看电视，神情紧张' },
            { start: 5, end: 7.5, text: '他站起来走向门口' },
        ];
        expect(vis.recentDesc(7.5, 3)).toBe('男人坐在沙发上看电视，神情紧张 / 他站起来走向门口');
        expect(vis.around(3, 30)).toBe('男人坐在沙发上看电视，神情紧张 / 他站起来走向门口');
        const shots = vis.recentShots(7.5, 14, 4).split('\n');
        expect(shots).toHaveLength(2);
        expect(shots[0]).toContain('男人坐在沙发上看电视，神情紧张');
        expect(shots[1]).toContain('他站起来走向门口');
    });

    it('retries a transient visual error once before succeeding', async () => {
        vi.useFakeTimers();
        const vis = new VisualTimeline();
        const gen = (vis as any).gen;
        const api: VisualApi = { baseUrl: 'https://x', apiKey: 'k', model: 'm' };
        const resolve = vi.fn()
            .mockResolvedValueOnce({ kind: 'error', message: '网络错误' })
            .mockResolvedValueOnce({ kind: 'ok', text: '1: 画面=男人走进房间；字幕=你好' });
        (vis as any).resolveTiles = resolve;

        const p = (vis as any).describeTiles(api, { grid: 'x', bands: null }, [0], 2.5, gen);
        await vi.advanceTimersByTimeAsync(1200);
        await expect(p).resolves.toBe('ok');
        expect(resolve).toHaveBeenCalledTimes(2);
        expect(vis.lines).toHaveLength(1);
        expect(vis.lines[0].text).toBe('男人走进房间');
    });

    it('opens the circuit after consecutive visual errors', async () => {
        vi.useFakeTimers();
        const vis = new VisualTimeline();
        const gen = (vis as any).gen;
        const api: VisualApi = { baseUrl: 'https://x', apiKey: 'k', model: 'm' };
        (vis as any).resolveTiles = vi.fn().mockResolvedValue({ kind: 'error', message: '网络错误' });
        (vis as any).failStreak = 3;
        const errors: string[] = [];
        vis.onError = m => errors.push(m);

        const p = (vis as any).describeTiles(api, { grid: 'x', bands: null }, [0], 2.5, gen);
        await vi.advanceTimersByTimeAsync(1200);
        await vi.advanceTimersByTimeAsync(2400);
        await expect(p).resolves.toBe('error');
        expect((vis as any).runFailed).toBe(true);
        expect(errors.some(m => m.includes('连续失败'))).toBe(true);
    });
});

describe('watch recap', () => {
    it('detects questions about earlier plot', () => {
        expect(wantsRecap('刚才那个男的是谁')).toBe(true);
        expect(wantsRecap('前面讲了什么')).toBe(true);
        expect(wantsRecap('他为什么走了')).toBe(true);
        expect(wantsRecap('这画面真好看')).toBe(false);
    });

    it('builds resume recap from visual lines with time codes', () => {
        const recap = buildResumeRecap({
            at: 300,
            visual: [
                { start: 100, end: 102.5, text: '男人在车站低头看信' },
                { start: 110, end: 112.5, text: '男人在车站低头看信，手在抖' },
                { start: 200, end: 202.5, text: '女人推门走进来' },
                { start: 295, end: 297.5, text: '女人站在窗边' },
            ],
            transcript: [],
        });
        expect(recap).toContain('05:00');
        expect(recap).toContain('男人在车站低头看信，手在抖');
        expect(recap).toContain('女人推门走进来');
        expect(recap).not.toContain('男人在车站低头看信\n');
        expect(recap.split('\n').length).toBeLessThanOrEqual(7);
    });

    it('falls back to transcript when there is no visual description', () => {
        const recap = buildResumeRecap({
            at: 300,
            visual: [{ start: 280, end: 282.5, text: '', sub: '我并不想去' }],
            transcript: [
                { start: 20, end: 35, text: '很久以前的台词' },
                { start: 280, end: 295, text: '我并不想去' },
            ],
        });
        expect(recap).toContain('台词');
        expect(recap).toContain('我并不想去');
        expect(recap).not.toContain('很久以前的台词');
    });

    it('recapShots only returns older visual descriptions within span', () => {
        const vis = new VisualTimeline();
        vis.lines = [
            { start: 100, end: 102.5, text: '太久了' },
            { start: 220, end: 222.5, text: '男人走进咖啡馆' },
            { start: 222.5, end: 225, text: '男人走进咖啡馆，坐下' },
            { start: 500, end: 501, text: '', sub: '只有字幕' },
            { start: 520, end: 522.5, text: '女人在打电话' },
            { start: 590, end: 592.5, text: '最近的画面' },
        ];
        const out = vis.recapShots(600, 14, 400, 12);
        expect(out).toContain('[03:42] 男人走进咖啡馆，坐下');
        expect(out).toContain('[08:40] 女人在打电话');
        expect(out).not.toContain('太久了');
        expect(out).not.toContain('只有字幕');
        expect(out).not.toContain('最近的画面');
    });
});
