// 番外后台生成接线守卫（源码级断言）。
// 生成状态放在全局 store、指示条挂在 PhoneShell、深链回 Chat 打开预览——
// 这三处 any 一处断掉都能编译通过，但「切到别的页面继续生成、好了点一下回来读」会静默失效。
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const shell = read('../../components/PhoneShell.tsx');
const indicator = read('../../components/os/FanwaiGenIndicator.tsx');
const chat = read('../../apps/Chat.tsx');
const genPage = read('../../components/fanwai/FanwaiGeneratePage.tsx');
const shelf = read('../../apps/FanwaiApp.tsx');

describe('番外后台生成 — 全局指示条接线', () => {
    it('PhoneShell 挂载了全局指示条', () => {
        expect(shell).toContain("import FanwaiGenIndicator from './os/FanwaiGenIndicator'");
        expect(shell).toContain('<FanwaiGenIndicator />');
    });

    it('提示条高度和体量与「正在回应」横幅对齐', () => {
        expect(indicator).toContain("top: 'calc(var(--safe-top) + 44px)'");
        expect(indicator).toContain('py-1.5 rounded-full');
        expect(indicator).toContain('text-[11px]');
    });

    it('指示条点击后深链回私聊对应角色', () => {
        expect(indicator).toContain('fanwaiTaskStore.requestOpen(task.charId)');
        expect(indicator).toContain('setActiveCharacterId(task.charId)');
        expect(indicator).toContain('openApp(AppID.Chat)');
        expect(indicator).toContain('番外写好了 · 点我阅读');
    });

    it('Chat 消费深链自动打开番外页', () => {
        expect(chat).toContain('useFanwaiTaskDeepLink()');
        expect(chat).toContain('setFanwaiOpen(true)');
        expect(chat).toContain('fanwaiTaskStore.clearDeepLink()');
    });

    it('生成页把生成交给 store，遮罩返回改为后台生成，并消费结果预览', () => {
        expect(genPage).toContain('fanwaiTaskStore.start(');
        expect(genPage).toContain('fanwaiTaskStore.consume(char.id)');
        expect(genPage).toContain('<span>后台生成</span>');
        expect(genPage).toContain('可以先去别的页面，写好后点顶部提示回来读');
    });

    it('提示条按 kind/source 区分续写文案与深链去向', () => {
        expect(indicator).toContain('番外续写好了 · 点我阅读');
        expect(indicator).toContain('番外续写中');
        expect(indicator).toContain("openApp(AppID.Fanwai)");
    });

    it('Chat 不抢拾光续写的深链', () => {
        expect(chat).toContain("task.source === 'shelf'");
        expect(chat).toContain("if (fanwaiDeepLink && char?.id === fanwaiDeepLink && !isShelfTask)");
    });

    it('生成页与拾光两处续写都交给 store，拾光消费深链后落库', () => {
        expect(genPage).toContain("fanwaiTaskStore.startContinue(");
        expect(genPage).toContain("source: 'generator'");
        expect(genPage).toContain('entry.fullContent ?? entry.content');
        expect(shelf).toContain("fanwaiTaskStore.startContinue(");
        expect(shelf).toContain("source: 'shelf'");
        expect(shelf).toContain('useFanwaiTaskDeepLink()');
        expect(shelf).toContain('updateFanwaiStory(updated.id, updated)');
    });
});
