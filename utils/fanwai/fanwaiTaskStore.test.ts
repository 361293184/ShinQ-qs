// utils/fanwai/fanwaiTaskStore.test.ts
// 番外后台生成回归守卫：切到别的 App 后生成结果不丢；按角色分开存；就绪优先于生成中；
// 深链点开后消费一次即收起；同角色重起一篇时旧结果不能覆盖新任务。
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
    generateFanwai: vi.fn(),
    getRecentMessagesByCharId: vi.fn(),
}));

vi.mock('../fanwaiGenerator', () => ({ generateFanwai: h.generateFanwai }));
vi.mock('../db', () => ({ DB: { getRecentMessagesByCharId: h.getRecentMessagesByCharId } }));

import { fanwaiTaskStore, type FanwaiStartParams } from './fanwaiTaskStore';

const char = (id: string, name: string) => ({ id, name }) as FanwaiStartParams['char'];
const params = (id: string, name: string): FanwaiStartParams => ({
    char: char(id, name),
    userProfile: {} as FanwaiStartParams['userProfile'],
    apiConfig: {} as FanwaiStartParams['apiConfig'],
    opts: { styleId: 'healing', wordCount: 1000, wordCountIsCustom: false, pov: 'third', worldSetting: '' },
    meta: { style: 'healing', randomMode: false, wordCount: 1000, pov: 'third', worldSetting: '' },
});
const flush = () => new Promise(r => setTimeout(r, 0));

describe('fanwaiTaskStore', () => {
    beforeEach(() => {
        h.generateFanwai.mockReset();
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
});
