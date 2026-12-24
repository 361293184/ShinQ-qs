/**
 * 拾光 App —— 收藏馆。
 *
 * 从「扁平番外书架」升级为三级收藏馆：
 *   L1 角色卡片横滑（只显示有内容的角色）
 *   L2 角色主页：来信 / 番外 两个入口
 *   L3 列表：来信按年份分章（信封形态） / 番外迷你书网格
 *   再往下是各自的详情页（番外可转发/续写，来信可回信/删除）
 *
 * 数据层：番外仍走 fanwaiStories（结构不动），来信走新增的 collectedLetters，
 * 在 UI 层用 utils/letter/shelf 归一化成按角色聚合的汇总。
 * AppID 保持 Fanwai 不变（改名要同步注册点/消息判定/localStorage key，风险远大于收益）。
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useOS } from '../context/OSContext';
import { AppID, CharacterProfile, FanwaiStory, LetterRecord } from '../types';
import { DB } from '../utils/db';
import { resolveSubApiSlot } from '../utils/apiSlots';
import { type SubApiConfig } from '../utils/fanwaiGenerator';
import { fanwaiTaskStore, useFanwaiTask, useFanwaiTaskDeepLink } from '../utils/fanwai/fanwaiTaskStore';
import { buildShelfSummaries } from '../utils/letter/shelf';
import { saveLetterReply } from '../utils/letter/reply';
import { storyParts } from '../components/fanwai/fanwaiVisual';
import ShelfCharacterRail from '../components/fanwai/ShelfCharacterRail';
import CharacterShelfHome from '../components/fanwai/CharacterShelfHome';
import LetterListView from '../components/fanwai/LetterListView';
import LetterDetailView from '../components/fanwai/LetterDetailView';
import FanwaiListView from '../components/fanwai/FanwaiListView';
import FanwaiDetailView from '../components/fanwai/FanwaiDetailView';

type ShelfRoute = 'rail' | 'home' | 'letters' | 'fanwai';

const FanwaiApp: React.FC = () => {
    const {
        closeApp, fanwaiStories, deleteFanwaiStory, updateFanwaiStory,
        collectedLetters, deleteCollectedLetter,
        characters, updateCharacter, addToast, openApp, setActiveCharacterId, apiConfig,
    } = useOS();

    const [route, setRoute] = useState<ShelfRoute>('rail');
    const [charId, setCharId] = useState<string | null>(null);
    const [letterDetail, setLetterDetail] = useState<LetterRecord | null>(null);
    const [storyDetail, setStoryDetail] = useState<FanwaiStory | null>(null);
    const shelfTask = useFanwaiTask();
    const fanwaiDeepLink = useFanwaiTaskDeepLink();
    const continuing = shelfTask.status === 'loading' && shelfTask.kind === 'continue' && shelfTask.source === 'shelf';

    // 归一化 + 按角色聚合（只保留有内容的角色）。列表与计数都从这里取，避免多份派生状态。
    const summaries = useMemo(
        () => buildShelfSummaries(characters, fanwaiStories, collectedLetters),
        [characters, fanwaiStories, collectedLetters],
    );
    const summary = useMemo(
        () => summaries.find(s => s.charId === charId) || null,
        [summaries, charId],
    );

    /**
     * 清理历史孤儿：删角色时级联清拾光是后来才加的，之前删掉的角色会留下番外/来信。
     * 列表侧 buildShelfSummaries 已经不再显示它们，这里再把库里的也删掉。
     * 守卫 characters.length > 0：角色还没加载完时无法判断谁被删了，宁可这次不清也不能误删。
     * purgedRef 保证一次启动只扫一遍。
     */
    const purgedRef = useRef(false);
    useEffect(() => {
        if (purgedRef.current || characters.length === 0) return;
        purgedRef.current = true;
        const aliveIds = new Set(characters.map(c => c.id));
        const orphanStories = fanwaiStories.filter(s => !!s.charId && !aliveIds.has(s.charId));
        const orphanLetters = collectedLetters.filter(l => !!l.charId && !aliveIds.has(l.charId));
        if (orphanStories.length === 0 && orphanLetters.length === 0) return;
        for (const s of orphanStories) DB.deleteFanwaiStory(s.id).catch(() => {});
        for (const l of orphanLetters) DB.deleteCollectedLetter(l.id).catch(() => {});
        const parts: string[] = [];
        if (orphanStories.length > 0) parts.push(`${orphanStories.length} 篇番外`);
        if (orphanLetters.length > 0) parts.push(`${orphanLetters.length} 封信`);
        addToast(`已清理已删角色留下的${parts.join(' · ')}`, 'info');
    }, [characters, fanwaiStories, collectedLetters, addToast]);

    /** 番外 → 转发给角色：写长期记忆 + 注入私聊卡片 + 跳回私聊。 */
    const handleForward = async (story: FanwaiStory, role: CharacterProfile) => {
        const { title, body } = storyParts(story);
        const dateStr = new Date().toISOString().slice(0, 10);
        const flatBody = body.replace(/\s+/g, ' ');
        const summaryText = `${flatBody.slice(0, 120)}${flatBody.length > 120 ? '…' : ''}`;

        updateCharacter(role.id, {
            memories: [...(role.memories || []), {
                id: `mem-fanwai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                date: dateStr,
                summary: `「${title}」是关于你的一篇番外：${summaryText}`,
                mood: 'creative',
            }],
        });

        await DB.saveMessage({
            charId: role.id,
            role: 'user',
            type: 'fanwai_card',
            content: title,
            metadata: {
                fanwaiStory: {
                    title,
                    summary: summaryText,
                    charName: story.charName,
                    style: story.style,
                    wordCount: story.wordCount,
                    pov: story.pov,
                    content: story.content,
                    ...(story.format === 'html' ? { format: 'html' as const, htmlType: story.htmlType || 'custom' } : {}),
                },
            },
        });

        setStoryDetail(null);
        setActiveCharacterId(role.id);
        openApp(AppID.Chat);
        addToast(`已转发给 ${role.name}，ta 已经读到这篇番外`, 'success');
    };

    /** 番外 → 续写：交给全局 store 后台跑，写好后点提示条深链回来落库。 */
    const handleContinue = (story: FanwaiStory, direction: string) => {
        if (story.format === 'html' || continuing) return;
        const char = characters.find(c => c.id === story.charId);
        if (!char) { addToast('找不到这篇番外的角色', 'error'); return; }
        const resolvedSub = resolveSubApiSlot(apiConfig);
        const subApi: SubApiConfig = {
            baseUrl: resolvedSub?.baseUrl || '',
            apiKey: resolvedSub?.apiKey || '',
            model: resolvedSub?.model || '',
        };
        fanwaiTaskStore.startContinue({ char, story, subApi, direction, source: 'shelf' });
    };

    /** 全局提示条点「点我阅读」回到拾光：消费续写结果并落库，失败时回到原详情页重试。 */
    useEffect(() => {
        if (!fanwaiDeepLink) return;
        const candidate = fanwaiTaskStore.getFor(fanwaiDeepLink);
        // 只接拾光续写的深链，别误消费生成页任务（那条由 Chat 消费）
        if (candidate.status === 'idle' || candidate.kind !== 'continue' || candidate.source !== 'shelf') return;
        const entry = fanwaiTaskStore.consume(fanwaiDeepLink);
        if (!entry || entry.status === 'loading') return;
        const story = fanwaiStories.find(s => s.id === entry.storyId);
        if (entry.status === 'ready') {
            if (!story) { addToast('这篇番外已不存在，无法写入续写', 'error'); return; }
            const updated: FanwaiStory = {
                ...story,
                content: entry.fullContent ?? (story.content + '\n\n' + entry.content),
                continuedAt: Date.now(),
            };
            setCharId(story.charId);
            setRoute('fanwai');
            setStoryDetail(updated);
            updateFanwaiStory(updated.id, updated);
            addToast('续写完成', 'success');
        } else {
            if (story) { setCharId(story.charId); setRoute('fanwai'); setStoryDetail(story); }
            addToast(entry.reason === 'no_sub_api' ? '副 API 未配置，无法续写' : '续写失败，点击重试', 'error');
        }
    }, [fanwaiDeepLink, fanwaiStories, updateFanwaiStory, addToast]);

    /** 来信 → 回信（与聊天页共用同一套：落库 + 幂等记忆 + 短期上下文）。 */
    const handleLetterReply = async (letter: LetterRecord, text: string) => {
        const char = characters.find(c => c.id === letter.charId);
        if (!char) { addToast('找不到这封信的角色', 'error'); return; }
        await saveLetterReply(letter, text, char, updateCharacter);
        addToast('回信已寄出', 'success');
    };

    /** 来信 → 去聊天找这个角色。 */
    const handleOpenChat = (letter: LetterRecord) => {
        setActiveCharacterId(letter.charId);
        openApp(AppID.Chat);
    };

    // —— 渲染：详情页优先，其次按层级 ——
    if (letterDetail) {
        return (
            <LetterDetailView
                letter={letterDetail}
                onReply={handleLetterReply}
                onDelete={async (letter) => {
                    await deleteCollectedLetter(letter.id);
                    setLetterDetail(null);
                }}
                onOpenChat={handleOpenChat}
                onBack={() => setLetterDetail(null)}
                onClose={closeApp}
            />
        );
    }

    if (storyDetail) {
        return (
            <FanwaiDetailView
                story={storyDetail}
                characters={characters}
                continuing={continuing}
                onForward={handleForward}
                onDelete={async (story) => {
                    await deleteFanwaiStory(story.id);
                    setStoryDetail(null);
                }}
                onContinue={handleContinue}
                onBack={() => setStoryDetail(null)}
                onClose={closeApp}
            />
        );
    }

    if (!summary || route === 'rail') {
        return (
            <ShelfCharacterRail
                summaries={summaries}
                onSelect={(id) => { setCharId(id); setRoute('home'); }}
                onClose={closeApp}
            />
        );
    }

    if (route === 'home') {
        return (
            <CharacterShelfHome
                summary={summary}
                onOpenLetters={() => setRoute('letters')}
                onOpenFanwai={() => setRoute('fanwai')}
                onBack={() => setRoute('rail')}
                onClose={closeApp}
            />
        );
    }

    if (route === 'letters') {
        return (
            <LetterListView
                charName={summary.charName}
                letters={summary.letters}
                onOpen={setLetterDetail}
                onBack={() => setRoute('home')}
                onClose={closeApp}
            />
        );
    }

    return (
        <FanwaiListView
            charName={summary.charName}
            stories={summary.stories}
            onOpen={setStoryDetail}
            onBack={() => setRoute('home')}
            onClose={closeApp}
        />
    );
};

export default FanwaiApp;
