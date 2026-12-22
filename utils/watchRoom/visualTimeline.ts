/**
 * 观影室 · 画面时间轴。
 *
 * 台词靠「听」（语音识别），画面靠「看」（视觉模型）。两边都不是聊天时现场发，
 * 而是先把片子转成一串「第几秒画面是什么」的文本，聊天时只取当前时刻附近那几条。
 *
 * 视觉这条默认走拼图：每 2.5 秒抓一帧，4 帧拼成 2×2 发一次请求（10 秒一包）。
 * 视觉 token 按整图像素算，四格只比一格贵一点，等于四帧花一帧的钱；而且她能看到
 * 「先皱眉、然后笑了」这种连续变化，而不是四张孤立的定格。字幕另裁一条竖拼图，
 * 保住字号，硬字幕才读得下来。
 *
 * 这样做的三个理由：重看不花钱；聊天模型不需要支持图片；一部电影的时间轴只有几十 KB。
 * 抽帧走一个独立的隐藏 video 元素，不碰用户正在看的那个，seek 不会打断播放。
 */
import type { TimelineLine } from './types';

// 硬字幕在 480px 宽下笔画会糊成一团，抬到 640 让字能认
const FRAME_WIDTH = 640;
const MAX_INFLIGHT = 4;
/**
 * 抽帧间隔。硬字幕一屏通常停 2～3 秒，3 秒一帧在实测里会漏掉三分之一。
 * 2.5 秒是覆盖率和花费的折中：8 分钟片子约 192 帧、两毛多。
 */
export const FRAME_STEP = 2.5;

/** 一包几帧。2×2 拼图，4 帧正好覆盖 10 秒。 */
export const TILE_SIZE = 4;
/** 拼图包同时在途的请求数。一包两张图，比单帧重，并发压低一档 */
const TILE_INFLIGHT = 2;

/** 字幕带：只裁画面最下方这一截，按原始分辨率放大，专门给模型读字。 */
const BAND_TOP = 0.72;
const BAND_WIDTH = 880;
/** 单张字幕带的高度上限，竖屏片源裁下来会很高，不压一下 token 太贵 */
const BAND_MAX_H = 360;
/** 拼图的字幕带宽度：四张竖着拼，太宽整包 token 会翻倍 */
const TILE_BAND_WIDTH = 880;
/**
 * 四张字幕带的合计高度上限。
 * 竖屏录屏的 28% 裁下来很高，不压的话整包 token 会翻倍；但压太狠字号又不够读。
 * 1100 是实测的折中：1080p 影片的字幕能保住 880 宽，竖屏录屏约 550 宽。
 */
const TILE_BAND_MAX_H = 1100;

/**
 * 硬字幕是没办法从视频里抠出来的，只能靠看图把字读下来。
 * 所以这里明确要求它顺带抄字幕——之前写「只当没看见」是为了不和语音识别打架，
 * 结果在没有语音识别的机器上就成了完全听不到台词。
 */
const PROMPT = `这是影视作品中的一帧。第一张是整帧画面，第二张是同一帧画面下方的放大图，专门用来看字幕。

画面：不超过 24 个汉字，说清在什么地方、有几个人、谁在做什么、穿什么或拿什么。
字幕：把画面上「人物正在说的那句话」原样抄下来（通常在画面下方，也可能做成贴纸浮在中间）；一张台词都没有就写「无」。哪怕只有一个字或两个字的短台词（如「嗯」「啊」「好」「哦」），也要照抄，不要跳过或写成「无」。

这些不是字幕，绝对不要抄：平台水印、账号名（如「抖音号：xxx」）、App 按钮和标签、进度条、标题花字以外的界面文字。
画面描述不要复述字幕内容；字幕那行原样抄，不加引号、不加解释、不要自己补字。`;

/** 整帧过不了内容审核时退到这一档：只给字幕带，不做画面描述。 */
const BAND_ONLY_PROMPT = `这是影视作品画面下方区域的放大图，专门用来看字幕。

字幕：把图里的台词字原样抄下来，一个字都没有就写「无」。哪怕只有一个字或两个字的短台词（如「嗯」「啊」「好」「哦」），也要照抄，不要跳过。
画面：一句话说这块区域能看出什么（谁的衣角、手、桌上的东西），看不出来就写「无」。

不要解释，不要补字。`;

/**
 * 拼图模式的提示词。四帧按 2×2 排，第二张是同样的四段字幕带竖着拼。
 *
 * 编号是画在图上的，不让模型读时间码 —— 它读时间经常读串，时间我们自己按
 * t0 + i × 间隔 贴回去，零成本也不会错。
 */
const tilePrompt = (n: number) => `这是同一部影视作品里连续的 ${n} 帧，画面按 2×2 拼在一起：左上为 1，右上为 2，左下为 3，右下为 4（每一格的左上角有编号）。第二张是这 ${n} 帧画面下方的放大图，纵向排列，顺序与编号一致，专门用来看字幕。

请严格按 ${n} 行输出，每行一个编号，格式：
1: 画面=不超过 18 个汉字，谁在做什么、在哪；字幕=原样抄那一格的台词，没有就写「无」
2: 画面=……；字幕=……

这些不是字幕，绝对不要抄：平台水印、账号名（如「抖音号：xxx」）、App 按钮和标签、进度条、标题花字以外的界面文字。
哪怕只有一个字或两个字的短台词（如「嗯」「啊」「好」「哦」），也要照抄，不要跳过或写成「无」。
画面不要复述字幕；字幕原样抄，不加引号、不加解释、不要自己补字。缺少的格子就不用写。`;

/** 整包过不了内容审核时，只发那四段字幕带。 */
const tileBandPrompt = (n: number) => `这是影视作品画面下方区域的放大图，${n} 段竖着拼在一起，从上到下依次对应第 1 到第 ${n} 帧，专门用来看字幕。

请严格按 ${n} 行输出，每行一个编号，格式：
1: 字幕=原样抄这一段的台词，没有就写「无」
2: 字幕=……

画面：只用一句话说这些区域能看出什么（衣角、手、桌上的东西），看不出来就写「无」。
哪怕只有一个字或两个字的短台词（如「嗯」「啊」「好」「哦」），也要照抄，不要跳过或写成「无」。
不要解释，不要补字，不要抄水印和账号名。`;

/** 暂停定格那一帧的识别结果。desc 是画面，sub 是这一帧的字幕。 */
export type PausedShot = { at: number; desc: string; sub: string };

/** 一次视觉请求的结果。multi 表示「这条通道不收多图」，调用方要去掉字幕带重发。 */
type AskResult =
    | { ok: true; text: string }
    | { ok: false; sensitive: boolean; message: string; multi?: boolean; timeout?: boolean };

export type VisualRunState = 'running' | 'done' | 'failed' | 'blocked';

const MAX_CONSECUTIVE_ERRORS = 4;
const RETRY_DELAYS = [1200, 2400];

function normalizedShot(s: string): string {
    return s.replace(/[\s，。！？；、,.!?;:"'“”‘’（）()【】\[\]…—-]/g, '');
}

function similarShot(a: string, b: string): boolean {
    const x = normalizedShot(a);
    const y = normalizedShot(b);
    if (!x || !y) return false;
    if (x === y) return true;
    if (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x))) return true;
    if (Math.min(x.length, y.length) < 4) return false;
    const grams = (s: string) => {
        const out = new Map<string, number>();
        for (let i = 0; i < s.length - 1; i++) {
            const g = s.slice(i, i + 2);
            out.set(g, (out.get(g) || 0) + 1);
        }
        return out;
    };
    const ga = grams(x);
    const gb = grams(y);
    let hit = 0;
    let total = 0;
    for (const [g, n] of ga) {
        total += n;
        hit += Math.min(n, gb.get(g) || 0);
    }
    for (const [, n] of gb) total += n;
    return total > 0 && (hit * 2) / total >= 0.75;
}

export function mergeSimilarShots(lines: TimelineLine[]): TimelineLine[] {
    const kept: TimelineLine[] = [];
    for (const l of lines) {
        const prev = kept[kept.length - 1];
        if (prev && prev.text && similarShot(prev.text, l.text)) {
            if (l.text.length >= prev.text.length) kept[kept.length - 1] = l;
            continue;
        }
        kept.push(l);
    }
    return kept;
}

export type VisualApi = {
    baseUrl: string;
    apiKey: string;
    model: string;
    /** 各家官方接口的额外参数（思考强度、输出上限等），由调用方按 provider 给 */
    extraBody?: Record<string, unknown>;
    /**
     * 主通道被内容审核挡住时改走这个。
     * 官方视觉接口对真人画面审得严（影视剧、美妆、皮肤大面积入镜都可能被判 new_sensitive），
     * 备用一般填中转站的识图模型，同样是 OpenAI 兼容格式。
     */
    fallback?: VisualApi;
};

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

/** 解析模型输出的两行。它偶尔不按格式来，那就整段当画面描述。 */
function parseShot(raw: string): { desc: string; sub: string } {
    const text = String(raw || '').replace(/\r/g, '');
    const pick = (label: string) => {
        // 冒号、等号都认：拼图模式用「画面=……；字幕=……」，单帧模式用「画面：……」
        const m = text.match(new RegExp(`${label}\\s*[：:=]\\s*([^\\n]*)`));
        return (m?.[1] || '').trim();
    };
    let desc = pick('画面');
    let sub = pick('字幕');
    const clean = (v: string) => v.replace(/^["「『]|["」』]$/g, '').trim();
    const empty = (v: string) => /^(无|没有|none|n\/?a|-{1,2}|（无）|\(无\)|暂无)$/i.test(v);
    desc = clean(desc);
    sub = clean(sub);
    // 模型有时把两行挤成一行，画面描述会把「字幕：」一起吞进来
    desc = desc.replace(/\s*字幕\s*[：:=].*$/, '').trim();
    // 拼图一行里可能写成「画面=……；字幕=……」，顺手把行尾分号去掉
    desc = desc.replace(/[；;，,]\s*$/, '').trim();
    sub = sub.replace(/[；;]\s*$/, '').trim();
    if (empty(sub)) sub = '';
    if (empty(desc)) desc = '';
    if (!desc && !sub) desc = text.replace(/\s+/g, ' ').trim();
    return { desc: desc.slice(0, 70), sub: sub.slice(0, 90) };
}

/**
 * 拆拼图的输出。按「1:」「2：」这类编号切块，逐块交给 parseShot。
 *
 * 不能靠换行猜：模型常把四格写成两行，也可能一行写完整包。编号在图上是画好的，
 * 所以以编号为准；少写一格就留空，绝不拿相邻格的内容顶上去。
 */
function parseTiles(raw: string, count: number): Array<{ desc: string; sub: string } | null> {
    const out: Array<{ desc: string; sub: string } | null> = new Array(count).fill(null);
    const collect = (text: string): number => {
        const parts = text.split(/(?:^|\n)\s*([1-9])\s*[.、:：)）]\s*/);
        let found = 0;
        for (let i = 1; i < parts.length; i += 2) {
            const n = Number(parts[i]);
            const body = parts[i + 1] || '';
            if (!n || n > count || !body.trim()) continue;
            const shot = parseShot(body);
            if (!shot.desc && !shot.sub) continue;
            out[n - 1] = shot;
            found++;
        }
        return found;
    };

    let text = String(raw || '').replace(/\r/g, '');
    let found = collect(text);
    // 全挤在一行里时，按「空格 + 编号 + 冒号」切一遍再试
    if (found < 2 && count > 1) {
        text = text.replace(/\s+(?=[1-9]\s*[:：])/g, '\n');
        found = collect(text);
    }
    // 一个编号都没有：整段当第一格，别把整包丢了
    if (found === 0) {
        const shot = parseShot(String(raw || ''));
        if (shot.desc || shot.sub) out[0] = shot;
    }
    return out;
}

export class VisualTimeline {
    lines: TimelineLine[] = [];
    onLine?: (line: TimelineLine) => void;
    onProgress?: (done: number, total: number) => void;
    onRunState?: (state: VisualRunState) => void;
    onError?: (message: string) => void;
    /** 画面彻底看不了时通知一次（内容审核），界面据此把状态改成「只听声音」 */
    onBlocked?: (reason: string) => void;
    /** 通道降级：'model' 换备用模型，'band' 整帧过不了审、只剩字幕带 */
    onFallback?: (why: 'model' | 'band') => void;

    private video: HTMLVideoElement | null = null;
    private canvas: HTMLCanvasElement | null = null;
    /** 定格帧单独一张画布：时间轴那边随时在改自己的尺寸，别互相踩 */
    private liveCanvas: HTMLCanvasElement | null = null;
    private stopped = false;
    private done = 0;
    private total = 0;
    private failStreak = 0;
    private runFailed = false;
    private runChain: Promise<unknown> = Promise.resolve();
    /** 换片时递增，用来丢弃上一部还在路上的描述请求 */
    private gen = 0;
    /** 主通道已被审核挡住，后续直接走备用，别每帧都白打一次 */
    private useFallback = false;
    /** 整帧被审核挡住后，退成「只看字幕带」：画面没了，至少台词还在 */
    private subOnly = false;
    private visualOff = false;
    /** 有的中转不支持一条消息里放两张图，撞到一次就固定发单图 */
    private twoImages = true;
    /**
     * 拼图模式：每 4 帧（10 秒）拼一张 2×2，一次请求看四格。
     *
     * 视觉 token 是按整图像素算的，四格拼起来只比一帧贵一点，等于四帧花一帧的钱；
     * 而且她第一次能看到「先皱眉、然后笑了」这种连续变化，而不是四张孤立的定格。
     * 灰度开关：设置成 false 就退回逐帧，行为和以前完全一致。
     */
    tileMode = true;
    /** 在途请求，退出观影室时一起掐掉，免得关掉页面还在往回打 422 */
    private aborts = new Set<AbortController>();
    /**
     * 抓帧互斥。后台解析和暂停补扫共用同一个隐藏 video，
     * 两边同时 seek 会把对方的帧抓错位（seek 完还没 drawImage，另一边又 seek 走了）。
     * 锁的粒度是「seek + 画到画布」这一整段，不是单次 seek。
     */
    private grabChain: Promise<unknown> = Promise.resolve();
    /** 暂停补扫的在途任务：发送前最多等它一会儿，别让人干等着 */
    private rescanJob: Promise<number> | null = null;
    /** 暂停定格的识别结果，按整秒缓存：同一个画面连问几句只花一次钱 */
    private frozenCache = new Map<number, PausedShot>();
    private frozenPending = new Map<number, Promise<PausedShot | null>>();

    /** 这条时间轴是不是已经彻底停工（审核拦截） */
    get blocked(): boolean {
        return this.visualOff;
    }

    get ready(): boolean {
        return !!this.video;
    }

    /** 挂上片源并等它能 seek。返回片长（秒），拿不到就用调用方给的兜底值。 */
    async prepare(url: string, fallbackDuration = 0): Promise<number> {
        this.disposeVideo();
        this.stopped = false;

        const v = document.createElement('video');
        v.src = url;
        v.muted = true;
        v.playsInline = true;
        v.preload = 'auto';
        this.video = v;

        return new Promise<number>(resolve => {
            let settled = false;
            const finish = (value: number) => {
                if (settled) return;
                settled = true;
                v.removeEventListener('loadedmetadata', onMeta);
                resolve(value);
            };
            const onMeta = () => {
                const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : fallbackDuration;
                finish(d);
            };
            v.addEventListener('loadedmetadata', onMeta, { once: true });
            v.addEventListener('error', () => finish(fallbackDuration), { once: true });
            // 某些录屏文件元数据迟迟不触发，兜底别让界面一直转
            setTimeout(() => finish(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : fallbackDuration), 8000);
            if (v.readyState >= 1) onMeta();
        });
    }

    /** 把已存下来的时间轴接回来，重看时不用再解析。 */
    restore(lines: TimelineLine[]) {
        this.lines = [...lines].sort((a, b) => a.start - b.start);
    }

    clear() {
        this.lines = [];
        this.gen++;
        // 换片重置：上一部被审核挡住不代表这一部也不行
        this.useFallback = false;
        this.subOnly = false;
        this.visualOff = false;
        this.failStreak = 0;
        this.runFailed = false;
        this.frozenCache.clear();
        this.frozenPending.clear();
        this.abortAll();
    }

    /** 解析 [from, to) 这段。已经有的点会跳过，所以可以分多次调用（先 2 分钟，再补剩下的）。 */
    async run(from: number, to: number, api: VisualApi, step = FRAME_STEP) {
        const gen = this.gen;
        const job = () => {
            if (!this.alive(gen) || this.visualOff) return Promise.resolve();
            return this.tileMode
                ? this.runTiles(from, to, api, step, gen)
                : this.runSingle(from, to, api, step, gen);
        };
        const p = this.runChain.then(job, job);
        this.runChain = p.then(() => undefined, () => undefined);
        return p;
    }

    private alive(gen: number): boolean {
        return !this.stopped && gen === this.gen;
    }

    private noteFailure(gen: number, message?: string) {
        if (gen !== this.gen) return;
        this.failStreak++;
        const broke = this.failStreak >= MAX_CONSECUTIVE_ERRORS;
        if (broke) this.runFailed = true;
        if (message) this.onError?.(message);
        if (broke) this.onError?.('画面理解连续失败，后面的画面先跳过，下次续看会接着补');
    }

    /** 逐帧解析。拼图模式关掉时走这条，和以前完全一样。 */
    private async runSingle(from: number, to: number, api: VisualApi, step: number, gen: number) {
        const v = this.video;
        if (!v || !api.apiKey || !api.model || this.visualOff || !this.alive(gen)) return;

        const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : to;
        const end = Math.min(to, duration);
        const stamps: number[] = [];
        for (let t = Math.max(0, from); t < end - step / 2; t += step) {
            // 只认「有画面描述」的行：暂停补扫插进来的行只有字幕（text 为空），
            // 不能因为它占了这个时间点，就把画面的抽帧跳过去。
            if (this.lines.some(l => l.text && Math.abs(l.start - t) < step / 2)) continue;
            stamps.push(t);
        }
        if (!this.alive(gen)) return;
        if (!stamps.length) { this.onRunState?.('done'); return; }

        this.failStreak = 0;
        this.runFailed = false;
        this.total = stamps.length;
        this.done = 0;
        this.onRunState?.('running');
        this.onProgress?.(0, this.total);

        /** 第一帧先单独跑一遍，确认这条通道能过审核，再放开并发。
         *  否则一次甩出四五帧，它们几乎同时被拒，日志里就是一片 422。 */
        let warmed = false;
        let inflight = 0;
        const tasks: Promise<unknown>[] = [];
        try {
            for (const t of stamps) {
                if (!this.alive(gen) || this.visualOff || this.runFailed) break;
                while (inflight >= MAX_INFLIGHT && this.alive(gen) && !this.visualOff && !this.runFailed) await sleep(120);
                if (!this.alive(gen) || this.visualOff || this.runFailed) break;

                const shot = await this.grab(v, t);
                if (!this.alive(gen) || this.visualOff || this.runFailed) break;
                if (!shot) {
                    this.done++;
                    this.onProgress?.(this.done, this.total);
                    continue;
                }

                if (!warmed) {
                    warmed = true;
                    const r = await this.describe(api, shot, t, step, gen);
                    if (!this.alive(gen)) break;
                    this.done++;
                    this.onProgress?.(this.done, this.total);
                    if (r === 'error') {
                        if (!this.runFailed) {
                            this.runFailed = true;
                            this.onError?.('画面理解暂时失败，后面的画面先停下，下次续看会接着补');
                        }
                        break;
                    }
                    if (r === 'sensitive' || this.visualOff) break;
                    continue;
                }

                inflight++;
                const task = this.describe(api, shot, t, step, gen).finally(() => {
                    inflight--;
                    this.done++;
                    if (this.alive(gen)) this.onProgress?.(this.done, this.total);
                });
                tasks.push(task);
            }
            await Promise.all(tasks);
        } finally {
            if (gen === this.gen && !this.stopped) {
                if (this.visualOff) this.onRunState?.('blocked');
                else this.onRunState?.(this.runFailed ? 'failed' : 'done');
            }
        }
    }

    /**
     * 拼图解析：每 4 帧拼一包发一次请求。
     *
     * 抽帧密度不变（还是 2.5 秒一帧），变的只是「攒 4 帧发一次」，
     * 所以字幕的采样密度没降，台词不会因为拼图更容易漏。
     */
    private async runTiles(from: number, to: number, api: VisualApi, step: number, gen: number) {
        const v = this.video;
        if (!v || !api.apiKey || !api.model || this.visualOff || !this.alive(gen)) return;

        const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : to;
        const end = Math.min(to, duration);
        const stamps: number[] = [];
        for (let t = Math.max(0, from); t < end - step / 2; t += step) {
            // 只认「有画面描述」的行：暂停补扫插进来的行只有字幕（text 为空），
            // 不能因为它占了这个时间点，就把画面的抽帧跳过去。
            if (this.lines.some(l => l.text && Math.abs(l.start - t) < step / 2)) continue;
            stamps.push(t);
        }
        if (!this.alive(gen)) return;
        if (!stamps.length) { this.onRunState?.('done'); return; }

        // 每 4 帧一包。中间有断档（续播跳过来的）就另起一包，
        // 免得把相隔十分钟的两帧拼进同一张图，模型讲成一个场景。
        const groups: number[][] = [];
        let cur: number[] = [];
        for (const t of stamps) {
            const gap = cur.length ? t - cur[cur.length - 1] : 0;
            if (cur.length && (gap > step * 1.5 || cur.length >= TILE_SIZE)) {
                groups.push(cur);
                cur = [];
            }
            cur.push(t);
        }
        if (cur.length) groups.push(cur);

        this.failStreak = 0;
        this.runFailed = false;
        this.total = groups.length;
        this.done = 0;
        this.onRunState?.('running');
        this.onProgress?.(0, this.total);

        let warmed = false;
        let inflight = 0;
        const tasks: Promise<unknown>[] = [];
        try {
            for (const g of groups) {
                if (!this.alive(gen) || this.visualOff || this.runFailed) break;
                while (inflight >= TILE_INFLIGHT && this.alive(gen) && !this.visualOff && !this.runFailed) await sleep(120);
                if (!this.alive(gen) || this.visualOff || this.runFailed) break;

                const pack = await this.grabGroup(v, g);
                if (!this.alive(gen) || this.visualOff || this.runFailed) break;
                if (!pack) {
                    this.done++;
                    this.onProgress?.(this.done, this.total);
                    continue;
                }

                if (!warmed) {
                    warmed = true;
                    const r = await this.describeTiles(api, pack, g, step, gen);
                    if (!this.alive(gen)) break;
                    this.done++;
                    this.onProgress?.(this.done, this.total);
                    if (r === 'error') {
                        if (!this.runFailed) {
                            this.runFailed = true;
                            this.onError?.('画面理解暂时失败，后面的画面先停下，下次续看会接着补');
                        }
                        break;
                    }
                    if (r === 'sensitive' || this.visualOff) break;
                    continue;
                }

                inflight++;
                const task = this.describeTiles(api, pack, g, step, gen).finally(() => {
                    inflight--;
                    this.done++;
                    if (this.alive(gen)) this.onProgress?.(this.done, this.total);
                });
                tasks.push(task);
            }
            await Promise.all(tasks);
        } finally {
            if (gen === this.gen && !this.stopped) {
                if (this.visualOff) this.onRunState?.('blocked');
                else this.onRunState?.(this.runFailed ? 'failed' : 'done');
            }
        }
    }

    /** 取当前位置前后一段的画面描述。 */
    around(at: number, span = 30): string {
        return mergeSimilarShots(
            this.lines.filter(l => l.text && l.end >= at - span && l.start <= at + span),
        )
            .map(l => l.text)
            .join(' / ');
    }

    /**
     * 取画面下方读到的字幕。硬字幕只能靠看图，所以这也是台词的一条来源。
     * 相邻几帧常常是同一句，去个重；只取最近几条，别把一分钟的字幕全塞进上下文。
     */
    subsAround(at: number, back = 75, ahead = 5, limit = 8): string {
        const hits = this.lines.filter(l => l.sub && l.end >= at - back && l.start <= at + ahead);
        const subs = hits.map(l => l.sub!).filter(Boolean);
        // 一句字幕常横跨两三帧，逐帧抄下来会重复。按「开头重合度」合并，
        // 留信息更全的那条；否则她会对着同一句话念三遍。
        const kept: string[] = [];
        for (const s of subs) {
            const prev = kept[kept.length - 1];
            if (prev) {
                if (prev === s) continue;
                let i = 0;
                while (i < prev.length && i < s.length && prev[i] === s[i]) i++;
                if (i / Math.min(prev.length, s.length) >= 0.5) {
                    if (s.length > prev.length) kept[kept.length - 1] = s;
                    continue;
                }
            }
            kept.push(s);
        }
        return kept.slice(-limit).join(' / ');
    }

    /**
     * 带时间码的字幕行，给「此刻前后」那段上下文用。
     * 没有时间码，她看到的就是一堆话；有了才知道哪句是刚说的、哪句是三分钟前的。
     *
     * 窗口和条数都放宽过：以前只给最近 60 秒、最多 6 句，而电影一分钟常有
     * 8～15 句台词，等于每轮都在末尾硬砍掉两三句——用户说的「字幕不完整」就是这里。
     */
    subsLines(at: number, back = 90, ahead = 3, limit = 20): string {
        const hits = this.lines.filter(l => l.sub && l.end >= at - back && l.start <= at + ahead);
        // 同一句常横跨两三帧，只按「一句是另一句的开头」合并（打字机效果、整句重复）。
        // 以前是开头重合一半就算同一句，短句会被误杀：「我不知道」和「我不想去」
        // 前两个字一样，后半句就整句没了。宁可留一条重复，也不能吞台词。
        const kept: TimelineLine[] = [];
        for (const l of hits) {
            const prev = kept[kept.length - 1];
            const cur = l.sub!;
            if (prev?.sub) {
                const a = prev.sub;
                if (a === cur) continue;
                if (cur.startsWith(a)) { kept[kept.length - 1] = l; continue; }
                if (a.startsWith(cur)) continue;
            }
            kept.push(l);
        }
        return kept.slice(-limit)
            .map(l => `[${fmt(l.start)}-${fmt(l.end)}] ${l.sub}`)
            .join('\n');
    }

    /** 最近几条画面描述，够交代「现在在哪、在干什么」就行。 */
    recentDesc(at: number, limit = 3): string {
        return mergeSimilarShots(
            this.lines.filter(l => l.text && l.start <= at + 5 && l.end >= at - 30),
        )
            .slice(-limit)
            .map(l => l.text)
            .join(' / ');
    }

    /**
     * 定格之前那几帧的画面，带时间码，按顺序排。
     *
     * 拼图是一包四格读的，四格之间本来就有先后（先坐下、再递纸、最后抬眼）。
     * 但如果只把「定格那一帧」丢给她，她就只知道最后一格，前面怎么走到这一步的全丢了，
     * 聊起来只能干巴巴描述一个静止画面。这里把最近这一包按时间摊开给她。
     *
     * 只认画面描述：text 和 sub 相同的行是从字幕顶上来的，别把台词又当画面说一遍。
     */
    recentShots(at: number, back = 14, limit = 4): string {
        return mergeSimilarShots(
            this.lines.filter(l => l.text && l.text !== l.sub && l.start < at - 0.4 && l.start >= at - back),
        )
            .slice(-limit)
            .map(l => `[${fmt(l.start)}] ${l.text}`)
            .join('\n');
    }

    recapShots(at: number, back = 14, span = 600, limit = 12): string {
        const kept = mergeSimilarShots(
            this.lines.filter(l => l.text && l.text !== l.sub && l.start <= at - back && l.start >= at - span),
        );
        if (!kept.length) return '';
        const stride = Math.max(1, Math.ceil(kept.length / limit));
        const picked = kept.filter((_, i) => i % stride === 0 || i === kept.length - 1).slice(-limit);
        return picked.map(l => `[${fmt(l.start)}] ${l.text}`).join('\n');
    }

    get parsedUntil(): number {
        let max = 0;
        for (const l of this.lines) {
            if (!l.text) continue;
            if (l.end > max) max = l.end;
        }
        return max;
    }

    stop() {
        this.stopped = true;
        this.abortAll();
    }

    /** 掐掉所有在途请求，退出应用时别让它们继续往回打失败日志。 */
    private abortAll() {
        for (const ac of this.aborts) {
            try { ac.abort(); } catch { /* 已结束 */ }
        }
        this.aborts.clear();
    }

    dispose() {
        this.stop();
        this.disposeVideo();
        this.canvas = null;
    }

    private disposeVideo() {
        const v = this.video;
        this.video = null;
        if (!v) return;
        try { v.pause(); } catch { /* 没在播 */ }
        v.removeAttribute('src');
        try { v.load(); } catch { /* 释放解码器 */ }
    }

    /** 所有抓帧排成一队，一个画完再轮到下一个。 */
    private withGrabLock<T>(fn: () => Promise<T>): Promise<T> {
        const p = this.grabChain.then(fn, fn);
        this.grabChain = p.then(() => undefined, () => undefined);
        return p;
    }

    private seek(v: HTMLVideoElement, t: number): Promise<void> {
        if (Math.abs(v.currentTime - t) < 0.05 && v.readyState >= 2) return Promise.resolve();
        return new Promise<void>(resolve => {
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                v.removeEventListener('seeked', finish);
                resolve();
            };
            v.addEventListener('seeked', finish);
            // 关键帧稀疏的文件偶尔不触发 seeked，别在这儿卡死
            setTimeout(finish, 3000);
            try { v.currentTime = t; } catch { finish(); }
        });
    }

    /**
     * 抽一帧，出两张图：
     * - full：整帧缩到 640，用来看「在哪儿、在干嘛」
     * - band：只裁画面最下方一截，按原分辨率出，用来看字幕
     *
     * 字幕之所以读不准，很大一部分原因是整帧缩到 640 时那行小字已经糊了。
     * 单独裁一块出来不缩小，等于把字摆在模型眼前。
     */
    private grab(v: HTMLVideoElement, t: number): Promise<{ full: string; band: string | null } | null> {
        return this.withGrabLock(() => this.grabNow(v, t));
    }

    private async grabNow(
        v: HTMLVideoElement,
        t: number,
    ): Promise<{ full: string; band: string | null } | null> {
        try {
            await this.seek(v, t);
            const c = this.canvas || (this.canvas = document.createElement('canvas'));
            const vw = v.videoWidth || 720;
            const vh = v.videoHeight || 1280;
            const ctx = c.getContext('2d');
            if (!ctx) return null;

            const w = FRAME_WIDTH;
            const h = Math.max(2, Math.round(w * vh / vw));
            c.width = w;
            c.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const full = await this.toDataUrl(c);
            if (!full) return null;

            const top = Math.round(vh * BAND_TOP);
            const bandH = vh - top;
            if (bandH < 8) return { full, band: null };
            const scale = Math.min(1, BAND_WIDTH / vw, BAND_MAX_H / bandH);
            const bw = Math.max(2, Math.round(vw * scale));
            const bh = Math.max(2, Math.round(bandH * scale));
            c.width = bw;
            c.height = bh;
            ctx.drawImage(v, 0, top, vw, bandH, 0, 0, bw, bh);
            const band = await this.toDataUrl(c);
            return { full, band };
        } catch {
            return null;
        }
    }

    /**
     * 只抓字幕带。暂停补扫一次要看十几帧，整帧图对补扫没用（那是画面描述的路），
     * 少生成一张 640 宽的 JPEG，一轮能省下一半编码时间。
     */
    private grabBand(v: HTMLVideoElement, t: number): Promise<string | null> {
        return this.withGrabLock(() => this.grabBandNow(v, t));
    }

    private async grabBandNow(v: HTMLVideoElement, t: number): Promise<string | null> {
        try {
            await this.seek(v, t);
            const c = this.canvas || (this.canvas = document.createElement('canvas'));
            const vw = v.videoWidth || 720;
            const vh = v.videoHeight || 1280;
            const ctx = c.getContext('2d');
            if (!ctx) return null;
            const top = Math.round(vh * BAND_TOP);
            const bandH = vh - top;
            if (bandH < 8) return null;
            const scale = Math.min(1, BAND_WIDTH / vw, BAND_MAX_H / bandH);
            const bw = Math.max(2, Math.round(vw * scale));
            const bh = Math.max(2, Math.round(bandH * scale));
            c.width = bw;
            c.height = bh;
            ctx.drawImage(v, 0, top, vw, bandH, 0, 0, bw, bh);
            return await this.toDataUrl(c);
        } catch {
            return null;
        }
    }

    /**
     *
     * 直接往两张画布上画，不生成中间图：省一次 JPEG 往返，也少一次画质损失。
     * 整图控制在约 1170 token（和原来单帧差不多），所以四帧等于一帧的钱。
     */
    private grabGroup(
        v: HTMLVideoElement,
        stamps: number[],
    ): Promise<{ grid: string; bands: string | null } | null> {
        return this.withGrabLock(() => this.grabGroupNow(v, stamps));
    }

    private async grabGroupNow(
        v: HTMLVideoElement,
        stamps: number[],
    ): Promise<{ grid: string; bands: string | null } | null> {
        try {
            const n = stamps.length;
            if (!n) return null;
            const vw = v.videoWidth || 720;
            const vh = v.videoHeight || 1280;
            const portrait = vh > vw;

            // 单格 360（竖屏）/ 640（横屏）宽，拼完约 720×1280 或 1280×720
            const cellW = portrait ? 360 : 640;
            const cellH = Math.max(2, Math.round(cellW * vh / vw));

            const grid = document.createElement('canvas');
            grid.width = cellW * 2;
            grid.height = cellH * 2;
            const gctx = grid.getContext('2d');
            if (!gctx) return null;
            gctx.fillStyle = '#000';
            gctx.fillRect(0, 0, grid.width, grid.height);

            // 字幕带：四段等高，竖着拼。总高度超了就整体缩，别让 token 翻倍
            const top = Math.round(vh * BAND_TOP);
            const bandH = vh - top;
            let bandCanvas: HTMLCanvasElement | null = null;
            let bctx: CanvasRenderingContext2D | null = null;
            let bandW = 0;
            let bandCellH = 0;
            if (bandH >= 8) {
                bandW = TILE_BAND_WIDTH;
                bandCellH = Math.max(2, Math.round(bandH * bandW / vw));
                const cap = Math.floor(TILE_BAND_MAX_H / n);
                if (bandCellH > cap && cap > 8) {
                    bandCellH = cap;
                    bandW = Math.max(2, Math.round(vw * bandCellH / bandH));
                }
                bandCanvas = document.createElement('canvas');
                bandCanvas.width = bandW;
                bandCanvas.height = bandCellH * n;
                bctx = bandCanvas.getContext('2d');
                if (bctx) {
                    bctx.fillStyle = '#000';
                    bctx.fillRect(0, 0, bandCanvas.width, bandCanvas.height);
                }
            }

            for (let i = 0; i < n; i++) {
                await this.seek(v, stamps[i]);
                const col = i % 2;
                const row = Math.floor(i / 2);
                gctx.drawImage(v, 0, 0, vw, vh, col * cellW, row * cellH, cellW, cellH);
                this.badge(gctx, String(i + 1), col * cellW, row * cellH, cellW, cellH);
                if (bctx && bandCanvas) {
                    bctx.drawImage(v, 0, top, vw, bandH, 0, i * bandCellH, bandW, bandCellH);
                }
            }

            const gridUrl = await this.toDataUrl(grid);
            if (!gridUrl) return null;
            const bandsUrl = bandCanvas ? await this.toDataUrl(bandCanvas) : null;
            return { grid: gridUrl, bands: bandsUrl };
        } catch {
            return null;
        }
    }

    /** 在格子左上角画编号。画在图上比让模型读时间码可靠，时间我们自己贴回去。 */
    private badge(
        ctx: CanvasRenderingContext2D,
        text: string,
        x: number, y: number, w: number, h: number,
    ) {
        const size = Math.max(12, Math.round(Math.min(w, h) * 0.062));
        const bw = Math.round(size * 1.8);
        const bh = Math.round(size * 1.55);
        const bx = x + 7;
        const by = y + 7;
        const r = Math.round(size * 0.32);
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,.62)';
        ctx.beginPath();
        ctx.moveTo(bx + r, by);
        ctx.arcTo(bx + bw, by, bx + bw, by + bh, r);
        ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
        ctx.arcTo(bx, by + bh, bx, by, r);
        ctx.arcTo(bx, by, bx + bw, by, r);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `600 ${size}px system-ui,-apple-system,sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + bw / 2, by + bh / 2 + 1);
        ctx.restore();
    }

    private toDataUrl(c: HTMLCanvasElement): Promise<string | null> {
        return new Promise(resolve => {
            c.toBlob(blob => {
                if (!blob) return resolve(null);
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(blob);
            }, 'image/jpeg', 0.82);
        });
    }

    private async describe(
        api: VisualApi,
        frames: { full: string; band: string | null },
        at: number,
        step: number,
        gen: number,
    ): Promise<'ok' | 'sensitive' | 'error'> {
        if (this.visualOff || !this.alive(gen)) return 'error';

        for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
            if (this.visualOff || !this.alive(gen)) return 'error';
            const r = await this.resolveOnce(api, frames, at, true);
            if (!this.alive(gen)) return 'error';
            if (r.kind === 'ok') {
                this.commit(r.text, at, step, gen);
                this.failStreak = 0;
                return 'ok';
            }
            if (r.kind === 'sensitive') {
                if (!this.visualOff) {
                    this.visualOff = true;
                    this.onBlocked?.('这一部的画面被内容审核挡得死死的，只能先当没看见');
                    this.onRunState?.('blocked');
                }
                return 'sensitive';
            }
            if (r.timeout || attempt === RETRY_DELAYS.length) {
                this.noteFailure(gen, r.message);
                return 'error';
            }
            await sleep(RETRY_DELAYS[attempt]);
        }
        return 'error';
    }

    private async describeTiles(
        api: VisualApi,
        pack: { grid: string; bands: string | null },
        stamps: number[],
        step: number,
        gen: number,
    ): Promise<'ok' | 'sensitive' | 'error'> {
        if (this.visualOff || !this.alive(gen)) return 'error';

        for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
            if (this.visualOff || !this.alive(gen)) return 'error';
            const r = await this.resolveTiles(api, pack, stamps[0], stamps.length);
            if (!this.alive(gen)) return 'error';
            if (r.kind === 'ok') {
                this.commitTiles(r.text, stamps, step, gen);
                this.failStreak = 0;
                return 'ok';
            }
            if (r.kind === 'sensitive') {
                if (!this.visualOff) {
                    this.visualOff = true;
                    this.onBlocked?.('这一部的画面被内容审核挡得死死的，只能先当没看见');
                    this.onRunState?.('blocked');
                }
                return 'sensitive';
            }
            if (r.timeout || attempt === RETRY_DELAYS.length) {
                this.noteFailure(gen, r.message);
                return 'error';
            }
            await sleep(RETRY_DELAYS[attempt]);
        }
        return 'error';
    }

    /**
     * 走一遍通道链，拿一段描述文本，不写时间轴。
     *
     * 顺序：主通道 → 主通道被审核挡过就固定走备用 → 两条都不收整帧就退成
     * 「只发字幕带」。字幕带是黑底白字，几乎不会触发审核，而台词恰恰是
     * 用户最在意的部分。
     *
     * 单帧和拼图各自只需要提供「怎么发这一次请求」，链逻辑共用，不会各写一份漂移。
     */
    private async resolveChain(
        api: VisualApi,
        attempt: (target: VisualApi, bandOnly: boolean) => Promise<AskResult>,
        canBand: boolean,
    ): Promise<{ kind: 'ok'; text: string } | { kind: 'sensitive' } | { kind: 'error'; message?: string; timeout?: boolean }> {
        // 已经被审核挡过的，直接走备用，不再先失败一次
        const first = this.useFallback && api.fallback ? api.fallback : api;
        const queue: VisualApi[] = [first];
        if (first === api && api.fallback) queue.push(api.fallback);

        for (let i = 0; i < queue.length; i++) {
            const target = queue[i];
            const r = await attempt(target, this.subOnly);
            if (r.ok) return { kind: 'ok', text: r.text };
            // 网络错误、超时不值得换通道重试，留给下一次
            if (!r.sensitive) {
                return { kind: 'error', message: r.message, timeout: r.timeout };
            }
            // 主通道被内容审核挡住：以后固定走备用
            if (i === 0 && target === api && api.fallback) {
                this.useFallback = true;
                this.onFallback?.('model');
                continue;
            }
            break;
        }

        if (canBand && !this.subOnly) {
            this.subOnly = true;
            this.onFallback?.('band');
            const target = this.useFallback && api.fallback ? api.fallback : api;
            const r = await attempt(target, true);
            if (r.ok) return { kind: 'ok', text: r.text };
            return r.sensitive ? { kind: 'sensitive' } : { kind: 'error', message: r.message, timeout: r.timeout };
        }
        return { kind: 'sensitive' };
    }

    private resolveOnce(
        api: VisualApi,
        frames: { full: string; band: string | null },
        at: number,
        bandFallback: boolean,
    ) {
        return this.resolveChain(
            api,
            (target, bandOnly) => this.ask(target, frames, at, bandOnly),
            bandFallback && !!frames.band,
        );
    }

    private resolveTiles(
        api: VisualApi,
        pack: { grid: string; bands: string | null },
        at: number,
        count: number,
    ) {
        return this.resolveChain(
            api,
            (target, bandOnly) => this.askTiles(target, pack, at, count, bandOnly),
            !!pack.bands,
        );
    }

    /**
     * 暂停定格：直接从「正在看的那个 video」取画面，抓整帧 + 字幕带，读一次。
     *
     * 不走隐藏的 seek 元素，也不用等 seek —— 画面已经停在那儿了，drawImage
     * 拿到的就是最后一帧，静止、无运动模糊，字幕比边播边抽清楚得多。
     */
    async freeze(v: HTMLVideoElement, at: number, api: VisualApi): Promise<PausedShot | null> {
        const key = Math.round(at);
        const hit = this.frozenCache.get(key);
        if (hit) return hit;
        const running = this.frozenPending.get(key);
        if (running) return running;

        const job = (async (): Promise<PausedShot | null> => {
            const frames = await this.grabLive(v);
            if (!frames) return null;
            // 定格帧不参与整片熔断：这是用户主动问的这一刻，值得单独再试一次
            const r = await this.resolveOnce(api, frames, at, true);
            if (r.kind === 'error') {
                if (r.message) this.onError?.(r.message);
                return null;
            }
            if (r.kind !== 'ok') return null;
            const shot = parseShot(r.text);
            const out: PausedShot = { at, desc: shot.desc, sub: shot.sub };
            this.frozenCache.set(key, out);
            return out;
        })().finally(() => { this.frozenPending.delete(key); });

        this.frozenPending.set(key, job);
        return job;
    }

    /** 已经读过的那一帧，同步取。发送时先看这个，命中的话不用等。 */
    frozen(at: number): PausedShot | null {
        return this.frozenCache.get(Math.round(at)) || null;
    }

    /**
     * 暂停补扫：把刚过去的这十几秒按 0.8 秒一帧重看一遍，只读字幕带。
     *
     * 后台是 2.5 秒抽一帧，为的是整部片子有张粗粒度的时间轴；但一句一秒半的
     * 短台词，完全可能整句落在两帧之间，从头到尾都没被拍到。而用户按下暂停的
     * 那一刻，恰恰就是她想追问的那一段——这时候在这十几秒里补一遍密采样，
     * 只发字幕带（不看画面、不拼图），一句一句补进时间轴。
     *
     * 便宜：一张字幕带小图几分钱，十几帧一轮不到一分钱；而且只在暂停时跑，
     * 平时一分不花。
     *
     * 已经读到字幕的时间点不再重看，补的是真正的空洞。
     */
    async rescanSubs(from: number, to: number, api: VisualApi, step = 0.8): Promise<number> {
        const v = this.video;
        if (!v || !api.apiKey || !api.model || this.visualOff) return 0;

        const gen = this.gen;
        const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : to;
        const start = Math.max(0, from);
        const end = Math.min(to, duration);
        if (end - start < 0.6) return 0;

        const stamps: number[] = [];
        for (let t = start; t < end - step / 2; t += step) {
            // 前后 0.6 秒内已经有字幕的，说明这一小段读到了，不用重跑
            if (this.lines.some(l => l.sub && Math.abs(l.start - t) < 0.6)) continue;
            stamps.push(t);
        }
        if (!stamps.length) return 0;

        const job = (async () => {
            let added = 0;
            let dead = false;
            // 先把图一张张抓出来（抓帧必须串行，同一个 video），再并发去问
            const frames: Array<{ t: number; band: string }> = [];
            for (const t of stamps) {
                if (this.stopped || this.visualOff || gen !== this.gen) break;
                const band = await this.grabBand(v, t);
                if (band) frames.push({ t, band });
            }
            if (!frames.length) return 0;

            const queue = [...frames];
            const worker = async () => {
                while (queue.length && !dead) {
                    if (this.stopped || this.visualOff || gen !== this.gen) return;
                    const f = queue.shift()!;
                    // 只发字幕带：补扫要的是台词，一张小图就够
                    const targets: VisualApi[] = [this.useFallback && api.fallback ? api.fallback : api];
                    if (targets[0] === api && api.fallback) targets.push(api.fallback);
                    for (const target of targets) {
                        const r = await this.ask(target, { full: '', band: f.band }, f.t, true);
                        if (r.ok) {
                            if (this.commitSub(r.text, f.t, step, gen)) added++;
                            break;
                        }
                        // 网络错就别换通道重试了，少打一次是一次
                        if (!r.sensitive) { dead = true; break; }
                    }
                }
            };
            await Promise.all([worker(), worker(), worker()]);
            return added;
        })();

        this.rescanJob = job;
        try {
            return await job;
        } finally {
            if (this.rescanJob === job) this.rescanJob = null;
        }
    }

    /**
     * 等补扫跑完，最多等 maxMs。
     *
     * 发送时用：对方多半是「暂停 → 慢慢打字」，这几秒补扫一般已经跑完；
     * 万一打得特别快，就等一小会儿再发，别让消息里缺这一段。
     */
    async awaitRescan(maxMs = 1600): Promise<void> {
        const job = this.rescanJob;
        if (!job) return;
        await Promise.race([job.then(() => undefined, () => undefined), sleep(maxMs)]);
    }

    /**
     * 补扫的结果只写字幕，不写画面：text 留空，免得被当成「这一帧的画面描述」
     * 塞进 recentShots 里。
     */
    private commitSub(raw: string, at: number, step: number, gen: number): boolean {
        if (gen !== this.gen) return false;
        const shot = parseShot(raw);
        if (!shot.sub) return false;
        const sub = shot.sub.slice(0, 80);
        const near = this.lines.find(l => Math.abs(l.start - at) < step / 2 + 0.05);
        if (near) {
            if (near.sub) return false;
            near.sub = sub;
            return true;
        }
        this.lines.push({ start: at, end: at + step, text: '', sub });
        this.lines.sort((a, b) => a.start - b.start);
        return true;
    }

    /**
     * 从正在播放的元素上直接抓一帧：整帧 1280 宽（字要看清），外加底部一条字幕带。
     * 比时间轴的 640 宽一档——暂停时不用考虑抽帧开销，一张图只换一次准确率。
     */
    private async grabLive(v: HTMLVideoElement): Promise<{ full: string; band: string | null } | null> {
        try {
            const vw = v.videoWidth;
            const vh = v.videoHeight;
            if (!vw || !vh) return null;
            const c = this.liveCanvas || (this.liveCanvas = document.createElement('canvas'));
            const ctx = c.getContext('2d');
            if (!ctx) return null;

            const w = Math.min(1280, Math.max(FRAME_WIDTH, vw));
            const h = Math.max(2, Math.round(w * vh / vw));
            c.width = w;
            c.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const full = await this.toDataUrl(c);
            if (!full) return null;

            const top = Math.round(vh * BAND_TOP);
            const bandH = vh - top;
            if (bandH < 8) return { full, band: null };
            const scale = Math.min(1, 1100 / vw, 420 / bandH);
            const bw = Math.max(2, Math.round(vw * scale));
            const bh = Math.max(2, Math.round(bandH * scale));
            c.width = bw;
            c.height = bh;
            ctx.drawImage(v, 0, top, vw, bandH, 0, 0, bw, bh);
            const band = await this.toDataUrl(c);
            return { full, band };
        } catch {
            return null;
        }
    }

    private commit(text: string, at: number, step: number, gen: number) {
        if (gen !== this.gen) return;
        const shot = parseShot(text);
        const textOut = (shot.desc || shot.sub).slice(0, 60);
        const sub = shot.sub ? shot.sub.slice(0, 80) : '';
        const near = this.lines.find(l => Math.abs(l.start - at) < 0.1);
        if (near) {
            if (near.text || !textOut) return;
            near.text = textOut;
            if (sub) near.sub = sub;
            near.end = Math.max(near.end, at + step);
            this.lines.sort((a, b) => a.start - b.start);
            this.onLine?.(near);
            return;
        }
        const line: TimelineLine = {
            start: at,
            end: at + step,
            // 画面描述读不出来时，拿字幕顶上，至少别留一条空行
            text: textOut,
        };
        if (sub) line.sub = sub;
        this.lines.push(line);
        this.lines.sort((a, b) => a.start - b.start);
        this.onLine?.(line);
    }

    /**
     * 一包四格的输出，拆回四条时间轴。
     *
     * 少写一格就留空，绝不拿相邻格的内容顶上去 —— 那正是 3×3 最容易出的错：
     * 相邻格画面长得像，模型会把下一格的字幕报给上一格。
     */
    private commitTiles(raw: string, stamps: number[], step: number, gen: number) {
        if (gen !== this.gen) return;
        const shots = parseTiles(raw, stamps.length);
        let changed = false;
        shots.forEach((shot, i) => {
            if (!shot) return;
            const at = stamps[i];
            const text = (shot.desc || shot.sub).slice(0, 60);
            if (!text) return;
            const near = this.lines.find(l => Math.abs(l.start - at) < 0.1);
            if (near) {
                if (near.text) return;
                near.text = text;
                if (shot.sub) near.sub = shot.sub.slice(0, 80);
                near.end = Math.max(near.end, at + step);
                changed = true;
                return;
            }
            const line: TimelineLine = { start: at, end: at + step, text };
            if (shot.sub) line.sub = shot.sub.slice(0, 80);
            this.lines.push(line);
            changed = true;
        });
        if (!changed) return;
        this.lines.sort((a, b) => a.start - b.start);
        this.onLine?.(this.lines[this.lines.length - 1]);
    }

    /** 单帧请求：整帧 + 字幕带（或只剩字幕带）。 */
    private async ask(
        api: VisualApi,
        frames: { full: string; band: string | null },
        at: number,
        bandOnly: boolean,
    ): Promise<AskResult> {
        const useBand = bandOnly || !frames.full;
        if (useBand && !frames.band) {
            return { ok: false, sensitive: false, message: '这一帧没截到字幕区' };
        }

        // 有的中转一条消息只吃一张图，撞一次 400 之后就固定发单图
        let withBand = !!frames.band && !useBand && this.twoImages;
        for (let attempt = 0; attempt < 2; attempt++) {
            const images: string[] = [];
            let prompt: string;
            if (useBand) {
                prompt = BAND_ONLY_PROMPT;
                images.push(frames.band!);
            } else {
                prompt = PROMPT;
                images.push(frames.full);
                if (withBand) images.push(frames.band!);
            }
            const r = await this.post(api, `${prompt}\n（第 ${fmt(at)} 秒）`, images);
            if (r.ok) return r;
            if (r.multi && withBand) {
                this.twoImages = false;
                withBand = false;
                continue;
            }
            return r;
        }
        return { ok: false, sensitive: false, message: '画面理解不接受这种请求格式' };
    }

    /** 拼图请求：2×2 整图 + 四段字幕带（或只剩字幕带）。 */
    private async askTiles(
        api: VisualApi,
        pack: { grid: string; bands: string | null },
        at: number,
        count: number,
        bandOnly: boolean,
    ): Promise<AskResult> {
        if (bandOnly && !pack.bands) {
            return { ok: false, sensitive: false, message: '这一包没截到字幕区' };
        }

        let withBand = !!pack.bands && !bandOnly && this.twoImages;
        for (let attempt = 0; attempt < 2; attempt++) {
            const images: string[] = [];
            let prompt: string;
            if (bandOnly) {
                prompt = tileBandPrompt(count);
                images.push(pack.bands!);
            } else {
                prompt = tilePrompt(count);
                images.push(pack.grid);
                if (withBand) images.push(pack.bands!);
            }
            const r = await this.post(api, prompt, images);
            if (r.ok) return r;
            if (r.multi && withBand) {
                this.twoImages = false;
                withBand = false;
                continue;
            }
            return r;
        }
        return { ok: false, sensitive: false, message: '画面理解不接受这种请求格式' };
    }

    /**
     * 发一次请求。把「被审核」「不支持多图」「网络出错」分开，
     * 三者处理方式完全不同：前两个能降级，最后一个只能放弃这一包。
     */
    private async post(
        api: VisualApi,
        prompt: string,
        images: string[],
    ): Promise<AskResult> {
        const content: any[] = [{ type: 'text', text: prompt }];
        for (const url of images) content.push({ type: 'image_url', image_url: { url } });

        const ac = new AbortController();
        this.aborts.add(ac);
        // 一条单帧描述正常 2～5 秒；但 32B 这类推理模型在长片里排队，
        // 25 秒会成批超时，那一包画面和字幕就白丢了。单帧放到 40 秒，
        // 拼图（四格 + 字幕带）图更大、更慢，给到 55 秒。
        // 真卡死的仍会被掐掉；退出时 abortAll 会立刻中止，不会留着往回打。
        let timedOut = false;
        const budget = images.length > 1 ? 55000 : 40000;
        const killer = window.setTimeout(() => { timedOut = true; ac.abort(); }, budget);
        try {
            const res = await fetch(`${api.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
                method: 'POST',
                signal: ac.signal,
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${api.apiKey}`,
                },
                body: JSON.stringify({
                    model: api.model,
                    messages: [{ role: 'user', content }],
                    ...(api.extraBody || {}),
                }),
            });
            if (!res.ok) {
                let body = '';
                try { body = await res.text(); } catch { /* 没正文就按状态码判断 */ }
                // 多图不被支持：去掉字幕带再来一次，别整帧都看不成
                if (res.status === 400 && images.length > 1) {
                    return { ok: false, sensitive: false, multi: true, message: '这条通道不收多图' };
                }
                // MiniMax 这类官方接口：422 + "image is sensitive"
                const sensitive = /sensitive|inappropriate|content[_ ]?policy/i.test(body);
                return { ok: false, sensitive, message: `画面理解返回 ${res.status}` };
            }
            const data = await res.json();
            const text = String(data?.choices?.[0]?.message?.content || '')
                .replace(/\r/g, '')
                .trim();
            if (!text) return { ok: false, sensitive: false, message: '这一帧没描述出来' };
            return { ok: true, text };
        } catch (e: any) {
            // 退出观影室时主动掐掉的，不算失败
            if (timedOut) return { ok: false, sensitive: false, timeout: true, message: '这一帧看得太久，先跳过' };
            if (e?.name === 'AbortError') return { ok: false, sensitive: false, message: '' };
            return { ok: false, sensitive: false, message: e?.message ? String(e.message) : '这一帧没看成' };
        } finally {
            window.clearTimeout(killer);
            this.aborts.delete(ac);
        }
    }
}
