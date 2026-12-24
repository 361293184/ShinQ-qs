import React, { useEffect, useRef } from 'react';
import { useOS } from '../../context/OSContext';
import { AppID } from '../../types';
import { useFanwaiTask, fanwaiTaskStore } from '../../utils/fanwai/fanwaiTaskStore';
import { Feather, CaretRight } from '@phosphor-icons/react';

// 全局「番外」后台生成/续写提示 —— 与 ChatBroadcast（「xx 正在回应」）同高度、同体量，挂在 PhoneShell。
// 生成/续写中离开页面照样常驻；写好后变成「点我阅读」，点一下按来源深链回生成页或拾光详情页。
const FanwaiGenIndicator: React.FC = () => {
    const task = useFanwaiTask();
    const { openApp, setActiveCharacterId, addToast } = useOS();
    const notifiedRef = useRef<number | null>(null);

    useEffect(() => {
        if (task.status !== 'ready' && task.status !== 'error') return;
        const { startedAt } = task;
        const reason = task.status === 'error' ? task.reason : undefined;
        if (notifiedRef.current === startedAt) return;
        notifiedRef.current = startedAt;
        const isContinue = task.kind === 'continue';
        if (task.status === 'ready') addToast(isContinue ? '番外续写好了，点上方提示阅读' : '番外写好了，点上方提示阅读', 'success');
        else addToast(
            reason === 'no_sub_api'
                ? `副 API 未配置，番外${isContinue ? '续写' : '生成'}失败`
                : `番外${isContinue ? '续写' : '生成'}失败，点击重试`,
            'error',
        );
    }, [task, addToast]);

    if (task.status === 'idle') return null;

    const ready = task.status === 'ready';
    const error = task.status === 'error';
    const isContinue = task.kind === 'continue';
    const inProgress = isContinue
        ? `番外续写中${task.charName ? ' · ' + task.charName : ''}`
        : `番外生成中${task.charName ? ' · ' + task.charName : ''}`;
    const label = ready ? (isContinue ? '番外续写好了 · 点我阅读' : '番外写好了 · 点我阅读')
        : error ? (isContinue ? '番外续写失败 · 点击重试' : '番外生成失败 · 点击重试')
        : inProgress;

    const onTap = () => {
        fanwaiTaskStore.requestOpen(task.charId);
        if (task.source === 'shelf') {
            openApp(AppID.Fanwai);
        } else {
            setActiveCharacterId(task.charId);
            openApp(AppID.Chat);
        }
    };

    return (
        <div data-sully-top-notice className="fixed left-1/2 -translate-x-1/2 z-[999]"
            style={{ top: 'calc(var(--safe-top) + 44px)' }}>
            <button type="button" onClick={onTap}
                className="flex items-center gap-2 pl-3 pr-3.5 py-1.5 rounded-full backdrop-blur-xl active:scale-95 transition cursor-pointer"
                style={ready
                    ? {
                        background: 'linear-gradient(100deg, rgba(64,50,28,.88), rgba(44,34,20,.88))',
                        border: '1px solid rgba(232,193,126,.38)',
                        boxShadow: '0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,232,180,.16)',
                    }
                    : error
                        ? {
                            background: 'linear-gradient(100deg, rgba(60,28,28,.88), rgba(40,18,18,.88))',
                            border: '1px solid rgba(240,160,160,.35)',
                            boxShadow: '0 10px 30px rgba(0,0,0,.45)',
                        }
                        : {
                            background: 'linear-gradient(100deg, rgba(20,36,32,.85), rgba(12,22,20,.85))',
                            border: '1px solid rgba(160,230,200,.28)',
                            boxShadow: '0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(190,240,215,.16)',
                        }}>
                {ready
                    ? <Feather size={12} weight="fill" className="text-[#F0D6A0]" />
                    : error
                        ? <Feather size={12} weight="bold" className="text-[#F0A0A0]" />
                        : <span className="w-3 h-3 border-2 border-emerald-200/40 border-t-emerald-200 rounded-full animate-spin" />}
                <span className={`text-[11px] tracking-[0.04em] whitespace-nowrap font-light ${ready ? 'text-[#F7E7C8]' : error ? 'text-[#F7D6D6]' : 'text-white/90'}`}>
                    {label}
                </span>
                {(ready || error) && <CaretRight size={11} weight="bold" className={error ? 'text-[#F0A0A0]' : 'text-[#F0D6A0]'} />}
            </button>
        </div>
    );
};

export default FanwaiGenIndicator;
