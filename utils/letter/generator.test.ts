/**
 * 来信生成器 prompt 拼装测试。
 * 重点锁记忆宫殿召回块的注入行为：给了素材必须进 prompt，没给不出现空区块。
 */
import { describe, expect, it } from 'vitest';
import { buildLetterPrompt, parseLetterOutput, fallbackGist } from './generator';
import type { CharacterProfile, UserProfile } from '../../types';

const char = {
    id: 'char-1',
    name: '阿澄',
    systemPrompt: '温柔、话不多',
} as unknown as CharacterProfile;

const user = { name: '小澄' } as unknown as UserProfile;

const baseOpts = {
    occasion: { name: '春节', label: '除夕', tier: 'core' as const },
    date: '2026-02-16',
};

describe('buildLetterPrompt · 记忆宫殿召回块', () => {
    it('给了召回素材时，注入「你在记忆里翻出来的片段」区块', () => {
        const prompt = buildLetterPrompt(char, user, {
            ...baseOpts,
            palaceMemories: ['[约 2025-02-16] 一起去城隍庙看灯，你把糖画掉地上了'],
        });
        expect(prompt).toContain('你在记忆里翻出来的片段');
        expect(prompt).toContain('城隍庙看灯');
        // 素材块应出现在主任务区之前（属于人设底色/素材区）
        expect(prompt.indexOf('你在记忆里翻出来的片段')).toBeLessThan(prompt.indexOf('## Task: 写一封信'));
    });

    it('没给素材时不出现空区块，其余 prompt 正常拼装', () => {
        const prompt = buildLetterPrompt(char, user, { ...baseOpts });
        expect(prompt).not.toContain('你在记忆里翻出来的片段');
        expect(prompt).toContain('春节');
        expect(prompt).toContain('阿澄');
    });
});

describe('parseLetterOutput · 格式兜底', () => {
    it('按【标题】【正文】【要点】切分', () => {
        const parsed = parseLetterOutput('【标题】新年\n【正文】\n第一段。\n\n落款\n【要点】写了新年的事');
        expect(parsed.title).toBe('新年');
        expect(parsed.body).toContain('第一段');
        expect(parsed.gist).toBe('写了新年的事');
    });

    it('没有标记时首行当标题、其余当正文', () => {
        const parsed = parseLetterOutput('一封没有格式的信\n正文从这里开始');
        expect(parsed.title).toBe('一封没有格式的信');
        expect(parsed.body).toBe('正文从这里开始');
    });

    it('要点缺失时用首尾句拼兜底', () => {
        const gist = fallbackGist('第一句在这里。\n中间。\n最后一句在这里。');
        expect(gist).toContain('第一句在这里');
        expect(gist).toContain('最后一句在这里');
        expect(gist).toContain('……');
    });
});
