// 全局「番外」后台生成状态。
// 放在模块作用域而非 Chat / FanwaiGeneratePage 内部，这样：
//   1. 点「开始写」后离开私聊、切到别的 App，生成照常跑，结果不会随组件卸载丢掉；
//   2. PhoneShell 里的全局指示条随处显示「正在写 / 已写好」，点一下深链回到私聊直接读。
// 形态对齐 personaSimStore / dreamSimStore：按角色各存一份，指示条只露一份（就绪优先）。
import { useSyncExternalStore } from 'react';
import type { APIConfig, CharacterProfile, FanwaiStory, UserProfile } from '../../types';
import { DB } from '../db';
import { resolveSubApiSlot } from '../apiSlots';
import { continueFanwai, generateFanwai, type FanwaiGenResult, type SubApiConfig } from '../fanwaiGenerator';
import type { FanwaiGenMode, FanwaiHtmlType } from './formatDetector';

export interface FanwaiTaskMeta {
    style: string;
    randomMode: boolean;
    wordCount: number;
    pov: 'first' | 'second' | 'third';
    worldSetting: string;
}

export type FanwaiTaskKind = 'generate' | 'continue';
export type FanwaiTaskSource = 'generator' | 'shelf';

/** 续写任务的公共字段；普通生成不带这些字段（undefined 即 generate）。 */
interface FanwaiTaskExtras {
    kind?: FanwaiTaskKind;
    source?: FanwaiTaskSource;
    storyId?: string;
}

export type FanwaiTaskState =
    | { status: 'idle' }
    | ({ status: 'loading'; charId: string; charName: string; startedAt: number } & FanwaiTaskExtras)
    | ({
        status: 'ready'; charId: string; charName: string; startedAt: number;
        content: string; format: 'text' | 'html'; htmlType?: FanwaiHtmlType; meta: FanwaiTaskMeta;
        /** 仅续写：原文与合并后的全文，页面卸载后回来也能直接恢复完整正文。 */
        baseContent?: string; fullContent?: string;
    } & FanwaiTaskExtras)
    | ({ status: 'error'; charId: string; charName: string; startedAt: number; reason?: string } & FanwaiTaskExtras);

export type FanwaiTaskEntry = Exclude<FanwaiTaskState, { status: 'idle' }>;
type WithDeepLink<T> = T extends unknown ? T & { deepLink?: boolean } : never;
export type GlobalFanwaiState = WithDeepLink<FanwaiTaskState>;

export interface FanwaiStartParams {
    char: CharacterProfile;
    userProfile: UserProfile;
    apiConfig: APIConfig;
    opts: {
        styleId: string;
        styleCustomDesc?: string;
        wordCount: number;
        wordCountIsCustom: boolean;
        pov: 'first' | 'second' | 'third';
        worldSetting: string;
        randomMode?: boolean;
        mode?: FanwaiGenMode;
    };
    meta: FanwaiTaskMeta;
}

export interface FanwaiContinueParams {
    char: CharacterProfile;
    /** 续写目标：原文（content）与设定（pov/worldSetting 等）都从这里取。 */
    story: FanwaiStory;
    subApi: SubApiConfig;
    direction?: string;
    /** generator = 生成页预览续写（深链回 Chat）；shelf = 拾光详情页续写（深链回拾光）。 */
    source: FanwaiTaskSource;
}

const IDLE: FanwaiTaskState = { status: 'idle' };
const local = new Map<string, FanwaiTaskEntry>();
const tokens = new Map<string, number>(); // 同角色先后两次生成可能落在同一毫秒，用单调序号判当前任务
let seq = 0;
const listeners = new Set<() => void>();
let deepLinkCharId: string | null = null;
let snapshot: { byChar: Map<string, FanwaiTaskEntry>; featured: GlobalFanwaiState } | null = null;

const compute = () => {
    const all = [...local.values()];
    const linked = deepLinkCharId ? local.get(deepLinkCharId) : undefined;
    if (!linked) deepLinkCharId = null;
    const featured: GlobalFanwaiState = linked ? { ...linked, deepLink: true }
        : all.find(e => e.status === 'ready') ?? all.find(e => e.status === 'loading')
        ?? all.find(e => e.status === 'error') ?? IDLE;
    return { byChar: new Map(local), featured };
};

const snap = () => (snapshot ??= compute());
const invalidate = () => { snapshot = null; listeners.forEach(l => l()); };

const setEntry = (charId: string, entry: FanwaiTaskEntry) => {
    local.set(charId, entry);
    invalidate();
};

export const fanwaiTaskStore = {
    get: (): GlobalFanwaiState => snap().featured,
    getFor: (charId: string): FanwaiTaskState => snap().byChar.get(charId) ?? IDLE,
    getDeepLink: (): string | null => deepLinkCharId,

    /** 启动后台生成：同步落 loading，生成完全脱离 React 组件生命周期。 */
    start: (params: FanwaiStartParams): void => {
        const { char, userProfile, apiConfig, opts, meta } = params;
        const startedAt = Date.now();
        const token = ++seq;
        tokens.set(char.id, token);
        setEntry(char.id, { status: 'loading', charId: char.id, charName: char.name, startedAt, kind: 'generate' });

        // 绑定了副 API 专用预设 → 实时取预设最新值；未绑定 → 内联快照（跟随主 API 的地址/密钥）
        const resolvedSub = resolveSubApiSlot(apiConfig);
        const subApi: SubApiConfig = {
            baseUrl: resolvedSub?.baseUrl,
            apiKey: resolvedSub?.apiKey,
            model: resolvedSub?.model,
            stream: apiConfig.subStream === true,
        };
        const isCurrent = () => tokens.get(char.id) === token;

        void (async () => {
            let recentMessages: { role: string; content: string }[] | undefined;
            try {
                const msgs = await DB.getRecentMessagesByCharId(char.id, 100);
                recentMessages = msgs
                    .filter(m => m.type === 'text' && (m.role === 'user' || m.role === 'assistant'))
                    .map(m => ({ role: m.role, content: m.content }));
            } catch (e) {
                console.error('[Fanwai] Failed to load recent messages:', e);
            }
            let result: FanwaiGenResult;
            try {
                result = await generateFanwai(char, userProfile, { ...opts, recentMessages }, subApi);
            } catch (e) {
                console.error('[Fanwai] Generation failed:', e);
                result = { ok: false, reason: 'api_error' };
            }
            if (!isCurrent()) return; // 期间用户为同角色另起了一篇，旧结果作废
            if (result.ok && result.content) {
                setEntry(char.id, {
                    status: 'ready', charId: char.id, charName: char.name, startedAt,
                    content: result.content,
                    format: result.format === 'html' ? 'html' : 'text',
                    htmlType: result.htmlType,
                    meta,
                    kind: 'generate',
                });
            } else {
                setEntry(char.id, {
                    status: 'error', charId: char.id, charName: char.name, startedAt,
                    reason: result.reason,
                    kind: 'generate',
                });
            }
        })();
    },

    /** 启动后台续写：与 start 共用全局状态、提示条和深链，脱离 React 组件生命周期。 */
    startContinue: (params: FanwaiContinueParams): void => {
        const { char, story, subApi, direction, source } = params;
        const startedAt = Date.now();
        const token = ++seq;
        tokens.set(char.id, token);
        const extras: FanwaiTaskExtras = { kind: 'continue', source, storyId: story.id };
        setEntry(char.id, {
            status: 'loading', charId: char.id, charName: char.name, startedAt, ...extras,
        });
        const isCurrent = () => tokens.get(char.id) === token;
        const meta: FanwaiTaskMeta = {
            style: story.style,
            randomMode: story.style === 'random',
            wordCount: story.wordCount,
            pov: story.pov,
            worldSetting: story.worldSetting,
        };

        void (async () => {
            let result: FanwaiGenResult;
            try {
                result = await continueFanwai(char, story, subApi, direction || undefined);
            } catch (e) {
                console.error('[Fanwai] Continue failed:', e);
                result = { ok: false, reason: 'api_error' };
            }
            if (!isCurrent()) return; // 期间用户为同角色另起任务，旧结果作废
            if (result.ok && result.content) {
                // 连原文一起存：页面卸载后点提示条回来，仍可恢复完整正文
                setEntry(char.id, {
                    status: 'ready', charId: char.id, charName: char.name, startedAt,
                    content: result.content,
                    format: 'text',
                    baseContent: story.content,
                    fullContent: story.content + '\n\n' + result.content,
                    meta,
                    ...extras,
                });
            } else {
                setEntry(char.id, {
                    status: 'error', charId: char.id, charName: char.name, startedAt,
                    reason: result.reason,
                    ...extras,
                });
            }
        })();
    },

    /** 页面打开时取走已完成（或失败）的那份；loading 不取，仍在后台跑。 */
    consume: (charId: string): FanwaiTaskEntry | null => {
        const entry = local.get(charId);
        if (!entry || entry.status === 'loading') return null;
        local.delete(charId);
        tokens.delete(charId);
        if (deepLinkCharId === charId) deepLinkCharId = null;
        invalidate();
        return entry;
    },
    clear: (charId: string) => {
        tokens.delete(charId);
        if (local.delete(charId)) invalidate();
        if (deepLinkCharId === charId) { deepLinkCharId = null; invalidate(); }
    },
    requestOpen: (charId: string) => {
        if (local.has(charId)) { deepLinkCharId = charId; invalidate(); }
    },
    clearDeepLink: () => {
        if (deepLinkCharId) { deepLinkCharId = null; invalidate(); }
    },
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function useFanwaiTask(): GlobalFanwaiState {
    return useSyncExternalStore(fanwaiTaskStore.subscribe, fanwaiTaskStore.get, fanwaiTaskStore.get);
}

export function useFanwaiTaskDeepLink(): string | null {
    return useSyncExternalStore(fanwaiTaskStore.subscribe, fanwaiTaskStore.getDeepLink, fanwaiTaskStore.getDeepLink);
}
