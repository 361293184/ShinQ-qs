// utils/fanwai/fanwaiTaskStore.test.ts
// 番外后台生成回归守卫：切到别的 App 后生成结果不丢；按角色分开存；就绪优先于生成中；
// 深链点开后消费一次即收起；同角色重起一篇时旧结果不能覆盖新任务。
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
    generateFanwai: vi.fn(),
    continueFanwai: vi.fn(),
    getRecentMessagesByCharId: vi.fn(),
}));

vi.mock('../fanwaiGenerator', () => ({ generateFanwai: h.generateFanwai, continueFanwai: h.continueFanwai }));
vi.mock('../db', () => ({ DB: { getRecentMessagesByCharId: h.getRecentMessagesByCharId } }));

import { fanwaiTaskStore, type FanwaiContinueParams, type FanwaiStartParams } from './fanwaiTaskStore';

const char = (id: string, name: string) => ({ id, name }) as FanwaiStartParams['char'];
const params = (id: string, name: string): FanwaiStartParams => ({
    char: char(id, name),
    userProfile: {} as FanwaiStartParams['userProfile'],
    apiConfig: {} as FanwaiStartParams['apiConfig'],
    opts: { styleId: 'healing', wordCount: 1000, wordCountIsCustom: false, pov: 'third', worldSetting: '' },
    meta: { style: 'healing', randomMode: false, wordCount: 1000, pov: 'third', worldSetting: '' },
});
const continueParams = (id: string, name: string, source: FanwaiContinueParams['source'] = 'shelf'): FanwaiContinueParams => ({
    char: char(id, name),
    story: {
        id: 'story-1', charId: id, charName: name, style: 'healing', wordCount: 1000,
        pov: 'third', worldSetting: '', content: '原文', createdAt: 0,
    },
    subApi: { baseUrl: 'https://api.example', apiKey: 'k', model: 'm' },
    direction: '继续写',
    source,
});
const flush = () => new Promise(r => setTimeout(r, 0));

describe('fanwaiTaskStore', () => {
    beforeEach(() => {
        h.generateFanwai.mockReset();
        h.continueFanwai.mockReset();
        h.getRecentMessagesByCharId.mockReset();
        h.getRecentMessagesByCharId.mockResolvedValue([]);
        // 每个用例从干净状态开始
        for (const id of ['c1', 'c2']) fanwaiTaskStore.clear(id);
        fanwaiTaskStore.clearDeepLink();
    });

    it('start 同步进入 loading，完成后可消费一次并收起提示', async () => {
        let resolve!: (v: unknown) => void;
        h.generateFanwai.mockReturnValue(new Promise(r => { resolve = r; }));

        fanwaiTaskStore.start(params('c1', '小甲'));
        expect(fanwaiTaskStore.get()).toMatchObject({ status: 'loading', charId: 'c1', charName: '小甲' });
        expect(fanwaiTaskStore.consume('c1')).toBeNull(); // loading 不取走

        resolve({ ok: true, content: '番外正文', format: 'text' });
        await flush();

        expect(fanwaiTaskStore.get()).toMatchObject({ status: 'ready', charId: 'c1', content: '番外正文' });
        const entry = fanwaiTaskStore.consume('c1');
        expect(entry).toMatchObject({ status: 'ready', content: '番外正文' });
        expect(fanwaiTaskStore.get().status).toBe('idle');
        expect(fanwaiTaskStore.consume('c1')).toBeNull();
    });

    it('按角色分开存，.ready 优先于 loading，两个角色互不覆盖', async () => {
        let resolveB!: (v: unknown) => void;
        h.generateFanwai.mockImplementation((c: { id: string }) =>
            c.id === 'c1' ? Promise.resolve({ ok: true, content: '甲的番外' })
                : new Promise(r => { resolveB = r; }),
        );

        fanwaiTaskStore.start(params('c1', '小甲'));
        fanwaiTaskStore.start(params('c2', '小乙'));
        await flush();

        expect(fanwaiTaskStore.getFor('c1')).toMatchObject({ status: 'ready', content: '甲的番外' });
        expect(fanwaiTaskStore.getFor('c2').status).toBe('loading');
        expect(fanwaiTaskStore.get()).toMatchObject({ status: 'ready', charId: 'c1' });

        resolveB({ ok: true, content: '乙的番外' });
        await flush();
        expect(fanwaiTaskStore.getFor('c2')).toMatchObject({ status: 'ready', content: '乙的番外' });
        expect(fanwaiTaskStore.getFor('c1')).toMatchObject({ status: 'ready', content: '甲的番外' });
    });

    it('深链点开后带 deepLink 标记，消费即清', async () => {
        h.generateFanwai.mockResolvedValue({ ok: true, content: '正文' });
        fanwaiTaskStore.start(params('c1', '小甲'));
        await flush();

        fanwaiTaskStore.requestOpen('c1');
        expect(fanwaiTaskStore.getDeepLink()).toBe('c1');
        expect(fanwaiTaskStore.get()).toMatchObject({ status: 'ready', deepLink: true });

        fanwaiTaskStore.consume('c1');
        expect(fanwaiTaskStore.getDeepLink()).toBeNull();
        expect(fanwaiTaskStore.get().status).toBe('idle');
    });

    it('生成失败落成 error，可被消费用于重试', async () => {
        h.generateFanwai.mockResolvedValue({ ok: false, reason: 'api_error' });
        fanwaiTaskStore.start(params('c1', '小甲'));
        await flush();
        expect(fanwaiTaskStore.get()).toMatchObject({ status: 'error', reason: 'api_error' });
        expect(fanwaiTaskStore.consume('c1')).toMatchObject({ status: 'error' });
    });

    it('同角色重起一篇后，旧生成结果迟到也不会覆盖新任务', async () => {
        const resolvers: ((v: unknown) => void)[] = [];
        h.generateFanwai.mockImplementation(() => new Promise(r => { resolvers.push(r); }));

        fanwaiTaskStore.start(params('c1', '小甲'));
        const firstAt = (fanwaiTaskStore.getFor('c1') as { startedAt: number }).startedAt;
        fanwaiTaskStore.start(params('c1', '小甲'));
        const secondAt = (fanwaiTaskStore.getFor('c1') as { startedAt: number }).startedAt;
        expect(secondAt).toBeGreaterThanOrEqual(firstAt);
        await flush(); // 等两次 DB 读取结束、generateFanwai 都挂上

        resolvers[1]({ ok: true, content: '新番外' });
        await flush();
        expect(fanwaiTaskStore.getFor('c1')).toMatchObject({ status: 'ready', content: '新番外', startedAt: secondAt });

        resolvers[0]({ ok: true, content: '旧番外' });
        await flush();
        expect(fanwaiTaskStore.getFor('c1')).toMatchObject({ status: 'ready', content: '新番外', startedAt: secondAt });
    });

    it('startContinue 同步进 loading，完成后消费拿到续写增量与合并全文', async () => {
        let resolve!: (v: unknown) => void;
        h.continueFanwai.mockReturnValue(new Promise(r => { resolve = r; }));

        fanwaiTaskStore.startContinue(continueParams('c1', '小甲', 'shelf'));
        expect(fanwaiTaskStore.get()).toMatchObject({
            status: 'loading', kind: 'continue', source: 'shelf', storyId: 'story-1', charId: 'c1',
        });
        expect(fanwaiTaskStore.consume('c1')).toBeNull();

        resolve({ ok: true, content: '续写片段' });
        await flush();

        expect(fanwaiTaskStore.get()).toMatchObject({ status: 'ready', kind: 'continue', content: '续写片段' });
        const entry = fanwaiTaskStore.consume('c1');
        expect(entry).toMatchObject({
            status: 'ready', kind: 'continue', source: 'shelf', storyId: 'story-1',
            content: '续写片段', baseContent: '原文', fullContent: '原文\n\n续写片段',
        });
        expect(fanwaiTaskStore.get().status).toBe('idle');
    });

    it('续写失败落成 error，并带上 source/storyId 供提示条深链', async () => {
        h.continueFanwai.mockResolvedValue({ ok: false, reason: 'no_sub_api' });
        fanwaiTaskStore.startContinue(continueParams('c1', '小甲', 'generator'));
        await flush();
        expect(fanwaiTaskStore.get()).toMatchObject({
            status: 'error', kind: 'continue', source: 'generator', reason: 'no_sub_api',
        });
        expect(fanwaiTaskStore.consume('c1')).toMatchObject({ status: 'error' });
    });

    it('续写与生成混用时，同角色旧任务迟到结果也不覆盖新任务', async () => {
        const resolvers: ((v: unknown) => void)[] = [];
        h.generateFanwai.mockImplementation(() => new Promise(r => { resolvers.push(r); }));
        h.continueFanwai.mockImplementation(() => new Promise(r => { resolvers.push(r); }));

        fanwaiTaskStore.startContinue(continueParams('c1', '小甲'));
        fanwaiTaskStore.start(params('c1', '小甲'));
        await flush();

        resolvers[1]({ ok: true, content: '新番外', format: 'text' });
        await flush();
        expect(fanwaiTaskStore.getFor('c1')).toMatchObject({ status: 'ready', kind: 'generate', content: '新番外' });

        resolvers[0]({ ok: true, content: '旧续写' });
        await flush();
        expect(fanwaiTaskStore.getFor('c1')).toMatchObject({ status: 'ready', kind: 'generate', content: '新番外' });
    });
});
