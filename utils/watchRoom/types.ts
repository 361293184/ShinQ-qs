/**
 * 观影室的数据形状。
 *
 * 只有文本，没有视频。视频本体不落库——一部电影几个 G，塞进 IndexedDB 迟早被系统清掉，
 * 还不如省下空间，下次重新选文件。
 */

/** 一句台词或一段画面描述，都挂在影片时间轴上。 */
export type TimelineLine = {
    start: number;
    end: number;
    text: string;
    /** 这一帧画面下方的字幕原文。硬字幕只能靠看图读，有就存下来当台词用。 */
    sub?: string;
};

/** 一部片子的观看记录。id 是「文件名+大小+时长」的指纹，用来认出「上次那部」。 */
export type WatchRecord = {
    id: string;
    title: string;
    /** 字节数，参与指纹，也用来在列表里显示片子有多大 */
    size: number;
    /** 片长（秒） */
    duration: number;
    /** 上次看到第几秒 */
    at: number;
    /** 播到 92% 以上算看完 */
    finished: boolean;
    updatedAt: number;
    /** 画面时间轴（视觉模型逐帧描述） */
    visual: TimelineLine[];
    /** 台词时间轴（语音识别） */
    transcript: TimelineLine[];
    /** 画面已经解析到第几秒，用来断点续解析 */
    visualUntil: number;
};

/** 「同一部片子」的判定依据。改名就认不出，所以记录列表里留了手动关联入口。 */
export function filmFingerprint(name: string, size: number, duration: number): string {
    const base = name.replace(/\.[^.]+$/, '').trim().toLowerCase();
    return `${base}|${size}|${Math.round(duration)}`;
}
