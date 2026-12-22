/**
 * 小说共读上下文的注入回归测试。
 *
 * 背景：共读分页从「每页 500 字、段落原子」改成「每页 1000 字、段落可跨页切」。
 * 分页变大后，注入给角色的那一段如果还按旧的 600 字截断，角色看到的就只有当前页
 * 的前半截，跟用户眼前翻到的对不上；跨页时它也不知道「刚才那句」指什么。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { buildChatRequestPayload } from './chatRequestPayload';
import type { BuildChatPayloadInput } from './chatRequestPayload';
import { RealtimeContextManager } from './realtimeContext';

const userProfile = { name: '小明' } as any;

const baseInput = (): BuildChatPayloadInput => ({
    scene: 'chat.private',
    char: { id: 'char-reader', name: '阿一' } as any,
    userProfile,
    groups: [],
    emojis: [],
    categories: [],
    historyMsgs: [
        { id: 1, charId: 'char-reader', role: 'user', type: 'text', content: '这段怎么说', timestamp: Date.now() },
    ] as any[],
    contextLimit: 20,
    realtimeConfig: { weatherEnabled: true, newsEnabled: true } as any,
});

const joinMessages = (messages: Array<{ content: any }>): string =>
    messages.map(m => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');

beforeEach(() => {
    vi.spyOn(RealtimeContextManager, 'fetchWeather').mockResolvedValue({
        city: '上海', description: '晴', temp: 31, feelsLike: 35, humidity: 60,
    } as any);
    vi.spyOn(RealtimeContextManager, 'fetchNews').mockResolvedValue([]);
});

describe('小说共读上下文注入', () => {
    it('整页都注入，不按旧的 600 字截断', async () => {
        const input = baseInput();
        // 一页 1000 字：末尾的标记字必须出现在注入里
        const page = '甲'.repeat(950) + '【本页末尾标记】';
        const payload = await buildChatRequestPayload({
            ...input,
            novelReader: {
                bookTitle: '测试书',
                passage: page,
                learnMode: 0,
                recentVocab: [],
            },
        } as any);

        const text = joinMessages(payload.fullMessages);
        expect(text).toContain('【本页末尾标记】');
        expect(text).toContain('测试书');
    });

    it('跨页时补上上一页末尾，角色才知道上文', async () => {
        const input = baseInput();
        const payload = await buildChatRequestPayload({
            ...input,
            novelReader: {
                bookTitle: '测试书',
                passage: '当前页的第一句话。当前页的第二句话。',
                prevPassage: '上一页的最后一句。上一页的倒数第二句。',
                learnMode: 0,
                recentVocab: [],
            },
        } as any);

        const text = joinMessages(payload.fullMessages);
        expect(text).toContain('上一页的最后一句。');
        expect(text).toContain('当前页的第一句话。');
    });

    it('上一页为空时不注入多余的上一页说明', async () => {
        const input = baseInput();
        const payload = await buildChatRequestPayload({
            ...input,
            novelReader: {
                bookTitle: '测试书',
                passage: '当前页内容。',
                prevPassage: '',
                learnMode: 0,
                recentVocab: [],
            },
        } as any);

        const text = joinMessages(payload.fullMessages);
        expect(text).toContain('当前页内容。');
        expect(text).not.toContain('上一页读到的最后一段');
    });
});
