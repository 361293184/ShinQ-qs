import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImageSquare } from '@phosphor-icons/react';
import { useOS } from '../../../context/OSContext';
import TokenImg from '../../os/TokenImg';
import { AppID } from '../../../types';
import { useLauncherLook, type LauncherWidgetComponent, type LauncherWidgetProps } from '../widgetTypes';
import { SquareSlot } from './SquareSlot';
import { DesktopAnniversaryWidget, DsqSettingsModal } from './AnniversaryWidget';

/** 方图组件：外观设置里 launcherWidgets 的 dsq 槽位，没设图时显示「设置方图」入口，点击打开外观设置。
 *  本地二改：长按（或右键）弹设置，可在「方图 / 纪念日」之间切换；纪念日模式显示选定角色 + 相伴天数。 */
export const SquareImageWidget = ({ editing, staticPreview }: LauncherWidgetProps) => {
    const { theme, openApp, characters, activeCharacterId } = useOS();
    const { contentColor, acnh, paper } = useLauncherLook();
    const image = theme.launcherWidgets?.['dsq'];
    const isAnniversary = theme.launcherDsqMode === 'anniversary';
    const [dsqCharId, setDsqCharId] = useState<string | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const longPressTimer = useRef<number | null>(null);
    const suppressClick = useRef(false);

    const dsqChar = useMemo(() => {
        if (!characters || characters.length === 0) return null;
        if (dsqCharId) return characters.find(c => c.id === dsqCharId) || characters[0];
        return characters.find(c => c.id === activeCharacterId) || characters[0];
    }, [characters, dsqCharId, activeCharacterId]);

    const openDsqSettings = useCallback(() => {
        if (editing || staticPreview) return;
        suppressClick.current = true;
        setDsqCharId(dsqChar?.id || activeCharacterId || characters[0]?.id || null);
        setSettingsOpen(true);
    }, [editing, staticPreview, dsqChar, activeCharacterId, characters]);

    const startPress = useCallback(() => {
        if (editing || staticPreview) return;
        if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
        longPressTimer.current = window.setTimeout(() => { openDsqSettings(); longPressTimer.current = null; }, 450);
    }, [editing, staticPreview, openDsqSettings]);
    const endPress = useCallback(() => {
        if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; }
    }, []);
    useEffect(() => () => { if (longPressTimer.current) window.clearTimeout(longPressTimer.current); }, []);

    const containerProps = {
        onPointerDown: startPress,
        onPointerUp: endPress,
        onPointerLeave: endPress,
        onPointerCancel: endPress,
        onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); openDsqSettings(); },
    };

    return (
        <SquareSlot>
            {isAnniversary ? (
                <div className="w-full h-full" {...containerProps}>
                    <DesktopAnniversaryWidget
                        contentColor={contentColor}
                        acnh={acnh}
                        paper={paper}
                        char={dsqChar}
                        bgImage={image}
                        onOpenSettings={() => { suppressClick.current = false; if (!editing) openDsqSettings(); }}
                    />
                </div>
            ) : (
            <button type="button" aria-label="在外观中设置桌面方图"
                {...containerProps}
                onClick={() => {
                    if (suppressClick.current) { suppressClick.current = false; return; }
                    if (!editing) openApp(AppID.Appearance);
                }}
                className="relative w-full h-full rounded-[1.75rem] overflow-hidden cursor-pointer animate-fade-in transition-transform active:scale-[0.98]"
                style={paper ? {
                    background: image ? 'rgba(224,221,215,0.26)' : 'rgba(224,221,215,0.38)',
                    border: '1px solid rgba(91,72,51,0.07)',
                    boxShadow: '0 5px 16px rgba(91,72,51,0.055)',
                    color: contentColor,
                } : acnh ? {
                    background: 'rgb(247,243,223)',
                    border: '2px solid #e8e2d6',
                    boxShadow: '0 6px 18px rgba(61,52,40,0.12)',
                    color: contentColor,
                } : {
                    background: image ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.28)',
                    border: '1px solid rgba(255,255,255,0.18)',
                    boxShadow: '0 8px 30px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.07)',
                    color: contentColor,
                }}
            >
                {image ? (
                    <TokenImg value={image} alt="" className="w-full h-full object-cover" loading="lazy" />
                ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
                        <ImageSquare aria-hidden="true" size={26} />
                        <span className="text-[11px] leading-snug opacity-65">设置方图</span>
                    </div>
                )}
            </button>
            )}
            {settingsOpen && (
                <DsqSettingsModal
                    open={settingsOpen}
                    initialCharId={dsqCharId}
                    onClose={() => setSettingsOpen(false)}
                />
            )}
        </SquareSlot>
    );
};

/**
 * 装饰图组件：launcherWidgets 的 tl / tr / wide 槽位各一个，square 为 true 的取格子里最大的居中正方形。
 * 只在对应槽位有图时可用（availableLauncherWidgets），所以这里不管没图的情况。
 * OSContext 每分钟、每条新消息都会变，图本身只在槽位里的图换了时重画。
 */
export const decorImageWidget = (slot: 'tl' | 'tr' | 'wide', square: boolean): LauncherWidgetComponent => {
    const DecorImageWidget = () => {
        const { theme } = useOS();
        const image = theme.launcherWidgets?.[slot];
        return useMemo(() => {
            const content = (
                <div className="w-full h-full rounded-2xl overflow-hidden shadow-md border border-white/20 animate-fade-in">
                    <TokenImg value={image} className="w-full h-full object-cover" alt="" loading="lazy" />
                </div>
            );
            return square ? <SquareSlot>{content}</SquareSlot> : content;
        }, [image]);
    };
    return DecorImageWidget;
};
