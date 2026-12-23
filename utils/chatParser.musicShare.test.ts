import { describe, expect, it, vi } from 'vitest';
import { ChatParser } from './chatParser';
import { DB } from './db';

/**
 * [[MUSIC_ACTION:share|歌名|歌手]] —— 角色主动分享一首真歌：
 * 搜到 → 发 intent='share' 的可播放音乐卡；搜不到 → 不发卡、正文保留。
 */
const sharedSong = { songId: 186016, name: '晴天', artists: '周杰伦', album: '叶惠美', albumPic: 'https://pic/cover.jpg', duration: 269, fee: 0 };

const run = async (content: string, searchResult: typeof sharedSong | null) => {
    const charId = `c-music-share-${Date.now()}-${Math.random()}`;
    const toast = vi.fn();
    const out = await ChatParser.parseAndExecuteActions(content, charId, '阿一', toast, {
        getListeningSnapshot: () => null,
        searchShareSong: vi.fn().mockResolvedValue(searchResult),
        joinListeningTogether: vi.fn(),
        addSongToCharPlaylist: vi.fn(),
    });
    const cards = (await DB.getMessagesByCharId(charId, true)).filter(m => m.type === 'music_card');
    return { out, cards, toasts: toast.mock.calls.map(c => c[0] as string) };
};

describe('MUSIC_ACTION share 角色主动分享', () => {
    it('搜到真歌：发 share 音乐卡，标签从正文剥掉', async () => {
        const { out, cards, toasts } = await run('给你一首我最近常听的[[MUSIC_ACTION:share|晴天|周杰伦]]，晚上听正合适', sharedSong);
        expect(out).toBe('给你一首我最近常听的，晚上听正合适');
        expect(cards).toHaveLength(1);
        expect(cards[0].metadata?.intent).toBe('share');
        expect(cards[0].metadata?.song?.songId).toBe(sharedSong.songId);
        expect(cards[0].metadata?.song?.name).toBe('晴天');
        expect(cards[0].metadata?.addedToPlaylistTitle).toBeUndefined();
        expect(toasts).toEqual(['阿一 分享了一首歌：晴天']);
    });

    it('只给歌名不带歌手也能发卡', async () => {
        const { cards } = await run('[[MUSIC_ACTION:share|晴天]]', sharedSong);
        expect(cards.map(c => c.metadata?.intent)).toEqual(['share']);
    });

    it('搜不到：不发卡、正文保留，提示找过但没找到', async () => {
        const { out, cards, toasts } = await run('送你一首[[MUSIC_ACTION:share|不存在的歌|没有人]]', null);
        expect(out).toBe('送你一首');
        expect(cards).toEqual([]);
        expect(toasts).toEqual(['阿一 想分享《不存在的歌》，但曲库里没找到这首']);
    });

    it('标签带不全（缺歌名）时不搜不发卡', async () => {
        const search = vi.fn().mockResolvedValue(sharedSong);
        const charId = `c-music-share-empty-${Date.now()}`;
        const out = await ChatParser.parseAndExecuteActions('[[MUSIC_ACTION:share|]]', charId, '阿一', vi.fn(), {
            getListeningSnapshot: () => null,
            searchShareSong: search,
            joinListeningTogether: vi.fn(),
            addSongToCharPlaylist: vi.fn(),
        });
        expect(search).not.toHaveBeenCalled();
        expect(out).toBe('');
        expect((await DB.getMessagesByCharId(charId, true)).filter(m => m.type === 'music_card')).toEqual([]);
    });
});

describe('MUSIC_ACTION share · 主动消息冻结歌兜底', () => {
    // 主动消息路径：worker 把「角色此刻在听的那首」冻进 directive 传进来（见 attachSceneSong）。
    const frozen = { id: 186016, name: '晴天', artists: '周杰伦' };

    const runFrozen = async (content: string, searchResult: typeof sharedSong | null, frozenSong: typeof frozen | null) => {
        const charId = `c-share-frozen-${Date.now()}-${Math.random()}`;
        const toast = vi.fn();
        const search = vi.fn().mockResolvedValue(searchResult);
        const out = await ChatParser.parseAndExecuteActions(content, charId, '阿一', toast, {
            getListeningSnapshot: () => null,
            searchShareSong: search,
            joinListeningTogether: vi.fn(),
            addSongToCharPlaylist: vi.fn(),
        }, undefined, undefined, undefined, frozenSong);
        const cards = (await DB.getMessagesByCharId(charId, true)).filter(m => m.type === 'music_card');
        return { out, cards, searchCalls: search.mock.calls.length, toasts: toast.mock.calls.map(c => c[0] as string) };
    };

    it('歌名对得上冻结歌：直接用冻结歌发卡，不再搜索', async () => {
        const { cards, searchCalls } = await runFrozen('此刻循环这首[[MUSIC_ACTION:share|晴天|周杰伦]]', null, frozen);
        expect(cards).toHaveLength(1);
        expect(cards[0].metadata?.intent).toBe('share');
        expect(cards[0].metadata?.song?.name).toBe('晴天');
        expect(searchCalls).toBe(0);
    });

    it('只给歌名且对得上冻结歌：同样跳过搜索直接发冻结歌卡', async () => {
        const { cards, searchCalls } = await runFrozen('[[MUSIC_ACTION:share|晴天]]', null, frozen);
        expect(searchCalls).toBe(0);
        expect(cards).toHaveLength(1);
        expect(cards[0].metadata?.song?.name).toBe('晴天');
    });

    it('冻结歌与标签歌名对不上：不发错的歌，走「没找到」', async () => {
        const { cards, toasts } = await runFrozen('[[MUSIC_ACTION:share|另一首歌|某人]]', null, frozen);
        expect(cards).toEqual([]);
        expect(toasts).toEqual(['阿一 想分享《另一首歌》，但曲库里没找到这首']);
    });

    it('冻结歌与标签歌名对不上但搜索搜到了：正常发搜到的卡', async () => {
        const { cards } = await runFrozen('[[MUSIC_ACTION:share|夜航星|尚雯婕]]', sharedSong, frozen);
        expect(cards).toHaveLength(1);
        expect(cards[0].metadata?.song?.songId).toBe(sharedSong.songId);
    });
});
