import React, { useLayoutEffect, useRef, useState } from 'react';
import PhotoSendDialog from './PhotoSendDialog';
import { MAX_ALBUM_PHOTOS, trackAlbumPhotoSend } from '../../utils/albumPhotoSend';
import { classifyVideoFile } from '../../utils/videoMessage';

/** 聊天相册选图：隐藏的多选 input + 发送确认框，私聊和群聊共用。input 由外部 ref 拉起。 */
export default function AlbumPhotoPicker({ inputRef, onImageSelect, videoEnabled }: {
    inputRef: React.RefObject<HTMLInputElement>;
    onImageSelect: (file: File, original: boolean) => void | Promise<void>;
    /** 允许同一个入口选视频：视频不弹图片发送确认框，直接交给发送方按类型分流。 */
    videoEnabled?: boolean;
}) {
    const [pending, setPending] = useState<{ files: File[]; truncated: boolean } | null>(null);
    // 逐张发送时每次都取最新的发送函数：前一张发完后引用回复、消息列表已经刷新，
    // 用点「发送」那一刻的旧闭包会让每张图都带上同一条引用。
    const latestSelect = useRef(onImageSelect);
    useLayoutEffect(() => { latestSelect.current = onImageSelect; });
    const sendAll = async (files: File[], originals: boolean[]) => {
        trackAlbumPhotoSend(originals);
        for (let i = 0; i < files.length; i++) await latestSelect.current(files[i], originals[i]);
    };
    const handleFiles = async (all: File[]) => {
        // 视频不进发送确认框（没有原图/压缩选项），按选中的先后直接交给发送方。
        const videos: File[] = [], images: File[] = [];
        for (const file of all) {
            const isVideo = videoEnabled ? (await classifyVideoFile(file).catch(() => ({ isVideo: false }))).isVideo : false;
            (isVideo ? videos : images).push(file);
        }
        if (videos.length) {
            void (async () => { for (const video of videos) await latestSelect.current(video, true); })();
        }
        if (images.length) setPending({ files: images.slice(0, MAX_ALBUM_PHOTOS), truncated: images.length > MAX_ALBUM_PHOTOS });
    };
    return <>
        <input type="file" ref={inputRef} className="hidden" accept={videoEnabled ? 'image/*,video/*' : 'image/*'} multiple onChange={e => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length) void handleFiles(files);
        }} />
        {pending && <PhotoSendDialog files={pending.files} truncated={pending.truncated} onClose={() => setPending(null)}
            onSend={originals => { const { files } = pending; setPending(null); void sendAll(files, originals); }} />}
    </>;
}
