/**
 * 观影室 · 实时听写。
 *
 * 不去解析视频文件，而是直接取播放器正在输出的声音：
 * `<video>` → Web Audio 的 PCM 采样 → 每 15 秒一段 → WAV → 语音识别。
 *
 * 为什么不走 MediaRecorder：安卓 Chrome 录出来的 `audio/webm;codecs=opus`，
 * `decodeAudioData` 经常直接报「Unable to decode audio data」，
 * 结果就是偶尔蹦出几个字、大部分台词丢失。改用 PCM 后整条链上没有任何容器解析。
 *
 * 兜底：极少数 WebView 不支持 createMediaElementSource，退回 MediaRecorder 那条老路。
 */

export type TranscriptLine = { start: number; end: number; text: string };

const ASR_URL = 'https://api.siliconflow.cn/v1/audio/transcriptions';
const SEG_SECONDS = 15;
const SEG_MS = SEG_SECONDS * 1000;
const ASR_TIMEOUT_MS = 45000;
/** 上传采样率。语音模型按 16k 训练，太大只是白花流量。 */
const OUT_RATE = 16000;

/** 把单声道 PCM 编成 16bit WAV。 */
function encodeWav(samples: Float32Array, sampleRate: number): Blob {
    const total = samples.length;
    const buffer = new ArrayBuffer(44 + total * 2);
    const view = new DataView(buffer);
    const str = (offset: number, s: string) => {
        for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    };
    str(0, 'RIFF');
    view.setUint32(4, 36 + total * 2, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    str(36, 'data');
    view.setUint32(40, total * 2, true);
    let offset = 44;
    for (let i = 0; i < total; i++, offset += 2) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
}

/** 线性插值降采样。语音识别用不到 48k，16k 足够且体积只有三分之一。 */
function resample(input: Float32Array, from: number, to: number): Float32Array {
    if (from === to || !input.length) return input;
    const ratio = from / to;
    const out = new Float32Array(Math.max(1, Math.floor(input.length / ratio)));
    for (let i = 0; i < out.length; i++) {
        const pos = i * ratio;
        const i0 = Math.floor(pos);
        const i1 = Math.min(i0 + 1, input.length - 1);
        const frac = pos - i0;
        out[i] = input[i0] * (1 - frac) + input[i1] * frac;
    }
    return out;
}

/** 识别结果会带 🎼😊😡 这类音频事件标记，文字部分用不上。 */
function cleanText(raw: string): string {
    return raw
        .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export class LiveTranscript {
    lines: TranscriptLine[] = [];
    onLine?: (line: TranscriptLine) => void;
    onError?: (message: string) => void;
    /** 采集通路就绪/失效时通知一次，界面用来显示「已听」是否真的在走 */
    onStatus?: (state: 'pcm' | 'recorder' | 'off', note?: string) => void;

    private video: HTMLVideoElement | null = null;
    private stream: MediaStream | null = null;
    private recorder: MediaRecorder | null = null;
    private timer: number | null = null;
    private retryTimer: number | null = null;
    private apiKey = '';
    private segStart = 0;
    private segEnd = 0;

    // PCM 通路
    private ctx: AudioContext | null = null;
    private proc: ScriptProcessorNode | null = null;
    private gain: GainNode | null = null;
    /** captureStream 拿到的旁路流：只用来取音轨，不影响播放器自己出声 */
    private capStream: MediaStream | null = null;
    private chunks: Float32Array[] = [];
    private collecting = false;
    private mode: 'pcm' | 'recorder' | 'off' = 'off';
    /** 刚起播时 captureStream 可能还没挂上音轨，给它几次重试机会 */
    private pcmTries = 0;

    private queue: { start: number; end: number; blob: Blob }[] = [];
    private inflight = 0;
    private stopped = false;
    private gen = 0;
    private aborts = new Set<AbortController>();
    /** 已处理到的时间点：即使某段没识别出字，也让「已听」往前走 */
    private processedUntil = 0;
    private restartTimer: number | null = null;

    get ready(): boolean {
        return !!this.apiKey;
    }

    attach(video: HTMLVideoElement, apiKey: string) {
        this.apiKey = apiKey;
        // 开发模式下 React 会先挂载再「卸载」一次，cleanup 里的 stop() 会把开关关掉；
        // 这里重新打开，否则第二次真的播放时采集直接静默退出。
        this.stopped = false;
        if (this.video) return;
        this.video = video;
        video.addEventListener('pause', this.handlePause);
        video.addEventListener('playing', this.handlePlaying);
        if (!video.paused) this.startSegment();
    }

    /**
     * 建立 PCM 采集。
     *
     * 一定不能用 `createMediaElementSource`：它会把 <video> 的声音整体改由
     * AudioContext 输出，一旦 context 被系统挂起、或者被我们 close 掉，视频就
     * 永久无声（同一个元素还不能二次绑定）。用户「看着看着没声音了」就是这么来的。
     *
     * 正确做法是 `captureStream()` 旁路复制一条音轨：播放器照常出声，我们拿副本采样。
     */
    private ensurePcm(): boolean {
        if (this.proc) return true;
        const v = this.video;
        if (!v) return false;
        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return false;
        const cap = (v as any).captureStream?.bind(v) || (v as any).mozCaptureStream?.bind(v);
        if (!cap) return false;

        let stream = this.capStream;
        if (!stream || !stream.getAudioTracks().length) {
            try {
                stream = cap();
                this.capStream = stream;
            } catch {
                return false;
            }
        }
        const tracks = stream?.getAudioTracks?.() || [];
        // 刚 onPlay 那一拍常常只有视频轨，音频轨晚一步才挂上
        if (!tracks.length) return false;

        try {
            const ctx: AudioContext = new Ctx();
            const src = ctx.createMediaStreamSource(new MediaStream(tracks));
            const proc = ctx.createScriptProcessor(4096, 1, 1);
            const gain = ctx.createGain();
            // 采样支路静音：不加这一步，同一段声音会从扬声器再放一遍（回声）
            gain.gain.value = 0;
            src.connect(proc);
            proc.connect(gain);
            gain.connect(ctx.destination);
            proc.onaudioprocess = e => {
                if (!this.collecting) return;
                this.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
            };
            this.ctx = ctx;
            this.proc = proc;
            this.gain = gain;
            this.mode = 'pcm';
            this.pcmTries = 0;
            // 播放是用户点出来的，这时候 resume 一般都能成功
            void ctx.resume().catch(() => { /* 保持 suspended 就只是采不到，视频照样有声 */ });
            if (ctx.state === 'suspended') {
                setTimeout(() => { void ctx.resume().catch(() => { }); }, 120);
            }
            this.onStatus?.('pcm');
            return true;
        } catch {
            return false;
        }
    }

    /** 兜底：老的录制式。多数安卓上解码会失败，只在前一条路走不通时才用。 */
    private ensureRecorder(): boolean {
        const v = this.video;
        if (!v) return false;
        if (this.stream && this.stream.getAudioTracks().length) return true;
        const cap = (v as any).captureStream?.bind(v) || (v as any).mozCaptureStream?.bind(v);
        if (!cap) return false;
        try {
            this.stream = cap();
        } catch {
            return false;
        }
        if (!this.stream || !this.stream.getAudioTracks().length) return false;
        this.mode = 'recorder';
        this.onStatus?.('recorder', '这台浏览器只能用备用录音，台词可能不全');
        return true;
    }

    private handlePause = () => { this.stopSegment(); };
    private handlePlaying = () => { if (!this.recorder && !this.collecting) this.startSegment(); };

    private scheduleStart(ms: number) {
        if (this.restartTimer) { clearTimeout(this.restartTimer); this.restartTimer = null; }
        this.restartTimer = window.setTimeout(() => {
            this.restartTimer = null;
            this.startSegment();
        }, ms);
    }

    private startSegment() {
        if (this.stopped || this.recorder || this.collecting || !this.video) return;
        // 重试排队时又被 playing 事件叫了一次：只留最后一次，避免两条支路同时开录
        if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }

        if (this.mode === 'off' || this.mode === 'pcm') {
            if (!this.ensurePcm()) {
                // 音频轨偶尔比视频轨晚一步挂上，先等两拍；急着降级只会掉进
                // MediaRecorder 那条在安卓上解不开的老路。
                if (this.pcmTries < 3) {
                    this.pcmTries++;
                    this.retryTimer = window.setTimeout(() => {
                        this.retryTimer = null;
                        this.startSegment();
                    }, 450);
                    return;
                }
                if (!this.ensureRecorder()) {
                    this.mode = 'off';
                    this.onStatus?.('off', '这台浏览器抓不到播放声音，台词识别用不了');
                    this.onError?.('抓不到播放器的声音');
                    return;
                }
            }
        }

        this.segStart = this.video.currentTime;

        if (this.mode === 'pcm') {
            this.chunks = [];
            this.collecting = true;
            this.timer = window.setTimeout(() => this.finishPcm(), SEG_MS);
            return;
        }

        this.startRecorderSegment();
    }

    /** PCM 段收尾：拼起来 → 降到 16k → WAV。 */
    private finishPcm() {
        if (this.timer) { clearTimeout(this.timer); this.timer = null; }
        this.collecting = false;
        const chunks = this.chunks;
        this.chunks = [];
        if (this.stopped) return;

        const total = chunks.reduce((n, c) => n + c.length, 0);
        const rate = this.ctx?.sampleRate || 48000;
        const start = this.segStart;
        if (total >= rate * 1) {
            const merged = new Float32Array(total);
            let o = 0;
            for (const c of chunks) { merged.set(c, o); o += c.length; }
            const pcm = resample(merged, rate, OUT_RATE);
            this.enqueue({
                start,
                end: start + merged.length / rate,
                blob: encodeWav(pcm, OUT_RATE),
            });
        }
        // 继续录下一段
        if (this.video && !this.video.paused) this.scheduleStart(60);
    }

    private startRecorderSegment() {
        const v = this.video;
        const stream = this.stream;
        if (!v || !stream) return;
        const tracks = stream.getAudioTracks();
        if (!tracks.length) return;
        const onlyAudio = new MediaStream(tracks);
        const mime = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : 'audio/webm';
        let rec: MediaRecorder;
        try {
            rec = new MediaRecorder(onlyAudio, { mimeType: mime });
        } catch {
            this.onError?.('这个环境不支持录音，识别暂不可用');
            return;
        }
        const parts: Blob[] = [];
        rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
        rec.onstop = () => {
            if (this.timer) { clearTimeout(this.timer); this.timer = null; }
            if (this.stopped) return;
            const blob = new Blob(parts, { type: mime });
            if (blob.size > 4000 && this.segEnd - this.segStart >= 3) {
                void this.decode(blob, this.segStart, this.segEnd);
            }
            if (this.video && !this.video.paused) this.startSegment();
        };
        this.segStart = v.currentTime;
        this.recorder = rec;
        try {
            rec.start();
        } catch {
            this.recorder = null;
            return;
        }
        this.timer = window.setTimeout(() => {
            if (this.video) this.segEnd = this.video.currentTime;
            this.stopSegment(true);
        }, SEG_MS);
    }

    /** 收尾当前这一段；onstop 里会根据播放状态决定要不要接着录下一段。 */
    private stopSegment(final = false) {
        if (this.timer) { clearTimeout(this.timer); this.timer = null; }
        if (this.mode === 'pcm' || this.collecting) {
            this.collecting = false;
            if (final && this.video) this.segEnd = this.video.currentTime;
            if (this.chunks.length) this.finishPcm();
            return;
        }
        const rec = this.recorder;
        if (!rec) return;
        if (final && this.video) this.segEnd = this.video.currentTime;
        if (!this.segEnd || this.segEnd <= this.segStart) this.segEnd = this.segStart + 1;
        this.recorder = null;
        try {
            if (rec.state !== 'inactive') rec.stop();
        } catch { /* 已经停了 */ }
    }

    /** 兜底通路的解码。安卓上失败率很高，失败就跳过，不打断。 */
    private async decode(blob: Blob, start: number, end: number) {
        try {
            const Ctx = window.AudioContext || (window as any).webkitAudioContext;
            const ctx = this.ctx || new Ctx();
            this.ctx = ctx;
            const buf = await blob.arrayBuffer();
            const audio = await ctx.decodeAudioData(buf);
            this.enqueue({ start, end: start + audio.duration, blob: encodeWav(audio.getChannelData(0), audio.sampleRate) });
        } catch {
            this.processedUntil = Math.max(this.processedUntil, end);
            this.onError?.('这段声音没能解码，换一段继续');
        }
    }

    /** 跳转或换片：把手上这半段作废，从新位置重新计时，避免两处声音拼在一起。 */
    resetCursor(at: number) {
        const rec = this.recorder;
        this.recorder = null;
        this.segStart = at;
        this.segEnd = at;
        if (this.timer) { clearTimeout(this.timer); this.timer = null; }
        this.collecting = false;
        this.chunks = [];
        if (rec) {
            rec.onstop = null;
            try { if (rec.state !== 'inactive') rec.stop(); } catch { /* 已停 */ }
        }
        if (this.video && !this.video.paused) this.scheduleStart(150);
    }

    private enqueue(seg: { start: number; end: number; blob: Blob }) {
        this.queue.push(seg);
        this.pump();
    }

    private pump() {
        const gen = this.gen;
        while (this.inflight < 2 && this.queue.length > 0) {
            const seg = this.queue.shift()!;
            this.inflight++;
            void this.transcribe(seg, gen).finally(() => {
                if (gen !== this.gen) return;
                this.inflight--;
                this.pump();
            });
        }
    }

    private abortInflight() {
        for (const ac of this.aborts) {
            try { ac.abort(); } catch { /* 已结束 */ }
        }
        this.aborts.clear();
    }

    private async transcribe(seg: { start: number; end: number; blob: Blob }, gen = this.gen) {
        const ac = new AbortController();
        this.aborts.add(ac);
        let timedOut = false;
        const killer = setTimeout(() => { timedOut = true; ac.abort(); }, ASR_TIMEOUT_MS);
        try {
            const fd = new FormData();
            fd.append('file', seg.blob, 'seg.wav');
            fd.append('model', 'FunAudioLLM/SenseVoiceSmall');
            fd.append('language', 'zh');
            const res = await fetch(ASR_URL, {
                method: 'POST',
                headers: { Authorization: `Bearer ${this.apiKey}` },
                body: fd,
                signal: ac.signal,
            });
            if (gen !== this.gen) return;
            if (!res.ok) throw new Error(`识别服务返回 ${res.status}`);
            const data = await res.json();
            if (gen !== this.gen) return;
            const text = cleanText(String(data?.text || ''));
            this.processedUntil = Math.max(this.processedUntil, seg.end);
            if (!text) { this.onLine?.({ start: seg.start, end: seg.end, text: '' }); return; }
            const line = { start: seg.start, end: seg.end, text };
            this.lines.push(line);
            this.lines.sort((a, b) => a.start - b.start);
            this.onLine?.(line);
        } catch (e: any) {
            if (gen !== this.gen) return;
            this.processedUntil = Math.max(this.processedUntil, seg.end);
            this.onLine?.({ start: seg.start, end: seg.end, text: '' });
            if (timedOut) this.onError?.('这段声音识别超时，先跳过');
            else if (e?.name !== 'AbortError') this.onError?.(e?.message ? String(e.message) : '这段声音没识别出来');
        } finally {
            clearTimeout(killer);
            this.aborts.delete(ac);
        }
    }

    /**
     * 取「此刻在演什么」。
     * 识别本身有十几秒延迟，所以窗口要往前多看一截，否则永远取到空。
     */
    around(at: number, back = 75, ahead = 5): string {
        const hit = this.lines.filter(l => l.end >= at - back && l.start <= at + ahead && l.text);
        return hit.map(l => l.text).join(' / ');
    }

    /** 已经听到第几秒（按处理完的段算，不按出没出字算） */
    get heardUntil(): number {
        return this.processedUntil;
    }

    /** 把存下来的台词接回来，重看时不用再识别一遍。 */
    restore(lines: TranscriptLine[]) {
        this.lines = [...lines].sort((a, b) => a.start - b.start);
        this.processedUntil = this.lines.length ? Math.max(...this.lines.map(l => l.end)) : 0;
    }

    /** 换片时清掉上一部留下的内容和排队中的段。 */
    clear() {
        this.gen++;
        this.abortInflight();
        this.inflight = 0;
        this.lines = [];
        this.queue = [];
        this.chunks = [];
        this.collecting = false;
        this.processedUntil = 0;
        this.segStart = 0;
        this.segEnd = 0;
        if (this.restartTimer) { clearTimeout(this.restartTimer); this.restartTimer = null; }
    }

    stop() {
        this.stopped = true;
        this.gen++;
        this.abortInflight();
        this.inflight = 0;
        this.queue = [];
        if (this.restartTimer) { clearTimeout(this.restartTimer); this.restartTimer = null; }
        this.segEnd = this.video?.currentTime || this.segEnd;
        this.stopSegment();
        this.video?.removeEventListener('pause', this.handlePause);
        this.video?.removeEventListener('playing', this.handlePlaying);
        if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
        try { this.stream?.getTracks().forEach(t => t.stop()); } catch { /* 已停 */ }
        try { this.capStream?.getTracks().forEach(t => t.stop()); } catch { /* 已停 */ }
        try {
            if (this.proc) { this.proc.onaudioprocess = null; this.proc.disconnect(); }
        } catch { /* 已断 */ }
        try { this.gain?.disconnect(); } catch { /* 已断 */ }
        try { void this.ctx?.close(); } catch { /* 已关 */ }
        this.stream = null;
        this.capStream = null;
        this.video = null;
        this.proc = null;
        this.gain = null;
        this.ctx = null;
        this.pcmTries = 0;
        this.mode = 'off';
    }
}
