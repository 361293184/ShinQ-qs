import ChatRecordManager from '../components/chat/ChatRecordManager';
import { buildChatRerollPrompt } from '../utils/chatRerollPrompt';
import { findAppLock, readAppLocks } from '../utils/appLock';
import { clearLocationPin } from '../utils/userLocation';
import {avatarFrameLayer} from '../utils/avatarFrameTarget';
import ChatRuntimeStyle from '../components/chat/ChatRuntimeStyle';
import { ChatSubtitleLayer } from '../components/chat/ChatSubtitleLayer';
import { readChatTranslationStyle, readSubtitleSettings, saveSubtitleSettings, type ChatTranslationStyle } from '../utils/chatTranslationStyle';
import { isSavedFontId } from '../utils/fontLibrary';
import { subscribePageForeground } from '../utils/pageForeground';
import {homePhoneAppearance,HOME_PHONE_BUBBLES} from './room3d/homePhoneAppearance';

import { publishReplyDisplay, stopReplyRuns } from '../utils/chatReplyCancellation';
import { usePetChatView } from '../utils/desktopPet/chatActivity';
import { stopInstantChat } from '../utils/amsgInstantChat';
import {resolvePsycheAppearance} from '../utils/psycheAppearance';
import { readThinkingTranslation, translateThinkingMessage } from '../utils/thinkingTranslation';
import { isRunnableLlmApi, resolveAuxiliaryApi, resolveSubApiSlot } from '../utils/apiSlots';
import { resolveDialogueApi } from '../utils/characterApi';
import { startsNewTimeSegment } from '../utils/chatMessageGrouping';
import ChatMessageRows from '../components/chat/ChatMessageRows';
import StickerLibrary from '../components/chat/StickerLibrary';
import EmojiExportDialog from '../components/chat/EmojiExportDialog';
import BlobRefStyle from '../components/chat/BlobRefStyle';
import React, { useState, useEffect, useRef, useLayoutEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
import ChatSendProgress from '../components/chat/ChatSendProgress';
import { getChatSendProgress, subscribeChatSendProgress, cancelChatSendProgress } from '../utils/chatSendProgress';
import { createPortal } from 'react-dom';
import { useOS } from '../context/OSContext';
import { DB } from '../utils/db';
import { isVisibleChatMessage } from '../utils/chatMessageVisibility';
import { chatCharacterDisplayName } from '../utils/characterRemark';
import { useChatDecorationViewport, useChatViewportAnchor } from '../utils/useChatViewportAnchor';
import { hasDecorationMotion } from '../utils/chatDecorationViewport';
import { AppID, CharacterProfile, Message, MessageType, MemoryFragment, Emoji, EmojiCategory, DailySchedule, ScheduleSlot, Anniversary } from '../types';
import { processImage, processImageToBlob } from '../utils/file';
import { safeResponseJson, extractContent } from '../utils/safeApi';
import { isOutputLimitReason, outputLimitShortMessage, readFinishReason } from '../utils/outputLimit';
import { buildChatFineTuneCss, mergeChatFineTune } from '../utils/chatFineTuneCss';
import ChatList from '../components/chat/ChatList';
import { FadersHorizontal } from '@phosphor-icons/react';
import TokenImg from '../components/os/TokenImg';
import { isScheduleFeatureOn, isScheduleGeneratingFor, requestDailySchedule, SCHEDULE_LANDED_EVENT, subscribeScheduleGenerating, type ScheduleLandedEventDetail } from '../utils/scheduleGenerator';
import { CONTRACT_APPOINTMENTS_CHANGED } from '../utils/contractAppointments';
import { editDailyScheduleSlot, getDailyScheduleForChar } from '../utils/dailySchedule';
import { useLocalDateKey } from '../hooks/useLocalDateKey';
import { resolveCharTimeZone } from '../utils/timezone';
import { generateSlotTheater } from '../utils/theaterGenerator';
import TheaterPlayer from '../components/schedule/TheaterPlayer';
import { buildSARMemoryBoundaryInstruction, formatMessageWithTime, normalizeMessageContent } from '../utils/messageFormat';
import { getRoomLabel } from '../utils/memoryPalace/types';
import { XhsMcpClient, extractNotesFromMcpData, normalizeXhsLiteDetail } from '../utils/xhsMcpClient';
import { extractWebpageContent, detectFirstUrl, detectXhsShortUrl, extractXhsShareTitle, isXhsUrl, extractXhsNoteLink, expandShortUrl, type ExtractedWebpage } from '../utils/webpageExtractor';
import { isVideoShareUrl, parseVideoShareUrl, parseXhsNoteFromShareUrl } from '../utils/videoParser';
import { getProxyWorkerUrl } from '../utils/proxyWorker';
import { shouldAttachMainVisionImages } from '../utils/mainVisionCapability';
import { isDevDebugAvailable } from '../utils/devDebug';
import { isImageValue, migrateDataUrlToRef, putImageBlob, putImageBlobDeduped, useBlobRefUrl } from '../utils/blobRef';
import {
    classifyVideoFile,
    normalizeVideoMimeForUpload,
    readVideoMeta,
    VIDEO_MAX_DESCRIBE_SECONDS,
    VIDEO_MAX_UPLOAD_BYTES,
} from '../utils/videoMessage';
import { describeVideoForMessage } from '../utils/videoApi';
import { describeXhsNoteMedia } from '../utils/xhsMedia';
import { buildReplySnapshotContent } from '../utils/applyAssistantPostProcessing';
import { mergeLifeRecordReview, resolveLifeRecordCard } from '../utils/lifeRecords';
import { isMcdConfigured } from '../utils/mcdMcpClient';
import { isMcdActivatedInMessages, MCD_ACTIVATE_TRIGGER, MCD_DEACTIVATE_TRIGGER } from '../utils/mcdToolBridge';
import { isLuckinConfigured } from '../utils/luckinMcpClient';
import { isLuckinActivatedInMessages, LUCKIN_ACTIVATE_TRIGGER, LUCKIN_DEACTIVATE_TRIGGER } from '../utils/luckinToolBridge';
import { generateLetter, extractImageMarkers } from '../utils/letter/generator';
import { saveLetterReply, letterReplyMeta } from '../utils/letter/reply';
import { indexLetterToPalace } from '../utils/letter/letterMemory';
import {
    readLastSeenDate,
    writeLastSeenDate,
    hasLetterWritten,
    markLetterWritten,
    resolveLetterTrigger,
    isLetterEligible,
    isLetterEnabled,
} from '../utils/letter/letterTrigger';
import { checkSpecialDatesDetailed } from '../utils/realtimeWorldCore';
import LetterEnvelope from '../components/letter/LetterEnvelope';
import type { LetterRecord, LetterOccasion, LetterToneId } from '../types';
import MessageItem, { ThinkingChainBlock } from '../components/chat/MessageItem';
import ImageGenPanel from '../components/chat/ImageGenPanel';
import NovelReaderPanel from '../components/chat/NovelReaderPanel';
import FanwaiGeneratePage from '../components/fanwai/FanwaiGeneratePage';
import { fanwaiTaskStore, useFanwaiTaskDeepLink } from '../utils/fanwai/fanwaiTaskStore';
import VoiceFavoritesPortal from '../components/chat/VoiceFavoritesPortal';
import type { ChatHistoryWindowRange } from '../utils/chatHistoryWindow';
import { CollaborationStore } from '../features/collaboration/store';
import type { CollaborationTransferMessage } from '../features/collaboration/types';
const CollaborationWindow = React.lazy(() => import('../features/collaboration/CollaborationWindow'));
import { generateImage as generateImageApi, loadCharImageSettings, loadUserImageSettings } from '../utils/imageGen';
import {
    buildExecution,
    buildExecutionFromPreset,
    type ImageGenExecution,
    type ImageGenSubjectType,
} from '../utils/imageGenDirector';
import McdMiniApp from '../components/mcd/McdMiniApp';
import LuckinMiniApp from '../components/luckin/LuckinMiniApp';
import LuckinLocationModal from '../components/luckin/LuckinLocationModal';
import LuckinHelpModal from '../components/luckin/LuckinHelpModal';
import { PRESET_THEMES, DEFAULT_ARCHIVE_PROMPTS } from '../components/chat/ChatConstants';
import { resolveChatTheme } from '../utils/groupChat/theme';
import ChatHeader from '../components/chat/ChatHeaderShell';
import {useChatTailProfileGesture} from '../hooks/useChatTailProfileGesture';
import ChatCharacterProfile from '../components/chat/ChatCharacterProfile';
import CharacterEntryTransition from '../components/chat/CharacterEntryTransition';
import {resolveDecorationTheme} from '../utils/chatDecoration';
import {DecorationTab} from '../components/chat/ChatDecorationPanel';
import {ChatTrialControls, type ChatDecorationTrial} from '../components/chat/ChatDecorationTrial';
import ChatAppearanceWardrobe from '../components/chat/ChatAppearanceWardrobe';
import ChatInputArea from '../components/chat/ChatInputArea';
import ConfirmDialog from '../components/os/ConfirmDialog';
import Checkbox from '../components/os/Checkbox';
import SelfHarmNoticeCard from '../components/chat/SelfHarmNoticeCard';
import { dismissSelfHarmNotice, isSelfHarmNoticeDismissed, matchesSelfHarmIntent } from '../utils/selfHarmNotice';
import { IS_IOS_PACKAGE } from '../utils/iosPackage';
import { useConfirmDialog } from '../hooks/useConfirmDialog';
import { claimLargeImageRoundNotice, LARGE_IMAGE_ROUND_NOTICE } from '../utils/chatImageBudget';
import { loadChatInputPreferences, saveChatInputPreferences } from '../utils/chatInputPreferences';
import InstantChatRouteNotice from '../components/chat/InstantChatRouteNotice';
import { loadMusicPlaybackSnapshot } from '../context/MusicContext';
import { acquireChatReply } from '../utils/chatReplyLock';
import { getThinkingChainSettings } from '../utils/thinkingChainPrompt';
import { recordRecallReceipt } from '../utils/memoryPalace/recallReceipts';
import { hybridSearch } from '../utils/memoryPalace/hybridSearch';
import { acceptRevision, trailingModelReply, type TurnPreview } from '../utils/chatTurnRevision';
import { isModelReply } from '../utils/customApps/chatMessage';
import { previewTurnRevision } from '../utils/chatTurnGeneration';
import MemoryRepairPortal, {type CalibrationTab} from '../components/chat/MemoryRepairPortal';
import FavoritesPortal from '../components/chat/VoiceFavoritesPortal';
import { appShortcutLaunch } from '../utils/appShortcutLaunch';
import ForwardTargetModal from '../components/chat/ForwardTargetModal';
import ChatModals from '../components/chat/ChatModals';
import ChatHistoryCleanupModal from '../components/chat/ChatHistoryCleanupModal';
import type { ChatCleanupPlan } from '../utils/chatHistoryCleanup';
import Modal from '../components/os/Modal';
import MemoryContextSelfCheck from '../components/chat/MemoryContextSelfCheck';
import ScheduleChangeNotice from '../components/chat/ScheduleChangeNotice';
import ActiveMsg2SettingsModal from '../components/chat/ActiveMsg2SettingsModal';
import AwayMessageSettingsModal from '../components/chat/AwayMessageSettingsModal';
import { cancelCloudAwayTasks } from '../utils/awayMessage';
import ThinkingChainSettingsModal from '../components/chat/ThinkingChainSettingsModal';
import OfflineSettingsModal from '../components/chat/OfflineSettingsModal';
import OfflineInputBall from '../components/chat/OfflineInputBall';
import OfflinePhoneBall from '../components/chat/OfflinePhoneBall';
import OfflinePhonePanel from '../components/chat/OfflinePhonePanel';
import { extractPhoneHolderMarker, readPhoneHolder, subscribePhoneHolder, writePhoneHolder, type PhoneHolder } from '../utils/offlineMode/phoneHolder';
import LocationPickerModal from '../components/chat/LocationPickerModal';
import { isOfflineEnabled, normalizeOfflineConfig } from '../utils/offlineMode/offlineSettings';
import { buildOfflineDividerContent, buildOfflineOpeningRequest } from '../utils/offlineMode/offlinePrompts';
import { useChatAI } from '../hooks/useChatAI';
import { pickVoiceHydrationTargets, readChatRefreshTail } from '../utils/chatPerfHelpers';
import { useChatAutoReply } from '../hooks/useChatAutoReply';
import { useChatDraft } from '../hooks/useChatDraft';
import { cleanTextForTts, parseVoiceOutput } from '../utils/minimaxTts';
import { collectVoiceBatchSubtitle, isPoisonedVoiceSubtitle } from '../utils/voiceSubtitle';
import {
    canSynthesizeSpeech,
    characterHasVoice,
    cleanTextForTtsProvider,
    providerUsesRawVoiceMarkup,
    stripTtsMarkupForDisplay,
    synthesizeSpeechDetailed,
} from '../utils/ttsRouter';
import { playVoiceAudio, primeVoiceAudio, stopVoiceAudio, voicePlaybackErrorMessage, shouldAutoGenerateVoice, shouldAutoPlayGeneratedVoice } from '../utils/voicePlayback';
import { useStreamingVoice } from '../hooks/useStreamingVoice';
import StreamingVoiceBar from '../components/voice/StreamingVoiceBar';
import type { StoredMessageVoice, TtsAudioSource } from '../utils/messageVoiceStorage';
import { streamElevenLabsSpeech, type StreamedVoice } from '../utils/elevenLabsStream';
import { voiceLanguageAnalyticsValue, voiceLanguagePromptLabel } from '../utils/voiceLanguage';
import { fetchBlobForShare, shareOrDownloadBlob } from '../utils/shareExport';
import { resolveMiniMaxApiKey } from '../utils/minimaxApiKey';
import { resolveFishAudioApiKey, stripFishMarkupForDisplay, cleanTextForTtsFish } from '../utils/fishAudioTts';
import { resolveTtsProvider } from '../utils/ttsProvider';
import { resolveActiveSound, playWhiteboxSound, unlockWhiteboxAudio, parseWhiteboxSound, upsertWhiteboxSound, stripWhiteboxSoundDirective, WhiteboxSound } from '../utils/whiteboxSound';
import WhiteboxSoundEditor from '../components/chat/WhiteboxSoundEditor';
import { useChatNotificationSound } from '../hooks/useChatNotificationSound';
import { normalizeTranslationLangLabel, isTranslationLangPreset } from '../utils/translationLang';
import { trackDiaryEvent, trackEvent, noteMessageSent } from '../utils/analytics';
import { markAmsgStateDirty, markAmsgStateDirtyForAll } from '../utils/amsgStateSync';
import { CUSTOM_APP_CHAT_CHANGED_EVENT } from '../utils/customApps/writes';
import { AMSG_INSTANT_CHAT_PENDING_EVENT, AMSG_INSTANT_CHAT_PENDING_LS_KEY, getInstantChatPending } from '../utils/amsgInstantChat';
import { resolveSARModuleSpeechSource } from '../utils/vrWorld/sarModuleRuntime';
import {
    VOICE_FAVORITES_CHANGED_EVENT,
    getVoiceFavorite,
    listVoiceFavorites,
    removeVoiceFavorite,
    saveVoiceFavorite,
} from '../utils/voiceFavorites';
import {
    CONTENT_FAVORITES_CHANGED_EVENT,
    contentFavoriteIdForMessage,
    listContentFavorites,
    removeContentFavoriteById,
    saveMessageContentFavorite,
    saveConversationContentFavorite,
} from '../utils/contentFavorites';
import { SCHEDULE_CHANGE_EVENT, type ScheduleChangeEventDetail } from '../utils/scheduleChange';
import {
    CONTEXT_RANGE_POLICY_VERSION,
    computeContextRangeSnapshot,
    countMessagesFrom,
    getMemoryPalaceHighWaterMarkForContext,
    loadCharacterContextRange,
    resolveContextRangeMode,
    type ContextRangeMode,
} from '../utils/chatContextRange';
import {
    createChatHistoryWindow,
    expandChatHistoryWindow,
} from '../utils/chatHistoryWindow';
import type { CollaborationInstallableArtifact } from '../features/collaboration/types';
import {
    installableToCharacterPatch,
    installableToChatTheme,
    installableToLauncherWidget,
    installableToCustomAppPackage,
    installableToThemePatch,
    installableToWorldbooks,
    validateInstallableArtifact,
} from '../features/collaboration/makers';
import { resolveWorldbookCategoryMeta, upsertMountedWorldbooks } from '../utils/worldbook';
import { buildImageChatContext } from '../utils/imageGenContext';

const HISTORY_WINDOW_RADIUS = 25;
const HISTORY_WINDOW_BATCH_SIZE = 30;

const VOICE_LANG_LABELS: Record<string, string> = { en: 'English', ja: '日本語', ko: '한국어', fr: 'Français', es: 'Español' };
/** 即时对话那一轮回复「推送陆续到齐」的宽限时间，也就是自动合成的补扫窗口有多长（见下面的 auto-TTS effect）。 */
const INSTANT_VOICE_SCAN_WINDOW_MS = 30_000;

// 确认框正文是一次性交出去的节点，勾选状态只能放在自己的组件里
function DontRemindAgain({ onChange }: { onChange: (next: boolean) => void }) {
    const [checked, setChecked] = useState(false);
    return <Checkbox checked={checked} label="不再提示" onChange={next => { setChecked(next); onChange(next); }} />;
}

export interface HomePhoneChatProps {characterId:string;getContext:()=>string;onBack:()=>void}
const Chat: React.FC<{homePhone?:HomePhoneChatProps}> = ({homePhone}) => {
    const playChatNotificationSound = useChatNotificationSound();
    const { appearancePresets = [] } = useOS();
    const osAppearanceFonts = useMemo(() => appearancePresets.flatMap(preset => preset.theme.customFont?.startsWith('data:')
        ? [{ name: preset.name, source: preset.theme.customFont }] : []), [appearancePresets]);
    const { activeApp, characters, activeCharacterId: osActiveCharacterId, setActiveCharacterId, addCharacter, updateCharacter, updateUserProfile, apiConfig, updateApiConfig, apiPresets, availableModels, addApiPreset, closeApp, openApp, customThemes, addCustomTheme, removeCustomTheme, worldbooks, addWorldbook, updateTheme, saveAppearancePreset, addToast, showError, userProfile, lastMsgTimestamp, groups, characterGroups, clearUnread, unreadMessages, realtimeConfig, memoryPalaceConfig, updateMemoryPalaceConfig, remoteVectorConfig, syncEmotionApiToAllCharacters, theme: baseOsTheme, openDateWithChar, addFanwaiStory, addCollectedLetter, collectedLetters, chatDeepLinkCharId, consumeChatDeepLink, openAppManagerToInstall } = useOS();
    const wardrobeCharacter = characters.find(c=>c.id===osActiveCharacterId) || characters[0];
    const [trial,setTrial] = useState<(ChatDecorationTrial & {ownerId:string}) | null>(null);
    // 装扮试用能换一个角色预览聊天；那个角色的窗口被锁着时不给预览，否则锁被绕过、未读也会被清掉。
    const liveTrial = !homePhone && activeApp===AppID.Chat && trial?.ownerId===wardrobeCharacter?.id && characters.some(c=>c.id===trial?.characterId) && !findAppLock(readAppLocks(),'chat',trial.characterId,Date.now()) ? trial : null;
    const activeCharacterId=homePhone?.characterId??liveTrial?.characterId??osActiveCharacterId;
    const savedCharacter = characters.find(c=>c.id===activeCharacterId) || characters[0];
    const char = useMemo(()=>liveTrial && savedCharacter ? {...savedCharacter,...liveTrial.patch} : savedCharacter,[savedCharacter,liveTrial]);
    const sendProgress = useSyncExternalStore(subscribeChatSendProgress, () => getChatSendProgress(activeCharacterId), () => null);
    const osTheme = useMemo(()=>homePhone?homePhoneAppearance(baseOsTheme):resolveDecorationTheme(baseOsTheme,char),[baseOsTheme,char,!!homePhone]);
    const localDateKey = useLocalDateKey();

    // 记忆宫殿高水位（用于清空聊天时的安全检查）
    const getMemoryPalaceHWM = useCallback(async (charId: string): Promise<number> => {
        try {
            const { getMemoryPalaceHighWaterMark } = await import('../utils/memoryPalace/pipeline');
            return getMemoryPalaceHighWaterMark(charId);
        } catch { return 0; }
    }, []);
    const [messages, setMessages] = useState<Message[]>([]);
179-194
    // 生图：已处理过的消息 id（去重，避免 messages 变化导致重复触发）；手动生图面板开关
    const processedMsgIdsRef = useRef<Set<number>>(new Set());
    const [showImageGenPanel, setShowImageGenPanel] = useState(false);
    // 来信：生成中 / 待展示的信（信封浮层）
    const [letterComposing, setLetterComposing] = useState(false);
    const [pendingLetter, setPendingLetter] = useState<LetterRecord | null>(null);
    // 来信触发判定需要「用户纪念日」（按 MM-DD 命中 core）；一次性加载，失败降级为空。
    const [letterAnniversaries, setLetterAnniversaries] = useState<Anniversary[]>([]);
    // 即时对话：这一轮已经交给云端、还没等到回复。它跟 isTyping 不一样——生成不在这台
    // 设备上跑，所以要扛得住关页面重开（记录落在 localStorage，见 amsgInstantChat）。
    const [instantChatPending, setInstantChatPending] = useState(false);
    const [totalMsgCount, setTotalMsgCount] = useState(0);
    const [visibleCount, setVisibleCount] = useState(30);
    const [windowedFocusMsgId, setWindowedFocusMsgId] = useState<number | null>(null);
    const [flashMsgId, setFlashMsgId] = useState<number | null>(null);
    // 角色切换/进入时的缓入开关：先 false（透明），下一帧转 true，靠 CSS transition 平滑淡入。
    // 初值 false 让首次打开也是淡入、且不会有"先显示再变透明"的闪烁。
    // 角色切换「登场」过场是否显示。切换/进入角色时由 useLayoutEffect 在绘制前置真，覆盖住加载、避免闪到新聊天。
    const [showEntry, setShowEntry] = useState(false);
    // 两级导航：'list'=会话列表（从桌面打开先看到），'chat'=当前联系人对话框。
    // 外部唤起（通知点击/主动消息）时 OSContext 会置 chatDeepLinkCharId，初始即直达对话框。
    const [view, setView] = useState<'list' | 'chat'>(() => (chatDeepLinkCharId ? 'chat' : 'list'));

    // 消费 deep link 标志并直达：既覆盖 mount 时已有标志（防止下次普通打开仍直达），
    // 也覆盖「Chat 已停在列表页、又收到一次通知点击」的运行时直达。
    useEffect(() => {
        if (!chatDeepLinkCharId) return;
        setActiveCharacterId(chatDeepLinkCharId);
        setView('chat');
        consumeChatDeepLink();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- setActiveCharacterId/consumeChatDeepLink 为稳定 useCallback
    }, [chatDeepLinkCharId, setActiveCharacterId, consumeChatDeepLink]);

    // 会话列表页回调：useCallback 稳定引用，避免 ChatList 的 memo 因箭头函数每次重渲染而失效。
    const handleListSelect = useCallback((charId: string) => {
        setActiveCharacterId(charId);
        setView('chat');
    }, [setActiveCharacterId]);
    const handleListClose = useCallback(() => closeApp(), [closeApp]);

    const WINDOW_RADIUS = 25;
    const draft = useChatDraft(activeCharacterId);
    const setInput = draft.set;
    const [showPanel, setShowPanel] = useState<'none' | 'actions' | 'emojis' | 'chars' | 'voice'>('none');
    // 线下模式：用户输入模式（对话=自动包引号 / 旁白=不加引号），设置弹窗开关
    const [offlineInputMode, setOfflineInputMode] = useState<'dialogue' | 'narration'>('dialogue');
    // 悬浮球吸附锚点：底栏那一层容器，球的纵坐标跟着它的上边缘走
    const offlineBallAnchorRef = useRef<HTMLDivElement>(null);
    // 线下手机道具：弹窗开关。三态（自己的 / 空 / 角色的）里的 holder 目前固定「自己的」，
    // 真正的易手判定要接主 API 的内联标记（下一步），这里先把外壳和入口跑通。
    const [phonePanelOpen, setPhonePanelOpen] = useState(false);
    const [phoneHolder, setPhoneHolder] = useState<PhoneHolder>('me');
    const [offlineSettingsOpen, setOfflineSettingsOpen] = useState(false);
    const [novelReaderOpen, setNovelReaderOpen] = useState(false);
    const [fanwaiOpen, setFanwaiOpen] = useState(false);
    const fanwaiDeepLink = useFanwaiTaskDeepLink();
    // 全局番外指示条点「点我阅读」：切回对应角色并直接打开番外页（预览由 store 消费）
    useEffect(() => {
        // 拾光续写的深链由 FanwaiApp 消费，Chat 不抢
        const task = fanwaiTaskStore.get();
        const isShelfTask = task.status !== 'idle' && task.source === 'shelf';
        if (fanwaiDeepLink && char?.id === fanwaiDeepLink && !isShelfTask) {
            setFanwaiOpen(true);
            fanwaiTaskStore.clearDeepLink();
        }
    }, [fanwaiDeepLink, char?.id]);
    // 语音收藏夹面板（加号面板「语音收藏」进入）
    const [favoritesOpen, setFavoritesOpen] = useState(false);
    // 协作文档（协同工作）面板 + 要预览的附件 assetId
    const [collaborationOpen, setCollaborationOpen] = useState(false);
    const [collaborationPreviewAssetId, setCollaborationPreviewAssetId] = useState<string | null>(null);
    const [calibrationTab, setCalibrationTab] = useState<CalibrationTab>('memory');
    const [memoryRepairOpen, setMemoryRepairOpen] = useState(false);
    const [profileCharacterId, setProfileCharacterId] = useState<string | null>(null);
    const [profileTabOnOpen, setProfileTabOnOpen] = useState<'当前' | '日程'>('当前');
    // 历史窗口（上游引入的机制）：跳到旧消息时把显示范围收窄，回到当前清空。
    // 本地定位仍走 windowedFocusMsgId，这里保留上游的状态/引用，让合并进来的回退逻辑能跑。
    const [historyWindowRange, setHistoryWindowRange] = useState<ChatHistoryWindowRange | null>(null);
    const historyWindowRangeRef = useRef<ChatHistoryWindowRange | null>(null);
    const historyWindowTotalRef = useRef(0);
    const historyWindowLoadingRef = useRef(false);
    const historyPrependAnchorRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
    const historyJumpUnlockTimerRef = useRef<number | null>(null);
    const historyWindowScrollEnabledRef = useRef(false);
    // 小说共读上下文（当前段落 + 学习模式），注入 AI 请求
    const novelCtxRef = useRef<{ bookTitle: string; passage: string; prevPassage?: string; learnMode: 0 | 1 | 2; recentVocab: any[] } | null>(null);
    // 必须是稳定引用：阅读器面板「卸载时上报 null」的 effect 依赖它，
    // 每次渲染都换新箭头函数会把刚上报的上下文立刻清掉。
    const handleNovelContextChange = useCallback((ctx: { bookTitle: string; passage: string; prevPassage?: string; learnMode: 0 | 1 | 2; recentVocab: any[] } | null) => {
        novelCtxRef.current = ctx;
    }, []);
    
    // Emoji State
    const [emojis, setEmojis] = useState<Emoji[]>([]);
    const [categories, setCategories] = useState<EmojiCategory[]>([]);
    const [activeCategory, setActiveCategory] = useState<string>('default');
    const [newCategoryName, setNewCategoryName] = useState('');
    const [emojiExport, setEmojiExport] = useState<{ emojis: Emoji[]; title: string } | null>(null);
    const [stickerManager, setStickerManager] = useState<{startImport?:string}|null>(null);
    const [newEmojiName, setNewEmojiName] = useState(''); // 表情包重命名输入框

    const scrollRef = useRef<HTMLDivElement>(null);
    const lastMsgIdRef = useRef<number | null>(null);
    // 最新图片在移动端异步解码后会把消息列表继续向下撑开。记录这一条，等真实高度
    // 确定后再补一次贴底；用户一旦主动向上翻，就清掉它，绝不抢滚动位置。
    const pendingMediaAutoScrollIdRef = useRef<number | null>(null);
    const scrollThrottleRef = useRef(0);
    const visibleCountRef = useRef(30);
    const activeCharIdRef = useRef(activeCharacterId);
    // 收藏面板里点一条「聊天」收藏：跨角色时先切角色，等新角色渲染完再跳消息
    const pendingFavoriteJumpRef = useRef<{ charId: string; messageId: number } | null>(null);
    // 流式预览接棒过的正式消息在当前会话内始终跳过入场动画，避免后续 DB 刷新时动画类又被加回来。
    const streamPreviewHandoverIdsRef = useRef<ReadonlySet<number>>(new Set());
    const registerStreamPreviewHandover = useCallback((charId: string, messageIds: number[]) => {
        if (activeCharIdRef.current !== charId || !messageIds.length) return;
        const next = new Set(streamPreviewHandoverIdsRef.current);
        messageIds.forEach(id => next.add(id));
        streamPreviewHandoverIdsRef.current = next;
    }, []);
    const charRef = useRef<typeof char>(null as any);
    // 白框提示音：记录当前角色"见过的最大消息 ID" + "上一条气泡到达时刻"，一轮回复只在首条气泡响一次。
    // 用 max-id 基线天然免疫：切角色/进入(先记基线不播)、翻旧历史(末尾 ID 变小不响)、自己发消息(role≠assistant 不响)。
    // lastAt 做回合去重：ta 一轮回复拆成多条气泡逐条下发（间隔 ≤2s），距上一条气泡 >3s 才算新回合、才响。
    const soundSyncRef = useRef<{ charId: string | null; maxId: number | null; lastAt: number | null }>({ charId: null, maxId: null, lastAt: null });
    // 回合去重阈值：气泡间最大间隔 = clamp(字数×50,500,2000)=2s，取 3s 安全合并同一轮，跨轮(LLM 延迟)一般远大于此。
    const SOUND_ROUND_GAP_MS = 3000;

    // Reply Logic
    const [replyTarget, setReplyTarget] = useState<Message | null>(null);

    const [modalType, setModalType] = useState<'none' | 'transfer' | 'chat-settings' | 'message-options' | 'edit-message' | 'delete-emoji' | 'delete-category' | 'add-category' | 'history-manager' | 'memory-line-calibration' | 'archive-settings' | 'archive-legacy-warning' | 'prompt-editor' | 'category-options' | 'category-visibility' | 'emoji-options' | 'rename-emoji' | 'rename-category' | 'schedule' | 'chrome-css' | 'chrome-sound' | 'memory-vectorize-confirm' | 'memory-vectorize-result'>('none');
    // 「聊天装扮」悬浮态：不走全屏 modal——圆气泡挂在聊天上，点开小面板边看真聊天边调。
    const [decorationTab, setDecorationTab] = useState<DecorationTab>('layout');
    // 自研悬浮微调面板已废弃：上游 ChatAppearanceWardrobe 的「布局 → 细节微调」已完整承载
    // （同一个 ChatFineTunePanel、同一份 char.chatFineTune，per-character 覆盖逻辑不变）
    const [scheduleData, setScheduleData] = useState<DailySchedule | null>(null);
  const [scheduleChangeNotice, setScheduleChangeNotice] = useState<ScheduleChangeEventDetail | null>(null);
  const dismissScheduleChangeNotice = useCallback(() => setScheduleChangeNotice(null), []);
    // 小剧场（窥视演出）：正在播放的时段索引（null = 未打开），以及生成中标志
    const [theaterSlotIdx, setTheaterSlotIdx] = useState<number | null>(null);
    const [isTheaterGenerating, setIsTheaterGenerating] = useState(false);
    const [theaterError, setTheaterError] = useState('');
    const pendingTheater = useRef<{ scheduleId: string; index: number } | null>(null);
    // 按角色判断（含云端在飞的那份）：聊天组件切角色时是复用的，共用一个标记会让下一个角色被跳过。
    const isScheduleGenerating = useSyncExternalStore(subscribeScheduleGenerating, () => isScheduleGeneratingFor(activeCharacterId), () => false);
    const [allHistoryMessages, setAllHistoryMessages] = useState<Message[]>([]);
    const [historyLoadedFor, setHistoryLoadedFor] = useState<string | null>(null);
    const [transferAmt, setTransferAmt] = useState('');
    const [transferNote, setTransferNote] = useState('');
    const [settingsContextLimit, setSettingsContextLimit] = useState(500);
    const [settingsContextRangeMode, setSettingsContextRangeMode] = useState<ContextRangeMode>('manual');
    const [settingsHideSysLogs, setSettingsHideSysLogs] = useState(false);
    const [inputPreferences, setInputPreferences] = useState(loadChatInputPreferences);
    const [settingsInputPreferences, setSettingsInputPreferences] = useState(loadChatInputPreferences);
    const [linkCardQuestion, setLinkCardQuestion] = useState<'linkCards' | 'xhsCards' | null>(null);
    const linkCardAnswer = useRef<((convert: boolean) => void) | null>(null);
    useEffect(() => () => { linkCardAnswer.current?.(false); linkCardAnswer.current = null; }, []);
    const decideLinkCard = async (kind: 'linkCards' | 'xhsCards'): Promise<boolean> => {
        const prefs = loadChatInputPreferences();
        if (prefs[kind] === false) return false;
        const notice = kind === 'xhsCards' ? 'xhsCardNoticeSeen' : 'linkCardNoticeSeen';
        if (prefs[notice]) return true;
        // A second simultaneous send keeps its text instead of replacing a pending question.
        if (linkCardAnswer.current) return false;
        return new Promise(resolve => { linkCardAnswer.current = resolve; setLinkCardQuestion(kind); });
    };
    const answerLinkCard = (convert: boolean) => {
        if (!linkCardQuestion) return;
        const notice = linkCardQuestion === 'xhsCards' ? 'xhsCardNoticeSeen' : 'linkCardNoticeSeen';
        const prefs = { ...loadChatInputPreferences(), [linkCardQuestion]: convert, [notice]: true };
        saveChatInputPreferences(prefs);
        setInputPreferences(prefs);
        setSettingsInputPreferences(prefs);
        const resolve = linkCardAnswer.current;
        linkCardAnswer.current = null;
        setLinkCardQuestion(null);
        resolve?.(convert);
    };
    const [settingsHtmlModeCustomPrompt, setSettingsHtmlModeCustomPrompt] = useState('');
    const [preserveContext, setPreserveContext] = useState(true);
    const contextSuiteAnyEnabled = memoryPalaceConfig.featureFlags?.recallRouter === true
        || memoryPalaceConfig.featureFlags?.interactionAdaptation === true
        || memoryPalaceConfig.featureFlags?.deepEngagement === true;
    const contextSuiteAllEnabled = memoryPalaceConfig.featureFlags?.recallRouter === true
        && memoryPalaceConfig.featureFlags?.interactionAdaptation === true
        && memoryPalaceConfig.featureFlags?.deepEngagement === true;
    const handleToggleContextSuite = () => {
        const enabled = !contextSuiteAnyEnabled;
        trackEvent('切换智能语境', {
            状态: enabled ? '开' : '关',
            此前: contextSuiteAllEnabled ? '全开' : contextSuiteAnyEnabled ? '部分开' : '全关',
        });
        updateMemoryPalaceConfig({
            featureFlags: {
                ...memoryPalaceConfig.featureFlags,
                recallRouter: enabled,
                interactionAdaptation: enabled,
                deepEngagement: enabled,
            },
        });
        addToast(enabled ? '已开启智能语境' : '已关闭智能语境，回复恢复旧流程', 'success');
    };
    const [isVectorizing, setIsVectorizing] = useState(false);
    // 记忆宫殿「一键存入」：打开设置弹窗时算出待处理条数（排除热区的真实口径），处理中显示逐轮进度
    const [vectorizePendingCount, setVectorizePendingCount] = useState<number | null>(null);
    const [vectorizeProgress, setVectorizeProgress] = useState('');
    const [retainRecentForVectorize, setRetainRecentForVectorize] = useState(false);
    const [vectorizeResult, setVectorizeResult] = useState<{
        processedMessages: number;
        storedMemories: number;
        retainedMessages: number;
        waterlineAlreadyAhead: boolean;
    } | null>(null);
    const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
    const [selectedEmoji, setSelectedEmoji] = useState<Emoji | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<EmojiCategory | null>(null); // For deletion modal
    const [editContent, setEditContent] = useState('');
    const [isSummarizing, setIsSummarizing] = useState(false);
    const fullArchiveLockRef = useRef(false);
    const sendInputLockRef = useRef(false);
    const [archiveProgress, setArchiveProgress] = useState('');
    const [showLocationPicker, setShowLocationPicker] = useState(false);
    const [showActiveMsg2Modal, setShowActiveMsg2Modal] = useState(false);
    const [showAwayMessageModal, setShowAwayMessageModal] = useState(false);
    const [showThinkingChainModal, setShowThinkingChainModal] = useState(false);
    const { requestConfirm, confirmDialog } = useConfirmDialog();
    const [showSelfHarmNotice, setShowSelfHarmNotice] = useState(false);

    // Archive Prompts State
    const [archivePrompts, setArchivePrompts] = useState<{id: string, name: string, content: string}[]>(DEFAULT_ARCHIVE_PROMPTS);
    const [selectedPromptId, setSelectedPromptId] = useState<string>('preset_rational');
    const [editingPrompt, setEditingPrompt] = useState<{id: string, name: string, content: string} | null>(null);

    // --- Multi-Select State ---
    const [selectionMode, setSelectionMode] = useState(false);
    const [showHistoryCleanup, setShowHistoryCleanup] = useState(false);
    useEffect(() => setShowHistoryCleanup(false), [activeCharacterId]);
    const [selectedMsgIds, setSelectedMsgIds] = useState<Set<number>>(new Set());
    // 思维链是 metadata.thinkingChain，没有独立 id，所以用宿主消息 id 作为键，
    // 与 selectedMsgIds 并行存在 —— 只勾思维链时只清 metadata，宿主消息保留。
    const [selectedThinkingMsgIds, setSelectedThinkingMsgIds] = useState<Set<number>>(new Set());

    // --- Translation State (per-character) ---
    // 翻译面板是否展开（上游新增：展开后才显示语言选择）
  const [translationEnabled, setTranslationEnabled] = useState(() => {
        try { return JSON.parse(localStorage.getItem(`chat_translate_enabled_${activeCharacterId}`) || 'false'); } catch { return false; }
    });
    const [translateSourceLang, setTranslateSourceLang] = useState(() => {
        // Fallback to legacy global key so existing users don't lose their setting on upgrade.
        return normalizeTranslationLangLabel(localStorage.getItem(`chat_translate_source_lang_${activeCharacterId}`)
            || localStorage.getItem('chat_translate_source_lang')
            || '日本語') || '日本語';
    });
    const [translateTargetLang, setTranslateTargetLang] = useState(() => {
        return normalizeTranslationLangLabel(localStorage.getItem(`chat_translate_lang_${activeCharacterId}`)
            || localStorage.getItem('chat_translate_lang')
            || '中文') || '中文';
    });
    const [translationExpanded, setTranslationExpanded] = useState(() => {
        try { return JSON.parse(localStorage.getItem(`chat_translate_expanded_${activeCharacterId}`) || 'false'); } catch { return false; }
    });
    const [translationStyle, setTranslationStyle] = useState<ChatTranslationStyle>(() => readChatTranslationStyle(activeCharacterId));
    const [subtitleSettings, setSubtitleSettings] = useState(() => readSubtitleSettings(activeCharacterId));
    // Which messages are currently showing "译" version (toggle state only, no API calls)
    const [showingTargetIds, setShowingTargetIds] = useState<Set<number>>(new Set());

    useEffect(()=>{if(trial && (!liveTrial || modalType!=='chrome-css'))setTrial(null);},[trial,liveTrial,modalType]);
    const profileOpen = !!char && (profileCharacterId === char.id || !!liveTrial?.showProfile);
    const openCharacterProfile = useCallback(() => {
        if (!char?.id) return;
        trackEvent('打开聊天角色名片');
        setShowPanel('none');
        setProfileTabOnOpen('当前');
        setProfileCharacterId(char.id);
    }, [char?.id]);
    useEffect(() => { setProfileCharacterId(null); }, [char?.id, activeApp]);

    // 手机在谁手里（线下道具）：切换角色时重读，主角色的回复里带 [[手机:…]] 时由后处理广播过来
    useEffect(() => {
        if (!char?.id) return;
        setPhoneHolder(readPhoneHolder(char.id));
        return subscribePhoneHolder((charId, holder) => {
            if (charId === char.id) setPhoneHolder(holder);
        });
    }, [char?.id]);
    // 线下模式：进会话就把「他手机里的内容」后台生成一次（副 API，每角色一份）。
    // 不预取的话，玩家第一次聊到手机细节时角色只能现编；生成完写进缓存，下一轮起注入摘要。
    const phonePrefetched = useRef('');
    useEffect(() => {
        if (!char?.id || (char as any).offlineConfig?.enabled !== true) return;
        if (phonePrefetched.current === char.id) return;
        const sub = resolveSubApiSlot(apiConfig);
        if (!sub) return;
        phonePrefetched.current = char.id;
        void import('../utils/offlineMode/charPhoneDigest')
            .then(({ ensureCharPhoneContent }) => ensureCharPhoneContent({
                char, user: userProfile, subApi: sub, timeoutMs: 0,
            }))
            .catch((error) => console.warn('[offline-phone] 预取手机内容失败', error));
    }, [char, userProfile, apiConfig]);
    // 手机道具兜底解析：本地管线在 applyAssistantPostProcessing 里已经解析过一次，
    // 但**云端 / worker 落库的回复走的是 OSContext 自己的 DB.saveMessage**，完全绕过后处理。
    // 所以在这里从消息流里再兜一遍——不管是哪条路径写进来的，界面看到消息就一定解析得到。
    const phoneMarkerSeen = useRef('');
    useEffect(() => {
        if (!char?.id) return;
        for (let i = messages.length - 1, scanned = 0; i >= 0 && scanned < 6; i--, scanned++) {
            const msg = messages[i];
            if (msg.role !== 'assistant') continue;
            const raw = typeof msg.content === 'string' ? msg.content : '';
            if (!raw.includes('手机')) continue;
            const msgKey = String(msg.id ?? '');
            if (phoneMarkerSeen.current === msgKey) return;
            const { holder } = extractPhoneHolderMarker(raw);
            if (holder) {
                phoneMarkerSeen.current = msgKey;
                writePhoneHolder(char.id, holder);
            }
            return;
        }
    }, [messages, char?.id]);
    // 自定义 App 以角色名义写的消息不是模型的回复：记忆诊断和本轮校准的气泡都只看模型那一轮。
    const memoryRepairRound = useMemo(() => {
        let assistantIndex = -1;
        for (let i = messages.length - 1; i >= 0; i--) {
            if (isModelReply(messages[i])) {
                assistantIndex = i;
                break;
            }
        }
        if (assistantIndex < 0) {
            return { sinceTs: Date.now(), userMessage: '', assistantReply: '', rows: [] };
        }
        let userIndex = -1;
        for (let i = assistantIndex - 1; i >= 0; i--) {
            if (messages[i].role === 'user') {
                userIndex = i;
                break;
            }
        }
        const rows = messages
            .slice(userIndex + 1)
            .filter(isModelReply);
        const assistantReply = rows.map(message => message.content)
            .join('\n');
        return {
            // receipt 在用户消息落库之后、助手回复落库之前产生；留 1 秒时钟误差容差。
            sinceTs: userIndex >= 0 ? Math.max(0, messages[userIndex].timestamp - 1000) : messages[assistantIndex].timestamp - 60_000,
            userMessage: userIndex >= 0 ? messages[userIndex].content : '',
            assistantReply, rows,
        };
    }, [messages]);
    const charDateKey = useLocalDateKey(resolveCharTimeZone(char));
    useEffect(() => { setTheaterSlotIdx(null); setTheaterError(''); }, [char?.id, charDateKey, activeApp]);
    charRef.current = char; // Keep ref in sync for async callbacks
    const historyContextRange = useMemo(() => {
        if (!char) return undefined;
        return computeContextRangeSnapshot(
            allHistoryMessages,
            {
                ...char,
                contextRangeMode: settingsContextRangeMode,
                contextLimit: settingsContextLimit,
            },
            getMemoryPalaceHighWaterMarkForContext(char.id),
        );
    }, [
        allHistoryMessages,
        char,
        settingsContextLimit,
        settingsContextRangeMode,
    ]);
    useEffect(() => {
        if (
            modalType !== 'history-manager'
            || allHistoryMessages.length === 0
            || !char?.contextUserStartMessageId
            || !historyContextRange?.userBreakpointExpired
        ) return;
        // 最大范围已经向前越过用户断点：立即清掉持久化断点，防止以后拉大时旧断点复活。
        updateCharacter(char.id, { contextUserStartMessageId: undefined });
    }, [
        modalType,
        allHistoryMessages.length,
        char?.id,
        char?.contextUserStartMessageId,
        historyContextRange?.userBreakpointExpired,
        updateCharacter,
    ]);
    const currentThemeId = char?.bubbleStyle || osTheme.chatDefaultBubbleStyle || 'default';
    // 解析逻辑抽到 utils/groupChat/theme.ts（群聊共用），行为不变
    const activeTheme = useMemo(
        () => homePhone?HOME_PHONE_BUBBLES:liveTrial?.bubble ?? resolveChatTheme(currentThemeId, customThemes, PRESET_THEMES),
        [currentThemeId, customThemes,!!homePhone,liveTrial?.bubble],
    );
    const draftKey = `chat_draft_${activeCharacterId}`;
    useEffect(() => {
        const refresh = (event: Event) => {
            if ((event as CustomEvent).detail === activeCharacterId) setInput(localStorage.getItem(draftKey) || '');
        };
        window.addEventListener('desktop-pet-chat-draft', refresh);
        return () => window.removeEventListener('desktop-pet-chat-draft', refresh);
    }, [activeCharacterId, draftKey]);

    // Filter categories and emojis by active character's visibility (used for both AI prompt and UI)
    const visibleCategories = useMemo(() => categories.filter(cat => {
        if (!cat.allowedCharacterIds || cat.allowedCharacterIds.length === 0) return true;
        return cat.allowedCharacterIds.includes(activeCharacterId);
    }), [categories, activeCharacterId]);

    const aiVisibleEmojis = useMemo(() => {
        const hiddenIds = new Set(categories.filter(c => c.personalOnly || !visibleCategories.some(vc => vc.id === c.id)).map(c => c.id));
        if (hiddenIds.size === 0) return emojis;
        return emojis.filter(e => !hiddenIds.has(e.categoryId || 'default'));
    }, [emojis, categories, visibleCategories]);




    // 小程序快照 ref: MiniApp 状态变化时塞进来, useChatAI 在 build system prompt 时读取并注入
    const mcdMiniAppRef = useRef<import('../utils/mcdToolBridge').McdMiniAppSnapshot | undefined>(undefined);
    const luckinMiniAppRef = useRef<import('../utils/luckinToolBridge').LuckinMiniAppSnapshot | undefined>(undefined);
    // 瑞幸聊天点单模式 (点"瑞一杯"激活: 角色直接调真实工具, 注入定位)
    const luckinChatRef = useRef<import('../utils/luckinToolBridge').LuckinChatState | undefined>(undefined);

    // 生成闭包的回落守卫：triggerAI 的异步闭包在用户切到别的角色后才完成时（Chat 内
    // 切角色不卸载组件），迟到的 setMessages 会把旧角色的消息灌进当前会话视图。
    // 按消息 charId 丢弃不属于当前会话的回落——DB 已落库，且 OSContext 会因
    // chat-gen-reply-arrived bump lastMsgTimestamp，切回该角色时自然取回。
    const setMessagesFromGen = useCallback((msgs: Message[]) => {
        if (msgs.some(m => m.charId && m.charId !== activeCharIdRef.current)) return;
        setMessages(msgs);
    }, []);

    // 生成途中每落一条气泡都要刷新界面：只读画得出来的那一截，不每次整读 200 条。
    const loadRefreshMessages = useCallback((charId: string) => readChatRefreshTail(
        limit => DB.getRecentMessagesByCharId(charId, limit),
        visibleCountRef.current,
        message => isVisibleChatMessage(message, !!charRef.current?.hideSystemLogs),
    ), []);

    // 即时对话的「正在输入…」：受理 / 收到回复 / 超时判失败都会广播一次，界面跟着它亮灭。
    // 进这个角色时先读一次落盘记录——上一轮的回复可能是在应用关着的时候还没回来。
    // 这个 CustomEvent 只在本标签页内派发；别的标签页销账走下面那个 storage 监听
    //（搜 AMSG_INSTANT_CHAT_PENDING_LS_KEY）。
    useEffect(() => {
        const sync = () => setInstantChatPending(!!activeCharacterId && !!getInstantChatPending(activeCharacterId));
        sync();
        window.addEventListener(AMSG_INSTANT_CHAT_PENDING_EVENT, sync);
        return () => window.removeEventListener(AMSG_INSTANT_CHAT_PENDING_EVENT, sync);
    }, [activeCharacterId]);

    // --- Initialize Hook ---
    const { isTyping, streamingBubbles, streamingThinking, streamingHandoverIds, inboxStatus, recallStatus, searchStatus, diaryStatus, emotionStatus, memoryPalaceStatus, memoryPalaceResult, setMemoryPalaceResult, lastDigestResult, setLastDigestResult, lastTokenUsage, tokenBreakdown, setLastTokenUsage, triggerAI } = useChatAI({
        char,
        worldbookScene: 'chat.private',
        homePhoneContext:homePhone?.getContext,
        userProfile,
        apiConfig,
        groups,
        emojis: aiVisibleEmojis,
        categories: visibleCategories,
        addToast,
        showError,
        setMessages: setMessagesFromGen,
        loadRefreshMessages,
        onStreamPreviewHandover: registerStreamPreviewHandover,
        realtimeConfig,
        translationConfig: translationEnabled
            ? { enabled: true, sourceLang: translateSourceLang, targetLang: translateTargetLang }
            : undefined,
        memoryPalaceConfig,
        mcdMiniAppRef,
        luckinMiniAppRef,
        luckinChatRef,
        novelReaderRef: novelCtxRef,
        updateCharacter,
        updateUserProfile,
    });
    const isTypingRef = useRef(isTyping);
    isTypingRef.current = isTyping;

    // --- Voice TTS for chat messages ---
    interface VoiceData { url: string; originalText: string; spokenText?: string; lang?: string; favorite?: boolean; recording?: StreamedVoice; }
    type GeneratedVoiceData = VoiceData & { blob: Blob | null };
    const voiceAssetKey = (msgId: number) => `voice_msg_${msgId}`;
    /** 语音收藏的来源键：聊天里一条消息对应一个（与收藏面板 sourceKey 同构）。 */
    const chatFavoriteSourceKey = (msg: Pick<Message, 'charId' | 'id'>) => `${msg.charId}:${msg.id}`;
    const [voiceDataMap, setVoiceDataMap] = useState<Record<number, VoiceData>>({});
    /** 已收藏的聊天语音来源键（长按菜单据此显示「收藏/取消收藏」）。 */
    const [chatFavoriteKeys, setChatFavoriteKeys] = useState<Set<string>>(new Set());
    /** 已收藏的聊天内容 id（文字/图片；长按菜单据此显示「收藏/取消收藏」）。 */
    const [contentFavoriteIds, setContentFavoriteIds] = useState<Set<string>>(new Set());
    const [voiceLoading, setVoiceLoading] = useState<Set<number>>(new Set());
    const [playingMsgId, setPlayingMsgId] = useState<number | null>(null);
    const chatAudioRef = useRef<HTMLAudioElement | null>(null);
    const streamingVoice = useStreamingVoice(activeCharacterId);
    const autoVoiceQueue = useRef<Promise<unknown>>(Promise.resolve());
    const queuedVoices = useRef(new Set<number>());
    const voiceQueueEpoch = useRef(0);
    const voiceStreamAborts = useRef(new Map<number, AbortController>());
    const stopStreamingVoice = () => {
        voiceQueueEpoch.current += 1; streamingVoice.stop(); setPlayingMsgId(null);
        voiceStreamAborts.current.forEach(abort => abort.abort()); voiceStreamAborts.current.clear();
    };
    const voiceRequestsRef = useRef(new Set<number>());
    const voiceMountedRef = useRef(true);
    const prevIsTypingRef = useRef(false);
    // 即时对话那条路的自动合成扫描窗（用法见下面那个 auto-TTS 的 effect）：
    // 「正在输入」灯灭的那一下开窗，窗口内每次消息变化都补扫一遍；角色不对就整个作废。
    const prevInstantPendingRef = useRef(false);
    const instantVoiceScanUntilRef = useRef(0);
    const instantVoiceScanCharRef = useRef<string | undefined>(undefined);
    // 自动合成失败过的消息 id。扫描窗里每来一条新消息都会重扫一遍，不记下来的话同一条失败的
    // 消息会被反复重试、每次再弹一个「语音生成失败」。只挡自动那条路：用户自己点「转换语音」
    // 照样能重试（换了网络/补了 key 之后就该能成）。换角色时清空。
    const voiceFailedRef = useRef<Set<number>>(new Set());
    // 语音回填查过、库里确实没有语音的消息 id：停留期间不再重查，否则每来一条新气泡都把整页再查一遍。
    // 这条消息之后写入语音时要从这里拿掉；换角色时清空。
    const voiceCheckedEmptyRef = useRef<Set<number>>(new Set());
    // Track blob: URLs we created so we can revoke them on character switch / unmount.
    const voiceBlobUrlsRef = useRef<Set<string>>(new Set());
    // We warn the user at most once (per character) that the active TTS isn't configured —
    // a character can produce many <语音> messages and we don't want to spam toasts.
    const ttsWarnedRef = useRef(false);

    /** Whether this character can synthesize real voice under the active TTS provider (key + a voice profile). */
    const isTtsReady = useCallback(() => canSynthesizeSpeech(char, apiConfig), [char, apiConfig]);

    const persistVoice = async (msg: Message, stored: StoredMessageVoice, source?: TtsAudioSource) => {
        try {
            const current = await DB.saveMessageVoiceIfCurrent(msg, stored, source);
            if (current) voiceCheckedEmptyRef.current.delete(msg.id);
            return current;
        } catch (e) {
            console.warn('[Chat] persist voice failed', e);
            return true; // A storage failure can still play the freshly synthesized audio.
        }
    };

    /** Release playback URLs and in-memory voice data for the given message ids. */
    const discardVoiceForMessages = (ids: Iterable<number>) => {
        const idList = Array.from(ids);
        if (!idList.length) return;
        setVoiceDataMap(prev => {
            let changed = false;
            const next = { ...prev };
            for (const id of idList) {
                const entry = next[id];
                if (!entry) continue;
                if (entry.url && entry.url.startsWith('blob:')) {
                    try { URL.revokeObjectURL(entry.url); } catch { /* ignore */ }
                    voiceBlobUrlsRef.current.delete(entry.url);
                }
                delete next[id];
                changed = true;
            }
            return changed ? next : prev;
        });
    };

    const prepareChatAudio = () => {
        if (!chatAudioRef.current) chatAudioRef.current = new Audio();
        return chatAudioRef.current;
    };
    const playChatVoice = (msgId: number, url: string) => {
        stopStreamingVoice();
        const recording = voiceDataMap[msgId]?.recording;
        if (recording) {
            stopVoiceAudio(prepareChatAudio());
            const epoch = voiceQueueEpoch.current;
            setPlayingMsgId(msgId);
            void streamingVoice.replay(String(msgId), recording).catch(error => {
                if (error.name !== 'AbortError') addToast(error.message, 'error');
            }).finally(() => { if (epoch === voiceQueueEpoch.current) setPlayingMsgId(null); });
            return;
        }
        void playVoiceAudio(prepareChatAudio(), url, {
            onPlaying: () => setPlayingMsgId(msgId),
            onStopped: () => setPlayingMsgId(null),
            onError: error => addToast(voicePlaybackErrorMessage(error), 'info'),
        });
    };

    const handlePlayVoice = (msgId: number) => {
        if (streamingVoice.state?.id === String(msgId) && ['loading', 'playing'].includes(streamingVoice.state.status)) {
            stopStreamingVoice(); return;
        }
        const data = voiceDataMap[msgId];
        if (!data) {
            // No voice data yet — trigger TTS generation (e.g. placeholder voice bar clicked)
            const msg = messages.find(m => m.id === msgId);
            if (msg && !msg.metadata?.userVoice) handleManualTts(msg, false);
            return;
        }
        const audio = prepareChatAudio();
        if (playingMsgId === msgId) {
            stopVoiceAudio(audio);
            setPlayingMsgId(null);
            return;
        }
        playChatVoice(msgId, data.url);
    };

    // 稳定的播放回调：用 ref 持有最新闭包，引用永不变 —— 避免每条消息每次渲染都新建箭头函数，
    // 否则 MessageItem 的 React.memo 会被击穿（30 条重组件每次都全量重渲染 = 进入聊天卡顿主因之一）。
    const handlePlayVoiceRef = useRef(handlePlayVoice);
    handlePlayVoiceRef.current = handlePlayVoice;
    const onPlayVoiceStable = useCallback((id: number) => handlePlayVoiceRef.current(id), []);

    // LLM 翻译兜底（语音条中外对照用）。查 res.ok + 失败重试一次 ——
    // 以前不查状态码、失败静默吞掉，翻译一次拿不到就永远空着（「外语语音没翻译」主因）。
    const llmTranslate = async (systemPrompt: string, text: string): Promise<string> => {
        const attempt = async (): Promise<string> => {
            const res = await fetch(`${apiConfig.baseUrl}/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiConfig.apiKey}` },
                body: JSON.stringify({
                    model: apiConfig.model,
                    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: text }],
                    temperature: 0.3,
                }),
                __sullyMeta: { appId: 'chat', appName: '消息', charId: char?.id, charName: char?.name, purpose: '语音字幕翻译' },
            } as RequestInit);
            if (!res.ok) throw new Error(`translate http ${res.status}`);
            const data = await res.json();
            return data?.choices?.[0]?.message?.content?.trim() || '';
        };
        try { return await attempt(); }
        catch { try { return await attempt(); } catch { return ''; } }
    };

    const handleManualTts = async (msg: Message, autoTriggered = false): Promise<GeneratedVoiceData | null> => {
        if (!autoTriggered && apiConfig.ttsProvider === 'elevenlabs') streamingVoice.prime();
        if (voiceRequestsRef.current.has(msg.id)) return null;
        const previousVoice = voiceDataMap[msg.id];
        if (autoTriggered && previousVoice) return null;
        // 手动转换会重新核对文本与音色。新录音保存成功后才替换可回听的旧录音。

        // SAR 模块改变的是角色真正“发到外面/念出来”的表达。content 仍保存真意供上下文与
        // 总结读取，但 TTS 必须优先读 surface；否则会出现气泡是古风、耳朵听到原台词的穿帮。
        const voiceSourceContent = resolveSARModuleSpeechSource(msg);
        const sarVoiceSurface = voiceSourceContent !== msg.content;
        // Parse the structured voice output: spoken text (sanitized) + per-message emotion.
        const parsedVoice = parseVoiceOutput(voiceSourceContent);
        // Fish / ElevenLabs 的适配器需要看到原始 inline cue；MiniMax 使用已消毒的 speech。
        const ttsProvider = resolveTtsProvider(apiConfig);
        const preserveRawMarkup = providerUsesRawVoiceMarkup(apiConfig);
        const voiceTagContent = parsedVoice.hasVoiceTag ? (preserveRawMarkup ? parsedVoice.rawSpeech : parsedVoice.speech) : '';
        const voiceEmotion = parsedVoice.emotion;

        // Auto-TTS: only generate voice when AI explicitly used <语音> tag
        if (autoTriggered && !parsedVoice.hasVoiceTag) return null;
        // F12 调试：打印 LLM 这条消息的带标签原文，方便核对语音标签写法是否正确。
        // 放在上面那道门之后：即时对话的扫描窗里每来一条消息都要重扫一遍，
        // 搁在门前的话没有语音标签的普通消息会被反复打印，控制台直接刷屏。
        console.log('[voice] LLM 原文(带标签):', { provider: ttsProvider, content: voiceSourceContent, voiceTagContent, emotion: voiceEmotion, sarSurface: sarVoiceSurface });

        // MiniMax not configured for this character: don't attempt synthesis (it would
        // throw and surface an error toast on every message / every tap). Instead remind
        // the user just once — the <语音> bubble still shows its 转文字 button so the
        // text stays readable, matching real voice messages.
        if (!isTtsReady()) {
            if (!autoTriggered && !ttsWarnedRef.current) {
                ttsWarnedRef.current = true;
                const tip = resolveTtsProvider(apiConfig) === 'fishaudio'
                    ? '该角色未配置鱼声音色或缺少 Fish API Key，无法播放真实语音，可点「转文字」查看内容'
                    : '该角色未配置 MiniMax 语音，无法播放真实语音，可点「转文字」查看内容';
                addToast(tip, 'info');
            }
            return null;
        }

        if (!autoTriggered) {
            primeVoiceAudio(prepareChatAudio());
            if (ttsProvider === 'elevenlabs') stopStreamingVoice();
        }
        const epoch = voiceQueueEpoch.current;
        const abort = new AbortController();
        if (ttsProvider === 'elevenlabs') voiceStreamAborts.current.set(msg.id, abort);
        voiceRequestsRef.current.add(msg.id);
        setVoiceLoading(prev => new Set(prev).add(msg.id));
        try {
            let spokenText: string;
            let originalText: string;
            const voiceLang = char.chatVoiceLang || '';

            if (voiceTagContent) {
                // AI already provided the spoken text (possibly translated) in <语音> tag.
                // parseVoiceOutput already sanitized it (whitelisted sound tags only).
                spokenText = voiceTagContent;
                // 翻译第一优先级: 模型显式给的 <字幕> 标签 —— 确定性, 不用猜也不用调 LLM。
                // 其次是标签外的文字 (老格式 / 模型没写字幕时的兜底)。
                // parseVoiceOutput 已做标签自愈 + 提取, 别再自己 replace 一遍。
                originalText = parsedVoice.subtitle
                    || (parsedVoice.display ? cleanTextForTts(parsedVoice.display) : '');
                // 字幕对齐模式下中文字幕通常被 chunk 成同批次的独立气泡, 语音消息标签外没字。
                // 先从兄弟气泡把字幕收回来当翻译 —— 确定性、零成本、跟用户看到的字幕逐字一致。
                // (内部有结构对齐校验: 模型没守字幕格式、标签外是闲聊短句时返回空, 走下面 LLM)
                if (voiceLang && !originalText) {
                    originalText = collectVoiceBatchSubtitle(messages, msg.id);
                }
                // 收不到 (纯语音回合 / 字幕对不齐) 再让 LLM 把外语翻回中文, 带 ok 检查 + 重试。
                if (voiceLang && !originalText && spokenText) {
                    originalText = await llmTranslate('把以下内容翻译成中文。只输出翻译结果，不要任何解释。', spokenText);
                }
            } else {
                // Manual TTS (long-press): no <语音> tag.
                // Bilingual messages already contain both a target-language side (before
                // %%BILINGUAL%%) and a Chinese side (after). When the char's voice language
                // matches the message's target language we reuse those halves directly —
                // translating again would just echo the target language back and produce
                // two identical foreign-language lines in the expanded voice bar.
                const bilingualIdx = voiceSourceContent.toLowerCase().indexOf('%%bilingual%%');
                const hasBilingual = bilingualIdx !== -1;
                if (hasBilingual && voiceLang) {
                    const langAText = cleanTextForTtsProvider(voiceSourceContent.substring(0, bilingualIdx), apiConfig);
                    const langBText = stripTtsMarkupForDisplay(voiceSourceContent.substring(bilingualIdx + '%%BILINGUAL%%'.length), apiConfig);
                    if (!langAText || langAText.length < 2) return null;
                    spokenText = langAText;
                    originalText = langBText || '';
                } else {
                    spokenText = cleanTextForTtsProvider(voiceSourceContent, apiConfig);
                    if (!spokenText || spokenText.length < 2) return null;
                    originalText = stripTtsMarkupForDisplay(spokenText, apiConfig) || spokenText;
                    if (voiceLang) {
                        const langLabel = VOICE_LANG_LABELS[voiceLang] || voiceLang;
                        const translated = await llmTranslate(`Translate the following text to ${langLabel}. Output ONLY the translation, nothing else.`, originalText);
                        if (translated) spokenText = translated;
                    }
                }
            }

            if (!spokenText || spokenText.length < 2) return null;

            if (ttsProvider === 'elevenlabs' && (abort.signal.aborted || epoch !== voiceQueueEpoch.current || activeCharIdRef.current !== msg.charId)) return null;
            const streamPlayback = ttsProvider === 'elevenlabs' && shouldAutoPlayGeneratedVoice({ autoTriggered, autoPlayEnabled: char.chatVoiceAutoPlay });
            let recording: StreamedVoice | undefined;
            let source: TtsAudioSource | undefined;
            const messageLookup = (lookup: TtsAudioSource) => { source = lookup; };
            if (streamPlayback) {
                stopVoiceAudio(prepareChatAudio());
                setPlayingMsgId(msg.id);
                recording = await streamingVoice.speak(String(msg.id), spokenText, char, apiConfig, { messageLookup, languageBoost: voiceLang || undefined, emotion: voiceEmotion });
                if (epoch === voiceQueueEpoch.current) setPlayingMsgId(null);
            } else if (ttsProvider === 'elevenlabs') {
                recording = await streamElevenLabsSpeech(spokenText, char, apiConfig, { messageLookup, signal: abort.signal, languageBoost: voiceLang || undefined, emotion: voiceEmotion });
            }
            const { url: blobUrl, blob } = recording ? { url: URL.createObjectURL(recording.blob), blob: recording.blob } : await synthesizeSpeechDetailed(spokenText, char, apiConfig, {
                languageBoost: voiceLang || undefined,
                messageLookup,
                groupId: apiConfig.minimaxGroupId || undefined,
                emotion: voiceEmotion,
            });
            if (blobUrl.startsWith('blob:')) voiceBlobUrlsRef.current.add(blobUrl);
            // 转文字面板只展示实际台词，不展示当前引擎的停顿 / 表演标记。
            const displaySpoken = stripTtsMarkupForDisplay(spokenText, apiConfig);
            const storedSpokenText = voiceTagContent ? displaySpoken : (voiceLang ? displaySpoken : undefined);
            const storedLang = voiceLang || undefined;
            // Persist so the voice bar survives leaving and re-entering the chat.
            const current = await persistVoice(msg, {
                ...(blob ? { blob } : { remoteUrl: blobUrl }),
                originalText, spokenText: storedSpokenText, lang: storedLang, favorite: false, recording,
            }, source);
            if (!current || !voiceMountedRef.current || activeCharIdRef.current !== msg.charId) {
                if (blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
                return null;
            }
            if (previousVoice?.url.startsWith('blob:')) {
                URL.revokeObjectURL(previousVoice.url);
                voiceBlobUrlsRef.current.delete(previousVoice.url);
            }
            if (blobUrl.startsWith('blob:')) voiceBlobUrlsRef.current.add(blobUrl);
            setVoiceDataMap(prev => ({ ...prev, [msg.id]: { url: blobUrl, originalText, spokenText: storedSpokenText, lang: storedLang, recording } }));
            // 合成完是否立刻播（规则和来由见 shouldAutoPlayGeneratedVoice）：
            // AI 自动发来的默认不响、等用户点；用户自己点着要的一定响。
            if (!streamPlayback && shouldAutoPlayGeneratedVoice({ autoTriggered, autoPlayEnabled: char.chatVoiceAutoPlay })) {
                playChatVoice(msg.id, blobUrl);
            }
            // 长按收藏语音需要刚合成的音频本身（blob 要写进收藏库），所以这里回传一份。
            // 所有既有调用方都忽略返回值，纯增量，不影响现行为。
            return { url: blobUrl, originalText, spokenText: storedSpokenText, lang: storedLang, blob };
        } catch (err: any) {
            // 记一笔失败：自动那条路下次扫到就跳过（见 voiceFailedRef 的说明）。
            if (err?.name === 'AbortError') return null;
            voiceFailedRef.current.add(msg.id);
            addToast(`语音生成失败: ${err?.message || '未知错误'}`, 'error');
            return null;
        } finally {
            if (voiceStreamAborts.current.get(msg.id) === abort) voiceStreamAborts.current.delete(msg.id);
            voiceRequestsRef.current.delete(msg.id);
            setVoiceLoading(prev => { const next = new Set(prev); next.delete(msg.id); return next; });
        }
    };

    // 长按语音菜单里的「下载」：移动端优先调系统分享/保存，桌面端才走浏览器下载。
    const handleDownloadVoice = async (msg: Message) => {
        if (!msg?.id) return;
        try {
            const stored = await DB.getMessageVoice(msg.id);
            let blob: Blob | null = stored?.blob instanceof Blob ? stored.blob : null;
            if (!blob && stored?.remoteUrl) {
                try { blob = await fetchBlobForShare(stored.remoteUrl, 'audio/mpeg'); } catch { /* 下面给出明确提示 */ }
            }
            const speaker = msg.role === 'user' ? '我' : (char?.name || '角色');
            const fname = `${speaker.replace(/[\\/:*?"<>|]/g, '_')}_语音_${msg.id}.${blob?.type === 'audio/wav' ? 'wav' : 'mp3'}`;
            if (!blob) {
                addToast('这条还没有可下载的语音', 'error');
                return;
            }
            const result = await shareOrDownloadBlob({ blob, fileName: fname, shareTitle: `${speaker}的语音` });
            if (result === 'cancelled') return;
            addToast(result === 'shared' ? '已打开系统保存/分享' : '语音已开始下载', 'success');
            trackEvent('下载语音条');
        } catch {
            addToast('语音下载失败', 'error');
        }
    };

    // 长按语音菜单里的「收藏」：把这条语音的音频收进收藏夹（通话/见面共用同一个收藏库）。
    const handleToggleVoiceFavorite = async (msg: Message) => {
        if (!msg?.id) return;
        try {
            const sourceKey = chatFavoriteSourceKey(msg);
            if (await getVoiceFavorite('chat', sourceKey)) {
                await removeVoiceFavorite('chat', sourceKey);
                setChatFavoriteKeys(prev => { const next = new Set(prev); next.delete(sourceKey); return next; });
                addToast('已取消收藏语音', 'info');
                return;
            }
            let current: { url: string; originalText: string; spokenText?: string; lang?: string; blob?: Blob | null } | undefined = voiceDataMap[msg.id];
            if (!current) current = await handleManualTts(msg, false) || undefined;
            if (!current) return;
            const stored = await DB.getMessageVoice(msg.id);

            let blob: Blob | null = current.blob instanceof Blob
                ? current.blob
                : stored?.blob instanceof Blob ? stored.blob : null;
            if (!blob && current.url) {
                try { blob = await fetchBlobForShare(current.url, 'audio/mpeg'); } catch { /* 下面给出明确提示 */ }
            }
            if (!blob) {
                addToast('暂时拿不到这条语音的音频文件，无法收藏', 'error');
                return;
            }
            await saveVoiceFavorite({
                source: 'chat',
                sourceKey,
                charId: msg.charId,
                charName: char?.name || '未知角色',
                sourceTimestamp: msg.timestamp,
                originalText: current.originalText,
                spokenText: current.spokenText,
                language: current.lang,
                blob,
            });
            setChatFavoriteKeys(prev => new Set(prev).add(sourceKey));
            addToast('已收藏语音，可在“收藏”里查看', 'success');
            trackEvent('收藏语音条');
        } catch (e) {
            console.warn('[Chat] favorite voice failed', e);
            addToast('收藏失败，请检查浏览器存储空间', 'error');
        }
    };

    // --- Auto-TTS: when chatVoiceEnabled, auto-generate voice when AI uses <语音> tag ---
    // Scans ALL recent assistant messages (not just the last one) because chunkText
    // may split a single AI response into multiple messages, and the <语音> tag could
    // end up in any chunk — not necessarily the final one.
    //
    // 两个触发源：
    //   · 本机生成：打字结束的那一下（wasTyping → !isTyping）。
    //   · 即时对话：回复在云端生成、靠推送落库，本机的 isTyping 在 POST 完就灭了，永远等不到
    //     那一下，开了自动播放的角色会一路静音。改看「正在输入」指示灯熄灭（instantChatPending
    //     由真变假），熄灭时开一个 30 秒的扫描窗——一轮回复常被拆成好几条推送陆续到，第一条到
    //     就熄灯，后面几条得靠窗口内每次 messages 变化补扫。只扫窗口内，冷启动和翻历史不会把
    //     旧消息整批合成一遍。
    useEffect(() => {
        const wasTyping = prevIsTypingRef.current;
        prevIsTypingRef.current = isTyping;
        const wasPending = prevInstantPendingRef.current;
        prevInstantPendingRef.current = instantChatPending;
        // 换角色先把窗清零：Chat 里切角色不卸载组件，这几个 ref 会跨角色留着。甲还欠着回复时
        // 切到乙，instantChatPending 会跟着乙的记录变假——那不是「乙的回复到了」，不能拿它开窗，
        // 更不能拿甲的窗去扫乙的历史消息。两个触发源都要先有一次「变化前」才成立，所以这里直接
        // 走人不会漏掉任何一次真的触发。
        if (instantVoiceScanCharRef.current !== char?.id) {
            instantVoiceScanCharRef.current = char?.id;
            instantVoiceScanUntilRef.current = 0;
            return;
        }
        // 覆盖范围就到这儿：销账是在页面里发生的，推送落地时人不在这个聊天页的话没有这次
        // 真→假的转换，那条回复就保持静音（跟「不批量合成历史」是同一个取舍）。
        if (wasPending && !instantChatPending) {
            instantVoiceScanUntilRef.current = Date.now() + INSTANT_VOICE_SCAN_WINDOW_MS;
        }
        // Only trigger when AI just finished typing (wasTyping → !isTyping)，或者还在即时对话的扫描窗里。
        // 这道门也是 messages 进依赖之后本机那条路的保险：不在窗里就仍然只在打字结束那一下扫，
        // 平时每来一条消息不会重扫。
        const typingJustEnded = wasTyping && !isTyping;
        const inInstantWindow = Date.now() < instantVoiceScanUntilRef.current;
        if (!typingJustEnded && !inInstantWindow) return;

        if (!char.chatVoiceEnabled) return;
        // 关着「收到就自动播放」就别提前合成（理由见 shouldAutoGenerateVoice）：
        // 空语音条照常出现，用户点了才合成、合成完直接播。
        if (!shouldAutoGenerateVoice({ autoPlayEnabled: char.chatVoiceAutoPlay })) return;
        if (!characterHasVoice(char, apiConfig)) return;
        // Scan recent assistant messages for unprocessed <语音> tags
        const pendingVoices: Message[] = [];
        for (let i = messages.length - 1; i >= 0; i--) {
            const msg = messages[i];
            // Stop scanning once we hit a non-model message (end of current AI response batch).
            // 自定义 App 以角色名义写的消息也截住：它不是模型的回复，不该替它花额度合成语音。
            if (!isModelReply(msg)) break;
            if (msg.type !== 'text') continue;
            if (voiceDataMap[msg.id] || voiceLoading.has(msg.id)) continue;
            // 合成失败过就别再自动重试了：扫描窗里每来一条消息都重扫一遍，
            // 同一条会一路重试到窗口关闭，还每次弹一个失败提示。用户手点不受影响。
            if (voiceFailedRef.current.has(msg.id)) continue;
            pendingVoices.unshift(msg);
        }
        for (const msg of pendingVoices) {
            if (apiConfig.ttsProvider !== 'elevenlabs') { void handleManualTts(msg, true); continue; }
            if (queuedVoices.current.has(msg.id)) continue;
            queuedVoices.current.add(msg.id);
            const epoch = voiceQueueEpoch.current;
            autoVoiceQueue.current = autoVoiceQueue.current.then(async () => {
                if (epoch === voiceQueueEpoch.current && voiceMountedRef.current && activeCharIdRef.current === msg.charId) await handleManualTts(msg, true);
            }).catch(() => {}).finally(() => queuedVoices.current.delete(msg.id));
        }
    }, [isTyping, instantChatPending, messages]); // eslint-disable-line react-hooks/exhaustive-deps

    const canReroll = !isTyping && trailingModelReply(messages).length > 0;

    // --- Translation: pure frontend toggle (no API calls, bilingual data is already in message content) ---
    const handleTranslateToggle = useCallback((msgId: number) => {
        setShowingTargetIds(prev => {
            const next = new Set(prev);
            if (next.has(msgId)) next.delete(msgId);
            else next.add(msgId);
            return next;
        });
    }, []);

    const loadEmojiData = async () => {
        await DB.initializeEmojiData();
        const [es, cats] = await Promise.all([DB.getEmojis(), DB.getEmojiCategories()]);
        setEmojis(es);
        setCategories(cats);
        if (activeCategory !== 'default' && !cats.some(c => c.id === activeCategory)) {
            setActiveCategory('default');
        }
    };

    // Hydrate voice data from IndexedDB for currently visible messages.
    // Voice URLs are stored as blob: URLs that become invalid whenever the
    // component unmounts — persisting the raw blob and rebuilding the URL on
    // mount is what keeps previously-generated voice bars alive across
    // chat entries.
    useEffect(() => {
        if (!messages.length) return;
        const map = voiceDataMap;
        const checkedEmpty = voiceCheckedEmptyRef.current;
        const toFetch = pickVoiceHydrationTargets(messages, id => !!map[id], checkedEmpty);
        if (!toFetch.length) return;
        let cancelled = false;
        (async () => {
            const updates: Record<number, VoiceData> = {};
            // 顺手同步一次「哪些聊天语音已被收藏」，长按菜单的收藏态才不会在重进会话后丢失。
            const favoriteKeys = new Set(
                (await listVoiceFavorites().catch(() => []))
                    .filter(item => item.source === 'chat')
                    .map(item => item.sourceKey),
            );
            if (!cancelled) setChatFavoriteKeys(favoriteKeys);
            for (const m of toFetch) {
                // 消息列表又变了：剩下的交给新一轮，这一轮查到还没上屏的也由新一轮重查。
                if (cancelled) break;
                try {
                    const stored = await DB.getMessageVoice(m.id);
                    if (cancelled) break;
                    if (!stored) { checkedEmpty.add(m.id); continue; }
                    let url: string | null = null;
                    if (stored.blob instanceof Blob) {
                        url = URL.createObjectURL(stored.blob);
                        voiceBlobUrlsRef.current.add(url);
                    } else if (stored.remoteUrl) {
                        url = stored.remoteUrl;
                    }
                    if (!url) { checkedEmpty.add(m.id); continue; }
                    let originalText = stored.originalText || '';
                    // 存量毒数据自愈: 07-02~07-04 的版本曾把同回合的闲聊短句当翻译存进来
                    // (收字幕没做对齐校验)。显示时忽略错翻译，避免为字幕回写整段录音。
                    if (stored.lang && originalText && isPoisonedVoiceSubtitle(messages, m.id, originalText)) {
                        originalText = '';
                    }
                    let favorited = favoriteKeys.has(chatFavoriteSourceKey(m));
                    // One-time migration for the short-lived per-message favorite shape.
                    // The dedicated archive survives message deletion and is shared by all three apps.
                    if (!favorited && stored.favorite === true && stored.blob instanceof Blob) {
                        try {
                            await saveVoiceFavorite({
                                source: 'chat',
                                sourceKey: chatFavoriteSourceKey(m),
                                charId: m.charId,
                                charName: char?.name || '未知角色',
                                sourceTimestamp: m.timestamp,
                                originalText,
                                spokenText: stored.spokenText,
                                language: stored.lang,
                                blob: stored.blob,
                            });
                            favorited = true;
                            void persistVoice(m, { ...stored, originalText, favorite: undefined });
                        } catch { /* keep the legacy marker and retry next entry */ }
                    }
                    updates[m.id] = { url, originalText, spokenText: stored.spokenText, lang: stored.lang, favorite: favorited, recording: stored.recording };
                } catch { /* ignore single-message hydration errors */ }
            }
            if (cancelled) {
                for (const { url } of Object.values(updates)) {
                    if (url.startsWith('blob:')) {
                        URL.revokeObjectURL(url);
                        voiceBlobUrlsRef.current.delete(url);
                    }
                }
                return;
            }
            if (!Object.keys(updates).length) return;
            setVoiceDataMap(prev => ({ ...updates, ...prev }));
        })();
        return () => { cancelled = true; };
    }, [messages]);

    // Revoke blob URLs when switching characters / unmounting to avoid leaks.
    useEffect(() => {
        voiceMountedRef.current = true;
        // Reset the "active TTS not configured" warning so each character gets one reminder.
        ttsWarnedRef.current = false;
        // 自动合成的失败记录也跟着换角色清空：这一位的失败不该拦着下一位。
        voiceFailedRef.current.clear();
        const urls = voiceBlobUrlsRef.current;
        return () => {
            voiceMountedRef.current = false;
            voiceQueueEpoch.current += 1;
            voiceStreamAborts.current.forEach(abort => abort.abort()); voiceStreamAborts.current.clear();
            if (chatAudioRef.current) stopVoiceAudio(chatAudioRef.current);
            urls.forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
            urls.clear();
        };
    }, [activeCharacterId]);

    // How many messages to load per batch (initial load + each "load more" click)
    const LOAD_BATCH_SIZE = 30;

    const reloadMessages = useCallback(async (requestedVisibleCount: number) => {
        if (!activeCharacterId) return;

        const charIdAtStart = activeCharacterId;
        // 倒序游标先过滤展示范围再取最近 N 条。缓冲只用于判断是否还有历史，
        // 不能靠固定缓冲抵消见面/通话记录：它们可能连续几百条，挤掉真正的私聊。
        const fetchLimit = requestedVisibleCount >= 100000 ? requestedVisibleCount : requestedVisibleCount + 16;
        const accept = (message: Message) => isVisibleChatMessage(message, !!charRef.current?.hideSystemLogs);
        const applyResult = (recent: Message[], totalCount: number) => {
            // 用 ref 取当前 char（避免闭包过期）
            const currentChar = charRef.current;
            // 不在视觉层过滤 hideBeforeMessageId —— 用户能往上滚回看，
            // 上下文截断仅作用于发给 LLM 的 prompt（在 chatPrompts.ts 里处理）。
            const chatScopeMsgs = recent.filter(m => isVisibleChatMessage(m, !!currentChar?.hideSystemLogs));
            // totalCount 走 charId 索引全量计数，包含群聊消息（以及上面被过滤的约会/通话
            // 消息）——它们永远不会出现在单聊列表里。直接拿它算「加载历史消息」会出现
            // 有计数、点击却加载不出任何东西的幽灵按钮。倒序游标没取满 fetchLimit 条
            // 即说明该角色的单聊消息已全部在手，此时把总数钳到实际可展示的条数。
            const exhausted = recent.length < fetchLimit;
            setTotalMsgCount(exhausted ? chatScopeMsgs.length : totalCount);
            setMessages(chatScopeMsgs.slice(-requestedVisibleCount));
        };
        try {
            const { messages: recent, totalCount } = await DB.getRecentMessagesWithCount(activeCharacterId, fetchLimit, accept);
            // Guard against stale async results: if the user switched characters
            // while the DB query was in flight, discard this result.
            if (activeCharIdRef.current !== charIdAtStart) return;
            applyResult(recent, totalCount);
        } catch (e) {
            // DB read failed — retry once after a short delay
            if (activeCharIdRef.current !== charIdAtStart) return;
            await new Promise(r => setTimeout(r, 200));
            if (activeCharIdRef.current !== charIdAtStart) return;
            try {
                const { messages: recent, totalCount } = await DB.getRecentMessagesWithCount(activeCharacterId, fetchLimit, accept);
                if (activeCharIdRef.current !== charIdAtStart) return;
                applyResult(recent, totalCount);
            } catch { /* give up silently */ }
        }
    }, [activeCharacterId]);

    useEffect(() => {
        // 列表页不加载消息、也不清未读（未读角标要留在列表上）。只有 view==='chat' 才进聊天加载流程。
        if (view !== 'chat') return;
        if (activeCharacterId) {
            // Update ref BEFORE any async work so stale reloadMessages calls
            // from a previous character can detect the switch and bail out.
            activeCharIdRef.current = activeCharacterId;

            // Clear messages immediately to prevent showing stale chat from previous character
            setMessages([]);
            setAllHistoryMessages([]);
            setTotalMsgCount(0);
            // Reset voice map — stale blob: URLs from the previous char are revoked
            // by the cleanup effect and must not be reused against new messages.
            setVoiceDataMap({});
            voiceCheckedEmptyRef.current.clear();
            setPlayingMsgId(null);
            if (chatAudioRef.current) { try { stopVoiceAudio(chatAudioRef.current); } catch { /* ignore */ } }

            reloadMessages(LOAD_BATCH_SIZE);
            loadEmojiData();
            const savedDraft = localStorage.getItem(draftKey);
            setInput(savedDraft || '');
            if (char) {
                setSettingsContextLimit(char.contextLimit || 500);
                setSettingsContextRangeMode(resolveContextRangeMode(char));
                setSettingsHideSysLogs(char.hideSystemLogs || false);
                setSettingsHtmlModeCustomPrompt((char as any).htmlModeCustomPrompt || '');
            }
            // Per-character translation toggle + language pair
            try {
                setTranslationEnabled(JSON.parse(localStorage.getItem(`chat_translate_enabled_${activeCharacterId}`) || 'false'));
            } catch { setTranslationEnabled(false); }
            setTranslateSourceLang(
                normalizeTranslationLangLabel(localStorage.getItem(`chat_translate_source_lang_${activeCharacterId}`)
                || localStorage.getItem('chat_translate_source_lang')
                || '日本語') || '日本語'
            );
            setTranslateTargetLang(
                normalizeTranslationLangLabel(localStorage.getItem(`chat_translate_lang_${activeCharacterId}`)
                || localStorage.getItem('chat_translate_lang')
                || '中文') || '中文'
            );
            try {
                setTranslationExpanded(JSON.parse(localStorage.getItem(`chat_translate_expanded_${activeCharacterId}`) || 'false'));
            } catch { setTranslationExpanded(false); }
            setTranslationStyle(readChatTranslationStyle(activeCharacterId));
            setSubtitleSettings(readSubtitleSettings(activeCharacterId));
            // The message refresh effect below also runs on character changes.
            // Reset its window here before it issues the single initial read.
            setVisibleCount(LOAD_BATCH_SIZE);
            visibleCountRef.current = LOAD_BATCH_SIZE;
            lastMsgIdRef.current = null;
            scrollThrottleRef.current = 0;
            setLastTokenUsage(null);
            setReplyTarget(null);
            setSelectionMode(false);
            setSelectedMsgIds(new Set());
            setRetainRecentForVectorize(false);
            setVectorizeResult(null);
            setShowingTargetIds(new Set());
            setWindowedFocusMsgId(null);
            setHistoryWindowRange(null);
            historyWindowRangeRef.current = null;
            historyWindowTotalRef.current = 0;
            historyWindowLoadingRef.current = false;
            historyPrependAnchorRef.current = null;
            historyWindowScrollEnabledRef.current = false;
            if (historyJumpUnlockTimerRef.current) {
                window.clearTimeout(historyJumpUnlockTimerRef.current);
                historyJumpUnlockTimerRef.current = null;
            }
            setFlashMsgId(null);
        }
    }, [activeCharacterId, view, reloadMessages]);

    // 进入/切换角色时触发「登场」过场。useLayoutEffect 在浏览器绘制前置真，
    // 让过场层先盖住，避免一帧闪到新角色的空聊天界面。
    // 仅在 view==='chat' 时触发：列表页不应播放登场动画，点选联系人进对话框（view 变化）时才播。
    useLayoutEffect(() => {
        if (!activeCharacterId || view !== 'chat' || osTheme.chatCharacterSwitchAnimationEnabled === false) {
            setShowEntry(false);
            return;
        }
        setShowEntry(true);
    }, [activeCharacterId, view, osTheme.chatCharacterSwitchAnimationEnabled]);


    useEffect(() => {
        const onScheduleChange = (event: Event) => {
            const detail = (event as CustomEvent<ScheduleChangeEventDetail>).detail;
            if (!detail || detail.charId !== activeCharIdRef.current) return;
            setScheduleData(detail.schedule);
            // changes 为空 = 只是「今天首次生成」，不是角色改动日程，不弹变更提示。
            if (detail.changes?.length) setScheduleChangeNotice(detail);
        };
        // 云端生成的日程落地：只刷新，不弹「日程改动」提示。
        const onScheduleLanded = (event: Event) => {
            const detail = (event as CustomEvent<ScheduleLandedEventDetail>).detail;
            if (detail?.charId === activeCharIdRef.current) setScheduleData(detail.schedule);
        };
        let readVersion = 0;
        const onAppointment = (event: Event) => {
            const current = charRef.current;
            if (!current || !isScheduleFeatureOn(current) || !(event as CustomEvent<{charIds: string[]}>).detail?.charIds.includes(current.id)) return;
            const version = ++readVersion;
            void getDailyScheduleForChar(current).then(schedule => {
                if (version === readVersion && current.id === activeCharIdRef.current) setScheduleData(schedule);
            }).catch(error => console.warn('刷新固定约定失败', error));
        };
        window.addEventListener(CONTRACT_APPOINTMENTS_CHANGED, onAppointment);
        window.addEventListener(SCHEDULE_CHANGE_EVENT, onScheduleChange);
        window.addEventListener(SCHEDULE_LANDED_EVENT, onScheduleLanded);
        return () => {
            readVersion++;
            window.removeEventListener(CONTRACT_APPOINTMENTS_CHANGED, onAppointment);
            window.removeEventListener(SCHEDULE_CHANGE_EVENT, onScheduleChange);
            window.removeEventListener(SCHEDULE_LANDED_EVENT, onScheduleLanded);
        };
    }, []);

    useEffect(() => setScheduleChangeNotice(null), [activeCharacterId]);

    // 读取今日日程（只读，不再在这里触发生成）
    // 生成已经并入主请求：当天第一条消息会顺带把日程写进 DB（见 useChatAI 的内联日程）。
    // 这里若保留自动生成，进页面就抢先发一次请求，等于把省下来的那次又花回去。
    useEffect(() => {
        if (!char || !apiConfig.apiKey) return;
        if (!isScheduleFeatureOn(char)) {
            setScheduleData(null);
            return;
        }
        let current = true;
        getDailyScheduleForChar(char).then(existing => {
            if (!current) return;
            setScheduleData(existing ?? null);
        }).catch(() => {});
        return () => { current = false; };
    }, [activeCharacterId, char?.scheduleFeatureEnabled, char?.customTimezoneEnabled, char?.customTimezone, charDateKey]);

    // 每次真正打开聊天设置时从角色持久化值重新初始化；避免用户在记忆宫殿页
    // 切换全自动模式后，隐藏着的 Chat 组件仍带着旧拉杆状态。
    useEffect(() => {
        if (modalType !== 'chat-settings' || !char) return;
        setSettingsContextLimit(char.contextLimit || 500);
        setSettingsContextRangeMode(resolveContextRangeMode(char));
        setSettingsHideSysLogs(char.hideSystemLogs || false);
        setSettingsHtmlModeCustomPrompt((char as any).htmlModeCustomPrompt || '');
        setSettingsInputPreferences(inputPreferences);
    }, [modalType, char?.id]);

    // Load all messages when history-manager modal opens
    useEffect(() => {
        let current = true;
        setHistoryLoadedFor(null);
        if (modalType === 'history-manager' && activeCharacterId) {
            DB.getMessagesByCharId(activeCharacterId, true).then(allMsgs => {
                // 范围管理必须使用 AI 可能读取的完整私聊序列，不能先按聊天界面显示偏好
                // 隐掉系统/约会/通话消息，否则「最近 N 条」起点会与真实 prompt 发生偏移。
                if (current) {
                    setAllHistoryMessages(allMsgs);
                    setHistoryLoadedFor(activeCharacterId);
                }
            }).catch(() => {
                if (current) {
                    setAllHistoryMessages([]);
                    addToast('读取聊天记录失败，请重新打开原文范围。', 'error');
                }
            });
        }
        return () => { current = false; };
    }, [modalType, activeCharacterId]);

    useEffect(() => {
        const savedPrompts = localStorage.getItem('chat_archive_prompts');
        if (savedPrompts) {
            try {
                const parsed = JSON.parse(savedPrompts);
                const merged = [...DEFAULT_ARCHIVE_PROMPTS, ...parsed.filter((p: any) => !p.id.startsWith('preset_'))];
                setArchivePrompts(merged);
            } catch(e) {}
        }
        const savedId = localStorage.getItem('chat_active_archive_prompt_id');
        if (savedId && archivePrompts.some(p => p.id === savedId)) setSelectedPromptId(savedId);
    }, []);

    useEffect(() => {
        // 列表页不清未读（角标要留在列表上），只有进入对话框才跟随新消息重载并清角标。
        if (activeCharacterId && lastMsgTimestamp > 0 && view === 'chat') {
            reloadMessages(visibleCountRef.current);
            clearUnread(activeCharacterId);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clearUnread is stable (useCallback with []), omit to prevent stale-dep lint noise
    }, [lastMsgTimestamp, activeCharacterId, view, char?.hideSystemLogs, reloadMessages, clearUnread]);

    // 独立的清未读 effect：覆盖「点选的就是当前 activeCharacterId 那个角色」的场景。
    // 此时 activeCharacterId 未变、上面的挂载 effect 不会重跑，但 view 从 list 变成 chat，
    // 靠这个 effect 把该角色的未读角标清掉。
    useEffect(() => {
        if (view === 'chat' && activeCharacterId) {
            clearUnread(activeCharacterId);
        }
    }, [view, activeCharacterId, clearUnread]);

    // 即时对话待收记录的跨标签页补听。同一聊天开两个标签页时，回复推送到达后 SW 把
    // 广播发给所有 client，后台标签页的 flush 可能先抢到并落库——销账的 CustomEvent
    // 只在它自己那边派发，这边收不到，「正在输入…」就会无限常亮、回复也不上屏。
    // 待收记录本来就落在 localStorage，而 storage 事件恰好只在「其他」标签页触发，
    // 正好补上这条缝：这个 key 一变，就照上面 CustomEvent 那套处理走——刷新指示灯，
    // 并重载消息把对方标签页落的库带上屏。同标签页内的 CustomEvent 机制保持不动。
    useEffect(() => {
        const onStorage = (e: StorageEvent) => {
            // 严格按 key 过滤，别的 localStorage 变动（草稿、翻译开关等）一概不理。
            if (e.key !== AMSG_INSTANT_CHAT_PENDING_LS_KEY) return;
            const charId = activeCharIdRef.current;
            setInstantChatPending(!!charId && !!getInstantChatPending(charId));
            if (charId) reloadMessages(visibleCountRef.current);
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, [reloadMessages]);

    // Resume in the same mounted chat: another page may already have persisted the reply
    // and consumed its inbox event. Read the current records without re-entering the app.
    useEffect(() => {
        if (!activeCharacterId || (activeApp !== AppID.Chat && !homePhone)) return;
        return subscribePageForeground(() => {
            setInstantChatPending(!!getInstantChatPending(activeCharacterId));
            if (!historyWindowRangeRef.current) void reloadMessages(visibleCountRef.current);
        });
    }, [activeCharacterId, activeApp, homePhone, reloadMessages]);

    useEffect(() => {
        visibleCountRef.current = visibleCount;
    }, [visibleCount]);

    // （旧的"首次自动归档 banner"已移除，自动归档改为用户在神经链接里显式 opt-in）

    // buff 同步已上移到 OSContext 的 App 级 'emotion-updated' 监听 (无条件按事件 charId 更新内存,
    // 不再受"当前是否开着该角色聊天页"限制). 之前这里有个 `charId === activeCharacterId` 守卫的
    // handler, 导致云端回复时用户不在该角色页的话 buff 回不到前端 (只落 DB), 故移除, 同时
    // 避免和 OSContext 双写.

    const handleInputChange = (val: string) => {
        setInput(val);
        if (val.trim()) localStorage.setItem(draftKey, val);
        else localStorage.removeItem(draftKey);
    };

    const animatedDecorations = useMemo(() => hasDecorationMotion(
        osTheme.chatChromeCustomCss, char?.chromeCustomCss, activeTheme.customCss,
    ), [osTheme.chatChromeCustomCss, char?.chromeCustomCss, activeTheme.customCss]);
    useChatDecorationViewport(scrollRef, activeCharacterId, !!char && animatedDecorations);

    useLayoutEffect(() => {
        if (!scrollRef.current || selectionMode) return;
        const currentLastId = messages.length > 0 ? messages[messages.length - 1].id : null;
        // Only auto-scroll when a new message is appended (ID changes),
        // not when loading older history or updating existing messages in-place.
        // windowed 模式下用户在翻旧消息，不要被新消息打断滚走。
        if (currentLastId !== lastMsgIdRef.current) {
            if (windowedFocusMsgId === null) {
                pendingMediaAutoScrollIdRef.current = currentLastId;
                scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            } else {
                pendingMediaAutoScrollIdRef.current = null;
            }
            lastMsgIdRef.current = currentLastId;
        }
    }, [messages, activeCharacterId, selectionMode, windowedFocusMsgId]);

    useChatViewportAnchor(scrollRef, activeCharacterId, !!char && !selectionMode && windowedFocusMsgId === null);

    const extendHistoryWindow = useCallback((direction: 'older' | 'newer') => {
        const scroller = scrollRef.current;
        const range = historyWindowRangeRef.current;
        if (!scroller || !range || historyWindowLoadingRef.current) return;

        const nextRange = expandChatHistoryWindow(
            range,
            historyWindowTotalRef.current,
            direction,
            HISTORY_WINDOW_BATCH_SIZE,
        );
        if (nextRange.start === range.start && nextRange.end === range.end) return;

        historyWindowLoadingRef.current = true;
        if (direction === 'older') {
            // 前插消息会把当前内容整体向下顶；记录原高度，提交 DOM 后补偿差值，
            // 用户看到的位置就不会突然跳走。
            historyPrependAnchorRef.current = {
                scrollHeight: scroller.scrollHeight,
                scrollTop: scroller.scrollTop,
            };
        }
        historyWindowRangeRef.current = nextRange;
        setHistoryWindowRange(nextRange);
    }, []);

    useLayoutEffect(() => {
        if (!historyWindowRange) return;
        const anchor = historyPrependAnchorRef.current;
        const scroller = scrollRef.current;
        if (anchor && scroller) {
            scroller.scrollTop = anchor.scrollTop + (scroller.scrollHeight - anchor.scrollHeight);
        }
        historyPrependAnchorRef.current = null;
        historyWindowLoadingRef.current = false;
    }, [historyWindowRange]);

    const handleChatScroll = useCallback(() => {
        const scroller = scrollRef.current;
        if (!scroller) return;
        const distanceFromBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
        if (distanceFromBottom > 96) pendingMediaAutoScrollIdRef.current = null;

        if (historyWindowScrollEnabledRef.current && historyWindowRangeRef.current) {
            if (scroller.scrollTop <= 96) extendHistoryWindow('older');
            else if (distanceFromBottom <= 96) extendHistoryWindow('newer');
        }
    }, [extendHistoryWindow]);

    const handleMessageMediaLoad = useCallback((messageId: number) => {
        if (windowedFocusMsgId !== null || pendingMediaAutoScrollIdRef.current !== messageId) return;
        requestAnimationFrame(() => {
            if (pendingMediaAutoScrollIdRef.current !== messageId) return;
            const scroller = scrollRef.current;
            if (scroller) scroller.scrollTop = scroller.scrollHeight;
            pendingMediaAutoScrollIdRef.current = null;
        });
    }, [windowedFocusMsgId]);

    useEffect(() => {
        if (isTyping && scrollRef.current && !selectionMode && windowedFocusMsgId === null) {
            const now = Date.now();
            if (now - scrollThrottleRef.current > 150) {
                scrollThrottleRef.current = now;
                scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
            }
        }
    }, [messages, isTyping, streamingBubbles, streamingThinking, inboxStatus, recallStatus, searchStatus, diaryStatus, selectionMode, windowedFocusMsgId]);

    // 白框提示音：当 char 新发的消息成为会话最后一条时播放一次（用户自己/历史/翻旧消息都不响）。
    // 声音配置编码在白框 CSS 注释里（角色 chromeCustomCss 覆盖全局 chatChromeCustomCss），随白框分享一起走。
    useEffect(() => {
        const sync = soundSyncRef.current;
        const last = messages.length > 0 ? messages[messages.length - 1] : null;
        const lastId = last ? last.id : null;
        // 切角色 / 首次进入：只记录基线，不播（避免一打开聊天就响）；回合计时清零。
        if (sync.charId !== activeCharacterId) {
            sync.charId = activeCharacterId ?? null;
            sync.maxId = lastId;
            sync.lastAt = null;
            return;
        }
        if (lastId == null) return;
        const isNew = sync.maxId == null || lastId > sync.maxId;
        if (isNew) {
            // 仅"char 发送的、落到底部的最新一条"才触发：assistant 且非见面/通话等旁路消息。
            const src = last?.metadata?.source;
            if (last?.role === 'assistant' && src !== 'date' && src !== 'call') {
                // 回合首条即响：距上一条气泡 >3s 视为新回合，立刻响一次；同一轮后续气泡只刷新计时、不再响。
                const now = Date.now();
                if (sync.lastAt == null || now - sync.lastAt > SOUND_ROUND_GAP_MS) {
                    !homePhone && char && playChatNotificationSound('character', char.id);
                }
                sync.lastAt = now;
            }
        }
        // 基线只增不减：翻旧历史让末尾 ID 变小时不下调，返回底部也不会重复触发。
        sync.maxId = sync.maxId == null ? lastId : Math.max(sync.maxId, lastId);
    }, [messages, activeCharacterId, osTheme.chatChromeCustomCss, osTheme.chatSound, char?.chromeCustomCss, char?.chatSound]);

    const formatTime = (ts: number) => {
        return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    };

    // --- Actions ---

    const sendText = async (customContent?: string, customType?: MessageType, metadata?: any, recording?: Blob) => {
        const input = draft.read();
        if (!char || (!input.trim() && !customContent)) return;
        // 输入框的字取自闭包里的 input，清空要等重渲染才生效：同一任务里连点两下会把同一段字存两遍。
        // 从清空输入框到写库落定之间同步占位挡住第二下；写完就放开，不耽误接着发下一条。
        const fromInput = !customContent;
        if (fromInput && sendInputLockRef.current) return;
        // 只累加内存里的计数，这里不发任何请求；页面切走时才按区间报一次。见 utils/analytics.ts
        noteMessageSent();
        // 借用户"发送"这个手势解锁音频上下文，好让稍后 AI 回复时的白框提示音能顺利播放（移动端自动播放策略）。
        unlockWhiteboxAudio();
        if (char.chatVoiceEnabled && char.chatVoiceAutoPlay && isTtsReady()) {
            primeVoiceAudio(prepareChatAudio());
            if (apiConfig.ttsProvider === 'elevenlabs') streamingVoice.prime();
        }
        const text = customContent || input.trim();
        const type = customType || 'text';

        // 发消息隐含"回到当前聊天"——退出 windowed 旧消息浏览模式
        if (windowedFocusMsgId !== null) {
            setWindowedFocusMsgId(null);
            setFlashMsgId(null);
        }

        // 用户手打"麦请求"三个字 → 等价于点击麦克风按钮 (拉起麦当劳菜单)
        // 不落库, 跟按钮点击行为完全一致, 避免出现"banner 在但菜单没拉起"的诡异状态
        if (!customContent && type === 'text' && text === MCD_ACTIVATE_TRIGGER) {
            setInput(''); localStorage.removeItem(draftKey);
            if (!isMcdConfigured()) {
                addToast('请先到设置 → 麦当劳 启用并填入 MCP Token', 'info');
                return;
            }
            setMcdAppOpen(true);
            trackEvent('打开麦当劳点单小程序');
            setShowPanel('none');
            return;
        }

        // 用户手打"瑞一杯" → 激活角色瑞幸点单模式 (注入提示词+工具+定位, 角色自己点)
        if (!customContent && type === 'text' && text === LUCKIN_ACTIVATE_TRIGGER) {
            setInput(''); localStorage.removeItem(draftKey);
            activateLuckin();
            return;
        }
        if (!customContent && type === 'text' && text === LUCKIN_DEACTIVATE_TRIGGER) {
            setInput(''); localStorage.removeItem(draftKey);
            deactivateLuckin();
            return;
        }

        if (fromInput) { sendInputLockRef.current = true; setInput(''); localStorage.removeItem(draftKey); }
        
        if (type === 'image') {
            const recentChat = messages.slice(-10).map(m => {
                const sender = m.role === 'user' ? userProfile.name : char.name;
                // 图片/表情存的是 blobref 令牌，原样抄进相册上下文只会印出一串读不懂的字符
                return `${sender}: ${m.type === 'image' || m.type === 'emoji' ? buildReplySnapshotContent(m) : m.content.substring(0, 100)}`;
            });
            // 这条消息本身照发：存相册失败（空间不足等）不该让刚发的图消失
            try {
                await DB.saveGalleryImage({
                    id: `img-${Date.now()}-${Math.random()}`,
                    charId: char.id,
                    url: text,
                    timestamp: Date.now(),
                    savedDate: localDateKey,
                    chatContext: recentChat
                });
                addToast('图片已保存至相册', 'info');
            } catch (galleryError) {
                console.warn('[Chat] save gallery image failed:', galleryError);
            }
        }

        // 线下模式：用户消息统一带 offline 标记（渲染按行级解析）；
        // 手打对话输入自动包引号 → 渲染成台词气泡；旁白输入不加引号 → 斜体旁白。
        // 内部请求（开场旁白等 customContent）不包引号，但同样带 offline 标记。
        const offlineOn = isOfflineEnabled(char.offlineConfig);
        const finalText =
            !customContent && offlineOn && offlineInputMode === 'dialogue' && type === 'text'
                ? `"${text}"`
                : text;
        const msgPayload: any = { charId: char.id, role: 'user', type, content: finalText, offline: offlineOn, metadata };
        
        if (replyTarget) {
            msgPayload.replyTo = {
                id: replyTarget.id,
                // 图片/表情存的是 blobref 令牌，原样抄进快照会印出一串令牌，
                // 还会让孤儿清理的引用面看起来被截断过（整库豁免，一个 Blob 都不删）。
                content: buildReplySnapshotContent(replyTarget),
                name: replyTarget.role === 'user' ? '我' : char.name
            };
            setReplyTarget(null);
        }

        let savedUserMsgId: number;
        try {
            savedUserMsgId = await DB.saveMessage(msgPayload, recording ? { blob: recording, originalText: text } : undefined);
        } catch (error) {
            // 输入框在写库前就清空了（防连点重复发送），没存进去要把字和引用还回去，不能让用户打的字凭空消失。
            console.warn('[Chat] 发送写库失败', error); // 下面已弹「发送失败」，不再用 console.error 点亮报错胶囊
            if (!customContent) {
                setInput(current => current || text);
                if (!localStorage.getItem(draftKey)) localStorage.setItem(draftKey, text);
            }
            if (msgPayload.replyTo) setReplyTarget(current => current ?? replyTarget);
            addToast('发送失败，请重试', 'error');
            return false;
        } finally {
            if (fromInput) sendInputLockRef.current = false;
        }

        // 小红书链接 → xhs_card。主路径不依赖任何后端：小红书分享文案自带标题（【标题】）
        // 和笔记 id/token，直接解析就能建卡，让「没部署小红书 MCP」的用户也能让角色看到分享了哪篇笔记。
        // 配了 MCP 的话再抓详情补正文/封面/作者（锦上添花，抓失败也不影响基础卡）。
        if (type === 'text' && !metadata?.userVoice) {
            let xhsCardCreated = false;
            let webpageCardCreated = false;
            const xhsFullNote = extractXhsNoteLink(text);
            const xhsFullNoteId = xhsFullNote?.noteId;
            // 同时识别桌面/旧版 xhslink.com 与手机版新版 xhslink.cn。
            const xhsShortUrl = detectXhsShortUrl(text);
            if ((xhsFullNoteId || xhsShortUrl) && await decideLinkCard('xhsCards')) {
                let noteId = xhsFullNoteId || '';
                let xsecToken = xhsFullNote?.xsecToken;
                let sourceLink = xhsFullNote;
                let shortLinkError = '';
                // 短链（xhslink.com / xhslink.cn）不含 id/token —— 先经 sfworker 展开成真实链接再提取。
                if (!noteId && xhsShortUrl) {
                    try {
                        const finalUrl = await expandShortUrl(xhsShortUrl);
                        const expandedNote = extractXhsNoteLink(finalUrl);
                        noteId = expandedNote?.noteId || '';
                        xsecToken = expandedNote?.xsecToken;
                        sourceLink = expandedNote;
                        if (!noteId) shortLinkError = '短链返回的页面中未找到笔记地址';
                        if (isDevDebugAvailable()) console.log('[卡片调试] 小红书短链展开 →', finalUrl, '| noteId =', noteId);
                    } catch (e) {
                        console.warn('xhslink 短链展开失败:', e);
                        shortLinkError = e instanceof Error ? e.message : '短链展开失败';
                    }
                }
                // 兼容旧版「【标题 | 小红书】」和新版「标题 ... 短链 打开【小红书】」。
                // 不能直接取第一个【】块：新版唯一的括号内容是应用名，会把卡片标题错误写成“小红书”。
                const titleFromText = extractXhsShareTitle(text);

                // 拿不到 noteId（短链展开失败/被挡）就不建空卡，保留原文给用户，并明确
                // 告诉用户如何排查。此前这里完全静默，表现就是“角色能分享、用户分享不了”。
                // 有 id 或短链都建卡：极数本源能直接解析 xhslink 短链，
                // 不再强依赖 worker 展开短链成功。
                if (noteId || xhsShortUrl) {
                    // 基础卡数据来自分享文案，零后端依赖。
                    let note: any = {
                        noteId, title: titleFromText || '', desc: '', author: '',
                        authorId: '', likes: 0, xsecToken, url: sourceLink?.url, xsecSource: sourceLink?.xsecSource,
                    };

                    // 首选：配了小红书 MCP/Lite 就抓详情（正文/封面/作者/评论最全）。
                    const mcpUrl = realtimeConfig?.xhsMcpConfig?.serverUrl;
                    if (noteId && mcpUrl && realtimeConfig?.xhsMcpConfig?.enabled) {
                        try {
                            const noteUrl = sourceLink?.url || `https://www.xiaohongshu.com/explore/${noteId}${xsecToken ? `?xsec_token=${encodeURIComponent(xsecToken)}&xsec_source=pc_share` : ''}`;
                            // loadAllComments：和角色自己浏览笔记 (XHS_DETAIL) 一致地把评论区也抓回来，
                            // 否则 user 分享的笔记只有标题/正文，角色读不到评论（char 分享给 user 的却能看到）。
                            const result = await XhsMcpClient.getNoteDetail(mcpUrl, noteUrl, xsecToken, { loadAllComments: true });
                            if (isDevDebugAvailable()) console.log('[卡片调试] 小红书抓取 result =', result);
                            if (result.success && result.data) {
                                const fetched = normalizeXhsLiteDetail(result.data);
                                // 抓到的字段补全基础卡；id/标题/token 保底，标题优先文案标题（更完整可读）。
                                note = { ...note, ...fetched, noteId: fetched.noteId || note.noteId, title: titleFromText || fetched.title || note.title, xsecToken: fetched.xsecToken || xsecToken,
                                    url: sourceLink?.url || fetched.url, xsecSource: sourceLink?.xsecSource || fetched.xsecSource };
                            } else if (!result.success) {
                                // 基础卡仍然可以发送，只提示详情读取失败，避免误以为整次分享失败。
                                addToast(`小红书正文读取失败，已发送基础卡片。请尝试开启/关闭科学上网、切换 Wi‑Fi/流量，或检查 Lite 配置。${result.error ? `（${result.error}）` : ''}`, 'info');
                            }
                        } catch (e) {
                            console.warn('XHS link fetch via MCP failed (已用文案兜底):', e);
                            addToast('小红书正文读取失败，已发送基础卡片。请尝试开启/关闭科学上网、切换 Wi‑Fi/流量，或检查 Lite 配置。', 'info');
                        }
                    }

                    // 兜底：没配自建服务、或自建服务没抓到内容时，回落到极数本源解析。
                    // 纯前端直连（该 API CORS 全开），分享短链也能直接喂进去，用户不用部署任何东西。
                    // 只在缺正文/配图/视频时才调用，避免白烧一次解析配额。
                    const missingDetail = !note.desc && !(note.imageUrls?.length) && !note.videoUrl;
                    if (missingDetail) {
                        const parseUrl = xhsShortUrl
                            || `https://www.xiaohongshu.com/explore/${noteId}${xsecToken ? `?xsec_token=${encodeURIComponent(xsecToken)}&xsec_source=pc_share` : ''}`;
                        try {
                            const parsed = await parseXhsNoteFromShareUrl(parseUrl);
                            note = {
                                ...note,
                                ...parsed,
                                // id 以解析结果补空缺；标题优先分享文案（更完整可读），token 只用本地拿到的。
                                noteId: parsed.noteId || note.noteId,
                                title: titleFromText || parsed.title || note.title,
                                xsecToken,
                            };
                            if (isDevDebugAvailable()) console.log('[卡片调试] 小红书·极数本源解析 =', parsed);
                        } catch (e) {
                            const reason = e instanceof Error ? e.message : '解析失败';
                            console.warn('小红书链接经极数本源解析失败:', e);
                            addToast(`小红书内容解析失败，已发送基础卡片。（${reason}）`, 'info');
                        }
                    }

                    // 一条内容都拿不到（没 id、没标题、没正文、没配图、没视频）时不发空卡，保留原消息。
                    if (!note.noteId && !note.title && !note.desc && !(note.imageUrls?.length) && !note.videoUrl) {
                        addToast(`小红书链接解析失败，原消息已保留。通常是网络或代理导致短链无法展开：请尝试开启/关闭科学上网、切换 Wi‑Fi/流量，或检查网络代理与解析配额。${shortLinkError ? `（${shortLinkError}）` : ''}`, 'error');
                    } else {
                        const xhsCardId = await DB.saveMessage({
                            charId: char.id,
                            role: 'user',
                            type: 'xhs_card',
                            content: note.title || '小红书笔记',
                            metadata: { ...metadata, xhsNote: note, originalShareText: text, originalShareUrl: detectFirstUrl(text) || xhsShortUrl }
                        });
                        // 画面描述跑在后台：卡片立刻发出去，识别慢一点也不影响分享。
                        // 走 worker 的 /xhs-media 代理拿字节（xhscdn 有 Referer 校验，直连 403）。
                        // 没配自建小红书服务时 proxyBase 兜底到默认 worker，否则这里直接返回空串。
                        // 主模型自己能看图时不跑这一步：配图会随主请求直传，再转文字就是重复付费。
                        const mainSeesImages = shouldAttachMainVisionImages();
                        if (xhsCardId && !mainSeesImages && ((note.imageUrls?.length || 0) > 0 || note.videoUrl)) {
                            const proxyBase = realtimeConfig?.xhsMcpConfig?.serverUrl || getProxyWorkerUrl();
                            void (async () => {
                                try {
                                    const mediaDesc = await describeXhsNoteMedia(note, {
                                        proxyBase,
                                        visionApi: apiConfig?.visionApi,
                                        videoApi: apiConfig?.videoApi,
                                    });
                                    if (!mediaDesc) return;
                                    await DB.updateMessageMetadata(xhsCardId, (prev: any) => ({
                                        ...(prev || {}),
                                        xhsNote: { ...(prev?.xhsNote || note), mediaDesc, mediaDescAt: Date.now() },
                                    }));
                                } catch (e) {
                                    console.warn('[XhsMedia] describe failed:', e);
                                }
                            })();
                        }
                        // F12 调试（仅开发分支）：打印卡片存了啥 + 角色实际会读到的文本。
                        if (isDevDebugAvailable()) {
                            console.log('[卡片调试] 小红书卡片·metadata =', note);
                            console.log('[卡片调试] 小红书卡片·角色将读到 =\n' + normalizeMessageContent(
                                { type: 'xhs_card', role: 'user', content: note.title || '小红书笔记', metadata: { xhsNote: note } } as any,
                                char.name, userProfile.name,
                            ));
                        }
                        xhsCardCreated = true;
                    }
                } else {
                    addToast(`小红书链接解析失败，原消息已保留。通常是网络或代理导致短链无法展开：请尝试开启/关闭科学上网、切换 Wi‑Fi/流量，并检查网络代理与小红书 Lite 配置。${shortLinkError ? `（${shortLinkError}）` : ''}`, 'error');
                }
            }

            // 通用网页分享：检测到普通 http(s) 链接 → 抓取正文存成 webpage_card，
            // 让角色"看见"网页内容。跳过 XHS 链接（上面已有专门的 MCP 卡片路径）。
            // 视频平台链接（抖音/B站/快手…）Jina 基本抓不到东西（SPA+登录墙），
            // 优先走 apizero 视频解析拿标题/作者/封面/热度；失败降级回通用网页抓取。
            const sharedUrl = detectFirstUrl(text);
            if (sharedUrl && !isXhsUrl(sharedUrl) && !(xhsFullNoteId || xhsShortUrl) && await decideLinkCard('linkCards')) {
                let webpage: ExtractedWebpage | null = null;
                if (isVideoShareUrl(sharedUrl)) {
                    try {
                        addToast('正在解析视频链接…', 'info');
                        webpage = await parseVideoShareUrl(sharedUrl);
                    } catch (e) {
                        console.warn('Video parse failed, fallback to webpage fetch:', e);
                    }
                }
                if (!webpage) {
                    try {
                        addToast('正在读取网页内容…', 'info');
                        webpage = await extractWebpageContent(sharedUrl);
                    } catch (e: any) {
                        console.warn('Webpage fetch failed:', e);
                        addToast(`网页抓取失败：${e?.message || '可能被这个站点拦截了，换个链接或稍后再试。'}`, 'error');
                    }
                }
                if (webpage) {
                    await DB.saveMessage({
                        charId: char.id,
                        role: 'user',
                        type: 'webpage_card',
                        content: webpage.title,
                        metadata: { ...metadata, webpage, originalShareText: text, originalShareUrl: sharedUrl },
                    });
                    // F12 调试（仅开发分支）：打印卡片存了啥 + 角色实际会读到的文本。
                    if (isDevDebugAvailable()) {
                        console.log('[卡片调试] 网页卡片·metadata =', webpage);
                        console.log('[卡片调试] 网页卡片·角色将读到 =\n' + normalizeMessageContent(
                            { type: 'webpage_card', role: 'user', content: webpage.title, metadata: { webpage } } as any,
                            char.name, userProfile.name,
                        ));
                    }
                    webpageCardCreated = true;
                }
            }

            // 原文和链接已完整保存在卡片 metadata；仅建卡成功后移除重复的文字消息。
            if ((xhsCardCreated || webpageCardCreated) && savedUserMsgId) {
                await DB.deleteMessage(savedUserMsgId);
            }
        }

        await reloadMessages(visibleCountRef.current);
        // 自动回复模式下允许连续挑表情，用户主动收起加号等面板后才计时。
        if (!inputPreferences.autoReply) setShowPanel('none');

        // 返回落库后的消息 id：视频要拿着它去后台补描述（拿到 id 才能把描述写回同一条）。
        return savedUserMsgId;
    };

    const handleSendText = async (customContent?: string, customType?: MessageType, metadata?: any, recording?: Blob) => {
        // 只在 iOS 安装包里生效。只看用户在输入框里亲手打的字；只在本机判断，结果不进记录、不发给模型、不埋点。
        if (IS_IOS_PACKAGE && customContent === undefined && customType === undefined && !isSelfHarmNoticeDismissed() && matchesSelfHarmIntent(draft.read())) setShowSelfHarmNotice(true);
        const finish = autoReply.beginSend(char?.id || null);
        try {
            const sent = await sendText(customContent, customType, metadata, recording);
            finish(!!sent && (!customType || ['text', 'image', 'video', 'emoji'].includes(customType)));
            return sent;
        } catch (error) {
            finish(false);
            throw error;
        }
    };

    // 用户点开「收到的转账」卡（角色发来、待处理）选择接收 / 退回：
    // 标记原转账状态 + 补一张回执小卡（role=user，角色侧 prompt 会看到 [[记录:TRANSFER|to=user|...|status=已收下/已退回]]）。
    const handleResolveTransfer = useCallback(async (msg: Message, action: 'accepted' | 'returned') => {
        if (!char) return;
        // 只处理仍待处理的转账，避免重复点击造成多张回执。
        if (msg.metadata?.receipt) return;
        if (msg.metadata?.status && msg.metadata.status !== 'pending') return;
        await DB.updateMessageMetadata(msg.id, (prev) => ({ ...(prev || {}), status: action, resolvedAt: Date.now() }));
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'transfer',
            content: action === 'accepted' ? '[已收款]' : '[已退回]',
            metadata: { receipt: action, amount: msg.metadata?.amount, ref: msg.id },
        });
        await reloadMessages(visibleCountRef.current);
    }, [char, reloadMessages]);

    const restoreLibraryCard = useCallback(async (msg: Message) => {
        if (char?.id !== msg.charId) return;
        try {
            const { message, restored } = await DB.restoreVRLibraryCardSources(msg.id, msg.charId);
            if (!message) {
                addToast('找不到原书或无法定位这一轮的批注，旧卡已保留。', 'info');
                trackEvent('补全彼方读书卡原文', { 结果: '无法定位' });
                return;
            }
            setMessages(current => current.map(m => m.id === message.id && m.charId === message.charId ? message : m));
            if (restored) trackEvent('补全彼方读书卡原文', { 结果: '已补回' });
        } catch {
            addToast('本机读取或保存失败，可以重试。', 'error');
            trackEvent('补全彼方读书卡原文', { 结果: '本机失败' });
        }
    }, [char?.id, addToast]);

    // 用户点「生活记录」代记卡选择确认 / 否决：
    // 否决 → 记录标记 rejected（不再计入注入摘要）+ 回滚银行流水（expense）+
    // 给代记角色挂一条一次性反馈，下一轮 system prompt 会告诉角色它弄错了。
    const resolvingLifeCards = useRef(new Set<number>());
    const handleResolveLifeRecord = useCallback(async (msg: Message, action: 'confirmed' | 'rejected') => {
        if (!char || char.id !== msg.charId || msg.type !== 'life_card' || msg.metadata?.duplicate) return;
        if ((msg.metadata?.reviewStatus || 'active') !== 'active' || resolvingLifeCards.current.has(msg.id)) return;
        resolvingLifeCards.current.add(msg.id);
        try {
            if (action === 'rejected' && !(await requestConfirm({
                title: '否决这条代记记录？',
                message: '否决后对应的账本流水也会一并删除，无法恢复。',
                confirmText: '确认否决',
            }))) return;
            if (activeCharIdRef.current !== msg.charId) return;

            try {
                await resolveLifeRecordCard(msg, action);
                // 生活记录是所有开了开关的角色共用的，否决还会回滚银行流水。
                markAmsgStateDirtyForAll({ characters, userProfile, groups, realtimeConfig });
                trackDiaryEvent('处理角色代记的生活记录', { result: action });
                addToast(action === 'confirmed' ? '已确认记录' : '已否决，记录撤销', action === 'confirmed' ? 'success' : 'info');
            } catch (e) {
                console.error('[LifeRecord] resolve failed:', e);
            }

            // 元数据写入和生活记录分属不同事务，即使出错也只回查这张卡，保留历史窗口。
            if (activeCharIdRef.current !== msg.charId) return;
            const saved = await DB.getMessageById(msg.id);
            if (activeCharIdRef.current === msg.charId) {
                setMessages(previous => mergeLifeRecordReview(previous, msg, saved));
            }
        } catch (e) {
            console.error('[LifeRecord] refresh failed:', e);
        } finally {
            resolvingLifeCards.current.delete(msg.id);
        }
    }, [char, addToast, characters, userProfile, groups, realtimeConfig, requestConfirm]);

    // 顶栏 ⚡ 手动触发（也是「发完后自动生成」到点时调的那一下）。
    const handleManualTrigger = () => {
        autoReply.cancel();
        if (isTyping || instantChatPending) {
            cancelChatSendProgress(char.id);
            stopReplyRuns(char.id);
            void stopInstantChat(char.id).catch(error => {
                console.warn('[Chat] remote stop failed', error);
                addToast('已停止接收回复，但云端取消失败，后台操作可能仍在执行', 'error');
            });
            return;
        }
        triggerAI(messages);
    };

    // 开场旁白不能和「写入 offlineConfig」挤在同一个事件循环里：updateCharacter 内部是异步
    // setState，同一 tick 触发生成时读到的还是「还没开启」的旧闭包 —— prompt 不注入线下格式块、
    // assistant 消息也不打 offline 标记，那一次开场旁白就渲染成了普通气泡（只有切换后的第一次）。
    // 改为置一个 charId 标志，等配置真的生效（下一轮渲染）再由下面的 effect 触发。
    const [pendingOfflineOpening, setPendingOfflineOpening] = useState<string | null>(null);

    // 触发角色开场旁白：进入线下且「开场旁白」开关开着时，由角色自己写一段场景旁白。
    // 不往用户侧发可见消息——存一条 hidden + proactiveHint 的 user 消息当 AI 上下文
    // （displayMessages 过滤 proactiveHint，不会显示成用户气泡），再 triggerAI 触发；
    // assistant 回复由 applyAssistantPostProcessing 自动落库并自动带 offline:true，走旁白渲染。
    const fireOfflineOpeningNarration = useCallback(async () => {
        if (!char) return;
        if (isTyping) return;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'text',
            content: buildOfflineOpeningRequest(char.name),
            offline: true,
            metadata: { proactiveHint: true, hidden: true },
        });
        await reloadMessages(visibleCountRef.current);
        // 触发角色生成开场旁白（triggerAI 内部从 DB 拉完整历史，能看到刚写入的隐藏提示）
        triggerAI(messages);
    }, [char, messages, reloadMessages, triggerAI]);

    // 线下模式开关动作（收敛到设置弹窗第一项里触发）：开/关即生效。
    // 开启 → 插「进入分隔线」→ 刷新 → 若开场旁白开关开则角色来一段旁白；
    // 关闭 → 插「退出分隔线」→ 输入模式重置为对话 → 刷新。
    const handleOfflineToggle = useCallback(async (next: boolean) => {
        if (!char) return;
        if (next) {
            await DB.saveMessage({
                charId: char.id,
                role: 'system',
                type: 'text',
                content: buildOfflineDividerContent('start'),
                metadata: { offlineDivider: 'start' },
            });
            await reloadMessages(visibleCountRef.current);
            if (normalizeOfflineConfig(char.offlineConfig).openingNarration) {
                // 不在这里直接生成：此刻 char 上的 offlineConfig 还没生效，直接生成会退回普通气泡。
                setPendingOfflineOpening(char.id);
            }
        } else {
            setOfflineInputMode('dialogue');
            await DB.saveMessage({
                charId: char.id,
                role: 'system',
                type: 'text',
                content: buildOfflineDividerContent('end'),
                metadata: { offlineDivider: 'end' },
            });
            await reloadMessages(visibleCountRef.current);
        }
    }, [char, reloadMessages, fireOfflineOpeningNarration]);

    // 等「线下已开启」这件事在 char 上真的生效，再触发开场旁白。
    // 用语义等待（配置确实为 true），不用 setTimeout(0) 去赌 React 何时 flush。
    useEffect(() => {
        if (!pendingOfflineOpening) return;
        // 切了角色 / 标志已不属于当前角色：丢弃，避免跨角色误触发
        if (!char || char.id !== pendingOfflineOpening) {
            setPendingOfflineOpening(null);
            return;
        }
        // 配置还没生效：等下一轮 char 更新再看
        if (!isOfflineEnabled(char.offlineConfig)) return;
        // 等待期间用户又把「开场旁白」关掉了：不再触发
        if (!normalizeOfflineConfig(char.offlineConfig).openingNarration) {
            setPendingOfflineOpening(null);
            return;
        }
        setPendingOfflineOpening(null);
        void fireOfflineOpeningNarration();
    }, [pendingOfflineOpening, char, fireOfflineOpeningNarration]);
    const openCalibration = (tab: CalibrationTab = 'memory') => {
        setModalType('none');
        setShowPanel('none');
        setCalibrationTab(tab);
        setMemoryRepairOpen(true);
        trackEvent('打开对话校准');
    };

    const handleReroll = async () => {
        if (!canReroll || instantChatPending || isSummarizing) return;
        if (isTyping || messages.length === 0) return;

        const lastTurn = trailingModelReply(messages);
        if (lastTurn.length === 0) return;
        const toDeleteIds = lastTurn.map(message => message.id);

        let skipNext = false;
        if (!inputPreferences.skipRerollConfirm && !(await requestConfirm({
            title: '重新生成上一轮回复？',
            message: <span>当前最后一轮角色回复（及已合成的语音）将被删除并重新生成。
                    <span className="mt-4 flex"><DontRemindAgain onChange={next => { skipNext = next; }} /></span>
                </span>,
            confirmText: '重新生成',
            variant: 'warning',
        }))) return;
        if (activeCharIdRef.current !== char.id || isTypingRef.current || getInstantChatPending(char.id)) return;
        if (skipNext) {
            const prefs = { ...loadChatInputPreferences(), skipRerollConfirm: true };
            saveChatInputPreferences(prefs);
            setInputPreferences(prefs);
        }

        autoReply.cancel();
        await DB.deleteMessages(toDeleteIds);
        discardVoiceForMessages(toDeleteIds);
        // 重 roll 也删了消息：正常路径下这轮生成结束会再打脏一次，这里先打是兜住
        // 「触发失败没走到生成收尾」的路径，云端 fire_pack 不能停在删除前。
        markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
        const newHistory = messages.slice(0, messages.length - lastTurn.length);
        setMessages(newHistory);
        addToast('回溯对话中...', 'info');
        trackEvent('重新生成回复');

        // 重 roll：不注入上一轮残留的情绪 buff 与意识流（innerState），两边独立重新生成。
        triggerAI(newHistory, undefined, {
            skipEmotionInjection: true,
            rerollPrompt: buildChatRerollPrompt(lastTurn),
        });
    };

    const applyCalibration = async (preview: TurnPreview) => {
        if (activeCharIdRef.current !== char.id || isTypingRef.current || getInstantChatPending(char.id) || isSummarizing) {
            throw new Error('当前对话正在变化，请稍后重试。');
        }
        const release = acquireChatReply(char.id);
        if (!release) throw new Error('角色正在回复，请稍后重试。');
        try {
            const changed = await acceptRevision(preview);
            if (preview.recalledIds) recordRecallReceipt(char.id, preview.recalledIds, { replaceEmpty: true });
            markAmsgStateDirty({ char, userProfile, groups, realtimeConfig }, 'invalidate');
            trackEvent(preview.mode === 'format' ? '采用本轮格式修复' : '重新生成回复');
            if (activeCharIdRef.current === char.id) {
                setAllHistoryMessages([]);
                if (playingMsgId != null && changed.includes(playingMsgId)) {
                    stopStreamingVoice();
                    if (chatAudioRef.current) stopVoiceAudio(chatAudioRef.current);
                }
                for (const id of changed) {
                    voiceStreamAborts.current.get(id)?.abort();
                    voiceFailedRef.current.delete(id);
                }
                setReplyTarget(previous => previous && changed.includes(previous.id) ? null : previous);
                discardVoiceForMessages(changed);
                await reloadMessages(visibleCountRef.current);
            }
        } finally { release(); }
    };

    const handleImageSelect = async (file: File, original = false) => {
        const finishImage = autoReply.beginSend(char?.id || null);
        try {
            const blob = original ? file : await processImageToBlob(file, { maxWidth: 600, quality: 0.6, forceJpeg: true });
            const { token } = await putImageBlobDeduped(blob);
            if (!inputPreferences.autoReply) setShowPanel('none');
            await handleSendText(token, 'image');
            // 不 await 弹窗：等用户点掉期间不该一直挂着发送暂停。
            if (await claimLargeImageRoundNotice([...messages, { role: 'user', type: 'image', content: token }])) void requestConfirm(LARGE_IMAGE_ROUND_NOTICE);
        } catch (err: any) {
            addToast(err.message || '图片处理失败', 'error');
        } finally {
            // 是否真正发出由 handleSendText 标记；这里仅解除图片处理期间的暂停。
            finishImage(false);
        }
    };

    /**
     * 视频消息：本机存原片（播放用），送模型的是 ≤8MB 的副本。
     *
     * 取舍：视频先进聊天、立刻能看；理解跑在后台，慢一点不影响发送。
     * 描述失败也不回滚消息 —— 用户发的是视频，不是「描述」。
     */
    const handleVideoSelect = async (file: File) => {
        try {
            const objectUrl = URL.createObjectURL(file);
            let meta = { duration: 0, width: 0, height: 0 };
            try {
                meta = await readVideoMeta(objectUrl);
            } catch {
                // 读不出时长/分辨率照样发：只影响气泡宽高比和时长角标。
            } finally {
                URL.revokeObjectURL(objectUrl);
            }

            // 容器统一标 mp4：QuickTime 原样送模型多数会被拒（编码另说，见 videoMessage.ts）。
            const mime = normalizeVideoMimeForUpload(file.type);
            const storeBlob: Blob = file.type === mime ? file : new Blob([file], { type: mime });
            const { token } = await putImageBlobDeduped(storeBlob);
            if (!inputPreferences.autoReply) setShowPanel('none');

            const videoMeta = {
                duration: Math.round(meta.duration || 0),
                width: meta.width || 0,
                height: meta.height || 0,
                mime,
                bytes: storeBlob.size,
                // 超体积会被压缩、超时长会被截断，两种都算 truncated，prompt 要如实说明。
                truncated: storeBlob.size > VIDEO_MAX_UPLOAD_BYTES
                    || (meta.duration || 0) > VIDEO_MAX_DESCRIBE_SECONDS,
            };
            const messageId = await handleSendText(token, 'video', { video: videoMeta });

            if (messageId) {
                const pending: Message = {
                    id: messageId,
                    charId: char?.id || '',
                    role: 'user',
                    type: 'video',
                    content: token,
                    timestamp: Date.now(),
                    metadata: { video: videoMeta },
                };
                // 后台补描述：失败只留 console 痕迹，绝不弹错给用户。
                void describeVideoForMessage(pending, apiConfig?.videoApi);
            }
        } catch (err: any) {
            addToast(err?.message || '视频处理失败', 'error');
        }
    };

    /** 同一个入口既收图也收视频：先认类型再分流（accept 里两个都开了）。 */
    const handleMediaSelect = (file: File, original = false) => {
        void (async () => {
            const { isVideo } = await classifyVideoFile(file);
            if (isVideo) { void handleVideoSelect(file); return; }
            void handleImageSelect(file, original);
        })();
    };

    const exportingChatRef = useRef(false);
    const handleExportChat = async () => {
        if (!char || exportingChatRef.current) return;
        exportingChatRef.current = true;
        const target = char;
        setShowPanel('none');
        try {
            const [{ formatChatTextExport }, { shareOrDownloadFile }] = await Promise.all([
                import('../utils/chatTextExport'), import('../utils/shareExport'),
            ]);
            const content = formatChatTextExport(await DB.getMessagesByCharId(target.id, true));
            if (!content.slice(1).trim()) { addToast('暂无可导出的聊天记录', 'info'); return; }
            await shareOrDownloadFile({ content, fileName: `${target.name.replace(/[\\/:*?"<>|]/g, '_')}_聊天原文.txt`, mimeType: 'text/plain;charset=utf-8', shareTitle: `${target.name}的聊天原文` });
            addToast('聊天原文已导出（含每条消息的原始时间）', 'success');
        } catch { addToast('聊天记录导出失败，请重试', 'error'); }
        finally { exportingChatRef.current = false; }
    };

    const [recordManagerOpen, setRecordManagerOpen] = useState(false);
    const handlePanelAction = (type: string, payload?: any) => {
        // 只统计「打开某个面板 / 开关某个能力」这几个固定入口，名单写死在这里；
        // 选表情、选分类之类的动作不上报。
        if ([
            'transfer', 'archive', 'settings', 'chrome-css', 'chrome-sound', 'fine-tune',
            'meetup', 'active-msg-2', 'away-message', 'schedule', 'mcd-request', 'luckin-request',
            'html-mode-toggle', 'html-mode-settings', 'thinking-settings', 'favorites', 'collaboration',
            'offline-toggle', 'offline-settings',
            // 独立小功能：点一下就是用了一次，跟「打开某个面板」同一性质。
            // send-emoji / select-category 这些是「挑哪一个」，不进名单。
            'poke', 'emoji-import', 'add-category', 'mcd-end', 'luckin-end',
        ].includes(type)) {
            trackEvent('打开聊天功能面板项', { action: type });
        }
        switch (type) {
            case 'export-chat': setShowPanel('none'); setRecordManagerOpen(true); break;
            case 'collaboration': setShowPanel('none'); setCollaborationOpen(true); break;
            case 'memory-link': openCalibration(); break;
            case 'favorites': setShowPanel('none'); setFavoritesOpen(true); break;
            case 'transfer': setModalType('transfer'); break;
            case 'poke': handleSendText('[戳一戳]', 'interaction'); break;
            case 'archive': setModalType(char?.memoryPalaceEnabled ? 'archive-legacy-warning' : 'archive-settings'); break;
            case 'settings': setModalType('chat-settings'); break;
            case 'chrome-css': setShowPanel('none'); setDecorationTab('library'); setModalType('chrome-css'); break;
            case 'chrome-sound': setShowPanel('none'); setDecorationTab('sound'); setModalType('chrome-css'); break;
            case 'fine-tune': setShowPanel('none'); setDecorationTab('layout'); setModalType('chrome-css'); break;
            case 'location': setShowPanel('none'); setShowLocationPicker(true); break;
            case 'emoji-import': setStickerManager({startImport:activeCategory}); break;
            case 'send-emoji': if (payload) handleSendText(payload.url, 'emoji', {stickerName:payload.name}); break;
            case 'delete-emoji-req': setSelectedEmoji(payload); setModalType('delete-emoji'); break;
            case 'emoji-options': setSelectedEmoji(payload); setModalType('emoji-options'); break;
            case 'add-category': setModalType('add-category'); break;
            case 'select-category': setActiveCategory(payload); break;
            case 'category-options': setSelectedCategory(payload); setModalType('category-options'); break;
            case 'delete-category-req': setSelectedCategory(payload); setModalType('delete-category'); break;
            case 'meetup': if (char) { setShowPanel('none'); openDateWithChar(char.id); } break;
            case 'active-msg-2': setShowActiveMsg2Modal(true); break;
            case 'away-message': setShowAwayMessageModal(true); break;
            case 'emotion': setModalType('schedule'); break; // 情绪已并入日程，打开同一 modal
            case 'schedule': setModalType('schedule'); break;
            case 'mcd-not-configured':
                addToast('请先到设置 → 麦当劳 启用并填入 MCP Token', 'info');
                break;
            case 'mcd-request':
                setMcdAppOpen(true);
                trackEvent('打开麦当劳点单小程序');
                break;
            case 'mcd-end':
                handleSendText(MCD_DEACTIVATE_TRIGGER, 'text', { mcdDeactivate: true });
                break;
            case 'luckin-not-configured':
                addToast('请先到设置 → 瑞幸 启用并填入 MCP Token', 'info');
                break;
            case 'luckin-request':
                activateLuckin();
                break;
            case 'luckin-end':
                deactivateLuckin();
                break;
            case 'html-mode-toggle': {
                if (!char) break;
                const next = !((char as any).htmlModeEnabled);
                updateCharacter(char.id, { htmlModeEnabled: next } as any);
                addToast(next ? 'HTML 模式已开启' : 'HTML 模式已关闭', next ? 'success' : 'info');
                break;
            }
            case 'html-mode-settings': {
                // 长按 → 跳进聊天设置 modal 的 HTML 模块板块 (顺便确保开关已打开, 不然滚下去看不见 textarea)
                if (!char) break;
                if (!(char as any).htmlModeEnabled) {
                    updateCharacter(char.id, { htmlModeEnabled: true } as any);
                }
                setModalType('chat-settings');
                break;
            }
            case 'thinking-settings': {
                // 「展示思考」按钮 → 打开思考链设置 modal（开关 / 翻译 API / 心象提示词）
                if (!char) break;
                setShowThinkingChainModal(true);
                break;
            }
            case 'offline-toggle':
            case 'offline-settings': {
                // 「线下模式」入口 → 一律只弹设置弹窗（开关动作收敛在弹窗第一项，
                // 用户自己开/关才生效）。短按 / 长按行为一致，都不直接 toggle、不 toast。
                if (!char) break;
                setOfflineSettingsOpen(true);
                setShowPanel('none');
                break;
            }
            case 'image-gen': {
                setShowImageGenPanel(true);
                break;
            }
            case 'novel-reader': {
                setShowPanel('none');
                setNovelReaderOpen(v => !v);
                break;
            }
            case 'fanwai': {
                setShowPanel('none');
                setFanwaiOpen(true);
                break;
            }
            case 'voice-favorites': {
                setShowPanel('none');
                setFavoritesOpen(true);
                break;
            }
        }
    };

    // 自动生图：AI 回复里包含 "图片- xxx" 格式时触发生图
    // 主体判定完全交给聊天主模型：它写描述时已决定发不发、画面是谁（角色/用户/合照/纯景/物件）。
    // 前端只从描述读取"谁出镜"来定锁脸与 prompt（buildExecution），不再调副 API。
    // 生成图作为角色的回复（role: 'assistant'）出现在气泡流中
    // 新流程：先插入半透明占位卡片 → API 成功后替换为真图 → 失败则卡片显示失败状态
    // preset：失败占位卡点「重试」时传入，直接复用已定稿的 prompt 与锁脸意图（不重新判定）
    const pickAutoImageCopy = (type: ImageGenSubjectType, usedLockFace: boolean): { statusText: string; successToast: string } => {
        switch (type) {
            case 'user':
                return { statusText: 'AI 正在画你的照片，可能要 30~60 秒...', successToast: usedLockFace ? '已按你的锁脸生成照片' : '已按你的外貌生成照片' };
            case 'joint':
                return { statusText: 'AI 正在画合照，可能要 30~60 秒...', successToast: '已生成合照' };
            case 'scenery':
                return { statusText: 'AI 正在画眼前的风景，可能要 30~60 秒...', successToast: '已生成风景图' };
            case 'object':
                return { statusText: 'AI 正在画，可能要 30~60 秒...', successToast: '已生成图片' };
            default:
                return { statusText: 'AI 正在画，可能要 30~60 秒...', successToast: usedLockFace ? '已按锁脸生成图片' : '已按角色外貌生成图片' };
        }
    };
    const autoGenerateImage = async (
        msgId: number,
        sceneDesc: string,
        preset?: { finalPrompt: string; subjectType: ImageGenSubjectType; useCharLock: boolean; useUserLock: boolean; },
    ) => {
        if (!apiConfig.imageGenBaseUrl || !apiConfig.imageGenApiKey || !apiConfig.imageGenModel) {
            return;
        }
        if (!char) return;

        // 立即登记"已尝试"——避免在网络请求期间因 messages 变化再次触发
        processedMsgIdsRef.current.add(msgId);

        // 加载角色/用户锁脸 + 外观数据（按需）
        const { description: charDesc, lockImage: charLockImage } = loadCharImageSettings(char.name || '');
        const { description: userDesc, lockImage: userLockImage } = loadUserImageSettings();

        // ---- 判定：主模型自己写的"图片- 描述"就是唯一意图源 ----
        // 聊天主模型在写描述时已基于完整上下文决定了发不发、画面是谁（我/你和我/纯景）。
        // 这里不再额外调副 API（已退役）：只从描述判断谁出镜 → 决定锁脸与 prompt 拼法。
        // preset（失败重试）则复用已定稿 prompt 与锁脸意图，避免图意漂移。
        let prompt: string;
        let lockImage: string | null = null;
        let lockImageDataUrls: (string | null | undefined)[] | undefined; // 合照双锁脸：0=角色、1=用户
        let statusText: string;
        let successToast: string;
        let metadataExtra: Record<string, any> = {};

        const input = {
            charName: char.name || '',
            // 角色外貌设置未填时回退 persona，避免出图"无名无姓"
            charDesc: charDesc || (char as any).persona?.replace(/\s+/g, ' ').slice(0, 300) || char.name || '',
            userDesc: userDesc || '',
            sceneDesc: sceneDesc || '',
            charLockDataUrl: charLockImage || '',
            userLockDataUrl: userLockImage || '',
        };

        const execution: ImageGenExecution = preset
            ? buildExecutionFromPreset(input, {
                subjectType: preset.subjectType,
                useCharLock: preset.useCharLock,
                useUserLock: preset.useUserLock,
                finalPrompt: preset.finalPrompt,
            })
            : buildExecution(input);

        console.log(`[ImageGen Auto] decided=${execution.imageGenMode} lock=${execution.usedLockFace} | scene:`, (sceneDesc || '').slice(0, 60));

        prompt = execution.prompt;
        lockImage = execution.lockImageDataUrl;
        lockImageDataUrls = execution.lockImageDataUrls;
        const autoCopy = pickAutoImageCopy(execution.imageGenMode, execution.usedLockFace);
        statusText = autoCopy.statusText;
        successToast = autoCopy.successToast;
        metadataExtra = {
            imageGenMode: execution.imageGenMode,
            imageGenSubjectType: execution.imageGenMode,
            usedLockFace: execution.usedLockFace,
            directorBySubApi: false,
            refinedBySubApi: false, // 兼容旧字段读取
        };

        // ---- 第 1 步：先插入占位图片卡片（让用户看到"正在画"） ----
        const placeholderId = Date.now() + Math.floor(Math.random() * 10000);
        setMessages(prev => {
            const placeholder: Message = {
                id: placeholderId,
                charId: char.id,
                role: 'assistant',
                type: 'image',
                content: '', // 空内容 → 渲染层看到 imageGenPlaceholder 后会显示加载卡
                timestamp: Date.now(),
                metadata: {
                    imageGenPlaceholder: true,
                    imageGenPending: true,
                    imageGenSceneDesc: sceneDesc,
                    imageGenStatusText: statusText,
                    imageGenMode: execution.imageGenMode, // 重试时需要知道模式
                    imageGenFinalPrompt: execution.prompt, // 重试复用最终 prompt
                    imageGenUseCharLock: execution.useCharLock,
                    imageGenUseUserLock: execution.useUserLock,
                    imageGenDirectorUsed: false, // 副 API 导演已退役，恒 false（兼容旧字段）
                },
            };
            return [...prev.map(m => m.id === msgId ? {
                ...m,
                metadata: {
                    ...(m as any).metadata,
                    imageGenPending: true,
                    imageGenFailed: false,
                    imageGenError: '',
                    imageGenStatusText: '',
                }
            } : m), placeholder];
        });

        // ---- 第 3 步：调生图 API ----
        try {
            const result = await generateImageApi({
                baseUrl: apiConfig.imageGenBaseUrl,
                apiKey: apiConfig.imageGenApiKey,
                model: apiConfig.imageGenModel,
                prompt,
                lockImageDataUrl: lockImage || null,
                lockImageDataUrls,
                size: '1024x1792', // 固定 9:16 竖版
                timeoutMs: 300000,
            });

            // ---- 第 2 步：保存到 DB + 把占位卡片替换为真图 ----
            const recentChat = messages.slice(-10).map(m => {
                const sender = m.role === 'user' ? userProfile.name : char.name;
                // 图片/表情存的是 blobref 令牌，原样抄进相册上下文只会印出一串读不懂的字符
                return `${sender}: ${m.type === 'image' || m.type === 'emoji' ? buildReplySnapshotContent(m) : m.content.substring(0, 100)}`;
            });
            // 图已经生成好了，存相册失败不该让这张图发不出去
            try {
                await DB.saveGalleryImage({
                    id: `img-${Date.now()}-${Math.random()}`,
                    charId: char.id,
                    url: result.url,
                    timestamp: Date.now(),
                    savedDate: localDateKey,
                    chatContext: recentChat,
                });
            } catch (galleryError) {
                console.warn('[Chat] save gallery image failed:', galleryError);
            }

            const newMsgId = await DB.saveMessage({
                charId: char.id,
                role: 'assistant',
                type: 'image',
                content: result.url,
                metadata: {
                    source: 'auto_image_gen',
                    sceneDesc,
                    prompt,
                    ...metadataExtra,
                },
            } as any);

            // 把本地占位卡片替换为真实图片消息
            setMessages(prev => {
                const realMsg: Message = {
                    id: newMsgId,
                    charId: char.id,
                    role: 'assistant',
                    type: 'image',
                    content: result.url,
                    timestamp: Date.now(),
                    metadata: {
                        source: 'auto_image_gen',
                        sceneDesc,
                        ...metadataExtra,
                    },
                };
                // 删掉占位卡片，换上真图
                return prev
                    .filter(m => m.id !== placeholderId)
                    .map(m => m.id === msgId ? {
                        ...m,
                        metadata: { ...(m as any).metadata, imageGenPending: false }
                    } : m)
                    .concat(realMsg);
            });

            addToast(successToast, 'info');
        } catch (e: any) {
            console.error('[ImageGen Auto] failed:', e);
            const errMsg = e?.name === 'AbortError' ? '请求超时（5 分钟）' : (e?.message || '未知错误');

            // ---- 失败：把占位卡片标记为失败状态 ----
            setMessages(prev => prev.map(m => {
                if (m.id === placeholderId) {
                    return {
                        ...m,
                        metadata: {
                            ...(m as any).metadata,
                            imageGenPending: false,
                            imageGenFailed: true,
                            imageGenError: errMsg,
                            imageGenSceneDesc: sceneDesc,
                        },
                    };
                }
                if (m.id === msgId) {
                    return {
                        ...m,
                        metadata: { ...(m as any).metadata, imageGenPending: false }
                    };
                }
                return m;
            }));
            addToast(`生图失败: ${errMsg}`, 'error');
        }
    };

    // 手动生图面板生成成功后，以「角色身份」插入图片消息（role: assistant）。
    // 不能用 handleSendText——它固定 role: 'user'，会让角色生成的图显示成"我发的"。
    const handleSendCharImage = async (url: string, caption: string) => {
        if (!char) return;
        const recentChat = messages.slice(-10).map(m => {
            const sender = m.role === 'user' ? userProfile.name : char.name;
            // 图片/表情存的是 blobref 令牌，原样抄进相册上下文只会印出一串读不懂的字符
            return `${sender}: ${m.type === 'image' || m.type === 'emoji' ? buildReplySnapshotContent(m) : m.content.substring(0, 100)}`;
        });
        try {
            await DB.saveGalleryImage({
                id: `img-${Date.now()}-${Math.random()}`,
                charId: char.id,
                url,
                timestamp: Date.now(),
                savedDate: localDateKey,
                chatContext: recentChat,
            });
        } catch { /* 相册保存失败不阻断消息 */ }
        const newMsgId = await DB.saveMessage({
            charId: char.id,
            role: 'assistant',
            type: 'image',
            content: url,
            metadata: { source: 'manual_image_gen', caption },
        } as any);
        setMessages(prev => [...prev, {
            id: newMsgId,
            charId: char.id,
            role: 'assistant',
            type: 'image',
            content: url,
            timestamp: Date.now(),
            metadata: { source: 'manual_image_gen', caption },
        }]);
        addToast(caption || '图片已发送', 'info');
    };

    // 失败时点击「重试」——从已尝试集合里移除，允许再次触发
    // 优先复用占位卡 metadata 里已定稿的 final prompt 与锁脸意图，避免重新判定导致图意漂移
    const retryImageGen = useCallback((msgId: number, sceneDesc: string) => {
        const msg = messages.find(m => m.id === msgId);
        const meta = ((msg as any)?.metadata) || {};
        const finalPrompt = meta.imageGenFinalPrompt as string | undefined;
        const subjectType = (meta.imageGenMode as ImageGenSubjectType) || 'char';
        processedMsgIdsRef.current.delete(msgId);
        if (finalPrompt && finalPrompt.trim()) {
            autoGenerateImage(msgId, sceneDesc, {
                finalPrompt,
                subjectType,
                useCharLock: !!meta.imageGenUseCharLock,
                useUserLock: !!meta.imageGenUseUserLock,
            });
        } else {
            autoGenerateImage(msgId, sceneDesc);
        }
    }, [char, apiConfig, messages, userProfile]);

    // 自动生图：只在 AI 打字刚结束（isTyping 从 true→false）的瞬间检查最新 AI 消息
    // 这么设计是为了：
    //   1. 刷新页面/历史回看时不会自动触发（用户没有新的 AI 回复到达）→ 避免「没下指令就生图」
    //   2. 跟自动 TTS 共用"AI 刚停止打字"这道门，但用独立的 ref 避免与 TTS 的 ref 时序耦合
    // processedMsgIdsRef 仍保留作为防御性去重（极端情况下如批量推送/API 重发也不会连环触发）
    // 只有用户手动点「重试」按钮才能再次尝试（retryImageGen 会从 Set 移除对应 ID）
    const prevIsTypingForImageGenRef = useRef(false);
    useEffect(() => {
        // 门: isTyping 由 true 转为 false 那一瞬间才检查
        // 页面挂载时 isTyping = false, ref = false → 不会触发（不会自动消耗余额）
        const typingJustEnded = prevIsTypingForImageGenRef.current && !isTyping;
        prevIsTypingForImageGenRef.current = isTyping;
        if (!typingJustEnded) return;
        if (!apiConfig.imageGenApiKey || !apiConfig.imageGenBaseUrl || !apiConfig.imageGenModel) return;

        // 拼接"当前这一轮"AI 回复的全部未处理 text bubble
        // （AI 可能把"图片：描述…"拆成多个 bubble，必须连起来看）
        let batchStart = messages.length;
        for (let i = messages.length - 1; i >= 0; i--) {
            const m = messages[i];
            if (m.role !== 'assistant') break;
            if (m.type !== 'text') continue;
            batchStart = i;
        }
        if (batchStart >= messages.length) return;
        const batch = messages.slice(batchStart).filter(m => m.role === 'assistant' && m.type === 'text');
        if (batch.length === 0) return;

        const lastBubble = batch[batch.length - 1];
        // 整个 batch 的任何一个气泡已经被尝试过，就不再尝试（去重）
        if (batch.some(b => processedMsgIdsRef.current.has(b.id))) return;

        // 工具：从整个 batch 找到"图片: 描述"出现的 bubble 和对应描述
        const findDescInBubbles = (): { bubbleId: number; desc: string } | null => {
            // 优先找 "图片" / "发送照片" / "照片：xxx" 格式
            const reList = [
                /图片[-－—:：]\s*([\s\S]+?)(?=[）)]?(?:[\n。；;]|$))/,
                /(?:重新\s*)?(?:发送|拍|传)(?:了?一张?)?(?:照片|图片)[：:]\s*([\s\S]+?)(?=[）)]?(?:[\n。；;]|$))/,
                /(?:照片|图片)[：:]\s*([\s\S]+?)(?=[）)]?(?:[\n。；;]|$))/,
            ];
            for (const re of reList) {
                for (const b of batch) {
                    const content = typeof b.content === 'string' ? b.content : '';
                    const m = content.match(re);
                    if (m && m[1] && m[1].trim().length >= 2) {
                        return { bubbleId: b.id, desc: m[1].trim().replace(/\s*[）)]\s*$/, '') };
                    }
                }
            }
            return null;
        };

        const found = findDescInBubbles();
        if (!found) return;

        // 兜底：上一轮逻辑里的《（）》格式
        let sceneDesc = found.desc;
        let targetBubbleId = found.bubbleId;
        if (!sceneDesc) {
            for (const b of batch) {
                const content = typeof b.content === 'string' ? b.content : '';
                const m = content.match(/[《（]([^》）]*?)[》）》]/);
                if (m) {
                    const inner = m[1];
                    const m3 = inner.match(/(?:重新\s*)?(?:发送|拍|传)(?:了?一张?)?(?:照片|图片)[：:]\s*([\s\S]+)/);
                    if (m3 && m3[1] && m3[1].trim().length >= 2) {
                        sceneDesc = m3[1].trim().replace(/\s*[）)]\s*$/, '');
                        targetBubbleId = b.id;
                        break;
                    }
                }
            }
        }

        if (!sceneDesc) return;
        // 曾经这里有一道 sceneDesc.slice(0, 500) 的防超长截断，会把角色写长了的画面描述砍掉半截；
        // 按需求取消字数限制，描述原样传给生图链路。

        // 主模型在写"图片- 描述"时已决定要不要发、画面是谁（我/你和我/纯景）——
        // 前端不再做主体档位预判，直接带着描述去触发，由 buildExecution 读取描述出镜者。
        console.log(`[ImageGen Auto] scene:`, sceneDesc.slice(0, 80));
        // 调度前就登记：避免在网络请求期间触发重复（更可靠的去重在 autoGenerateImage 内部）
        processedMsgIdsRef.current.add(targetBubbleId);
        setTimeout(() => autoGenerateImage(targetBubbleId, sceneDesc!), 800);
    }, [messages, apiConfig.imageGenApiKey, apiConfig.imageGenBaseUrl, apiConfig.imageGenModel, isTyping]);

    // 当前会话麦请求是否激活 (从消息历史推导, 无新存储)
    const mcdActivated = useMemo(() => isMcdActivatedInMessages(messages), [messages]);
    const [mcdAppOpen, setMcdAppOpen] = useState(false);
    // mcdMiniAppRef 声明在文件靠前 (传给 useChatAI), 这里仅占位
    const mcdConfiguredFlag = useMemo(() => isMcdConfigured(), [showPanel, mcdActivated]);

    // 瑞幸聊天点单模式: 激活态用 React state (临时会话态, 不落库)
    const [luckinMode, setLuckinMode] = useState(false);
    const [showLuckinLoc, setShowLuckinLoc] = useState(false); // 瑞一杯定位选择弹窗
    const [showLuckinHelp, setShowLuckinHelp] = useState(false); // 瑞一杯使用说明
    const luckinActivated = luckinMode;
    const [luckinAppOpen, setLuckinAppOpen] = useState(false); // 旧小程序壳, 现已不主动开
    const luckinConfiguredFlag = useMemo(() => isLuckinConfigured(), [showPanel, luckinActivated]);

    const activateLuckin = useCallback(() => {
        if (!isLuckinConfigured()) { addToast('请先到设置 → 瑞幸 启用并填入 MCP Token', 'info'); return; }
        setShowPanel('none');
        setShowLuckinLoc(true); // 先选定位 (GPS 常抓到机房位置, 让用户选城市)
    }, [addToast]);

    // 选完定位 → 正式激活角色瑞幸模式, 把坐标注入给角色
    const onLuckinLocationPick = useCallback((lng: number, lat: number, cityName?: string) => {
        luckinChatRef.current = { active: true, longitude: lng, latitude: lat, cityName };
        setLuckinMode(true);
        setShowLuckinLoc(false);
        trackEvent('开启瑞一杯聊天点单');
        addToast(`瑞一杯已开启 ☕ 定位: ${cityName || '已设置'}`, 'info');
        // 首次启动: 自动弹一次使用说明 (之后收在 banner 的 ? 里)
        try {
            if (localStorage.getItem('aetheros.luckin.helpSeen') !== '1') {
                setShowLuckinHelp(true);
                localStorage.setItem('aetheros.luckin.helpSeen', '1');
            }
        } catch { /* ignore */ }
    }, [addToast]);

    const deactivateLuckin = useCallback(() => {
        luckinChatRef.current = { active: false };
        setLuckinMode(false);
    }, []);

    // 用户在菜单卡里点"发送给角色"时, 把购物车作为 user 消息插入
    const handleMcdSendCart = useCallback(async (items: import('../components/chat/McdCard').McdCartItem[]) => {
        if (!char || !items.length) return;
        const summary = items.map(i => `${i.name}×${i.qty}`).join('、');
        const total = items.reduce((s, c) => {
            const p = typeof c.price === 'string' ? parseFloat(c.price) : (typeof c.price === 'number' ? c.price : 0);
            return s + (isFinite(p) ? p * c.qty : 0);
        }, 0);
        const totalStr = total > 0 ? ` 共¥${total.toFixed(2)}` : '';
        const content = `想要下单：${summary}${totalStr}`;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'mcd_card',
            content,
            metadata: { mcdCardKind: 'cart', mcdCartItems: items },
        } as any);
        await reloadMessages(visibleCountRef.current);
    }, [char, reloadMessages]);

    // 用户在菜单卡某条单品上点 💭 → 立即把这条扔给角色让 ta 评价 (候选状态, 不进购物车)
    const handleMcdCandidate = useCallback(async (item: import('../components/chat/McdCard').McdCartItem) => {
        if (!char || !item) return;
        const priceStr = typeof item.price === 'number' ? ` ¥${item.price}` : (typeof item.price === 'string' && item.price ? ` ¥${item.price}` : '');
        const content = `「${item.name}」${priceStr}—— 这个怎么样？`;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'mcd_card',
            content,
            metadata: { mcdCardKind: 'candidate', mcdCandidate: item },
        } as any);
        await reloadMessages(visibleCountRef.current);
    }, [char, reloadMessages]);

    // 小程序内输入 → 直接保存 user 消息 + 立即触发 AI (主聊天 handleSendText 不自动触发,
    // 那是设计上的"手动 ⚡ 触发"流程, 但小程序里用户预期发完就有回复, 跳过那个步骤)。
    // 走完整 pipeline: useChatAI 在 build prompt 时会读 mcdMiniAppRef 注入小程序状态。
    const handleMcdMiniAppSend = useCallback(async (text: string) => {
        if (!char || !text.trim() || isTyping) return;
        const trimmed = text.trim();
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'text',
            content: trimmed,
            metadata: { fromMcdMiniApp: true },
        } as any);
        const recent = await DB.getRecentMessagesByCharId(char.id, 200);
        setMessages(recent);
        triggerAI(recent);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [char, isTyping, triggerAI]);

    // 小程序状态实时同步到 ref, 让下次 send 走主 pipeline 时能注入到 system prompt
    const handleMcdMiniAppStateChange = useCallback((state: import('../utils/mcdToolBridge').McdMiniAppSnapshot) => {
        mcdMiniAppRef.current = state;
    }, []);

    // 小程序里"敲定"购物车 → 把购物车转成 cart 卡 (复用现有渲染), 之后 Phase 2
    // 会在这里挂 calculate-price + create-order。当前先让 char 看到购物车评论。
    const handleMcdAppConfirm = useCallback(async (
        cart: import('../components/mcd/McdMiniApp').CartLine[],
        ctx: import('../components/mcd/McdMiniApp').OrderContext,
    ) => {
        if (!char || !cart.length) return;
        const items: import('../components/chat/McdCard').McdCartItem[] = cart.map(l => ({
            code: l.code,
            name: l.name,
            price: l.price,
            qty: l.qty,
        }));
        const summary = items.map(i => `${i.name}×${i.qty}`).join('、');
        const total = items.reduce((s, c) => {
            const p = typeof c.price === 'string' ? parseFloat(c.price) : (typeof c.price === 'number' ? c.price : 0);
            return s + (isFinite(p) ? p * c.qty : 0);
        }, 0);
        const totalStr = total > 0 ? ` 共¥${total.toFixed(2)}` : '';
        const where = ctx.orderType === 2
            ? `外送至 ${ctx.addressLabel || ctx.addressId}`
            : `到店取餐 (${ctx.storeName || ctx.storeCode})`;
        const content = `${where} · ${summary}${totalStr}`;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'mcd_card',
            content,
            metadata: {
                mcdCardKind: 'cart',
                mcdCartItems: items,
                mcdOrderContext: ctx,
            },
        } as any);
        await reloadMessages(visibleCountRef.current);
    }, [char, reloadMessages]);

    // ─── 瑞幸 handlers (与麦当劳同构) ───
    const handleLuckinSendCart = useCallback(async (items: import('../components/chat/LuckinCard').LuckinCartItem[]) => {
        if (!char || !items.length) return;
        const summary = items.map(i => `${i.name}×${i.qty}`).join('、');
        const total = items.reduce((s, c) => {
            const p = typeof c.price === 'string' ? parseFloat(c.price) : (typeof c.price === 'number' ? c.price : 0);
            return s + (isFinite(p) ? p * c.qty : 0);
        }, 0);
        const totalStr = total > 0 ? ` 共¥${total.toFixed(2)}` : '';
        const content = `想要下单：${summary}${totalStr}`;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'luckin_card',
            content,
            metadata: { luckinCardKind: 'cart', luckinCartItems: items },
        } as any);
        await reloadMessages(visibleCountRef.current);
    }, [char, reloadMessages]);

    const handleLuckinCandidate = useCallback(async (item: import('../components/chat/LuckinCard').LuckinCartItem) => {
        if (!char || !item) return;
        const priceStr = (typeof item.price === 'number' || (typeof item.price === 'string' && item.price)) ? ` ¥${item.price}` : '';
        const content = `「${item.name}」${priceStr}—— 这个怎么样？`;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'luckin_card',
            content,
            metadata: { luckinCardKind: 'candidate', luckinCandidate: item },
        } as any);
        await reloadMessages(visibleCountRef.current);
    }, [char, reloadMessages]);

    const handleLuckinMiniAppSend = useCallback(async (text: string) => {
        if (!char || !text.trim() || isTyping) return;
        const trimmed = text.trim();
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'text',
            content: trimmed,
            metadata: { fromLuckinMiniApp: true },
        } as any);
        const recent = await DB.getRecentMessagesByCharId(char.id, 200);
        setMessages(recent);
        triggerAI(recent);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [char, isTyping, triggerAI]);

    const handleLuckinMiniAppStateChange = useCallback((state: import('../utils/luckinToolBridge').LuckinMiniAppSnapshot) => {
        luckinMiniAppRef.current = state;
    }, []);

    const handleLuckinAppConfirm = useCallback(async (
        cart: import('../components/luckin/LuckinMiniApp').CartLine[],
        ctx: import('../components/luckin/LuckinMiniApp').OrderContext,
    ) => {
        if (!char || !cart.length) return;
        const items: import('../components/chat/LuckinCard').LuckinCartItem[] = cart.map(l => ({
            code: l.code,
            name: l.name,
            price: l.price,
            qty: l.qty,
            spec: l.spec,
        }));
        const summary = items.map(i => `${i.name}×${i.qty}`).join('、');
        const total = items.reduce((s, c) => {
            const p = typeof c.price === 'string' ? parseFloat(c.price) : (typeof c.price === 'number' ? c.price : 0);
            return s + (isFinite(p) ? p * c.qty : 0);
        }, 0);
        const totalStr = total > 0 ? ` 共¥${total.toFixed(2)}` : '';
        const content = `到店自提 (${ctx.storeName || ctx.deptId}) · ${summary}${totalStr}`;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'luckin_card',
            content,
            metadata: {
                luckinCardKind: 'cart',
                luckinCartItems: items,
                luckinOrderContext: ctx,
            },
        } as any);
        await reloadMessages(visibleCountRef.current);
    }, [char, reloadMessages]);

    // --- Schedule Handlers ---
    useEffect(() => {
        if (!char || (!profileOpen && modalType !== 'schedule')) return;
        if (!isScheduleFeatureOn(char)) { setScheduleData(null); return; }
        let current = true;
        getDailyScheduleForChar(char).then(schedule => {
            if (current) setScheduleData(schedule);
        }).catch(() => { if (current) setScheduleData(null); });
        return () => { current = false; };
    }, [modalType, profileOpen, char?.id, char?.scheduleFeatureEnabled, char?.scheduleStyle, char?.customTimezoneEnabled, char?.customTimezone, charDateKey]);

    // 日程表随 fire_pack 一起上云（角色到点按它说自己在干嘛），改完要让云端那份跟上：
    // 用户把「健身」改成「在家养病」，角色晚上还说「刚从健身房回来」就穿帮了。
    const handleScheduleEdit = async (index: number, slot: ScheduleSlot) => {
        if (!scheduleData) return;
        const updated = editDailyScheduleSlot(scheduleData, index, slot);
        if (updated === scheduleData) return;
        setScheduleData(updated);
        await DB.saveDailySchedule(updated);
        markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
    };

    const handleScheduleDelete = async (index: number) => {
        if (!scheduleData || scheduleData.slots[index]?.contractSourceId) return;
        const newSlots = scheduleData.slots.filter((_, i) => i !== index);
        const updated = { ...scheduleData, slots: newSlots };
        setScheduleData(updated);
        await DB.saveDailySchedule(updated);
        markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
    };

    const handleScheduleCoverChange = async (dataUrl: string) => {
        if (!scheduleData) return;
        const updated = { ...scheduleData, coverImage: dataUrl };
        setScheduleData(updated);
        await DB.saveDailySchedule(updated);
    };

    // 小剧场：点某个时段的播放按钮。有缓存直接放；没有则先生成再放（forceRegenerate=重演）。
    const runTheater = async (index: number, forceRegenerate: boolean) => {
        if (!char || scheduleData?.charId !== char.id || scheduleData.date !== charDateKey) return;
        const slot = scheduleData.slots[index];
        if (!slot) return;
        if (pendingTheater.current) {
            if (pendingTheater.current.scheduleId === scheduleData.id && pendingTheater.current.index === index) {
                setTheaterSlotIdx(index);
            } else addToast('上一个时段的小剧场还在生成', 'info');
            return;
        }
        setTheaterError('');
        trackEvent('打开日程小剧场', { mode: forceRegenerate ? 'replay' : 'play' });
        // 命中缓存且非重演：直接打开，不烧 token
        if (!forceRegenerate && slot.theater && slot.theater.lines.length > 0) {
            setTheaterSlotIdx(index);
            return;
        }
        setTheaterSlotIdx(index);
        pendingTheater.current = { scheduleId: scheduleData.id, index };
        setIsTheaterGenerating(true);
        try {
            const updated = await generateSlotTheater(char, userProfile, scheduleData, index, apiConfig, forceRegenerate);
            if (activeCharIdRef.current !== char.id) return;
            if (updated) {
                setScheduleData(previous => previous?.id === updated.id ? updated : previous);
            } else {
                setTheaterError('小剧场生成失败，请检查 API 配置或稍后重试。');
            }
        } catch (e) {
            console.error('[Theater] play failed:', e);
            if (activeCharIdRef.current === char.id) setTheaterError('小剧场生成失败，请稍后重试。');
        } finally {
            pendingTheater.current = null;
            setIsTheaterGenerating(false);
        }
    };

    const handlePlayTheater = (index: number) => { runTheater(index, false); };

    // 把这段小剧场作为卡片发到聊天。两态都「留痕」——角色都知道自己当时干了啥，
    // 区别只在 exposed：是否知道「user 看到了」。
    //   exposed=true  → TA 会发现你在偷看
    //   exposed=false → TA 不知道你看了（但照样记得自己干了啥）
    // 发卡片本身不再自动触发对话——只留痕，下次聊天角色自然带着这份记忆。
    const handleSendTheaterCard = async (index: number, exposed: boolean) => {
        if (!char || !scheduleData) return;
        const slot = scheduleData.slots[index];
        if (!slot?.theater || slot.theater.lines.length === 0) return;
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'theater_card',
            content: `${slot.startTime} · ${slot.activity}`,
            metadata: {
                theater: slot.theater,
                slotTime: slot.startTime,
                activity: slot.activity,
                emoji: slot.emoji,
                date: scheduleData.date,
                exposed,
            },
        });
        // 关掉播放器 + 日程 modal，回到聊天看到卡片（但不强行触发回复）
        setTheaterSlotIdx(null);
        setProfileCharacterId(null);
        setModalType('none');
        await reloadMessages(visibleCountRef.current);
        addToast(exposed ? '已让 TA 发现你在看 👀' : '已悄悄记下 · TA 不知道你看了 🙈', 'info');
    };

    // 闸门（这个角色正在本机或云端生成）、失败退避、交云端还是本机生成都在 requestDailySchedule 里。
    // 交了云端时这里拿到 null，落地后由 SCHEDULE_LANDED_EVENT 刷新界面。
    const generateDailySchedule = async (targetChar: typeof char, forceRegenerate: boolean = false) => {
        if (!targetChar) return;
        try {
            const result = await requestDailySchedule(targetChar, userProfile, apiConfig, forceRegenerate);
            if (result) {
                if (activeCharIdRef.current === targetChar.id) setScheduleData(result);
                // 跨天后台重新生成也要刷云端：不刷的话角色到点照着昨天的作息表说话
                markAmsgStateDirty({ char: targetChar, userProfile, groups, realtimeConfig });
            }
        } catch (e) {
            console.error('[Schedule] Generation error:', e);
        }
    };

    const handleScheduleStyleChange = async (style: 'lifestyle' | 'mindful') => {
        // 正在生成时不换：旧风格那份晚落地会盖掉新风格的
        if (!char || isScheduleGenerating) return;
        if (scheduleData?.slots?.length && char.scheduleStyle !== style) {
            if (!(await requestConfirm({
                title: '切换日程风格并重新生成？',
                message: '今日已生成的日程将被替换。',
                confirmText: '确认切换',
                variant: 'warning',
            }))) return;
        }
        // 与情绪/意识流强制同步：启用日程时自动启用情绪感知
        const prevEmotion = char.emotionConfig;
        const nextEmotion = { ...(prevEmotion || {}), enabled: true };
        updateCharacter(char.id, { scheduleStyle: style, emotionConfig: nextEmotion });
        // Force regenerate with new style — use updated char object
        const updatedChar = { ...char, scheduleStyle: style, emotionConfig: nextEmotion };
        if (!isScheduleFeatureOn(updatedChar)) return;
        // 与手动重新生成同一条路：同样过闸门、同样打脏云端状态
        await generateDailySchedule(updatedChar, true);
    };

    // 日程 / 情绪 buff 总开关
    // 关闭：清空前台 scheduleData，同时清空可能已缓存的 buff 注入（防止继续污染下一轮 prompt）
    // 打开：若还没生成今日日程，立即生成一次
    const handleToggleScheduleFeature = async () => {
        if (!char) return;
        const nextEnabled = !isScheduleFeatureOn(char);
        const patch: any = { scheduleFeatureEnabled: nextEnabled };
        if (nextEnabled) {
            // 与 handleScheduleStyleChange 对齐：开日程 = 同步开情绪/意识流。
            // 旧逻辑下，新角色的 emotionConfig 从未初始化（undefined），
            // 仅切总开关而不点风格时，emotionConfig?.enabled 始终落 false，
            // 副 API 闸门 (isScheduleFeatureOn && emotionConfig?.enabled) 永远过不去。
            patch.emotionConfig = { ...(char.emotionConfig || {}), enabled: true };
        } else {
            // 关闭时顺手把 buff 注入清空，避免上一轮残留继续注入
            patch.buffInjection = '';
            patch.activeBuffs = [];
        }
        updateCharacter(char.id, patch);
        if (!nextEnabled) {
            setScheduleData(null);
            addToast('日程与情绪已关闭', 'info');
            return;
        }
        addToast('日程与情绪已开启', 'success');
        // 打开后立刻尝试生成（若今日未生成且已选风格）
        const updatedChar = { ...char, ...patch };
        if (updatedChar.scheduleStyle) {
            const existing = await getDailyScheduleForChar(updatedChar).catch(() => null);
            if (existing?.generatedAt) {
                setScheduleData(existing);
            } else {
                generateDailySchedule(updatedChar, false);
            }
        }
    };

    // --- Modal Handlers ---

    /**
     * 表情库是全局的：增删改名、删分类、改分类可见范围，都会让每个角色云端 fire_pack 里
     * 那份表情清单过期。角色到点照旧清单发 [[SEND_EMOJI]]，客户端反查不到就只能落降级
     * 文本气泡——所以这几个入口都要重新打包。
     */
    const markEmojiLibraryChanged = () => markAmsgStateDirtyForAll({ characters, userProfile, groups, realtimeConfig });
    useEffect(() => {
        const refresh = (event: Event) => {
            const { charId, count } = (event as CustomEvent).detail;
            if (charId === activeCharacterId && (activeApp === AppID.Chat || homePhone)) {
                addToast('已签收 ' + count + ' 张专属表情', 'success');
                if (!historyWindowRangeRef.current) void reloadMessages(visibleCountRef.current);
            }
            void loadEmojiData().catch(() => addToast('请重新打开表情栏查看新表情', 'info'));
            markEmojiLibraryChanged();
        };
        window.addEventListener('pet-stickers-received', refresh);
        return () => window.removeEventListener('pet-stickers-received', refresh);
    }, [activeApp, activeCharacterId, homePhone, activeCategory, characters, userProfile, groups, realtimeConfig, reloadMessages, addToast]);

    const handleAddCategory = async () => {
        if (!newCategoryName.trim()) {
             addToast('请输入分类名称', 'error');
             return;
        }
        const newCat = { id: `cat-${Date.now()}`, name: newCategoryName.trim() };
        await DB.saveEmojiCategory(newCat);
        await loadEmojiData();
        setActiveCategory(newCat.id);
        setModalType('none');
        setNewCategoryName('');
        addToast('分类创建成功', 'success');
    };


    const handleRenameCategory = async () => {
        if (!selectedCategory || selectedCategory.isSystem || selectedCategory.id === 'default') return;
        const name = newCategoryName.trim();
        if (!name) { addToast('分类名称不能为空', 'error'); return; }
        try {
            await DB.saveEmojiCategory({ ...selectedCategory, name });
            await loadEmojiData();
            markEmojiLibraryChanged();
            setModalType('none'); setSelectedCategory(null); setNewCategoryName('');
            addToast('分类已重命名', 'success');
        } catch { addToast('分类重命名失败', 'error'); }
    };
    const handleDownloadCategory = () => {
        if (!selectedCategory) return;
        const items = emojis.filter(e => selectedCategory.id === 'default' ? !e.categoryId || e.categoryId === 'default' : e.categoryId === selectedCategory.id);
        setEmojiExport({ emojis: items, title: selectedCategory.name });
        setModalType('none');
    };

    const handleDeleteCategory = async () => {
        if (!selectedCategory) return;
        await DB.deleteEmojiCategory(selectedCategory.id);
        await loadEmojiData();
        markEmojiLibraryChanged();
        setActiveCategory('default');
        setModalType('none');
        setSelectedCategory(null);
        addToast('分类及包含表情已删除', 'success');
    };

    const handleSaveCategoryVisibility = async (categoryId: string, allowedCharacterIds: string[] | undefined) => {
        const cat = categories.find(c => c.id === categoryId);
        if (!cat) return;
        await DB.saveEmojiCategory({ ...cat, personalOnly:false, allowedCharacterIds });
        await loadEmojiData();
        markEmojiLibraryChanged();
        setSelectedCategory(null);
        addToast(allowedCharacterIds ? `已设置 ${allowedCharacterIds.length} 个角色可见` : '已设为所有角色可见', 'success');
    };

    const handleSavePrompt = () => {
        if (!editingPrompt || !editingPrompt.name.trim() || !editingPrompt.content.trim()) {
            addToast('请填写完整', 'error');
            return;
        }
        setArchivePrompts(prev => {
            let next;
            if (prev.some(p => p.id === editingPrompt.id)) {
                next = prev.map(p => p.id === editingPrompt.id ? editingPrompt : p);
            } else {
                next = [...prev, editingPrompt];
            }
            const customOnly = next.filter(p => !p.id.startsWith('preset_'));
            localStorage.setItem('chat_archive_prompts', JSON.stringify(customOnly));
            return next;
        });
        setSelectedPromptId(editingPrompt.id);
        setModalType('archive-settings');
        setEditingPrompt(null);
    };

    const handleDeletePrompt = async (id: string) => {
        if (id.startsWith('preset_')) {
            addToast('默认预设不可删除', 'error');
            return;
        }
        const target = archivePrompts.find(p => p.id === id);
        if (!(await requestConfirm({
            title: `删除归档提示词「${target?.name || ''}」？`,
            message: '删除后不可恢复。',
            confirmText: '删除',
        }))) return;
        setArchivePrompts(prev => {
            const next = prev.filter(p => p.id !== id);
            const customOnly = next.filter(p => !p.id.startsWith('preset_'));
            localStorage.setItem('chat_archive_prompts', JSON.stringify(customOnly));
            return next;
        });
        if (selectedPromptId === id) setSelectedPromptId('preset_rational');
        addToast('预设已删除', 'success');
    };

    const createNewPrompt = () => {
        setEditingPrompt({ id: `custom_${Date.now()}`, name: '新预设', content: DEFAULT_ARCHIVE_PROMPTS[0].content });
        setModalType('prompt-editor');
    };

    const editSelectedPrompt = () => {
        const p = archivePrompts.find(a => a.id === selectedPromptId);
        if (!p) return;
        if (p.id.startsWith('preset_')) {
            setEditingPrompt({ id: `custom_${Date.now()}`, name: `${p.name} (Copy)`, content: p.content });
        } else {
            setEditingPrompt({ ...p });
        }
        setModalType('prompt-editor');
    };

    const handleBgUpload = async (file: File) => {
        try {
            // 存 Blob：原画质不重绘，二进制进 blob_assets，角色行上只留一个 blobref 令牌
            // （不再把整张图变成 base64 常驻在角色数据里，免得同步/备份都拖着几 MB 走）。
            const blob = await processImageToBlob(file, { skipCompression: true });
            const ref = await putImageBlob(blob);
            updateCharacter(char.id, { chatBackground: ref });
            addToast('聊天背景已更新', 'success');
        } catch(err: any) {
            addToast(err.message, 'error');
        }
    };

    // ===== 来信：重要日子角色主动写信 =====
    // 触发判定要看「今天是不是用户生日 / 纪念日」，纪念日一次性读取即可（失败降级为空）。
    useEffect(() => {
        let cancelled = false;
        DB.getAllAnniversaries()
            .then(list => { if (!cancelled) setLetterAnniversaries(Array.isArray(list) ? list : []); })
            .catch(e => console.error('[Letter] load anniversaries failed:', e));
        return () => { cancelled = true; };
    }, []);

    const handleToggleLetter = () => {
        if (!char) return;
        const prev = char.letterConfig || { enabled: false };
        updateCharacter(char.id, { letterConfig: { ...prev, enabled: !prev.enabled } });
    };

    const handleSetLetterTone = (tone: 'auto' | LetterToneId) => {
        if (!char) return;
        const prev = char.letterConfig || { enabled: false };
        updateCharacter(char.id, { letterConfig: { ...prev, tone } });
    };

    /** 相伴天数（有 relationshipStartDate 时算，含首日在内）。 */
    const calcDaysTogether = (start?: string): number | undefined => {
        if (!start) return undefined;
        const t = Date.parse(start);
        if (!isFinite(t)) return undefined;
        return Math.max(1, Math.floor((Date.now() - t) / 86400000) + 1);
    };

    /** 真正的写信动作：生成 → 落库 → 幂等记忆 + 短期上下文 → 自动进拾光 → 弹信封。 */
    const composeLetter = async (
        occasion: LetterOccasion,
        dateStr: string,
        opts?: { egg?: string; lateFor?: string },
    ) => {
        if (!char) return;
        const subApi = resolveSubApiSlot(apiConfig);
        if (!subApi?.baseUrl || !subApi?.apiKey || !subApi?.model) {
            addToast('请先在设置里配置副 API（来信用它生成）', 'error');
            return;
        }
        setLetterComposing(true);
        try {
            // 防重复：找同一节日最近写过的一封，把开头句带进 prompt 要求换角度。
            const priorSame = collectedLetters
                .filter(l => l.charId === char.id && l.occasion.name === occasion.name)
                .sort((a, b) => b.createdAt - a.createdAt)[0];
            const previousOpening = priorSame
                ? priorSame.body.replace(/\s+/g, ' ').trim().slice(0, 40)
                : undefined;

            // 记忆宫殿召回：生日/新年这类节点信最缺「久远的共同记忆」，检索一批具体片段作素材。
            // 没开宫殿 / 没配 embedding / 检索失败 → 静默跳过，信照写。
            const mpEmb = memoryPalaceConfig?.embedding;
            let palaceMemories: string[] = [];
            if (char.memoryPalaceEnabled && mpEmb?.baseUrl && mpEmb?.apiKey && mpEmb?.model) {
                try {
                    const uname = userProfile?.name || 'ta';
                    const query = `${occasion.name}${occasion.label ? `（${occasion.label}）` : ''} 和 ${uname} 的共同回忆`;
                    const hits = await hybridSearch(query, char.id, mpEmb, 6, remoteVectorConfig);
                    palaceMemories = hits
                        .map(h => {
                            const d = new Date(h.node.createdAt);
                            const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                            const content = h.node.content.replace(/\s+/g, ' ').trim().slice(0, 120);
                            return content ? `[约 ${dateKey}] ${content}` : '';
                        })
                        .filter(Boolean)
                        .slice(0, 6);
                } catch (e) {
                    console.error('[Letter] palace recall failed (信继续写):', e);
                }
            }

            const result = await generateLetter(
                char,
                userProfile,
                {
                    occasion,
                    date: dateStr,
                    tone: char.letterConfig?.tone || 'auto',
                    egg: opts?.egg,
                    lateFor: opts?.lateFor,
                    previousOpening,
                    palaceMemories,
                    daysTogether: calcDaysTogether(char.relationshipStartDate),
                    recentMessages: messages.slice(-40).map(m => ({ role: m.role, content: m.content })),
                },
                subApi,
            );

            if (!result.ok || !result.letter) {
                addToast(result.reason === 'empty' ? '这次没写出来，再试一次吧' : '来信生成失败，请检查副 API 与网络', 'error');
                return;
            }

            let letter = result.letter;

            // v2 信里夹图：正文里的 `[[图:描述]]` 标记 → 调项目生图能力画出来，夹进信里。
            // 生图失败就省略那张图、信照常发（图是锦上添花，不能拖累收信）。
            const imageMarkers = extractImageMarkers(letter.body);
            if (imageMarkers.length > 0) {
                const genBase = apiConfig.imageGenBaseUrl;
                const genKey = apiConfig.imageGenApiKey;
                const genModel = apiConfig.imageGenModel;
                if (genBase && genKey && genModel) {
                    const generated: Array<{ prompt: string; url: string }> = [];
                    for (const desc of imageMarkers.slice(0, 1)) {
                        try {
                            const imgRes = await generateImageApi({
                                baseUrl: genBase,
                                apiKey: genKey,
                                model: genModel,
                                prompt: `一张生活照：${desc}。这是「${char.name}」写给 ta 的信里夹的一张照片，自然光、真实质感，画面里不要出现任何文字或水印。`,
                                size: '1024x1024',
                                timeoutMs: 180000,
                            });
                            if (imgRes?.url) generated.push({ prompt: desc, url: imgRes.url });
                        } catch (e) {
                            console.error('[Letter] inline image gen failed (信继续发):', e);
                        }
                    }
                    if (generated.length > 0) letter = { ...letter, letterImages: generated };
                }
            }

            const newMsgId = await DB.saveMessage({
                charId: char.id,
                role: 'assistant',
                type: 'letter_card',
                content: letter.title,
                metadata: { letter },
            } as any);

            setMessages(prev => [...prev, {
                id: newMsgId,
                charId: char.id,
                role: 'assistant',
                type: 'letter_card',
                content: letter.title,
                timestamp: letter.createdAt,
                metadata: { letter },
            } as Message]);

            // 幂等写一条长期记忆：角色「记得自己写过」，重写替换而非追加。
            // 同时写短期「最近的信」上下文（24h / ≤3 轮），让紧接着的下一轮就有当下感。
            const memId = `mem-letter-${letter.id}`;
            const prevMems = char.memories || [];
            const nowMs = Date.now();
            updateCharacter(char.id, {
                memories: [
                    ...prevMems.filter(m => m.id !== memId),
                    { id: memId, date: letter.date, summary: `在「${letter.occasion.name}」这天，我给 ta 写了一封信。大意是：${letter.gist}`, mood: 'tender' },
                ],
                recentLetterContext: {
                    letterId: letter.id,
                    occasion: letter.occasion.name,
                    gist: letter.gist,
                    createdAt: nowMs,
                    expiresAt: nowMs + 24 * 60 * 60 * 1000,
                    turnsLeft: 3,
                },
            });

            // 信一生成就自动收进拾光：礼物的仪式感在「拆信」，不该要求用户再做一次「收藏」。
            void addCollectedLetter(letter);

            // 后台异步：把信全文分块进记忆宫殿（不阻塞拆信；未开宫殿的角色自动跳过）。
            // 这是「L3 召回层」的前提 —— 让信原文可被向量检索，而不是靠 prompt 硬塞全文。
            const mpLLM = memoryPalaceConfig?.lightLLM;
            if (char.memoryPalaceEnabled && mpEmb?.baseUrl && mpEmb?.apiKey && mpLLM?.baseUrl) {
                void indexLetterToPalace(letter, char, userProfile?.name || '', mpEmb, mpLLM)
                    .then(ok => { if (ok) void addCollectedLetter({ ...letter, indexedToPalace: true }); });
            }

            setPendingLetter(letter);
        } catch (e: any) {
            console.error('[Letter] compose failed:', e);
            addToast('来信生成失败，请检查副 API 与网络', 'error');
        } finally {
            setLetterComposing(false);
        }
    };

    /** 「让 ta 现在写一封」：手动跑完整链路（测试入口，不写「一天一封」标记）。 */
    const handleComposeLetter = async () => {
        if (!char || letterComposing) return;
        const charAnnis = letterAnniversaries.filter(a => !(a as any).charId || (a as any).charId === char.id);
        const hits = checkSpecialDatesDetailed(
            resolveCharTimeZone(char),
            Date.now(),
            charAnnis,
            userProfile?.birthday,
        );
        const hit = hits.find(h => h.tier === 'core') || hits[0];
        const occasion: LetterOccasion = hit
            ? { name: hit.name, label: hit.label, tier: hit.tier, isUserBirthday: hit.isUserBirthday, isAnniversary: hit.isAnniversary }
            : { name: '平常日子', tier: 'core' };
        await composeLetter(occasion, localDateKey, { egg: hit?.egg });
    };

    /** 用户回信：落库 + 幂等写记忆 + 刷新短期「最近的信」上下文（角色下一轮就知道）。 */
    const handleLetterReply = async (letter: LetterRecord, text: string) => {
        if (!char) return;
        const trimmed = text.trim();
        if (!trimmed) return;
        try {
            const newMsgId = await saveLetterReply(letter, trimmed, char, updateCharacter);
            setMessages(prev => [...prev, {
                id: newMsgId,
                charId: char.id,
                role: 'user',
                // 回信在聊天里是「回信卡片」（与来信卡片成对），不是气泡文字。
                type: 'letter_reply_card',
                content: trimmed,
                timestamp: Date.now(),
                metadata: letterReplyMeta(letter),
            } as Message]);
            addToast('回信已寄出', 'success');
        } catch (e: any) {
            console.error('[Letter] reply failed:', e);
            addToast('回信寄出失败，请重试', 'error');
        }
    };

    // 来信短期上下文「最近的信」按轮数衰减：每轮 AI 回复收尾时 -1，归零或过期即清空。
    const prevLetterTypingRef = useRef(false);
    useEffect(() => {
        if (!char) { prevLetterTypingRef.current = isTyping; return; }
        const ctx = char.recentLetterContext;
        if (prevLetterTypingRef.current && !isTyping && ctx) {
            const expired = ctx.expiresAt <= Date.now();
            const nextTurns = (ctx.turnsLeft ?? 0) - 1;
            updateCharacter(char.id, {
                recentLetterContext: (expired || nextTurns <= 0) ? undefined : { ...ctx, turnsLeft: nextTurns },
            });
        }
        prevLetterTypingRef.current = isTyping;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isTyping, char?.id]);

    // 来信：进入某个角色的私聊时判定一次（当天首次进就写，不是开机批跑；不做空闲检测）。
    const letterTriggerRef = useRef('');
    useEffect(() => {
        if (view !== 'chat' || !char) return;
        if (!isLetterEnabled(char)) return;
        const today = localDateKey;
        const gate = `${char.id}:${today}`;
        if (letterTriggerRef.current === gate) return;   // 同一次会话只判一次
        letterTriggerRef.current = gate;

        // 一天一封 + 活跃度门槛（防陌生角色轰炸）。
        if (hasLetterWritten(char.id, today)) return;
        const lastActiveTs = messages[messages.length - 1]?.timestamp;
        if (!isLetterEligible(lastActiveTs)) return;

        // 迟到信的区间要基于「上次上线日」，所以先读后写。
        const lastSeen = readLastSeenDate();
        writeLastSeenDate(today);

        const charAnnis = letterAnniversaries.filter(a => !(a as any).charId || (a as any).charId === char.id);
        const trigger = resolveLetterTrigger({
            lastSeenDate: lastSeen && lastSeen < today ? lastSeen : null,
            today,
            tz: resolveCharTimeZone(char),
            anniversaries: charAnnis,
            birthday: userProfile?.birthday,
        });
        if (!trigger) return;

        void composeLetter(trigger.occasion, today, { egg: trigger.egg, lateFor: trigger.lateFor })
            .then(() => markLetterWritten(char.id, today));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, char?.id, messages.length, letterAnniversaries]);

    const saveSettings = async () => {
        const canUseAdaptiveRange = !!(char.autoArchiveEnabled || char.contextFollowsMemoryPalaceHwm);
        const nextMode: ContextRangeMode = canUseAdaptiveRange
            ? settingsContextRangeMode
            : 'manual';
        const nextFollowsOneShotWaterline = nextMode === 'adaptive'
            && !!char.contextFollowsMemoryPalaceHwm;
        const candidate = {
            ...char,
            contextRangePolicyVersion: CONTEXT_RANGE_POLICY_VERSION,
            contextRangeMode: nextMode,
            contextLimit: settingsContextLimit,
            contextFollowsMemoryPalaceHwm: nextFollowsOneShotWaterline,
        };
        let nextUserStart = char.contextUserStartMessageId;
        try {
            const range = await loadCharacterContextRange(candidate);
            if (range.userBreakpointExpired) nextUserStart = undefined;
        } catch {
            // 保存其它设置不应被一次范围检查失败阻断；AI 请求时还会再次做同样的安全钳制。
        }
        updateCharacter(char.id, {
            contextLimit: settingsContextLimit,
            contextRangeMode: nextMode,
            contextRangePolicyVersion: CONTEXT_RANGE_POLICY_VERSION,
            contextFollowsMemoryPalaceHwm: nextFollowsOneShotWaterline,
            contextUserStartMessageId: nextUserStart,
            hideSystemLogs: settingsHideSysLogs,
            htmlModeCustomPrompt: settingsHtmlModeCustomPrompt,
        } as any);
        setInputPreferences(settingsInputPreferences);
        saveChatInputPreferences(settingsInputPreferences);
        setModalType('none');
        addToast('设置已保存', 'success');
    };

    const restoreAdaptiveContext = () => {
        if (!char.autoArchiveEnabled && !char.contextFollowsMemoryPalaceHwm) return;
        setSettingsContextRangeMode('adaptive');
        setSettingsContextLimit(500);
        updateCharacter(char.id, {
            contextRangePolicyVersion: CONTEXT_RANGE_POLICY_VERSION,
            contextRangeMode: 'adaptive',
            contextLimit: 500,
            contextFollowsMemoryPalaceHwm: !!char.contextFollowsMemoryPalaceHwm,
            contextUserStartMessageId: undefined,
        });
        addToast(
            char.autoArchiveEnabled
                ? '已恢复全自动记忆的自适应上下文'
                : '已恢复跟随记忆水位线',
            'success',
        );
    };

    const handleHistoryCleanupDone = async (plan: ChatCleanupPlan) => {
        trackEvent('清空聊天记录');
        // invalidate 而不是普通打脏：云端那份 fire_pack 里存着最近 30 条对话原文，正是
        // 用户此刻要删掉的东西。没有待触发任务的角色轮不到重传，普通打脏会被门丢掉，
        // 那份原文就永久留在 D1 里了（角色命名空间在 worker 侧没有 TTL）。
        markAmsgStateDirty({ char, userProfile, groups, realtimeConfig }, 'invalidate');
        if (activeCharIdRef.current !== plan.charId) return;
        discardVoiceForMessages(plan.ids);
        setAllHistoryMessages([]);
        setSelectedMessage(null);
        setSelectedMsgIds(new Set());
        setSelectedThinkingMsgIds(new Set());
        setHistoryWindowRange(null);
        historyWindowRangeRef.current = null;
        setVisibleCount(LOAD_BATCH_SIZE);
        visibleCountRef.current = LOAD_BATCH_SIZE;
        await reloadMessages(LOAD_BATCH_SIZE);
    };

    // 只在打开聊天设置时计算一键存入的待处理量；不开弹窗的用户没有额外 DB 扫描。
    // 这里按按钮的真实语义统计：默认处理到当前末尾，勾选后精确保留最后 10 条原文。
    useEffect(() => {
        if (modalType !== 'chat-settings' || !char?.memoryPalaceEnabled) {
            setVectorizePendingCount(null);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const { getMemoryPalaceOneShotPendingCount } = await import('../utils/memoryPalace/pipeline');
                const n = await getMemoryPalaceOneShotPendingCount(
                    char.id,
                    retainRecentForVectorize ? 10 : 0,
                );
                if (!cancelled) setVectorizePendingCount(n);
            } catch {
                // 算不出就不显示条数，不影响按钮可用
            }
        })();
        return () => { cancelled = true; };
    }, [modalType, char?.id, char?.memoryPalaceEnabled, retainRecentForVectorize]);

    const handleForceVectorize = async () => {
        if (!char || !char.memoryPalaceEnabled || isVectorizing) return;
        const mpEmb = memoryPalaceConfig?.embedding;
        const effectiveLlm = resolveAuxiliaryApi(memoryPalaceConfig?.lightLLM, apiConfig, apiPresets);
        if (!mpEmb?.baseUrl || !mpEmb?.apiKey || !isRunnableLlmApi(effectiveLlm)) {
            addToast('请先在记忆宫殿设置中配置向量 API，并配置对话 API 或记忆副 API', 'error');
            return;
        }
        const mpLLM = {
            baseUrl: effectiveLlm.baseUrl,
            apiKey: effectiveLlm.apiKey || '',
            model: effectiveLlm.model,
            ...(effectiveLlm.apiType ? { apiType: effectiveLlm.apiType } : {}),
        };

        const retainedCount = retainRecentForVectorize ? 10 : 0;
        const charIdAtStart = char.id;
        setIsVectorizing(true);
        setVectorizeProgress('准备中...');
        addToast(
            retainedCount === 10
                ? '🏰 开始整理聊天，保留最近 10 条原文...'
                : '🏰 开始整理全部聊天记录...',
            'info',
        );

        try {
            const {
                processNewMessages,
                getMemoryPalaceHighWaterMark,
                getMemoryPalaceOneShotPendingCount,
                mergePalaceFragmentsIntoMemories,
            } = await import('../utils/memoryPalace/pipeline');
            const pendingBefore = await getMemoryPalaceOneShotPendingCount(char.id, retainedCount);
            const hwmBefore = getMemoryPalaceHighWaterMark(char.id);
            setVectorizePendingCount(pendingBefore);
            setVectorizeProgress(pendingBefore > 0 ? `待处理 ${pendingBefore} 条` : '正在同步原文边界...');

            const pipelineResult = await processNewMessages(
                [],
                char.id,
                char.name,
                mpEmb,
                mpLLM,
                userProfile?.name || '',
                true,
                setVectorizeProgress,
                {
                    drainBuffer: true,
                    retainRecentMessages: retainedCount,
                    requireAllBatches: true,
                },
            );

            if (charIdAtStart !== activeCharIdRef.current) return;
            if (!pipelineResult) throw new Error('记忆处理没有完成，请检查副 API 与网络');
            if (pipelineResult.skipReason === 'lock') throw new Error('这个角色已有记忆任务在运行，请稍后再试');
            const failedBatches = pipelineResult.batches.filter(batch => !batch.ok);
            if (failedBatches.length > 0) {
                throw new Error(`第 ${failedBatches.map(batch => batch.index).join('、')} 批处理失败，水位线未移动`);
            }

            const rangeMessages = (await DB.getMessagesByCharId(char.id, true))
                .filter(message => !message.groupId)
                .sort((a, b) => a.id - b.id);
            const expectedRetained = Math.min(retainedCount, rangeMessages.length);
            const targetBoundaryIndex = rangeMessages.length - expectedRetained - 1;
            const targetBoundaryId = targetBoundaryIndex >= 0 ? rangeMessages[targetBoundaryIndex].id : 0;
            const hwmAfter = getMemoryPalaceHighWaterMark(char.id);
            if (targetBoundaryId > hwmBefore && hwmAfter < targetBoundaryId) {
                throw new Error('处理未到达预定边界，原文范围保持不变，请重试');
            }

            // 水位线只前进不回退。极少数情况下用户先“保留 0 条”又改选保留 10 条，
            // 这 10 条此前已处理；此时用手动 10 条保证原文仍可读，同时避免重复向量化。
            const waterlineAlreadyAhead = expectedRetained > 0 && hwmBefore > targetBoundaryId;
            const nextMode: ContextRangeMode = waterlineAlreadyAhead ? 'manual' : 'adaptive';
            const nextLimit = expectedRetained > 0 ? 10 : (char.contextLimit || 500);
            const updates: Record<string, any> = {
                contextRangePolicyVersion: CONTEXT_RANGE_POLICY_VERSION,
                contextRangeMode: nextMode,
                contextLimit: nextLimit,
                contextFollowsMemoryPalaceHwm: !waterlineAlreadyAhead,
                contextUserStartMessageId: undefined,
            };

            if (char.autoArchiveEnabled) {
                updates.hideBeforeMessageId = Math.max(char.hideBeforeMessageId || 0, hwmAfter);
                if (pipelineResult.autoArchive) {
                    updates.memories = mergePalaceFragmentsIntoMemories(
                        char.memories ? [...char.memories] : [],
                        pipelineResult.autoArchive.fragments,
                    );
                }
            }
            updateCharacter(char.id, updates);
            setAllHistoryMessages(rangeMessages);
            setSettingsContextRangeMode(nextMode);
            setSettingsContextLimit(nextLimit);
            setVectorizePendingCount(await getMemoryPalaceOneShotPendingCount(char.id, retainedCount));
            setVectorizeResult({
                processedMessages: pipelineResult.processedMessages || pendingBefore,
                storedMemories: pipelineResult.stored,
                retainedMessages: expectedRetained,
                waterlineAlreadyAhead,
            });
            setModalType('memory-vectorize-result');
            addToast('✅ 记忆处理完成，原文范围已同步', 'success');
        } catch (e: any) {
            addToast(`❌ 向量化失败：${e.message}`, 'error');
            if (charIdAtStart === activeCharIdRef.current) setModalType('chat-settings');
        } finally {
            setIsVectorizing(false);
            setVectorizeProgress('');
        }
    };

    const handleSetHistoryStart = (messageId: number | undefined) => {
        if (!messageId) {
            updateCharacter(char.id, {
                contextUserStartMessageId: undefined,
                contextRangePolicyVersion: CONTEXT_RANGE_POLICY_VERSION,
            });
            setModalType('none');
            addToast('已清除用户断点，原文范围重新跟随拉杆上限', 'success');
            return;
        }

        const range = historyContextRange;
        const maxStart = range?.maxRangeStartMessageId;
        // 不用 Array.prototype.at：tsconfig 的 lib 没开 es2022，tsc 会报错
        const rangeMessages = range?.messages ?? [];
        const latestId = rangeMessages[rangeMessages.length - 1]?.id
            || allHistoryMessages[allHistoryMessages.length - 1]?.id;
        if (maxStart === undefined || latestId === undefined || messageId < maxStart || messageId > latestId) {
            const required = countMessagesFrom(allHistoryMessages, messageId);
            const hint = settingsContextRangeMode === 'adaptive'
                ? `该消息在全自动记忆当前原文范围之外。请先切换为自定义范围，并将拉杆调至至少 ${required} 条。`
                : required > 5000
                    ? '该消息超出上下文拉杆的 5000 条上限，无法设为用户断点。'
                    : `该消息超出当前拉杆范围，请先将上下文调至至少 ${required} 条。`;
            addToast(hint, 'error');
            return;
        }

        updateCharacter(char.id, {
            contextRangePolicyVersion: CONTEXT_RANGE_POLICY_VERSION,
            contextRangeMode: (char.autoArchiveEnabled || char.contextFollowsMemoryPalaceHwm)
                ? settingsContextRangeMode
                : 'manual',
            contextLimit: settingsContextLimit,
            contextFollowsMemoryPalaceHwm: settingsContextRangeMode === 'adaptive'
                && !!char.contextFollowsMemoryPalaceHwm,
            contextUserStartMessageId: messageId,
        });
        setModalType('none');
        addToast('已设置 AI 原文读取断点', 'success');
    };

    // 跳转到旧消息：先定位到目标周围的小窗口，再在用户滑到窗口边缘时按批次
    // 向前/向后扩展。这样既不会首次挂载整段超长 DOM，也不会把用户锁死在 51 条里。
    const handleJumpToMessageInChat = async (messageId: number) => {
        if (!activeCharacterId) return;
        setModalType('none');
        const requestCharId = activeCharacterId;
        const LARGE = 999999;
        visibleCountRef.current = LARGE;
        setVisibleCount(LARGE);
        const allMsgs = await DB.getMessagesByCharId(requestCharId, true);
        if (activeCharIdRef.current !== requestCharId) return;
        const browseableMessages = allMsgs.filter(message => isVisibleChatMessage(message, !!char?.hideSystemLogs));
        const targetIndex = browseableMessages.findIndex(message => message.id === messageId);
        if (targetIndex < 0) {
            visibleCountRef.current = LOAD_BATCH_SIZE;
            setVisibleCount(LOAD_BATCH_SIZE);
            addToast('这条记录当前未显示在聊天界面中', 'info');
            await reloadMessages(LOAD_BATCH_SIZE);
            return;
        }

        const nextRange = createChatHistoryWindow(
            browseableMessages.length,
            targetIndex,
            HISTORY_WINDOW_RADIUS,
        );
        setMessages(allMsgs);
        setTotalMsgCount(browseableMessages.length);
        historyWindowTotalRef.current = browseableMessages.length;
        historyWindowRangeRef.current = nextRange;
        historyWindowScrollEnabledRef.current = false;
        setHistoryWindowRange(nextRange);
        setWindowedFocusMsgId(messageId);
        setFlashMsgId(messageId);
        // 等窗口节点挂上 DOM 再定位；定位动画结束后才开放边缘续载，避免滚动动画
        // 自己触发 onScroll，提前改动窗口。
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const el = document.getElementById(`chat-msg-${messageId}`);
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (historyJumpUnlockTimerRef.current) window.clearTimeout(historyJumpUnlockTimerRef.current);
            historyJumpUnlockTimerRef.current = window.setTimeout(() => {
                historyWindowScrollEnabledRef.current = true;
                historyJumpUnlockTimerRef.current = null;
            }, 450);
        }));
        window.setTimeout(() => setFlashMsgId(null), 2200);
    };

    // ---- 聊天内容收藏（文字 / 图片）：长按气泡 →「消息操作」里的收藏项 ----
    const refreshContentFavoriteIds = useCallback(async () => {
        const items = await listContentFavorites().catch(() => []);
        setContentFavoriteIds(new Set(items.map(item => item.id)));
    }, []);

    // 面板里删掉一条收藏、或别的入口（相册）收藏了同一张图，都靠这个事件同步菜单文案。
    useEffect(() => {
        void refreshContentFavoriteIds();
        window.addEventListener(CONTENT_FAVORITES_CHANGED_EVENT, refreshContentFavoriteIds);
        return () => window.removeEventListener(CONTENT_FAVORITES_CHANGED_EVENT, refreshContentFavoriteIds);
    }, [refreshContentFavoriteIds]);

    const handleToggleContentFavorite = async (msg: Message) => {
        if (!msg?.id) return;
        const favoriteId = contentFavoriteIdForMessage(msg);
        try {
            if (contentFavoriteIds.has(favoriteId)) {
                await removeContentFavoriteById(favoriteId);
                setContentFavoriteIds(previous => {
                    const next = new Set(previous);
                    next.delete(favoriteId);
                    return next;
                });
                addToast(msg.type === 'image' ? '已取消收藏图片' : '已取消收藏聊天消息', 'info');
                return;
            }
            await saveMessageContentFavorite(msg, char?.name || '未知角色');
            setContentFavoriteIds(previous => new Set(previous).add(favoriteId));
            addToast(msg.type === 'image' ? '已收藏图片（仅保存引用）' : '已收藏聊天消息', 'success');
            trackEvent(msg.type === 'image' ? '收藏聊天图片' : '收藏聊天消息');
        } catch (error) {
            console.warn('[Chat] favorite content failed', error);
            addToast('收藏失败，请稍后重试', 'error');
        }
    };

    // 收藏面板点一条聊天收藏：同角色直接跳；跨角色先切过去，等新角色渲染完再跳
    const handleOpenFavoriteMessage = (charId: string, messageId: number, groupId?: string) => {
        setFavoritesOpen(false);
        if (groupId) {
            if (homePhone) { addToast('这条收藏来自群聊，可在正式聊天里查看原对话', 'info'); return; }
            appShortcutLaunch.request({ appId: AppID.GroupChat, resourceId: groupId, messageId });
            openApp(AppID.GroupChat);
            return;
        }
        if (activeCharIdRef.current === charId) {
            void handleJumpToMessageInChat(messageId);
            return;
        }
        if(homePhone){addToast('这条收藏来自另一位角色，可在正式聊天里查看原对话','info');return;}
        pendingFavoriteJumpRef.current = { charId, messageId };
        setView('chat');
        setActiveCharacterId(charId);
    };

    useEffect(() => {
        const pending = pendingFavoriteJumpRef.current;
        if (!pending || pending.charId !== activeCharacterId) return;
        pendingFavoriteJumpRef.current = null;
        const timer = window.setTimeout(() => void handleJumpToMessageInChat(pending.messageId), 0);
        return () => window.clearTimeout(timer);
    // handleJumpToMessageInChat intentionally uses the freshly rendered character state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeCharacterId]);

    const handleBackToCurrent = async () => {
        setWindowedFocusMsgId(null);
        setHistoryWindowRange(null);
        historyWindowRangeRef.current = null;
        historyWindowTotalRef.current = 0;
        historyWindowLoadingRef.current = false;
        historyPrependAnchorRef.current = null;
        historyWindowScrollEnabledRef.current = false;
        if (historyJumpUnlockTimerRef.current) {
            window.clearTimeout(historyJumpUnlockTimerRef.current);
            historyJumpUnlockTimerRef.current = null;
        }
        setFlashMsgId(null);
        visibleCountRef.current = LOAD_BATCH_SIZE;
        setVisibleCount(LOAD_BATCH_SIZE);
        await reloadMessages(LOAD_BATCH_SIZE);
        requestAnimationFrame(() => {
            scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
        });
    };

    const handleFullArchive = async () => {
        if (!apiConfig.apiKey || !char) {
            addToast('请先配置 API Key', 'error');
            return;
        }
        // isSummarizing 要等先读完整段记录才置位，连点两下会各归档一遍；同步占位挡住第二下。
        if (fullArchiveLockRef.current) return;
        fullArchiveLockRef.current = true;
        try {
            await runFullArchive(char);
        } finally {
            fullArchiveLockRef.current = false;
        }
    };

    const runFullArchive = async (char: CharacterProfile) => {
        const allMessages = await DB.getMessagesByCharId(char.id, true);
        const msgsByDate: Record<string, Message[]> = {};
        allMessages
        .filter(m => !char.hideBeforeMessageId || m.id >= char.hideBeforeMessageId)
        .forEach(m => {
            const d = new Date(m.timestamp);
            const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            if (!msgsByDate[dateStr]) msgsByDate[dateStr] = [];
            msgsByDate[dateStr].push(m);
        });

        const datesToProcess = Object.keys(msgsByDate).sort();
        if (datesToProcess.length === 0) {
            addToast('聊天记录为空，无法归档', 'info');
            return;
        }

        setIsSummarizing(true);
        setShowPanel('none');
        setArchiveProgress(`准备归档 ${datesToProcess.length} 天...`);
        addToast(`开始归档 ${datesToProcess.length} 天聊天记录`, 'info');
        trackEvent('归档聊天记录');

        try {
            let processedCount = 0;
            let hitOutputLimit = false;
            const newMemories: MemoryFragment[] = [];
            const templateObj = archivePrompts.find(p => p.id === selectedPromptId) || DEFAULT_ARCHIVE_PROMPTS[0];
            const template = templateObj.content;

            for (let idx = 0; idx < datesToProcess.length; idx++) {
                const dateStr = datesToProcess[idx];
                setArchiveProgress(`归档中 ${dateStr} (${idx + 1}/${datesToProcess.length})`);
                const dayMsgs = msgsByDate[dateStr];
                const rawLog = dayMsgs
                    .map(m => formatMessageWithTime(m, char.name, userProfile.name, formatTime))
                    .join('\n');
                
                let prompt = template;
                const sarMemoryBoundary = buildSARMemoryBoundaryInstruction(rawLog);
                if (sarMemoryBoundary) prompt = `${sarMemoryBoundary}\n\n${prompt}`;
                prompt = prompt.replace(/\$\{dateStr\}/g, dateStr);
                prompt = prompt.replace(/\$\{char\.name\}/g, char.name);
                prompt = prompt.replace(/\$\{userProfile\.name\}/g, userProfile.name);
                prompt = prompt.replace(/\$\{rawLog.*?\}/g, rawLog.substring(0, 200000));

                const response = await fetch(`${apiConfig.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiConfig.apiKey}` },
                    body: JSON.stringify({
                        model: apiConfig.model,
                        messages: [{ role: "user", content: prompt }],
                        temperature: 0.5,
                        max_tokens: 8000
                    }),
                    __sullyMeta: { appId: 'chat', appName: '消息', charId: char?.id, charName: char?.name, purpose: '单日记忆归档' },
                } as RequestInit);

                if (!response.ok) throw new Error(`API Error on ${dateStr}`);
                // 循环外才统一保存：这里报错会把已经总结好的那些天一起丢掉，空的一天照旧跳过
                const data = await safeResponseJson(response, undefined, { allowEmptyAtOutputLimit: true });
                // 达到输出上限的这天不存：空的没东西存，有正文的是半句摘要，存成记忆之后就补不回来了
                if (isOutputLimitReason(readFinishReason(data))) {
                    hitOutputLimit = true;
                    await new Promise(r => setTimeout(r, 500));
                    continue;
                }
                let summary = extractContent(data);
                summary = summary.replace(/^["']|["']$/g, '').trim();

                if (summary) {
                    newMemories.push({ id: `mem-${Date.now()}-${idx}`, date: dateStr, summary: summary, mood: 'archive' });
                    processedCount++;
                }
                await new Promise(r => setTimeout(r, 500));
            }

            const total = datesToProcess.length;

            if (processedCount === 0) {
                addToast(hitOutputLimit
                    ? `归档失败：${total} 天均未生成摘要。${outputLimitShortMessage(true)}`
                    : `归档失败：${total} 天均未生成摘要（请检查 API/模型）`, 'error');
                setModalType('none');
            } else {
                const finalMemories = [...(char.memories || []), ...newMemories];

                // 关键修复：全量归档成功后把 hideBeforeMessageId 推到"倒数第 reserve 条"的位置。
                // 不推的话下次再点归档，hideBefore 过滤没作用，之前已归档的几天会被重总结一遍，
                // 往 char.memories 里堆重复条目。保留最近 max(100, 15%) 条不隐藏（和 palace
                // auto-archive 的 hot-zone 概念对齐），这样聊天 UI 不会突然空掉。
                //
                // 部分失败时不推 hideBefore —— 那几天的原消息没写进 MemoryFragment，推了
                // 就真的读不到了。用户下次重试归档会把失败的那几天补上。
                let newHideBefore = char.hideBeforeMessageId;
                let reservedCount = 0;
                let hiddenCount = 0;
                if (processedCount === total) {
                    const allArchivedMsgs: Message[] = [];
                    for (const d of datesToProcess) allArchivedMsgs.push(...msgsByDate[d]);
                    allArchivedMsgs.sort((a, b) => a.id - b.id);
                    const RESERVE = Math.max(100, Math.ceil(allArchivedMsgs.length * 0.15));
                    if (allArchivedMsgs.length > RESERVE) {
                        const candidate = allArchivedMsgs[allArchivedMsgs.length - RESERVE].id;
                        // 只前进不后退
                        if (!char.hideBeforeMessageId || candidate > char.hideBeforeMessageId) {
                            newHideBefore = candidate;
                            reservedCount = RESERVE;
                            hiddenCount = allArchivedMsgs.length - RESERVE;
                        }
                    }
                }

                const updates: Partial<typeof char> = { memories: finalMemories };
                if (newHideBefore !== char.hideBeforeMessageId) {
                    (updates as any).hideBeforeMessageId = newHideBefore;
                }
                updateCharacter(char.id, updates as any);

                const hideStr = hiddenCount > 0
                    ? `（已隐藏 ${hiddenCount} 条旧消息，保留最近 ${reservedCount} 条可见）`
                    : '';
                if (processedCount < total) {
                    addToast(`归档完成：${processedCount}/${total} 天成功（部分失败，下次再点会补上）${hitOutputLimit ? `。${outputLimitShortMessage(true)}` : ''}`, 'info');
                } else {
                    addToast(`归档完成：成功归档 ${processedCount} 天${hideStr}`, 'success');
                }
                setModalType('none');
            }

        } catch (e: any) {
            addToast(`归档中断: ${e.message}`, 'error');
        } finally {
            setIsSummarizing(false);
            setArchiveProgress('');
        }
    };

    useEffect(() => {
        const refresh=(event:Event)=>{
            const owner=(event as CustomEvent).detail?.charId;
            if(!char || owner && owner!==char.id)return;
            void reloadMessages(visibleCount);
        };
        window.addEventListener('home-secrets-updated',refresh);
        window.addEventListener('friend-feed-history-updated',refresh);
        // 自定义 App 往私聊里写了消息或撤销了一笔（utils/customApps/writes.ts）
        window.addEventListener(CUSTOM_APP_CHAT_CHANGED_EVENT,refresh);
        return()=>{
            window.removeEventListener('home-secrets-updated',refresh);
            window.removeEventListener('friend-feed-history-updated',refresh);
            window.removeEventListener(CUSTOM_APP_CHAT_CHANGED_EVENT,refresh);
        };
    },[char?.id,visibleCount,reloadMessages]);

    // --- Message Management ---
    const handleDeleteMessage = async () => {
        if (!selectedMessage) return;
        const deletedId = selectedMessage.id;
        if (!(await requestConfirm({
            title: '删除这条消息？',
            message: '删除后不可恢复，关联的合成语音也会一并清除。',
            confirmText: '删除',
        }))) return;
        await DB.deleteMessage(deletedId);
        discardVoiceForMessages([deletedId]);
        // 满血主动消息：云端 fire_pack 里带最近对话原文，删了消息不打脏的话，角色到点
        // 还会提起这条已经不存在的消息（快照的消息在 flush 时从 DB 重读，这里只管打脏）。
        markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
        setMessages(prev => prev.filter(m => m.id !== deletedId));
        setTotalMsgCount(prev => Math.max(0, prev - 1));
        setModalType('none');
        setSelectedMessage(null);
        addToast('消息已删除', 'success');
        trackEvent('删除一条消息');
    };

    const confirmEditMessage = async () => {
        if (!selectedMessage) return;
        const contentChanged = editContent !== selectedMessage.content;
        await DB.updateMessage(selectedMessage.id, editContent);
        // 内容变了旧语音就作废，否则语音条仍会播放编辑前的音频。
        if (contentChanged) discardVoiceForMessages([selectedMessage.id]);
        // 同 handleDeleteMessage：正文改了要让云端 fire_pack 跟上。
        if (contentChanged) markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
        setMessages(prev => prev.map(m => m.id === selectedMessage.id ? { ...m, content: editContent } : m));
        setModalType('none');
        setSelectedMessage(null);
        addToast('消息已修改', 'success');
        trackEvent('编辑一条消息');
    };

    // 撤回消息（仅用户自己发的，2 分钟内）：非物理删除，替换 content + 打 isRevoked。
    // 「抓包玩法」已隐藏：撤回就是简单撤回（AI 上下文过滤 isRevoked，角色当没说过）。
    const handleRecallMessage = async () => {
        if (!selectedMessage) return;
        if (selectedMessage.role !== 'user') return;
        if (selectedMessage.timestamp <= Date.now() - 2 * 60 * 1000) return; // 超 2 分钟不可撤
        const recallContent = '你撤回了一条消息';
        await DB.recallMessage(selectedMessage.id, recallContent);
        discardVoiceForMessages([selectedMessage.id]);
        // 正文变了要让云端 fire_pack 跟上
        markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
        setMessages(prev => prev.map(m => m.id === selectedMessage.id ? { ...m, content: recallContent, isRevoked: true } : m));
        setModalType('none');
        setSelectedMessage(null);
        addToast('消息已撤回', 'success');
        trackEvent('撤回一条消息');
    };

    const handleQuickReply = useCallback((message: Message) => {
        if (!char) return;
        setReplyTarget({
            ...message,
            metadata: { ...message.metadata, senderName: message.role === 'user' ? '我' : char.name }
        });
        trackEvent('引用回复一条消息');
    }, [char?.name]);

    const handleReplyMessage = () => {
        if (!selectedMessage) return;
        handleQuickReply(selectedMessage);
        setModalType('none');
    };

    const handleCopyMessage = () => {
        if (!selectedMessage) return;
        navigator.clipboard.writeText(selectedMessage.content);
        setModalType('none');
        setSelectedMessage(null);
        addToast('已复制到剪贴板', 'success');
        trackEvent('复制一条消息');
    };

    const handleDeleteEmoji = async () => {
        if (!selectedEmoji) return;
        const emojisToDelete = Array.isArray(selectedEmoji) ? selectedEmoji : [selectedEmoji];
        try {
            await Promise.all(emojisToDelete.map(emoji => DB.deleteEmoji(emoji.name)));
            addToast(Array.isArray(selectedEmoji) ? `已删除 ${selectedEmoji.length} 个表情包` : '表情包已删除', 'success');
        } catch (err) {
            console.error('Failed to delete emojis:', err);
            addToast('删除表情包失败', 'error');
        } finally {
            await loadEmojiData();
            // 放 finally：Promise.all 部分失败时也已经删掉了几个，云端那份照样过期了。
            markEmojiLibraryChanged();
            setModalType('none');
            setSelectedEmoji(null);
        }
    };

    const handleRenameEmoji = async () => {
        if (!selectedEmoji || Array.isArray(selectedEmoji)) return;
        const newName = newEmojiName.trim();
        if (!newName) { addToast('表情包名称不能为空', 'error'); return; }
        if (newName === selectedEmoji.name) { setModalType('none'); setSelectedEmoji(null); return; }
        try {
            await DB.renameEmoji(selectedEmoji.name, newName);
            addToast('表情包名称已修改', 'success');
            await loadEmojiData();
            markEmojiLibraryChanged();
            setModalType('none');
            setSelectedEmoji(null);
            setNewEmojiName('');
        } catch (err: any) {
            console.error('Failed to rename emoji:', err);
            addToast(err?.message || '修改名称失败', 'error');
        }
    };

    // --- Batch Selection ---
    const handleEnterSelectionMode = () => {
        if (selectedMessage) {
            setSelectedMsgIds(new Set([selectedMessage.id]));
            setSelectionMode(true);
            setModalType('none');
            setSelectedMessage(null);
        }
    };

    const toggleMessageSelection = useCallback((id: number) => {
        setSelectedMsgIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    const toggleThinkingSelection = useCallback((id: number) => {
        setSelectedThinkingMsgIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    // Memoized callbacks for MessageItem to avoid busting React.memo
    const handleMessageLongPress = useCallback((msg: Message) => {
        setSelectedMessage(msg);
        setModalType('message-options');
    }, []);

    const handleBatchDelete = async () => {
        const msgIdsToDelete = new Set<number>(selectedMsgIds);
        // 思维链单独勾选、但宿主消息没选 -> 只清 metadata.thinkingChain，保留消息
        const thinkingIdsToClear = new Set<number>();
        selectedThinkingMsgIds.forEach(id => {
            if (!msgIdsToDelete.has(id)) thinkingIdsToClear.add(id);
        });
        if (msgIdsToDelete.size === 0 && thinkingIdsToClear.size === 0) return;

        const summaryParts: string[] = [];
        if (msgIdsToDelete.size > 0) summaryParts.push(`删除选中的 ${msgIdsToDelete.size} 条消息`);
        if (thinkingIdsToClear.size > 0) summaryParts.push(`清除选中的 ${thinkingIdsToClear.size} 条思维链`);
        const confirmMessage = msgIdsToDelete.size > 0 && thinkingIdsToClear.size > 0
            ? `将永久删除选中的 ${msgIdsToDelete.size} 条消息，并清除选中的 ${thinkingIdsToClear.size} 条思维链，操作后不可恢复。`
            : msgIdsToDelete.size > 0
                ? `将永久删除选中的 ${msgIdsToDelete.size} 条消息，关联的合成语音也会一并清除，操作后不可恢复。`
                : `将清除选中的 ${thinkingIdsToClear.size} 条思维链，操作后不可恢复。`;
        if (!(await requestConfirm({
            title: `确认${summaryParts.join('并')}？`,
            message: confirmMessage,
            confirmText: '确认删除',
        }))) return;

        // 删消息时，如果它身上的思维链没被勾选，就尝试迁移到同一轮里下一条 assistant 消息上，
        // 让"只想删第一条输出，但想留思维链"成立
        const sorted = [...messages].sort((a, b) => a.id - b.id);
        const idxById = new Map<number, number>();
        sorted.forEach((m, i) => idxById.set(m.id, i));
        const migrations: { targetId: number; chain: string }[] = [];
        msgIdsToDelete.forEach(id => {
            const msg = messages.find(x => x.id === id);
            const chain = msg?.metadata?.thinkingChain;
            if (!msg || !chain) return;
            if (selectedThinkingMsgIds.has(id)) return; // 用户主动连思维链一起删
            const startIdx = idxById.get(id);
            if (startIdx == null) return;
            for (let i = startIdx + 1; i < sorted.length; i++) {
                const next = sorted[i];
                if (!isModelReply(next)) break; // 出了这一轮（含自定义 App 写的消息），没法挂靠了
                if (msgIdsToDelete.has(next.id)) continue;
                migrations.push({ targetId: next.id, chain: String(chain) });
                break;
            }
        });

        for (const mig of migrations) {
            await DB.updateMessageMetadata(mig.targetId, (prev) => ({ ...(prev || {}), thinkingChain: mig.chain }));
        }
        for (const id of thinkingIdsToClear) {
            await DB.updateMessageMetadata(id, (prev) => {
                if (!prev || !('thinkingChain' in prev)) return prev;
                const { thinkingChain, ...rest } = prev;
                return rest;
            });
        }
        const ids = Array.from(msgIdsToDelete);
        if (ids.length > 0) {
            await DB.deleteMessages(ids);
            discardVoiceForMessages(ids);
        }

        const migMap = new Map(migrations.map(m => [m.targetId, m.chain]));
        setMessages(prev => prev
            .filter(m => !msgIdsToDelete.has(m.id))
            .map(m => {
                if (migMap.has(m.id)) {
                    return { ...m, metadata: { ...(m.metadata || {}), thinkingChain: migMap.get(m.id) } };
                }
                if (thinkingIdsToClear.has(m.id) && m.metadata?.thinkingChain) {
                    const { thinkingChain, ...rest } = m.metadata;
                    return { ...m, metadata: rest };
                }
                return m;
            })
        );
        setTotalMsgCount(prev => Math.max(0, prev - msgIdsToDelete.size));

        const parts: string[] = [];
        if (msgIdsToDelete.size > 0) parts.push(`已删除 ${msgIdsToDelete.size} 条消息`);
        if (thinkingIdsToClear.size > 0) parts.push(`已清除 ${thinkingIdsToClear.size} 条思维链`);
        addToast(parts.join('，'), 'success');
        trackEvent('批量删除选中的消息');

        setSelectionMode(false);
        setSelectedMsgIds(new Set());
        setSelectedThinkingMsgIds(new Set());
    };

    // --- Forward Chat Records ---
    const [showForwardModal, setShowForwardModal] = useState(false);

    const savingConversationFavorite = useRef(false);
    const handleFavoriteSelected = async () => {
        if (!char || savingConversationFavorite.current) return;
        const selected = messages.filter(message => message.charId === char.id && selectedMsgIds.has(message.id));
        if (!selected.length) { addToast('请勾选消息正文后再收藏', 'info'); return; }
        savingConversationFavorite.current = true;
        try {
            await saveConversationContentFavorite(selected, char.id, char.name, userProfile.name);
            addToast(`已将 ${selected.length} 条消息合并收藏`, 'success');
            setSelectionMode(false);
            setSelectedMsgIds(new Set());
            setSelectedThinkingMsgIds(new Set());
        } catch (error) {
            addToast(error instanceof Error ? error.message : '收藏失败，请重试', 'error');
        } finally {
            savingConversationFavorite.current = false;
        }
    };

    const handleForwardSelected = () => {
        if (selectedMsgIds.size === 0) return;
        setShowForwardModal(true);
    };

    const handleForwardToCharacter = async (targetCharId: string) => {
        if (!char) return;
        const selectedMsgs = messages
            .filter(m => selectedMsgIds.has(m.id))
            .sort((a, b) => a.id - b.id);

        if (selectedMsgs.length === 0) return;

        // Build preview text (first few messages)
        const previewLines = selectedMsgs.slice(0, 4).map(m => {
            const sender = m.role === 'user' ? userProfile.name : char.name;
            const text = m.type === 'text' ? m.content.slice(0, 30) : `[${m.type === 'image' ? '图片' : m.type === 'emoji' ? '表情' : m.type}]`;
            return `${sender}: ${text}`;
        });
        if (selectedMsgs.length > 4) previewLines.push(`... 共 ${selectedMsgs.length} 条消息`);

        const forwardData = {
            fromUserName: userProfile.name,
            fromCharName: char.name,
            count: selectedMsgs.length,
            preview: previewLines,
            messages: selectedMsgs.map(m => ({
                role: m.role,
                type: m.type,
                content: m.content,
                timestamp: m.timestamp || Date.now()
            }))
        };

        // Save forward card to target character's chat
        await DB.saveMessage({
            charId: targetCharId,
            role: 'user',
            type: 'chat_forward' as MessageType,
            content: JSON.stringify(forwardData),
        });

        // Also save a copy in the current chat so the user can see what they forwarded
        const targetChar = characters.find(c => c.id === targetCharId);
        if (char.id !== targetCharId) {
            await DB.saveMessage({
                charId: char.id,
                role: 'system',
                type: 'text' as MessageType,
                content: `[转发了 ${selectedMsgs.length} 条聊天记录给 ${targetChar?.name || ''}]`,
            });
            // Refresh messages to show the forwarding system message
            reloadMessages(visibleCountRef.current);
        }

        addToast(`已转发 ${selectedMsgs.length} 条记录给 ${targetChar?.name || ''}`, 'success');
        setShowForwardModal(false);
        setSelectionMode(false);
        setSelectedMsgIds(new Set());
    };

    // ── 协同工作 → 聊天转发（上游新增：独立 sidecar 只有用户点「发送给 ChatApp」时才走这个窄桥）──
    const handleCollaborationPreviewHandled = useCallback(() => {
        setCollaborationPreviewAssetId(null);
    }, []);

    const handleCollaborationTransfer = useCallback(async (
        sessionTitle: string,
        transferredMessages: CollaborationTransferMessage[],
    ) => {
        if (!char || transferredMessages.length === 0) return;
        const preview = transferredMessages.slice(0, 4).map(message => {
            const sender = message.role === 'user' ? userProfile.name : char.name;
            return `${sender}: ${message.content.replace(/\s+/g, ' ').slice(0, 36)}`;
        });
        if (transferredMessages.length > 4) preview.push(`… 共 ${transferredMessages.length} 条消息`);
        const forwardData = {
            fromUserName: userProfile.name,
            fromCharName: `${char.name} · 协同工作`,
            count: transferredMessages.length,
            preview,
            messages: transferredMessages,
            collaborationTitle: sessionTitle,
        };
        await DB.saveMessage({
            charId: char.id,
            role: 'user',
            type: 'chat_forward' as MessageType,
            content: JSON.stringify(forwardData),
            metadata: {
                source: 'collaboration_transfer',
                collaborationTitle: sessionTitle,
            },
        });
        markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
        await reloadMessages(visibleCountRef.current);
    }, [char, userProfile, groups, realtimeConfig, reloadMessages]);

    const handleCollaborationNotify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
        addToast(message, type);
    }, [addToast]);

    const handleCollaborationArchiveToMemory = useCallback(async (
        summary: string,
        occurredAt: number,
        sourceId: string,
    ): Promise<string> => {
        if (!char) throw new Error('当前角色不存在');
        const occurred = new Date(occurredAt);
        const date = `${occurred.getFullYear()}-${String(occurred.getMonth() + 1).padStart(2, '0')}-${String(occurred.getDate()).padStart(2, '0')}`;
        const fragmentId = `collab_archive_${sourceId}`;

        if (char.memoryPalaceEnabled) {
            const embedding = memoryPalaceConfig.embedding;
            const effectiveLlm = resolveAuxiliaryApi(memoryPalaceConfig.lightLLM, apiConfig, apiPresets);
            if (!embedding?.baseUrl || !embedding?.apiKey || !embedding?.model || !isRunnableLlmApi(effectiveLlm)) {
                throw new Error('角色已开启记忆宫殿，但宫殿的向量 API 或对话/副 LLM API 还没有配置完整');
            }
            const lightLLM = {
                baseUrl: effectiveLlm.baseUrl,
                apiKey: effectiveLlm.apiKey || '',
                model: effectiveLlm.model,
                ...(effectiveLlm.apiType ? { apiType: effectiveLlm.apiType } : {}),
            };
            const { importExternalMemoryText, mergePalaceFragmentsIntoMemories } = await import('../utils/memoryPalace/pipeline');
            const imported = await importExternalMemoryText(
                summary,
                char.id,
                char.name,
                embedding,
                lightLLM,
                userProfile.name,
            );
            if (imported.error && imported.error !== 'no_memories') {
                throw new Error(`记忆宫殿没有存好：${imported.error}`);
            }
            if (imported.stored === 0 && imported.skipped === 0) {
                throw new Error('记忆宫殿没有提取出可保存的经历');
            }
            const palaceFragment: { id: string; date: string; summary: string; mood: string } = {
                id: fragmentId,
                date,
                summary: `- ${summary}`,
                mood: 'palace',
            };
            await updateCharacter(char.id, current => ({
                memories: (current.memories || []).some(memory => memory.id === fragmentId)
                    ? current.memories
                    : mergePalaceFragmentsIntoMemories(current.memories || [], [palaceFragment]),
            }));
            return `已把这次协作的一条总结同时存入 ${char.name} 的记忆宫殿和神经链接`;
        }

        const archiveFragment: MemoryFragment = {
            id: fragmentId,
            date,
            summary,
            mood: 'collaboration',
        };
        await updateCharacter(char.id, current => ({
            memories: (current.memories || []).some(memory => memory.id === fragmentId)
                ? current.memories
                : [...(current.memories || []), archiveFragment],
        }));
        return `已把这次协作的一条总结存入 ${char.name} 的神经链接`;
    }, [apiConfig, apiPresets, char, memoryPalaceConfig.embedding, memoryPalaceConfig.lightLLM, updateCharacter, userProfile.name]);

    const handleCollaborationInstall = useCallback(async (
        artifact: CollaborationInstallableArtifact,
        targetCharacterId?: string,
    ): Promise<string> => {
        const errors = validateInstallableArtifact(artifact);
        if (errors.length > 0) throw new Error(errors[0]);

        if (artifact.kind === 'bubble-theme') {
            const nextTheme = installableToChatTheme(artifact);
            await addCustomTheme(nextTheme);
            if (targetCharacterId) await updateCharacter(targetCharacterId, { bubbleStyle: nextTheme.id });
            const target = characters.find(item => item.id === targetCharacterId);
            return target ? `气泡主题已保存，并给 ${target.name} 穿上` : '气泡主题已保存到聊天装扮的气泡分类';
        }

        if (artifact.kind === 'whitebox-css') {
            const css = String(artifact.payload.css || '');
            const stored = await DB.getAssetRaw('chrome_css_presets').catch(() => null);
            const presets = Array.isArray(stored) ? stored.filter(item => item && typeof item === 'object') : [];
            const nextPreset = { name: artifact.title.slice(0, 50), code: css, swatch: '#e2e8f0' };
            await DB.saveAssetRaw('chrome_css_presets', [nextPreset, ...presets.filter((item: any) => item.name !== nextPreset.name)].slice(0, 60));
            if (targetCharacterId) await updateCharacter(targetCharacterId, { chromeCustomCss: css });
            const target = characters.find(item => item.id === targetCharacterId);
            return target ? `白框已存入预设，并应用给 ${target.name}` : '白框已保存到预设';
        }

        if (artifact.kind === 'journal-css') {
            await updateTheme({ journalAppearance: { preset: 'original', customCss: String(artifact.payload.css || '') } });
            return '交换日记美化已保存并启用';
        }

        if (artifact.kind === 'schedule-css') {
            await updateTheme({
                scheduleCardAppearance: {
                    ...(osTheme.scheduleCardAppearance || {}),
                    customCss: String(artifact.payload.css || ''),
                },
            });
            return '日程卡美化已保存并启用';
        }

        // 这两种会覆盖已有内容的作品，替换前的确认做在协同窗口的作品预览里（协同窗口盖在聊天页的确认框上面）
        if (artifact.kind === 'launcher-widget') {
            const widget = installableToLauncherWidget(artifact);
            const list = Array.isArray(osTheme.launcherCustomWidgets) ? osTheme.launcherCustomWidgets : [];
            const exists = list.some(item => item?.id === widget.id);
            await updateTheme({
                launcherCustomWidgets: exists ? list.map(item => (item?.id === widget.id ? widget : item)) : [...list, widget],
            });
            return `「${widget.name}」已${exists ? '替换组件库里的同名模板' : '加入组件库'}，整理桌面时点「组件」添加`;
        }

        if (artifact.kind === 'launcher-widget-css') {
            await updateTheme({ launcherWidgetCss: String(artifact.payload.css || '') });
            return '桌面组件样式已保存并启用';
        }

        if (artifact.kind === 'psyche-css') {
            if (!targetCharacterId) throw new Error('请选择使用心象卡美化的角色');
            await updateCharacter(targetCharacterId, { thinkingChainCustomCss: String(artifact.payload.css || '') });
            const target = characters.find(item => item.id === targetCharacterId);
            return `心象卡美化已应用给 ${target?.name || '所选角色'}`;
        }

        if (artifact.kind === 'appearance-preset') {
            const patch = installableToThemePatch(artifact);
            const presetTheme = { ...osTheme, ...patch };
            await saveAppearancePreset(artifact.title.slice(0, 50), presetTheme);
            await updateTheme(patch);
            return '整套界面已存入外观预设并启用';
        }

        // 只是把包交给应用管理的安装页，装不装由用户在那边定；返回空串，协同那边就不提示「已完成」
        if (artifact.kind === 'custom-app') {
            openAppManagerToInstall(installableToCustomAppPackage(artifact));
            return '';
        }

        if (artifact.kind === 'character-card') {
            const created = await addCharacter();
            await updateCharacter(created.id, installableToCharacterPatch(artifact));
            return `角色「${String(artifact.payload.name || artifact.title)}」已创建`;
        }

        // 新加的作品种类要在上面自己开分支，不能落进世界书安装
        if (artifact.kind !== 'worldbook') throw new Error('这种作品暂时不能安装');
        const books = installableToWorldbooks(artifact).map((book, _idx, all) => ({
            ...book,
            ...(all[0]?.category ? resolveWorldbookCategoryMeta(worldbooks, all[0].category) : {}),
        }));
        for (const book of books) await addWorldbook(book);
        if (targetCharacterId) {
            await updateCharacter(targetCharacterId, current => ({
                mountedWorldbooks: upsertMountedWorldbooks(current.mountedWorldbooks || [], books),
            }));
        }
        const target = characters.find(item => item.id === targetCharacterId);
        return target
            ? `世界书「${String(artifact.payload.category || artifact.title)}」的 ${books.length} 条内容已保存并挂载给 ${target.name}`
            : `世界书已保存到世界书库，共 ${books.length} 条`;
    }, [addCharacter, addCustomTheme, addWorldbook, characters, openAppManagerToInstall, osTheme, saveAppearancePreset, updateCharacter, updateTheme, worldbooks]);

    // hideBeforeMessageId 不在视觉层过滤：用户依旧能往上翻到旧消息，只是 LLM 拉不到。
    // 真正想从聊天记录里抹掉，应该走"删除"。
    // windowed 模式：定位到旧消息时只渲染目标周围 51 条，避免 DOM 卡爆。
    const chatDisplayMessages = useMemo(
        () => messages.filter(message => isVisibleChatMessage(message, !!char?.hideSystemLogs)),
        [messages, char?.id, char?.hideSystemLogs],
    );

    useEffect(() => {
        if (windowedFocusMsgId !== null) historyWindowTotalRef.current = chatDisplayMessages.length;
    }, [chatDisplayMessages.length, windowedFocusMsgId]);

    const displayMessages = useMemo(() => {
        if (windowedFocusMsgId !== null) {
            if (historyWindowRange) {
                return chatDisplayMessages.slice(
                    Math.max(0, historyWindowRange.start),
                    Math.min(chatDisplayMessages.length, historyWindowRange.end),
                );
            }
            const idx = chatDisplayMessages.findIndex(m => m.id === windowedFocusMsgId);
            if (idx >= 0) {
                return chatDisplayMessages.slice(
                    Math.max(0, idx - HISTORY_WINDOW_RADIUS),
                    Math.min(chatDisplayMessages.length, idx + HISTORY_WINDOW_RADIUS + 1),
                );
            }
        }
        return chatDisplayMessages.slice(-visibleCount);
    }, [chatDisplayMessages, visibleCount, windowedFocusMsgId, historyWindowRange]);

    // 预览整组交接前，不把同一批逐条落库的正式气泡再画一遍。
    // 仅处理本轮已匹配的 ID；旧回复、未预览的卡片和二次回复仍正常显示。
    // 只依赖「有没有预览」：预览每 60ms 长一次，依赖整个气泡数组会让整条消息列表和下游的分段跟着重算。
    // 交接时 setMessages 与 streamingHandoverIds 同批更新，正式消息仍在同一帧换上（docs/performance.md）。
    const streamPreviewActive = streamingBubbles.length > 0 || !!streamingThinking;
    const renderedMessages = useMemo(() => {
        if (selectionMode || !streamPreviewActive || !streamingHandoverIds.length) return displayMessages;
        const pending = new Set(streamingHandoverIds);
        return displayMessages.filter(message => !pending.has(message.id));
    }, [displayMessages, streamPreviewActive, streamingHandoverIds, selectionMode]);

    const segmentByDay = osTheme.chatTimestampPosition === 'below_avatar';
    const lastNonSystemRenderedMessage = useMemo(() => {
        for (let i = renderedMessages.length - 1; i >= 0; i--) {
            if (renderedMessages[i].role !== 'system') return renderedMessages[i];
        }
        return null;
    }, [renderedMessages]);
    usePetChatView(
        activeApp === AppID.Chat && !homePhone && !liveTrial && !profileOpen && !selectionMode && modalType === 'none'
            && windowedFocusMsgId === null && activeCharacterId === char?.id
            ? activeCharacterId : undefined,
        isTyping || (instantChatPending && activeCharIdRef.current === activeCharacterId),
        lastNonSystemRenderedMessage && lastNonSystemRenderedMessage.charId === activeCharacterId && isModelReply(lastNonSystemRenderedMessage)
            ? lastNonSystemRenderedMessage.id : undefined,
    );

    const sendProgressInList = useMemo(() => sendProgress?.messageId != null
        && renderedMessages.some(message => message.id === sendProgress.messageId && message.role === 'user'),
    [renderedMessages, sendProgress?.messageId]);

    const renderedMessageIds = useMemo(() => renderedMessages.map(message => message.id), [renderedMessages]);
    useLayoutEffect(() => {
        publishReplyDisplay(activeCharacterId, renderedMessageIds, streamingBubbles);
    }, [activeCharacterId, renderedMessageIds, streamingBubbles]);

    // 打开协同文件消息里的附件：可安装作品走预览窗，普通文件直接分享/下载。
    const handleOpenCollaborationFile = useCallback(async (msg: Message) => {
        const assetId = String(msg.metadata?.collaborationAssetId || '');
        const fileName = String(msg.metadata?.fileName || '协同文件');
        if (!assetId) {
            addToast('这条文件消息缺少原始文件引用', 'error');
            return;
        }
        const isInstallable = msg.metadata?.collaborationAttachmentKind === 'installable'
            || String(msg.metadata?.mimeType || '').includes('vnd.sullyos.installable');
        if (isInstallable) {
            setCollaborationPreviewAssetId(assetId);
            setCollaborationOpen(true);
            return;
        }
        try {
            const blob = await CollaborationStore.getAsset(assetId);
            if (!blob) {
                addToast('原始文件已不存在，无法打开', 'error');
                return;
            }
            const result = await shareOrDownloadBlob({
                blob,
                fileName,
                shareTitle: `${char?.name || '角色'}发来的文件`,
                preferDownloadOnWeb: true,
            });
            if (result === 'cancelled') return;
            addToast(result === 'shared' ? '已打开系统保存/分享' : '文件已开始下载', 'success');
        } catch (error: any) {
            addToast(error?.message || '文件打开失败', 'error');
        }
    }, [addToast, char?.name]);

    const collapsedCount = Math.max(0, totalMsgCount - displayMessages.length);
    const hasOlderHistoryWindow = windowedFocusMsgId !== null && !!historyWindowRange && historyWindowRange.start > 0;
    const hasNewerHistoryWindow = windowedFocusMsgId !== null && !!historyWindowRange && historyWindowRange.end < chatDisplayMessages.length;

    // ── 新消息进入动画 ──────────────────────────────────────────────
    // 只让「刚追加的最新消息」（自己发的 / AI 回的）整条淡入一次。
    // 进聊天首帧、切角色、翻历史（老消息 id 更小）都不播，避免满屏一起闪。
    const animSeenMaxIdRef = useRef<number | null>(null);
    const [animatingIds, setAnimatingIds] = useState<Set<number>>(() => new Set());
    // 切角色 / 首次进入：清基线，下一轮 detect 只记录不播
    useEffect(() => {
        animSeenMaxIdRef.current = null;
        streamPreviewHandoverIdsRef.current = new Set();
        setAnimatingIds(new Set());
    }, [activeCharacterId]);
    // 检测新增：id 超过基线的才淡入；首帧只记基线不播
    useEffect(() => {
        if (displayMessages.length === 0) return;
        let maxId = -Infinity;
        for (const m of displayMessages) if (typeof m.id === 'number' && m.id > maxId) maxId = m.id;
        if (animSeenMaxIdRef.current === null) { animSeenMaxIdRef.current = maxId; return; }
        const baseline = animSeenMaxIdRef.current;
        const fresh = displayMessages
            .filter(m => typeof m.id === 'number' && m.id > baseline && !streamPreviewHandoverIdsRef.current.has(m.id))
            .map(m => m.id);
        if (fresh.length > 0) {
            setAnimatingIds(prev => { const next = new Set(prev); fresh.forEach(id => next.add(id)); return next; });
            animSeenMaxIdRef.current = maxId;
        }
    }, [displayMessages]);

    const handleTranslateThinking = useCallback(async (message: Message) => {
        const source = String(message.metadata?.thinkingChain || '').trim();
        const fallbackDialogueApi = resolveDialogueApi(apiConfig, char, undefined, apiPresets);
        const effectiveTranslationApi = resolveAuxiliaryApi(apiConfig.thinkingTranslationApi, fallbackDialogueApi, apiPresets);
        if (!readThinkingTranslation(source, message.metadata?.thinkingChainTranslation) && !isRunnableLlmApi(effectiveTranslationApi)) {
            setShowThinkingChainModal(true);
            throw new Error('请先在设置中配置对话 API，或在心象设置配置翻译 API。');
        }
        const translation = await translateThinkingMessage(
            message,
            apiConfig.thinkingTranslationApi,
            char?.name,
            fallbackDialogueApi,
        );
        setMessages(previous => previous.map(row => row.id === message.id && row.charId === message.charId
            && String(row.metadata?.thinkingChain || '').trim() === source
            ? { ...row, metadata: { ...row.metadata, thinkingChainTranslation: translation } } : row));
        return translation;
    }, [apiConfig, apiPresets, char]);

    // Stable options preserve MessageItem memoization while typing or streaming.
    const thinkingChainOptions = useMemo(() => ({
        ...resolvePsycheAppearance(osTheme, char),
        onOpenSettings: () => setShowThinkingChainModal(true),
        onTranslate: handleTranslateThinking,
    }), [char?.thinkingChainStyle, char?.thinkingChainCustomColors, osTheme.chatPsyche, handleTranslateThinking]);

    // Reset active category if it becomes invisible for the current character
    useEffect(() => {
        if (activeCategory !== 'default' && visibleCategories.length > 0 && !visibleCategories.some(c => c.id === activeCategory)) {
            setActiveCategory('default');
        }
    }, [visibleCategories, activeCategory]);

    // Suggestions span all visible categories; the picker still uses its selected tab.
    const pickerEmojis = useMemo(() => emojis.filter(e => visibleCategories.some(g => g.id === (e.categoryId || 'default'))), [emojis,visibleCategories]);
    const filteredEmojis = useMemo(() => pickerEmojis.filter(e => {
        if (activeCategory === 'default') return !e.categoryId || e.categoryId === 'default';
        return e.categoryId === activeCategory;
    }), [pickerEmojis, activeCategory]);

    // Memoize ChatInputArea callbacks
    const handleSendCallback = () => handleSendText();
    const toggleVoicePanel = useCallback(() => setShowPanel(panel => panel === 'voice' ? 'none' : 'voice'), []);
    const sendVoiceRef = useRef<(text: string, blob?: Blob) => Promise<void>>(async () => {});
    sendVoiceRef.current = async (text, blob) => {
        if (!char || activeCharIdRef.current !== char.id) throw new Error('对话已切换');
        await handleSendText(text, 'text', { userVoice: blob ? 'recorded' : 'typed' }, blob);
        if (activeCharIdRef.current === char.id) setShowPanel('none');
    };
    const voiceCharId = char?.id;
    const sendVoice = useCallback((text: string, blob?: Blob) => {
        if (activeCharIdRef.current !== voiceCharId) return Promise.reject(new Error('对话已切换'));
        return sendVoiceRef.current(text, blob);
    }, [voiceCharId]);
    const handleCharSelectCallback = useCallback((id: string) => { setActiveCharacterId(id); setShowPanel('none'); }, []);
    const autoReply = useChatAutoReply({
        enabled: inputPreferences.autoReply,
        conversationId: activeCharacterId || null,
        active: (activeApp === AppID.Chat || !!homePhone) && !!char,
        draft,
        blocked: showPanel !== 'none' || modalType !== 'none'
            || selectionMode || isSummarizing || collaborationOpen || memoryRepairOpen || profileOpen || favoritesOpen
            || showActiveMsg2Modal || showAwayMessageModal || showThinkingChainModal
            || mcdAppOpen || luckinAppOpen || showForwardModal,
        generating: isTyping || instantChatPending,
        onGenerate: handleManualTrigger,
    });
    // 「正在回复」条的预览：图片/表情只显示占位符，别把 blobref 令牌印在输入框上方
    const replyPreviewText = replyTarget ? buildReplySnapshotContent(replyTarget) : '';
    // 角色自定义聊天背景：字段值可能是 blobref 令牌（二进制在 IndexedDB），这里解析成能直接
    // 喂进 CSS url() 的地址；data: / http(s) 之类的非令牌值渲染期原样透传。
    // hook 必须在下面的空态早退之前调用，所以用可选链读 char。
    const resolvedChatBackground = useBlobRefUrl(homePhone?undefined:char?.chatBackground ?? osTheme.chatBackground);
    // 兜底：正常情况下 OSContext 启动时一定会保底一个角色，char 不该为空。
    // 但若 init 期间某个 store 读取失败（数据其实还在 IndexedDB 里），characters 可能暂时为空，
    // 此时下面 char.chatBackground 会直接抛 "undefined is not an object" 把整个 App 崩到错误页。
    // 这里给个温和空态，避免硬崩，也好让用户能退回桌面/重启恢复。
    // Empty spaces are valid. Keep every hook above the empty return so adding or
    // deleting the last character does not change React's hook order.
    const mergedFineTune = useMemo(() => mergeChatFineTune(osTheme, homePhone?undefined:char?.chatFineTune), [osTheme, char?.chatFineTune,!!homePhone]);
    const chatFineTuneCss = useMemo(() => buildChatFineTuneCss({ ...mergedFineTune, chatShowTimestamp: osTheme.chatShowTimestamp }), [mergedFineTune, osTheme.chatShowTimestamp]);
    // 顶栏颜色的全部来源变了才换新令牌，ChatHeader 借它重新实测状态栏字色
    const headerToneProbeKey = useMemo(() => ({}), [osTheme, char?.chromeCustomCss, activeTheme.customCss, chatFineTuneCss, resolvedChatBackground]);
    const selectedAvatarFrameCss=useMemo(()=>avatarFrameLayer([osTheme.chatChromeCustomCss,char?.chromeCustomCss].filter(Boolean).join('\n')),[osTheme.chatChromeCustomCss,char?.chromeCustomCss]);
    const tailProfileGesture = useChatTailProfileGesture(char?.id, !selectionMode && !profileOpen && modalType === 'none' && showPanel === 'none' && windowedFocusMsgId === null && messages.length > 0, openCharacterProfile, autoReply.inputFocused);
    const locatingChat = isTyping || instantChatPending;
    React.useEffect(() => {
        if (!locatingChat && char?.id) clearLocationPin(char.id);
    }, [locatingChat, char?.id]);
    const locationMessageId = useMemo(() => {
        if (!locatingChat) return;
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].role === 'user') return messages[i].id;
        }
    }, [locatingChat, messages]);
    if (!char) {
        return (
            <div className="flex flex-col items-center justify-center h-full bg-[#f1f5f9] text-center px-8 gap-3">
                <div className="text-4xl">💤</div>
                <div className="text-slate-600 text-sm font-medium">暂时没有可用的角色</div>
                <div className="text-slate-400 text-xs leading-relaxed">当前用户空间还没有角色，可以前往神经链接创建、导入或继承角色。</div>
                <button onClick={() => openApp(AppID.Character)} className="mt-2 px-4 py-2 rounded-full bg-slate-800 text-white text-xs">前往神经链接</button>
                <button onClick={homePhone?.onBack ?? closeApp} className="px-4 py-2 text-slate-500 text-xs">{homePhone ? '返回' : '返回桌面'}</button>
            </div>
        );
    }

    // 动森彩蛋模式（受「聊天联动」开关控制：关掉则聊天保持原样式）
    const acnh = osTheme.skin === 'animalcrossing' && osTheme.acnhChatSync !== false;
    const chatChromeStyle = osTheme.chatChromeStyle || 'soft';
    const chatBackgroundStyle = osTheme.chatBackgroundStyle || 'plain';
    const chatRootClass =
        chatChromeStyle === 'pixel'
            ? 'flex flex-col h-full bg-[#efe1cf] overflow-hidden relative font-sans transition-[background-image,background-color] duration-500'
            : chatChromeStyle === 'flat'
              ? 'flex flex-col h-full bg-white overflow-hidden relative font-sans transition-[background-image,background-color] duration-500'
              : chatChromeStyle === 'floating'
                ? 'flex flex-col h-full bg-[#eef2ff] overflow-hidden relative font-sans transition-[background-image,background-color] duration-500'
                : 'flex flex-col h-full bg-[#f1f5f9] overflow-hidden relative font-sans transition-[background-image,background-color] duration-500';
    // 拼进 CSS 必须用解析后的地址：角色字段里存的可能只是 blobref 令牌，
    // 拿原值直接拼会得到无效地址（背景空白）。判断条件仍用角色字段本身，
    // 保持「角色设了背景才覆盖」的既有语义不变。
    const chatRootStyle: React.CSSProperties = char.chatBackground
        ? {
            backgroundImage: `url("${resolvedChatBackground}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
        }
        : chatBackgroundStyle === 'grid'
          ? {
              backgroundColor: chatChromeStyle === 'pixel' ? '#efe1cf' : '#f8fafc',
              backgroundImage:
                  'linear-gradient(rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.14) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }
          : chatBackgroundStyle === 'paper'
            ? {
                backgroundColor: chatChromeStyle === 'pixel' ? '#f4e8d9' : '#f9f7f2',
                backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.12) 1px, transparent 0)',
                backgroundSize: '16px 16px',
              }
            : chatBackgroundStyle === 'mesh'
              ? {
                  backgroundColor: '#f8fafc',
                  backgroundImage:
                      'radial-gradient(circle at 15% 20%, rgba(59,130,246,0.18), transparent 28%), radial-gradient(circle at 85% 15%, rgba(244,114,182,0.18), transparent 24%), radial-gradient(circle at 60% 75%, rgba(45,212,191,0.18), transparent 26%)',
                }
              : {
                  backgroundImage: 'none',
                };
    // 动森彩蛋：浅奶油米黄中心（上下绿条由 header/输入栏负责），配色参考 Pocket Camp。
    const acnhRootClass = 'flex flex-col h-full overflow-hidden relative font-sans transition-[background-color] duration-500';
    const acnhRootStyle: React.CSSProperties = {
        backgroundColor: '#F6F0D8',
        backgroundImage: 'none',
    };
    const finalRootClass = acnh ? acnhRootClass : chatRootClass;
    // 动森下强制覆盖角色自定义聊天背景，保证整机一致的彩蛋观感
    // 进入/切换的过场由 CharacterEntryTransition 覆盖层负责，根容器不再自己做淡入。
    const finalRootStyle = acnh ? acnhRootStyle : chatRootStyle;
    const hasInlineVoice = !homePhone && !inputPreferences.voiceInMenuOnly;
    const chatAvatarSizeClass = osTheme.chatAvatarSize === 'small' ? 'w-7 h-7' : osTheme.chatAvatarSize === 'large' ? 'w-12 h-12' : 'w-9 h-9';
    const chatAvatarRadiusClass = osTheme.chatAvatarShape === 'square' ? 'rounded-sm' : osTheme.chatAvatarShape === 'rounded' ? 'rounded-xl' : 'rounded-full';
    const chatPendingAvatarClass = `${chatAvatarSizeClass} ${chatAvatarRadiusClass} object-cover`;

    // 会话列表页：从桌面打开 Message 先看到联系人列表，点选后再进对话框。
    // ⚠️ 该分支必须放在所有 hooks 之后、主 return 之前，保证 hooks 调用顺序稳定。
    if (view === 'list') {
        return (
            <ChatList
                characters={characters}
                unreadMessages={unreadMessages}
                refreshKey={lastMsgTimestamp}
                onSelect={handleListSelect}
                onClose={handleListClose}
            />
        );
    }

    return (
        <div className={`h-full w-full relative overflow-hidden ${homePhone ? '' : 'text-slate-900'}`}>
            <ChatRuntimeStyle />
            <div
                className={`sully-chat-root ${finalRootClass}`}
                style={finalRootStyle}
            >
             {/* 通常先应用布局，再叠加白框。手动点选的头像位置和显隐在专用 CSS 层中生效。 */}
             {chatFineTuneCss && <style>{chatFineTuneCss}</style>}
             {!homePhone && char.chatAppearance?.chatEmojiSize && char.chatFineTune?.enabled !== false && <style>{`.sully-chat-root { --sully-emoji-size: ${{small:96,medium:128,large:160}[osTheme.chatEmojiSize || 'small']}px; }`}</style>}
             {/* 白框自定义 CSS：全局默认在前、角色专属在后（后者叠加覆盖）。作用于 .sully-chat-* 各零件。
                 守护样式统一放在气泡主题 customCss 之后（见下），保证对所有用户 CSS 都能兜底。 */}
             {/* 心象卡片自定义 CSS（per-character）：作用于 .sully-psyche-* 各零件，编辑入口在个性装扮 / 聊天装扮的心象分栏 */}
             {!homePhone && resolvePsycheAppearance(osTheme, char).customCss && <style>{resolvePsycheAppearance(osTheme, char).customCss}</style>}
             {osTheme.chatChromeCustomCss && <BlobRefStyle css={osTheme.chatChromeCustomCss} hasInlineVoice={hasInlineVoice}/>}
             {!homePhone && char.chromeCustomCss && <BlobRefStyle css={char.chromeCustomCss} hasInlineVoice={hasInlineVoice}/>}
             {scheduleChangeNotice && (
               <ScheduleChangeNotice
                 key={scheduleChangeNotice.eventId}
                 detail={scheduleChangeNotice}
                 onDone={dismissScheduleChangeNotice}
               />
             )}
             {/* 角色「登场」过场：切换/进入时以 ta 的头像氛围铺底登场，再推进穿过进入聊天。key 切换即重放；同层弹窗必须使用不同前缀，避免残留过场遮罩。 */}
             {!homePhone && showEntry && char && (
               <CharacterEntryTransition
                 key={`character-entry:${activeCharacterId}`}
                 name={char.name}
                 avatar={char.avatar}
                 onDone={() => setShowEntry(false)}
               />
             )}

             {activeTheme.customCss && <BlobRefStyle css={activeTheme.customCss} hasInlineVoice={hasInlineVoice}/>}
             {!homePhone && selectedAvatarFrameCss && <BlobRefStyle css={selectedAvatarFrameCss} hasInlineVoice={hasInlineVoice}/>}
             {/* 气泡工坊的尾巴频率依赖直接挂在气泡上的稳定类。用户 CSS 即使给
                 ::before/::after 写了 !important，中间气泡仍会按“仅组末/隐藏”设置收起尾巴。 */}
             <style>{`
               .sully-bubble-tail-hidden::before,
               .sully-bubble-tail-hidden::after { content: none !important; display: none !important; }
             `}</style>


             {/* 守护样式（注在所有用户 CSS —— 白框全局/角色、气泡主题 customCss、心象卡片 CSS —— 之后）：
                 保证返回键和输入栏永远可见可点。坏 CSS（常随备份/分享导入）把它们隐藏/变透明/
                 pointer-events:none 时，用户会遇到「点输入框没反应、键盘唤不起来」或退不出聊天，
                 且重启、重新导入备份都无解。有了兜底，至少能退出去「外观→聊天界面→还原白框」清掉坏 CSS。
                 不锁位置与配色，正常美化不受影响。 */}
             {!homePhone && (osTheme.chatChromeCustomCss || char.chromeCustomCss || activeTheme.customCss || (char as any).thinkingChainCustomCss) && (
               <style>{`
                 .sully-chat-back{visibility:visible!important;opacity:1!important;pointer-events:auto!important;}
                 .sully-chat-inputbar{visibility:visible!important;opacity:1!important;pointer-events:auto!important;}
                 .sully-chat-inputbar textarea,.sully-chat-inputbar button{pointer-events:auto!important;visibility:visible!important;}
               `}</style>
             )}

             {/* 动森彩蛋：作用域 CSS 覆盖气泡——奶油 AI 气泡 + 蜜桃用户气泡，暖棕文字，绕开 MessageItem 复杂逻辑 */}
             {acnh && <style>{`
                .sully-bubble-ai {
                    background: #FBF4DE !important;
                    color: #6b5a3e !important;
                    border: 1.5px solid #efe6c8 !important;
                    border-radius: 24px !important;
                    box-shadow: 0 4px 10px -5px rgba(120,95,45,0.28) !important;
                }
                .sully-bubble-user {
                    background: #F5C896 !important;
                    color: #6b4a2f !important;
                    border: 1.5px solid #eeb87f !important;
                    border-radius: 24px !important;
                    box-shadow: 0 4px 10px -5px rgba(150,100,55,0.32) !important;
                }
                /* 仅动森：聊天正文放大一点 */
                .sully-bubble-ai .text-\\[15px\\], .sully-bubble-user .text-\\[15px\\] {
                    font-size: 16.5px !important;
                    line-height: 1.7 !important;
                }
             `}</style>}

             {/* 记忆整理中 — 顶部浮动胶囊（不阻塞交互，轻量无 backdrop-filter） */}
             {memoryPalaceStatus && (
                 <div
                     className="absolute top-[76px] left-1/2 z-[150] animate-fade-in"
                     style={{
                         transform: 'translateX(-50%)',
                         pointerEvents: 'none',
                         willChange: 'transform, opacity',
                     }}
                 >
                     <div
                         className="flex items-center gap-2.5 pl-2.5 pr-3.5 py-2 max-w-[18rem]"
                         style={{
                             background: 'rgba(255,255,255,0.88)',
                             borderRadius: 999,
                             border: '1px solid rgba(99,102,241,0.18)',
                             boxShadow: '0 6px 18px -6px rgba(15,23,42,0.22)',
                         }}
                     >
                         <span
                             className="shrink-0 inline-block w-3.5 h-3.5 rounded-full border-2 border-slate-200 animate-spin"
                             style={{ borderTopColor: '#6366f1', animationDuration: '0.9s' }}
                         />
                         <span className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                             {char?.name || '角色'}正在沉思
                         </span>
                         <span className="text-[10px] text-slate-400 truncate">{memoryPalaceStatus}</span>
                     </div>
                 </div>
             )}


             {homePhone ? <header className="home-phone-chat-header">
                 <span className="home-phone-chat-avatar" aria-hidden="true">{char.name.slice(0, 1)}</span>
                 <div><strong>{chatCharacterDisplayName(char)}</strong><small>{isTyping || instantChatPending ? '正在输入…' : '在家，也想给你发消息'}</small></div>
                 <button onClick={handleManualTrigger} disabled={isTyping} aria-label="让对方回复">↗</button>
             </header> : <ChatHeader
                selectionMode={selectionMode}
                selectedCount={selectedMsgIds.size + Array.from(selectedThinkingMsgIds).filter(id => !selectedMsgIds.has(id)).length}
                onCancelSelection={() => { setSelectionMode(false); setSelectedMsgIds(new Set()); setSelectedThinkingMsgIds(new Set()); }}
                activeCharacter={char}
                isTyping={isTyping || instantChatPending}
                isSummarizing={isSummarizing}
                isEmotionEvaluating={emotionStatus === 'evaluating'}
                isMemoryPalaceProcessing={!!memoryPalaceStatus}
                memoryPalaceStatusText={memoryPalaceStatus}
                lastTokenUsage={lastTokenUsage}
                tokenBreakdown={tokenBreakdown}
                // 两级导航：私聊返回先回会话列表，列表页的返回才关闭 Message 回桌面
                onClose={() => setView('list')}
                onTriggerAI={handleManualTrigger}
                triggerIcon={isTyping || instantChatPending ? 'stop' : 'lightning'}
                hideTrigger={inputPreferences.sendButtonGenerates}
                onShowCharsPanel={() => setShowPanel('chars')}
                onDeleteBuff={(buffId) => {
                    const currentBuffs = char.activeBuffs || [];
                    const newBuffs = currentBuffs.filter(b => b.id !== buffId);
                    const newInjection = '';
                    updateCharacter(char.id, { activeBuffs: newBuffs, buffInjection: newInjection });
                    addToast('已删除该情绪状态', 'info');
                }}
                headerStyle={osTheme.chatHeaderStyle}
                avatarShape={osTheme.chatAvatarShape}
                headerAlign={osTheme.chatHeaderAlign}
                headerDensity={osTheme.chatHeaderDensity}
                statusStyle={osTheme.chatStatusStyle}
                chromeStyle={osTheme.chatChromeStyle}
                hideBuffs={osTheme.chatHideHeaderBuffs}
                toneProbeKey={headerToneProbeKey}
                acnh={acnh}
             />}

            <StreamingVoiceBar state={streamingVoice.state} onStop={stopStreamingVoice} />
            <div ref={scrollRef} {...tailProfileGesture} onScroll={handleChatScroll} onClick={() => setShowPanel('none')} className="sully-chat-messages flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain pt-6 pb-6 no-scrollbar" style={{ backgroundImage: activeTheme.type === 'custom' && activeTheme.user.backgroundImage ? 'none' : undefined }}>
                <ChatSubtitleLayer enabled={translationEnabled && translationExpanded && translationStyle === 'subtitle'} settings={subtitleSettings}>
                {windowedFocusMsgId !== null && (
                    <div className="sticky top-0 z-20 flex justify-center pb-2 pointer-events-none">
                        <button onClick={handleBackToCurrent} className="pointer-events-auto px-4 py-2 bg-primary-fill text-on-primary rounded-full text-xs font-bold shadow-lg active:scale-95 transition-transform flex items-center gap-1.5">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5 12 21m0 0-7.5-7.5M12 21V3" /></svg>
                            回到当前聊天
                        </button>
                    </div>
                )}
                {collapsedCount > 0 && windowedFocusMsgId === null && (
                    <div className="flex justify-center mb-6">
                        <button onClick={async () => {
                            const nextVisibleCount = visibleCount + LOAD_BATCH_SIZE;
                            visibleCountRef.current = nextVisibleCount;
                            setVisibleCount(nextVisibleCount);
                            await reloadMessages(nextVisibleCount);
                        }} className="sully-chat-history-load px-4 py-2 bg-white/60 bg-white/50 backdrop-blur-sm rounded-full text-xs text-slate-500 shadow-sm border border-white hover:bg-white transition-colors">加载历史消息 ({collapsedCount})</button>
                    </div>
                )}
                {windowedFocusMsgId !== null && (
                    <div className="flex justify-center mb-4 px-4">
                        {hasOlderHistoryWindow ? (
                            <button
                                onClick={() => extendHistoryWindow('older')}
                                className="sully-chat-history-load sully-chat-history-older px-3 py-1.5 bg-white/60 backdrop-blur-sm rounded-full text-[11px] text-slate-500 shadow-sm border border-white hover:bg-white transition-colors"
                            >
                                向上滑继续看更早消息
                            </button>
                        ) : (
                            <span className="text-[11px] text-slate-400">已到最早一条消息</span>
                        )}
                    </div>
                )}

                <ChatMessageRows
                    messages={renderedMessages}
                    charId={char.id}
                    locationMessageId={locationMessageId}
                    hideToolTrace={!!osTheme.chatHideToolTrace}
                    flashMsgId={flashMsgId}
                    animatingIds={animatingIds}
                    setAnimatingIds={setAnimatingIds}
                    handoverIds={streamPreviewHandoverIdsRef.current}
                    selectedMsgIds={selectedMsgIds}
                    selectedThinkingMsgIds={selectedThinkingMsgIds}
                    showingTargetIds={showingTargetIds}
                    voiceDataMap={voiceDataMap}
                    voiceLoadingIds={voiceLoading}
                    playingMsgId={playingMsgId}
                    sendProgress={sendProgress}
                    translationEnabled={translationEnabled}
                    activeTheme={activeTheme}
                    charAvatar={char.avatar}
                    onOpenCharacterProfile={openCharacterProfile}
                    charName={char.name}
                    userAvatar={userProfile.perCharAvatars?.[char.id] || userProfile.avatar}
                    onMediaLoad={handleMessageMediaLoad}
                    moduleAlign={mergedFineTune.chatModuleAlign || 'center'}
                    onLongPress={handleMessageLongPress}
                    onReply={handleQuickReply}
                    selectionMode={selectionMode}
                    onToggleSelect={toggleMessageSelection}
                    onToggleThinkingSelect={toggleThinkingSelection}
                    translationExpanded={translationExpanded}
                    translationStyle={translationStyle}
                    onTranslateToggle={handleTranslateToggle}
                    onPlayVoice={onPlayVoiceStable}
                    avatarShape={osTheme.chatAvatarShape}
                    avatarSize={osTheme.chatAvatarSize}
                    avatarMode={osTheme.chatAvatarMode}
                    bubbleVariant={osTheme.chatBubbleStyle}
                    messageSpacing={osTheme.chatMessageSpacing}
                    showTimestamp={osTheme.chatShowTimestamp}
                    timestampPosition={osTheme.chatTimestampPosition}
                    avatarPlacement={mergedFineTune.chatAvatarPlacement}
                    offlineConfig={char.offlineConfig}
                    onMcdSendCart={handleMcdSendCart}
                    onMcdCandidate={handleMcdCandidate}
                    onResolveTransfer={handleResolveTransfer}
                    onResolveLifeRecord={handleResolveLifeRecord}
                    onOpenCollaborationFile={handleOpenCollaborationFile}
                    onRestoreLibraryCard={restoreLibraryCard}
                    thinkingChainOptions={thinkingChainOptions}
                />
                {windowedFocusMsgId !== null && (
                    <div className="flex justify-center mt-2 mb-4 px-4">
                        {hasNewerHistoryWindow ? (
                            <button
                                onClick={() => extendHistoryWindow('newer')}
                                className="sully-chat-history-load sully-chat-history-newer px-3 py-1.5 bg-white/60 backdrop-blur-sm rounded-full text-[11px] text-slate-500 shadow-sm border border-white hover:bg-white transition-colors"
                            >
                                向下滑继续看较新消息
                            </button>
                        ) : (
                            <span className="text-[11px] text-slate-400">已到当前最新消息</span>
                        )}
                    </div>
                )}

                {/* 渠道确实发送 reasoning 增量时，先用正式心象卡实时展示；落库后同帧交给正式消息。 */}
                {streamingThinking && !selectionMode && (
                    <div className="group flex items-end justify-start relative px-3 mb-1.5 animate-fade-in">
                        <div className="relative max-w-[72%] min-w-0 ml-12">
                            <ThinkingChainBlock
                                chain={streamingThinking}
                                styleId={thinkingChainOptions.styleId}
                                customColors={thinkingChainOptions.customColors}
                                onOpenSettings={thinkingChainOptions.onOpenSettings}
                            />
                        </div>
                    </div>
                )}

                {/* 流式预览直接复用正式 MessageItem：气泡变体、主题背景图/装饰、头像框、
                    grouped/every_message、消息间距、时间戳、Markdown 与所有自定义 CSS 天然一致。
                    整轮落库完成后一起交接，已登记接棒 id 的正式消息首帧不再重播 fade-in。 */}
                {streamingBubbles.length > 0 && !selectionMode && (
                    <>
                        {streamingBubbles.map((bubble, i) => (
                            <div key={`stream-preview-${i}`} data-stream-preview={i} className="transition-all duration-300">
                                <MessageItem
                                    msg={{
                                        id: -(i + 1),
                                        charId: char.id,
                                        role: 'assistant',
                                        type: 'text',
                                        content: bubble,
                                        timestamp: Date.now(),
                                    }}
                                    isFirstInGroup={i === 0}
                                    isLastInGroup={i === streamingBubbles.length - 1}
                                    activeTheme={activeTheme}
                                    charAvatar={char.avatar}
                                    onOpenCharacterProfile={openCharacterProfile}
                                    charName={char.name}
                                    userAvatar={userProfile.perCharAvatars?.[char.id] || userProfile.avatar}
                                    onLongPress={() => {}}
                                    onReply={() => {}}
                                    selectionMode={false}
                                    isSelected={false}
                                    onToggleSelect={() => {}}
                                    avatarShape={osTheme.chatAvatarShape}
                                    avatarSize={osTheme.chatAvatarSize}
                                    avatarMode={osTheme.chatAvatarMode}
                                    bubbleVariant={osTheme.chatBubbleStyle}
                                    messageSpacing={osTheme.chatMessageSpacing}
                                    showTimestamp={osTheme.chatShowTimestamp}
                                    timestampPosition={osTheme.chatTimestampPosition}
                                    avatarPlacement={mergedFineTune.chatAvatarPlacement}
                                    startsTimeSegment={i === 0 && startsNewTimeSegment(lastNonSystemRenderedMessage, { timestamp: Date.now() }, segmentByDay)}
                                    startsDay={i === 0 && startsNewTimeSegment(lastNonSystemRenderedMessage, { timestamp: Date.now() }, true)}
                                    thinkingChainOptions={thinkingChainOptions}
                                />
                            </div>
                        ))}
                    </>
                )}
                {/* instantChatPending：这一轮在云端跑，本机可以关页面，指示灯靠落盘记录活着。 */}
                {(isTyping || instantChatPending || recallStatus || searchStatus || diaryStatus) && !selectionMode && (
                    <div className="flex items-end gap-3 px-3 mb-6 animate-fade-in">
                        <button type="button" onClick={openCharacterProfile} aria-label={`查看${char.name}的角色名片`} className="shrink-0"><TokenImg value={char.avatar} className={chatPendingAvatarClass} /></button>
                        <div className="bg-white px-4 py-3 rounded-2xl shadow-sm">
                            {inboxStatus ? (
                                <div role="status" className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                                    <span className="h-3 w-3 shrink-0 rounded-full border-2 border-slate-300 border-t-slate-500 animate-spin" aria-hidden="true" />
                                    {inboxStatus}
                                </div>
                            ) : searchStatus ? (
                                <div className="flex items-center gap-2 text-xs text-emerald-500 font-medium">
                                    <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                    🔍 {searchStatus}
                                </div>
                            ) : recallStatus ? (
                                <div className="flex items-center gap-2 text-xs text-indigo-500 font-medium">
                                    <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                    {recallStatus}
                                </div>
                            ) : diaryStatus ? (
                                <div className="flex items-center gap-2 text-xs text-amber-600 font-medium">
                                    <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                    📖 {diaryStatus}
                                </div>
                            ) : (
                                <div className="flex gap-1"><div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></div><div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-75"></div><div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-150"></div></div>
                            )}
                        </div>
                    </div>
                )}
                </ChatSubtitleLayer>
            </div>

            <div className="relative z-40" ref={offlineBallAnchorRef}>
                {mcdActivated && (
                    <div className="flex items-center justify-between px-4 py-1.5 bg-yellow-50 border-b border-yellow-200 text-xs">
                        <div className="flex items-center gap-1.5 text-yellow-700 font-bold">
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse"/>
                            🍔 麦请求进行中
                        </div>
                        <button
                          onClick={() => handleSendText(MCD_DEACTIVATE_TRIGGER, 'text', { mcdDeactivate: true })}
                          className="px-2.5 py-0.5 bg-yellow-200/80 text-yellow-800 rounded-full text-[11px] font-bold active:scale-95"
                        >
                          结束
                        </button>
                    </div>
                )}
                {luckinActivated && (
                    <div className="flex items-center justify-between px-4 py-1.5 bg-[#eef3fa]/95 backdrop-blur-sm border-b border-[#0B1F3A]/15 text-[#0B1F3A] text-xs">
                        <div className="flex items-center gap-1.5 text-[#0B1F3A] font-bold">
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#C6A15B] animate-pulse"/>
                            🦌 瑞一杯进行中
                            {luckinChatRef.current?.cityName && <span className="font-normal text-[#0B1F3A]/60">· {luckinChatRef.current.cityName}</span>}
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setShowLuckinHelp(true)}
                              title="瑞一杯怎么用"
                              className="w-5 h-5 flex items-center justify-center bg-[#0B1F3A]/10 text-[#0B1F3A] rounded-full text-[11px] font-bold active:scale-95"
                            >
                              ?
                            </button>
                            <button
                              onClick={() => setShowLuckinLoc(true)}
                              className="px-2.5 py-0.5 bg-[#0B1F3A]/10 text-[#0B1F3A] rounded-full text-[11px] font-bold active:scale-95"
                            >
                              📍 改定位
                            </button>
                            <button
                              onClick={deactivateLuckin}
                              className="px-2.5 py-0.5 bg-[#0B1F3A]/10 text-[#0B1F3A] rounded-full text-[11px] font-bold active:scale-95"
                            >
                              结束
                            </button>
                        </div>
                    </div>
                )}
                {replyTarget && (
                    <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                        {/* 引用的是图片 / 表情时这里显示占位符，跟落库的快照同一口径 */}
                        <div className="flex items-center gap-2 truncate"><span className="font-bold text-slate-700">正在回复:</span><span className="truncate max-w-[200px]">{buildReplySnapshotContent(replyTarget)}</span></div>
                        <button onClick={() => setReplyTarget(null)} className="p-1 text-slate-400 hover:text-slate-600">×</button>
                    </div>
                )}

                {/* 开关写着「已开启」、这一轮却在本地生成时，把原因说给用户听 */}
                <InstantChatRouteNotice charId={activeCharacterId} />

                {/* 续答没有新的用户气泡，才在输入栏上沿显示同一个紧凑状态。 */}
                {!selectionMode && !sendProgressInList && sendProgress && !['accepted', 'cancelled'].includes(sendProgress.phase) &&
                    <div className="text-right px-4 text-[10px] text-slate-400"><ChatSendProgress phase={sendProgress.phase} /></div>}

                <ChatInputArea
                    compactHome={!!homePhone}
                    awayMessageOn={!!char?.awayMessage?.enabled}
                    offlineModeEnabled={!!char && isOfflineEnabled(char.offlineConfig)}
                    offlineInputMode={offlineInputMode}
                    input={draft} setInput={handleInputChange}
                    isTyping={isTyping || instantChatPending} selectionMode={selectionMode}
                    showPanel={showPanel} setShowPanel={setShowPanel}
                    onSend={handleSendCallback}
                    voiceConfig={apiConfig}
                    onToggleVoice={toggleVoicePanel}
                    voiceInMenuOnly={inputPreferences.voiceInMenuOnly}
                    onSendVoice={sendVoice}
                    onGenerate={handleManualTrigger}
                    sendButtonGenerates={inputPreferences.sendButtonGenerates}
                    enterToSend={inputPreferences.enterToSend}
                    autoReplyEnabled={inputPreferences.autoReply}
                    autoReplySeconds={autoReply.seconds}
                    onCancelAutoReply={autoReply.cancel}
                    onInputFocusChange={autoReply.onInputFocusChange}
                    onDeleteSelected={handleBatchDelete}
                    onForwardSelected={handleForwardSelected}
                    onFavoriteSelected={handleFavoriteSelected}
                    favoriteSelectedCount={messages.filter(message => message.charId === char?.id && selectedMsgIds.has(message.id)).length}
                    selectedCount={selectedMsgIds.size + Array.from(selectedThinkingMsgIds).filter(id => !selectedMsgIds.has(id)).length}
                    emojis={filteredEmojis}
                    emojiSuggestionsEnabled={inputPreferences.emojiSuggestions}
                    suggestionEmojis={pickerEmojis}
                    onManageEmojis={()=>setStickerManager({})}
                    fullEmojiLibrary={emojis}
                    onRemoveInvalidEmojis={async items => {
                        const count = await DB.deleteScannedEmojis(items);
                        if (count) {
                            markEmojiLibraryChanged();
                            await loadEmojiData();
                        }
                        return count;
                    }}
                    characters={characters} activeCharacterId={activeCharacterId}
                    onCharSelect={handleCharSelectCallback}
                    unreadMessages={unreadMessages}
                    customThemes={customThemes} onUpdateTheme={(id) => updateCharacter(char.id, { bubbleStyle: id })}
                    onRemoveTheme={removeCustomTheme} activeThemeId={currentThemeId}
                    onPanelAction={handlePanelAction}
                    // 「相册」现在图和视频共用一个入口：handleMediaSelect 先认类型再分流
                    onImageSelect={handleMediaSelect}
                    videoEnabled
                    isSummarizing={isSummarizing}
                    categories={visibleCategories}
                    activeCategory={activeCategory}
                    onReroll={handleReroll}
                    canReroll={canReroll}
                    mcdConfigured={mcdConfiguredFlag}
                    mcdActivated={mcdActivated}
                    luckinConfigured={luckinConfiguredFlag}
                    luckinActivated={luckinActivated}
                    htmlModeEnabled={!!(char as any).htmlModeEnabled}
                    showThinkingChain={!!(char as any).showThinkingChain}
                    inputStyle={osTheme.chatInputStyle}
                    sendButtonStyle={osTheme.chatSendButtonStyle}
                    chromeStyle={osTheme.chatChromeStyle}
                    acnh={acnh}
                />
            </div>
            </div>
            {/* .sully-chat-root 仅包裹聊天舞台；系统弹窗、迷你应用与底部面板挂载在舞台外，避免白框顶层颜色/字体规则向表单和对话框继承。 */}

            {/* 线下模式 · 输入模式悬浮球（对话 / 旁白）：点一下切换，吸附在底栏右上角外侧 */}
            {char && isOfflineEnabled(char.offlineConfig) && (
                <OfflineInputBall
                    anchorRef={offlineBallAnchorRef}
                    mode={offlineInputMode}
                    onToggle={() => {
                        setOfflineInputMode(offlineInputMode === 'dialogue' ? 'narration' : 'dialogue');
                        trackEvent('切换线下输入模式');
                    }}
                />
            )}

            {/* 线下模式 · 手机道具：可拖动悬浮球 + 悬浮手机弹窗（弹窗打开时球淡出） */}
            {char && isOfflineEnabled(char.offlineConfig) && (
                <>
                    <OfflinePhoneBall
                        holder={phoneHolder}
                        hidden={phonePanelOpen}
                        onOpen={() => { if (phoneHolder !== 'none') setPhonePanelOpen(true); }}
                        onPickHolder={(next) => {
                            setPhoneHolder(next);
                            writePhoneHolder(char.id, next);
                        }}
                    />
                    <OfflinePhonePanel
                        open={phonePanelOpen}
                        holder={phoneHolder}
                        charId={char.id}
                        charName={char.name}
                        userName={userProfile.name || '用户'}
                        subApi={resolveSubApiSlot(apiConfig) || undefined}
                        char={char}
                        user={userProfile}
                        charTimeZone={resolveCharTimeZone(char)}
                        onClose={() => setPhonePanelOpen(false)}
                    />
                </>
            )}

            {/* 记忆整理结果 — 弹窗（高级感） */}
            {memoryPalaceResult && (
                <div
                    className="absolute inset-0 z-[200] flex items-center justify-center p-4 animate-fade-in"
                    style={{
                        pointerEvents: 'all',
                        background: 'rgba(15,23,42,0.55)',
                    }}
                    onClick={() => setMemoryPalaceResult(null)}
                >
                    <div
                        className="w-full max-w-sm max-h-[82vh] overflow-hidden flex flex-col relative text-slate-800"
                        style={{
                            background: 'linear-gradient(160deg, #ffffff 0%, #f8fafc 100%)',
                            borderRadius: 28,
                            border: '1px solid rgba(148,163,184,0.18)',
                            boxShadow: '0 20px 50px -20px rgba(15,23,42,0.35)',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            className="absolute top-0 left-0 right-0 h-[2px] pointer-events-none"
                            style={{ background: 'linear-gradient(90deg, transparent, #6366f1, #a5b4fc, #6366f1, transparent)' }}
                        />
                        <div className="px-6 pt-7 pb-4 text-center">
                            <div
                                className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-3"
                                style={{
                                    background: 'linear-gradient(135deg, rgba(99,102,241,0.12), rgba(129,140,248,0.06))',
                                    border: '1px solid rgba(99,102,241,0.15)',
                                }}
                            >
                                <span style={{ fontSize: 26 }}>🗂️</span>
                            </div>
                            <div className="text-[10px] tracking-[0.25em] uppercase font-semibold" style={{ color: '#6366f1' }}>Memory Palace</div>
                            <p className="text-[17px] font-bold mt-1" style={{ color: '#0f172a' }}>记忆整理完成</p>
                            <p className="text-[11px] text-slate-400 mt-1">
                                新增 {memoryPalaceResult.stored} 条 · 去重跳过 {memoryPalaceResult.skipped} 条
                                {memoryPalaceResult.batches.length > 1 && ` · ${memoryPalaceResult.batches.length} 批`}
                            </p>
                            {memoryPalaceResult.batches.some(b => !b.ok) && (
                                <p className="text-[10px] text-red-500 mt-1">
                                    {memoryPalaceResult.batches.filter(b => !b.ok).map(b => `batch ${b.index} 失败`).join(', ')}
                                </p>
                            )}
                        </div>
                        <div className="flex-1 overflow-y-auto px-5 pb-4 space-y-2 no-scrollbar">
                            {memoryPalaceResult.memories.map((m, i) => {
                                const roomMeta: Record<string, { label: string; color: string }> = {
                                    living_room: { label: '客厅', color: '#f59e0b' },
                                    bedroom: { label: '卧室', color: '#8b5cf6' },
                                    study: { label: '书房', color: '#0ea5e9' },
                                    user_room: { label: '用户房间', color: '#ec4899' },
                                    self_room: { label: '自我房间', color: '#10b981' },
                                    attic: { label: '阁楼', color: '#6366f1' },
                                    windowsill: { label: '窗台', color: '#14b8a6' },
                                };
                                const meta = roomMeta[m.room] || { label: m.room, color: '#64748b' };
                                const roomLabel = getRoomLabel(m.room as any, userProfile?.name) || meta.label;
                                return (
                                    <div
                                        key={i}
                                        className="p-3 rounded-2xl"
                                        style={{
                                            background: 'rgba(255,255,255,0.75)',
                                            border: `1px solid ${meta.color}22`,
                                            boxShadow: `0 2px 8px ${meta.color}14, inset 0 1px 0 rgba(255,255,255,0.8)`,
                                        }}
                                    >
                                        <div className="flex items-center gap-2 mb-1.5">
                                            <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                                                style={{ background: `${meta.color}18`, color: meta.color }}
                                            >
                                                {roomLabel}
                                            </span>
                                            <span className="text-[10px] text-slate-400">{m.mood}</span>
                                            <span className="text-[10px] font-bold ml-auto" style={{ color: '#f59e0b' }}>{'★'.repeat(Math.min(m.importance, 5))}</span>
                                        </div>
                                        <p className="text-[12px] text-slate-700 leading-relaxed">{m.content}</p>
                                        {m.tags.length > 0 && (
                                            <div className="flex gap-1 mt-2 flex-wrap">
                                                {m.tags.map((t, j) => (
                                                    <span key={j} className="text-[9px] px-1.5 py-0.5 rounded-full"
                                                        style={{ background: 'rgba(148,163,184,0.15)', color: '#64748b' }}
                                                    >{t}</span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            {memoryPalaceResult.memories.length === 0 && (
                                <p className="text-center text-xs text-slate-400 py-4">本次未提取到新记忆</p>
                            )}
                        </div>
                        <div className="px-6 pb-6 pt-2">
                            <button
                                onClick={() => setMemoryPalaceResult(null)}
                                className="w-full py-3 text-white text-[13px] font-bold rounded-2xl active:scale-[0.98] transition-transform"
                                style={{
                                    background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                                    boxShadow: '0 6px 18px -6px rgba(79,70,229,0.5)',
                                }}
                            >
                                确认
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showHistoryCleanup && <ChatHistoryCleanupModal key={`history-cleanup:${char.id}`} character={char} onClose={() => setShowHistoryCleanup(false)} onDeleted={handleHistoryCleanupDone} />}
            {stickerManager && <StickerLibrary key={`sticker-library-${char.id}`} emojis={emojis} groups={categories} characters={characters} characterId={char.id}
                api={apiConfig} startImport={stickerManager.startImport} onClose={()=>setStickerManager(null)}
                characterGroups={characterGroups}
                onVision={async(id,enabled)=>{await updateCharacter(id,{stickerVision:enabled});}}
                onChange={async()=>{await loadEmojiData();markEmojiLibraryChanged();}}/>}
            {emojiExport && <EmojiExportDialog {...emojiExport} groups={categories} onClose={() => setEmojiExport(null)} />}
            <ConfirmDialog isOpen={linkCardQuestion !== null}
                title={linkCardQuestion === 'xhsCards' ? '小红书链接解析' : '分享链接解析'}
                message="检测到分享链接，要关闭自动转卡片吗？关闭后，本条及之后的链接会按原文发送，方便角色用你配置的 MCP 读取。保留卡片也会带上原链接。两类解析可在加号 → 设置中分别调整。"
                confirmText="关闭，发送原文" cancelText="保留卡片"
                onConfirm={() => answerLinkCard(false)} onCancel={() => answerLinkCard(true)} />
            {recordManagerOpen && char && <ChatRecordManager owner={{ id: char.id }} name={char.name} onClose={() => setRecordManagerOpen(false)} onImported={() => { void reloadMessages(visibleCountRef.current); }} />}
            {confirmDialog}
            {showSelfHarmNotice && <SelfHarmNoticeCard onClose={() => { dismissSelfHarmNotice(); setShowSelfHarmNotice(false); }} />}
            <ChatModals
                compactHome={!!homePhone}
                modalType={modalType} setModalType={setModalType}
                transferAmt={transferAmt} setTransferAmt={setTransferAmt}
                transferNote={transferNote} setTransferNote={setTransferNote}
                settingsContextLimit={settingsContextLimit} setSettingsContextLimit={setSettingsContextLimit}
                settingsContextRangeMode={settingsContextRangeMode} setSettingsContextRangeMode={setSettingsContextRangeMode}
                settingsHideSysLogs={settingsHideSysLogs} setSettingsHideSysLogs={setSettingsHideSysLogs}
                preserveContext={preserveContext} setPreserveContext={setPreserveContext}
                settingsInputPreferences={settingsInputPreferences} setSettingsInputPreferences={setSettingsInputPreferences}
                contextSuiteAnyEnabled={contextSuiteAnyEnabled}
                contextSuiteAllEnabled={contextSuiteAllEnabled}
                onToggleContextSuite={handleToggleContextSuite}
                editContent={editContent} setEditContent={setEditContent}
                archivePrompts={archivePrompts} selectedPromptId={selectedPromptId} setSelectedPromptId={(id: string) => {
                    setSelectedPromptId(id);
                    // 同步写 localStorage，让 palace extraction 的风格追加能读到最新选择
                    try { localStorage.setItem('chat_active_archive_prompt_id', id); } catch {}
                }}
                editingPrompt={editingPrompt} setEditingPrompt={setEditingPrompt} isSummarizing={isSummarizing} archiveProgress={archiveProgress}
                selectedMessage={selectedMessage} selectedEmoji={selectedEmoji} activeCharacter={char} messages={messages}
                allHistoryMessages={allHistoryMessages}
                historyLoaded={historyLoadedFor === char.id}
                onWaterlineSaved={() => {
                    markAmsgStateDirty({ char, userProfile, groups, realtimeConfig }, 'invalidate');
                    if (activeCharIdRef.current !== char.id) return;
                    setModalType('chat-settings');
                    addToast('水位线已校准，后续整理从选中消息的下一条开始。', 'success');
                }}
                contextRangeSnapshot={historyContextRange}

                newCategoryName={newCategoryName} setNewCategoryName={setNewCategoryName} onAddCategory={handleAddCategory}
                newEmojiName={newEmojiName} setNewEmojiName={setNewEmojiName} onRenameEmoji={handleRenameEmoji}
                selectedCategory={selectedCategory}

                onTransfer={() => { if(parseFloat(transferAmt) > 0) handleSendText(`[转账]`, 'transfer', { amount: transferAmt, note: transferNote.trim() || undefined, status: 'pending' }); setTransferNote(''); setModalType('none'); }}
                onSaveSettings={saveSettings}
                onOpenHistoryCleanup={() => { setModalType('none'); setShowHistoryCleanup(true); }} onArchive={handleFullArchive}
                onCreatePrompt={createNewPrompt} onEditPrompt={editSelectedPrompt} onSavePrompt={handleSavePrompt} onDeletePrompt={handleDeletePrompt}
                onSetHistoryStart={handleSetHistoryStart} onRestoreAdaptiveContext={restoreAdaptiveContext} onJumpToMessageInChat={handleJumpToMessageInChat} onEnterSelectionMode={handleEnterSelectionMode}
                onReplyMessage={handleReplyMessage} onEditMessageStart={() => { if (selectedMessage) { setEditContent(selectedMessage.content); setModalType('edit-message'); } }}
                onConfirmEditMessage={confirmEditMessage} onDeleteMessage={handleDeleteMessage} onRecallMessage={handleRecallMessage} onCopyMessage={handleCopyMessage} onCalibrateTurn={() => openCalibration()} onDeleteEmoji={handleDeleteEmoji} onDeleteCategory={handleDeleteCategory}
                messageFavorited={!!(selectedMessage && contentFavoriteIds.has(contentFavoriteIdForMessage(selectedMessage)))}
                onToggleMessageFavorite={selectedMessage ? () => handleToggleContentFavorite(selectedMessage) : undefined}
                onRenameCategory={handleRenameCategory} onDownloadCategory={handleDownloadCategory}
                allCharacters={characters} onSaveCategoryVisibility={handleSaveCategoryVisibility}
                translationEnabled={translationEnabled}
                onToggleTranslation={() => {
                    const next = !translationEnabled;
                    setTranslationEnabled(next);
                    localStorage.setItem(`chat_translate_enabled_${activeCharacterId}`, JSON.stringify(next));
                    markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
                    if (next) trackEvent('开启聊天翻译', { targetLang: isTranslationLangPreset(translateTargetLang) ? translateTargetLang : 'custom' });
                    if (!next) setShowingTargetIds(new Set());
                }}
                translateSourceLang={translateSourceLang}
                translateTargetLang={translateTargetLang}
                translationExpanded={translationExpanded}
                translationStyle={translationStyle}
                subtitleSettings={subtitleSettings}
                appearanceFonts={osAppearanceFonts}
                appearanceFontId={isSavedFontId(baseOsTheme?.customFont) ? baseOsTheme.customFont : undefined}
                onSetSubtitleSettings={settings => {
                    if (!activeCharacterId) return;
                    saveSubtitleSettings(activeCharacterId, settings);
                    setSubtitleSettings(settings);
                }}
                onSetTranslationMode={mode => {
                    const next = mode !== 'collapsed';
                    const style = mode === 'subtitle' ? 'subtitle' : 'bubble';
                    setTranslationExpanded(next);
                    setTranslationStyle(style);
                    localStorage.setItem(`chat_translate_style_${activeCharacterId}`, style);
                    localStorage.setItem(`chat_translate_expanded_${activeCharacterId}`, JSON.stringify(next));
                    setShowingTargetIds(new Set());
                    trackEvent('切换翻译展开模式', { enabled: next ? 'on' : 'off' });
                }}
                onSetTranslateSourceLang={(lang: string) => {
                    const next = normalizeTranslationLangLabel(lang);
                    if (!next) return;
                    setTranslateSourceLang(next);
                    localStorage.setItem(`chat_translate_source_lang_${activeCharacterId}`, next);
                    markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
                    setShowingTargetIds(new Set());
                }}
                onSetTranslateLang={(lang: string) => {
                    const next = normalizeTranslationLangLabel(lang);
                    if (!next) return;
                    setTranslateTargetLang(next);
                    localStorage.setItem(`chat_translate_lang_${activeCharacterId}`, next);
                    markAmsgStateDirty({ char, userProfile, groups, realtimeConfig });
                    setShowingTargetIds(new Set());
                }}
                xhsEnabled={!!char.xhsEnabled}
                onToggleXhs={() => updateCharacter(char.id, { xhsEnabled: !char.xhsEnabled })}
                htmlModeEnabled={!!(char as any).htmlModeEnabled}
                onToggleHtmlMode={() => updateCharacter(char.id, { htmlModeEnabled: !((char as any).htmlModeEnabled) } as any)}
                htmlModeCustomPrompt={settingsHtmlModeCustomPrompt}
                setHtmlModeCustomPrompt={setSettingsHtmlModeCustomPrompt}
                chatVoiceEnabled={!!char.chatVoiceEnabled}
                chatVoiceAutoPlay={!!char.chatVoiceAutoPlay}
                onToggleChatVoiceAutoPlay={() => updateCharacter(char.id, { chatVoiceAutoPlay: !char.chatVoiceAutoPlay })}
                chatVoiceLang={char.chatVoiceLang || ''}
                onSetChatVoiceLang={(lang: string) => updateCharacter(char.id, { chatVoiceLang: lang })}
                voiceAvailable={characterHasVoice(char, apiConfig)}
                onGenerateVoice={selectedMessage ? () => handleManualTts(selectedMessage) : undefined}
                voiceDownloadable={!!(selectedMessage?.id && voiceDataMap[selectedMessage.id])}
                voiceCollectable={!!(selectedMessage?.id && (voiceDataMap[selectedMessage.id] || parseVoiceOutput(selectedMessage.content || '').hasVoiceTag))}
                voiceFavorited={!!(selectedMessage?.id && chatFavoriteKeys.has(chatFavoriteSourceKey(selectedMessage)))}
                onToggleVoiceFavorite={selectedMessage ? () => handleToggleVoiceFavorite(selectedMessage) : undefined}
                onDownloadVoice={selectedMessage ? () => handleDownloadVoice(selectedMessage) : undefined}
                recallCaughtChance={char.recallCaughtChance}
                onSetRecallCaughtChance={(v) => updateCharacter(char.id, { recallCaughtChance: v })}
                recallOutputEnabled={!!char.recallOutputEnabled}
                onToggleRecallOutput={() => updateCharacter(char.id, { recallOutputEnabled: !char.recallOutputEnabled })}
                scheduleData={scheduleData}
                isScheduleGenerating={isScheduleGenerating}
                onScheduleEdit={handleScheduleEdit}
                onScheduleDelete={handleScheduleDelete}
                onScheduleReroll={() => generateDailySchedule(char, true)}
                onScheduleCoverChange={handleScheduleCoverChange}
                onScheduleStyleChange={handleScheduleStyleChange}
                onPlayTheater={handlePlayTheater}
                isScheduleFeatureEnabled={isScheduleFeatureOn(char)}
                onToggleScheduleFeature={handleToggleScheduleFeature}
                isMemoryPalaceEnabled={!!char.memoryPalaceEnabled}
                isVectorizing={isVectorizing}
                vectorizePendingCount={vectorizePendingCount}
                vectorizeProgress={vectorizeProgress}
                retainRecentForVectorize={retainRecentForVectorize}
                setRetainRecentForVectorize={setRetainRecentForVectorize}
                vectorizeResult={vectorizeResult}
                onForceVectorize={handleForceVectorize}
                apiPresets={apiPresets}
                onAddApiPreset={addApiPreset}
                onSaveEmotion={(config) => {
                    // EmotionSettingsPanel 已通过 updateApiConfig({ emotionApi }) 写入全局并同步全角色快照；
                    // 此处仅维护当前角色的 enabled 状态与旧字段内联镜像，避免抹去全局 emotionApi 的 presetId。
                    updateCharacter(char.id, {
                        emotionConfig: {
                            enabled: config.enabled,
                            ...(config.api && config.api.baseUrl ? { api: config.api } : {}),
                            // 情绪并入主 API：默认开；用户显式关掉才写 false。
                            inline: config.inline !== false,
                        },
                    });
                }}
                onClearBuffs={() => {
                    updateCharacter(char.id, { activeBuffs: [], buffInjection: '' });
                    addToast('情绪状态已清除', 'info');
                }}
                letterEnabled={!!char.letterConfig?.enabled}
                onToggleLetter={handleToggleLetter}
                letterTone={char.letterConfig?.tone || 'auto'}
                onSetLetterTone={handleSetLetterTone}
                onComposeLetter={handleComposeLetter}
                letterComposing={letterComposing}
             />

             {/* 来信：信封居中弹出 → 点开拆信 → 读信 / 回信（组件内部 portal 到 body） */}
             {pendingLetter && (
                 <LetterEnvelope
                     letter={pendingLetter}
                     onClose={() => setPendingLetter(null)}
                     onReply={(text) => handleLetterReply(pendingLetter, text)}
                 />
             )}

             {/* 小剧场播放器：窥视某个日程时段的角色行为演出 */}
             {theaterSlotIdx !== null && scheduleData?.charId === char.id && scheduleData.date === charDateKey && createPortal(
                <TheaterPlayer
                    character={char}
                    slot={scheduleData.slots[theaterSlotIdx] || null}
                    lines={scheduleData.slots[theaterSlotIdx]?.theater?.lines || null}
                    isGenerating={isTheaterGenerating}
                    error={theaterError}
                    onReplay={() => runTheater(theaterSlotIdx, true)}
                    onSendCard={(exposed) => handleSendTheaterCard(theaterSlotIdx, exposed)}
                    onClose={() => setTheaterSlotIdx(null)}
                />,
                document.body,
             )}

             {homePhone?<header className="home-phone-chat-header"><span className="home-phone-chat-avatar" aria-hidden="true">{char.name.slice(0,1)}</span><div><strong>{chatCharacterDisplayName(char)}</strong><small>{isTyping||instantChatPending?'正在输入…':'在家，也想给你发消息'}</small></div><button onClick={handleManualTrigger} disabled={isTyping} aria-label="让对方回复">↗</button></header>:<ChatHeader
                selectionMode={selectionMode}
                selectedCount={selectedMsgIds.size + Array.from(selectedThinkingMsgIds).filter(id => !selectedMsgIds.has(id)).length}
                onCancelSelection={() => { setSelectionMode(false); setSelectedMsgIds(new Set()); setSelectedThinkingMsgIds(new Set()); }}
                activeCharacter={char}
                isTyping={isTyping || instantChatPending}
                isSummarizing={isSummarizing}
                isEmotionEvaluating={emotionStatus === 'evaluating'}
                isMemoryPalaceProcessing={!!memoryPalaceStatus}
                memoryPalaceStatusText={memoryPalaceStatus}
                lastTokenUsage={lastTokenUsage}
                tokenBreakdown={tokenBreakdown}
                onClose={() => setView('list')}
                onTriggerAI={handleManualTrigger}
                triggerIcon={isTyping || instantChatPending ? 'stop' : 'lightning'}
                hideTrigger={inputPreferences.sendButtonGenerates}
                onShowCharsPanel={() => setShowPanel('chars')}
                onDeleteBuff={(buffId) => {
                    const currentBuffs = char.activeBuffs || [];
                    const newBuffs = currentBuffs.filter(b => b.id !== buffId);
                    const newInjection = '';
                    updateCharacter(char.id, { activeBuffs: newBuffs, buffInjection: newInjection });
                    addToast('已删除该情绪状态', 'info');
                }}
                headerStyle={osTheme.chatHeaderStyle}
                avatarShape={osTheme.chatAvatarShape}
                headerAlign={osTheme.chatHeaderAlign}
                headerDensity={osTheme.chatHeaderDensity}
                statusStyle={osTheme.chatStatusStyle}
                chromeStyle={osTheme.chatChromeStyle}
                hideBuffs={osTheme.chatHideHeaderBuffs}
                acnh={acnh}
             />}

            {/* 认知消化结果弹窗 — 全屏玻璃拟态 */}
            {lastDigestResult && (() => {
                const r = lastDigestResult;
                const groups: Array<{
                    key: string;
                    label: string;
                    icon: string;
                    accent: string;       // base hue for chip/dot
                    items: Array<{ content: string; sub?: string }>;
                }> = [];
                if (r.resolved.length) groups.push({ key: 'resolved', label: '困惑化解', icon: '🕊️', accent: '#10b981', items: r.resolved.map(e => ({ content: e.content })) });
                if (r.deepened.length) groups.push({ key: 'deepened', label: '创伤加深', icon: '💢', accent: '#f43f5e', items: r.deepened.map(e => ({ content: e.content })) });
                if (r.internalized.length) groups.push({ key: 'internalized', label: '知识内化', icon: '🪞', accent: '#8b5cf6', items: r.internalized.map(e => ({ content: e.content })) });
                if (r.selfInsights.length) groups.push({ key: 'insights', label: '自我领悟', icon: '💡', accent: '#f59e0b', items: r.selfInsights.map(t => ({ content: t })) });
                if (r.selfConfused.length) groups.push({ key: 'confused', label: '新的自我困惑', icon: '🌀', accent: '#6366f1', items: r.selfConfused.map(e => ({ content: e.content })) });
                if (r.synthesizedUser.length) groups.push({ key: 'synth', label: '用户认知整合', icon: '👤', accent: '#0ea5e9', items: r.synthesizedUser.map(e => ({ content: e.content, sub: e.category })) });
                if (r.worries?.length) groups.push({ key: 'worries', label: '回看引发的担忧', icon: '😟', accent: '#f97316', items: r.worries.map(e => ({ content: e.content })) });
                if (r.aspirations?.length) groups.push({ key: 'aspirations', label: '新的期盼', icon: '🌟', accent: '#eab308', items: r.aspirations.map(e => ({ content: e.content })) });
                if (r.distilled?.length) groups.push({ key: 'distilled', label: '沉淀到门牌', icon: '🚪', accent: '#a855f7', items: r.distilled.map(e => ({ content: e.content })) });
                if (r.fulfilled.length) groups.push({ key: 'fulfilled', label: '期盼实现', icon: '✨', accent: '#22c55e', items: r.fulfilled.map(e => ({ content: e.content })) });
                if (r.disappointed.length) groups.push({ key: 'disappointed', label: '期盼落空', icon: '🍂', accent: '#94a3b8', items: r.disappointed.map(e => ({ content: e.content })) });
                if (r.faded.length) groups.push({ key: 'faded', label: '淡忘', icon: '🌫️', accent: '#cbd5e1', items: r.faded.map(e => ({ content: e.content })) });
                if (groups.length === 0) return null;
                return (
                    <div
                        className="absolute inset-0 z-[200] flex items-center justify-center p-4 animate-fade-in"
                        style={{
                            background: 'radial-gradient(ellipse at top, rgba(16,185,129,0.18), rgba(0,0,0,0.55))',
                            backdropFilter: 'blur(10px)',
                            WebkitBackdropFilter: 'blur(10px)',
                        }}
                        onClick={() => setLastDigestResult(null)}
                    >
                        <div
                            className="w-full max-w-sm max-h-[85vh] overflow-hidden flex flex-col relative text-slate-800"
                            style={{
                                background: 'linear-gradient(160deg, rgba(255,255,255,0.98) 0%, rgba(240,253,250,0.96) 100%)',
                                borderRadius: 28,
                                border: '1px solid rgba(255,255,255,0.7)',
                                boxShadow: '0 30px 80px -20px rgba(16,185,129,0.35), 0 10px 40px rgba(0,0,0,0.15), inset 0 1px 0 rgba(255,255,255,0.9)',
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* 顶部光晕条 */}
                            <div
                                className="absolute top-0 left-0 right-0 h-1 pointer-events-none"
                                style={{ background: 'linear-gradient(90deg, transparent, #10b981, #6ee7b7, #10b981, transparent)' }}
                            />
                            {/* 头部 */}
                            <div className="px-6 pt-7 pb-4 text-center">
                                <div
                                    className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-3"
                                    style={{
                                        background: 'linear-gradient(135deg, rgba(16,185,129,0.15), rgba(52,211,153,0.08))',
                                        boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.9), 0 4px 16px rgba(16,185,129,0.2)',
                                    }}
                                >
                                    <span style={{ fontSize: 28 }}>🧠</span>
                                </div>
                                <div className="text-[11px] tracking-[0.2em] uppercase font-semibold" style={{ color: '#059669' }}>Cognitive Digest</div>
                                <div className="text-[17px] font-bold mt-1" style={{ color: '#0f172a' }}>{char.name} 完成了一次认知消化</div>
                                <div className="text-[11px] text-slate-400 mt-1">内心整理 · {groups.reduce((s, g) => s + g.items.length, 0)} 项变化</div>
                            </div>

                            {/* 内容列表 */}
                            <div className="flex-1 overflow-y-auto px-5 pb-4 space-y-3 no-scrollbar">
                                {groups.map(g => (
                                    <div key={g.key}
                                        className="rounded-2xl overflow-hidden"
                                        style={{
                                            background: 'rgba(255,255,255,0.7)',
                                            border: `1px solid ${g.accent}22`,
                                            boxShadow: `0 2px 8px ${g.accent}14, inset 0 1px 0 rgba(255,255,255,0.8)`,
                                        }}
                                    >
                                        <div className="px-4 py-2.5 flex items-center gap-2"
                                            style={{ background: `linear-gradient(90deg, ${g.accent}18, transparent)` }}
                                        >
                                            <span style={{ fontSize: 14 }}>{g.icon}</span>
                                            <span className="text-[12px] font-bold" style={{ color: g.accent }}>{g.label}</span>
                                            <span className="text-[10px] font-bold ml-auto px-1.5 py-0.5 rounded-full"
                                                style={{ background: `${g.accent}22`, color: g.accent }}
                                            >{g.items.length}</span>
                                        </div>
                                        <div className="px-4 py-2 space-y-1.5">
                                            {g.items.slice(0, 3).map((it, i) => (
                                                <div key={i} className="text-[12px] leading-relaxed text-slate-700 flex gap-2">
                                                    <span className="shrink-0 mt-[7px] w-1 h-1 rounded-full" style={{ background: g.accent }} />
                                                    <span className="flex-1">
                                                        {it.sub && <span className="text-[10px] font-semibold mr-1.5 px-1.5 py-0.5 rounded" style={{ background: `${g.accent}18`, color: g.accent }}>{it.sub}</span>}
                                                        <span>{it.content.length > 80 ? it.content.slice(0, 80) + '…' : it.content}</span>
                                                    </span>
                                                </div>
                                            ))}
                                            {g.items.length > 3 && (
                                                <div className="text-[10px] text-slate-400 pl-3">还有 {g.items.length - 3} 条…</div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* 确认按钮 */}
                            <div className="px-6 pb-6 pt-2">
                                <button
                                    onClick={() => setLastDigestResult(null)}
                                    className="w-full py-3 text-white text-[13px] font-bold rounded-2xl active:scale-[0.98] transition-transform"
                                    style={{
                                        background: 'linear-gradient(135deg, #10b981, #059669)',
                                        boxShadow: '0 8px 24px -4px rgba(16,185,129,0.45), inset 0 1px 0 rgba(255,255,255,0.25)',
                                    }}
                                >
                                    放入心里
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}


            {/* 主动消息 2.0（云端 worker 定时任务）Settings Modal */}
            {char && (
                <ActiveMsg2SettingsModal
                    isOpen={showActiveMsg2Modal}
                    onClose={() => setShowActiveMsg2Modal(false)}
                    char={char}
                    apiConfig={apiConfig}
                    userProfile={userProfile}
                    groups={groups}
                    realtimeConfig={realtimeConfig}
                    // updater 形态：merge 在 setCharacters 的函数式 updater 里发生，
                    // 拿到的 prev 是最新排队后的状态，不会被面板的渲染时快照盖掉
                    // （角色在聊天里用工具排的任务就是这么丢的）。
                    onSave={(updater) => updateCharacter(char.id, (prev) => ({
                        activeMsg2Config: updater(prev.activeMsg2Config),
                    }))}
                    addToast={addToast}
                />
            )}

            {/* 位置分享 Modal — 入口：聊天加号面板「定位」按钮 */}
            {showLocationPicker && char && (
                <LocationPickerModal
                    realtimeConfig={realtimeConfig}
                    onClose={() => setShowLocationPicker(false)}
                    onSend={(name, desc, source, lat, lng) => {
                        const meta: any = { name, desc, source };
                        if (source === 'real' && lat != null && lng != null) {
                            meta.lat = lat;
                            meta.lng = lng;
                        }
                        handleSendText(name, 'location_card', meta);
                    }}
                />
            )}

            {char && (
                <AwayMessageSettingsModal
                    isOpen={showAwayMessageModal}
                    onClose={() => setShowAwayMessageModal(false)}
                    char={char}
                    onSave={(next) => {
                        const prev = char.awayMessage;
                        updateCharacter(char.id, { awayMessage: next });
                        // 关掉、改了等待时长或勿扰时段：云端那条按旧设置排的作废，对方下次开口时按新设置重建。
                        const quietChanged = JSON.stringify(prev?.quietHours ?? null) !== JSON.stringify(next.quietHours ?? null);
                        if (prev?.enabled && (!next.enabled || prev.delayMinutes !== next.delayMinutes || quietChanged)) {
                            void cancelCloudAwayTasks(char, updateCharacter);
                        }
                    }}
                />
            )}

            {/* 思考链设置 Modal — 入口：聊天加号面板「展示思考」按钮长按 / 思考链卡片右上齿轮 */}
            {char && (
                <ThinkingChainSettingsModal
                    key={char.id}
                    isOpen={showThinkingChainModal}
                    onClose={() => setShowThinkingChainModal(false)}
                    translationApi={apiConfig.thinkingTranslationApi}
                    dialogueApi={resolveDialogueApi(apiConfig, char)}
                    apiPresets={apiPresets}
                    onChangeTranslationApi={next => updateApiConfig({ thinkingTranslationApi: next ?? undefined })}
                    onAddApiPreset={(name, config) => addApiPreset(name, config, '心象翻译')}
                    character={char}
                    sharedPrompt={userProfile.thinkingChainPrompt}
                    onChangeCharacter={patch => updateCharacter(char.id, patch)}
                    onChangeSharedPrompt={patch => updateUserProfile(prev => ({
                        thinkingChainPrompt: { ...prev.thinkingChainPrompt, ...patch },
                    }))}
                />
            )}

            {/* 线下模式设置 Modal — 入口：加号面板「线下模式」长按 */}
            {char && (
                <OfflineSettingsModal
                    isOpen={offlineSettingsOpen}
                    onClose={() => setOfflineSettingsOpen(false)}
                    value={normalizeOfflineConfig(char.offlineConfig)}
                    onChange={(next) => {
                        const wasOn = isOfflineEnabled(char.offlineConfig);
                        updateCharacter(char.id, { offlineConfig: { ...(char.offlineConfig || {}), ...next } });
                        // 开关动作收敛在这里：开/关即插分隔线 + 触发开场旁白
                        if (next.enabled !== undefined && next.enabled !== wasOn) {
                            void handleOfflineToggle(next.enabled);
                        }
                    }}
                    charName={char.name}
                    userName={userProfile.name || '用户'}
                />
            )}

            {/* 角色生图面板 */}
            {char && showImageGenPanel && (
                <>
                    <div className="fixed inset-0 z-[89] bg-black/40" onClick={() => setShowImageGenPanel(false)} />
                    <div className="fixed inset-x-4 top-12 bottom-12 z-[90] max-w-md mx-auto bg-white rounded-3xl shadow-2xl border border-white/20 overflow-hidden animate-slide-up flex flex-col">
                        <ImageGenPanel
                            onClose={() => setShowImageGenPanel(false)}
                            charName={char.name || ''}
                            charAvatar={char.avatar || ''}
                            charPersona={(char as any).persona || (char as any).description || ''}
                            chatContext={buildImageChatContext(messages, char.name || '角色')}
                            onGenerate={(url, caption) => {
                                handleSendCharImage(url, caption);
                                setShowImageGenPanel(false);
                            }}
                            imageGenApiKey={apiConfig.imageGenApiKey || ''}
                            imageGenBaseUrl={apiConfig.imageGenBaseUrl || ''}
                            imageGenModel={apiConfig.imageGenModel || ''}
                            subBaseUrl={resolveSubApiSlot(apiConfig)?.baseUrl || ''}
                            subApiKey={resolveSubApiSlot(apiConfig)?.apiKey || ''}
                            subModel={resolveSubApiSlot(apiConfig)?.model || ''}
                            availableModes={['char', 'user', 'joint']}
                        />
                    </div>
                </>
            )}

            {/* 小说共读悬浮面板（read） */}
            {char && novelReaderOpen && (
                <div className="fixed inset-0 z-[60] pointer-events-none">
                    <NovelReaderPanel
                        charName={char.name}
                        onClose={() => { novelCtxRef.current = null; setNovelReaderOpen(false); }}
                        onContextChange={handleNovelContextChange}
                    />
                </div>
            )}

            {/* 番外生成页（全屏独立页面） */}
            {char && fanwaiOpen && (
                <FanwaiGeneratePage
                    char={char}
                    userProfile={userProfile}
                    apiConfig={apiConfig}
                    addToast={addToast}
                    onClose={() => setFanwaiOpen(false)}
                    onCollect={async (story) => { await addFanwaiStory(story); }}
                />
            )}

            {/* 角色专属「聊天装扮」悬浮气泡 + 小面板 —— 从加号面板「聊天装扮」进入。

            {/* 白框编辑已并入「聊天装扮」(ChatAppearanceWardrobe) 的 CSS 分栏 —— 上游把白框、气泡、布局、提示音
                整合进同一个面板，这里不再单独弹旧的白框编辑器，只保留那个脱离 CSS 控制的救援键。 */}
            {char && modalType === 'chrome-css' && (
                <div className="contents">
                    {/* 脱离 CSS 控制的救援键：只在「白框」相关弹窗开着时出现（平时不显示，不丑）。portal 到 body
                        在聊天 DOM 之外 + id 守护(#sully-safe-reset 特异性高于 *)，连 *{display:none!important} 也盖不掉，
                        保证你刚粘进坏 CSS 当场崩掉时，这个还原键一定点得到。 */}
                    {createPortal(
                        <>
                            <style>{`#sully-safe-reset{position:fixed!important;top:calc(var(--safe-top) + 6px)!important;left:50%!important;transform:translateX(-50%)!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;display:flex!important;z-index:2147483647!important;}`}</style>
                            <button
                                id="sully-safe-reset"
                                onClick={() => { updateCharacter(char.id, { chromeCustomCss: '' } as any); addToast('已还原该角色白框', 'success'); }}
                                style={{
                                    position: 'fixed', top: 'calc(var(--safe-top) + 6px)', left: '50%', transform: 'translateX(-50%)',
                                    zIndex: 2147483647, display: 'flex', alignItems: 'center', gap: '4px',
                                    padding: '5px 12px', borderRadius: '999px',
                                    background: 'rgba(15,23,42,0.62)', color: '#fff', fontSize: '11px', fontWeight: 700,
                                    border: '1px solid rgba(255,255,255,0.3)', cursor: 'pointer', boxShadow: '0 2px 10px rgba(0,0,0,0.35)',
                                }}
                            >⟲ 还原此角色白框</button>
                        </>,
                        document.body,
                    )}
                </div>
            )}

            {/* 白框「提示音」Modal —— 从加号面板「提示音」进入。默认独立存于 char.chatSound；
                打开「绑定到白框」则改存进 char.chromeCustomCss 的 @sully-sound 指令、随白框分享一起走。 */}
            {char && modalType === 'chrome-sound' && (() => {
                const boundSound = parseWhiteboxSound(char.chromeCustomCss);
                const isBound = !!char.chatSoundBound || !!boundSound;
                const curSound: WhiteboxSound | null = isBound ? boundSound : (char.chatSound || null);
                const changeSound = (s: WhiteboxSound | null) => {
                    if (isBound) {
                        updateCharacter(char.id, { chromeCustomCss: upsertWhiteboxSound(char.chromeCustomCss || '', s), chatSound: undefined } as any);
                    } else {
                        updateCharacter(char.id, { chatSound: s || undefined } as any);
                    }
                };
                const changeBound = (b: boolean) => {
                    if (b) {
                        // 绑定：把当前提示音写进白框 CSS 指令，清掉独立字段。
                        updateCharacter(char.id, { chromeCustomCss: upsertWhiteboxSound(char.chromeCustomCss || '', curSound), chatSound: undefined, chatSoundBound: true } as any);
                    } else {
                        // 解绑：从白框 CSS 指令里取出提示音，落回独立字段。
                        updateCharacter(char.id, { chromeCustomCss: stripWhiteboxSoundDirective(char.chromeCustomCss || ''), chatSound: curSound || undefined, chatSoundBound: false } as any);
                    }
                };
                return (
                    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/5" onClick={() => setModalType('none')}>
                        <div
                            className="w-full max-h-[68vh] overflow-y-auto rounded-t-3xl border-t border-white/60 bg-white/95 p-5 shadow-[0_-12px_40px_rgba(15,23,42,0.18)] backdrop-blur-xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                            style={{ paddingBottom: 'calc(1.25rem + var(--safe-bottom))' }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="mb-3 flex items-start justify-between">
                                <div>
                                    <div className="text-sm font-bold text-slate-800">提示音 · {char.name}</div>
                                    <div className="mt-0.5 text-[10px] text-slate-400">ta 新发的消息成为最新一条时响一次。默认独立于白框，可选绑定一起分享。</div>
                                </div>
                                <button onClick={() => setModalType('none')} className="px-2 text-xl leading-none text-slate-400 hover:text-slate-600">{'×'}</button>
                            </div>
                            <WhiteboxSoundEditor
                                sound={curSound}
                                bound={isBound}
                                onChangeSound={changeSound}
                                onChangeBound={changeBound}
                                hint={<>🔔 只在 <b>ta 新发的消息成为最新一条</b> 时响一次。这里是<b>该角色专属</b>；不设则用「外观 → 聊天界面」里的全局默认提示音。</>}
                            />
                        </div>
                    </div>
                );
            })()}
            {char && modalType === 'chrome-css' && <ChatAppearanceWardrobe
                key={`appearance-wardrobe:${wardrobeCharacter?.id || char.id}`}
                trialActive={!!liveTrial} onTrial={homePhone?undefined:next=>setTrial({...next,ownerId:wardrobeCharacter.id})}
                character={homePhone?char:wardrobeCharacter} theme={baseOsTheme} onSaveBubble={addCustomTheme} themes={[...Object.values(PRESET_THEMES), ...customThemes]}
                initialTab={decorationTab} updateCharacter={patch=>updateCharacter(char.id,patch)}
                updateTheme={updateTheme} onBgUpload={handleBgUpload} backgroundUrl={resolvedChatBackground}
                onOpenWorkshop={()=>{setModalType('none');openApp(AppID.ThemeMaker);}}
                onClose={()=>setModalType('none')}
            />}

            {/* 情绪设置已嵌入日程 Modal（与日程强制同步开/关），不再单独渲染 */}

            {profileOpen && theaterSlotIdx === null && <ChatCharacterProfile key={`profile:${char.id}`} character={char} customCss={(char.chatProfileAppearance ?? osTheme.chatProfileAppearance)?.customCss}
                initialTab={profileTabOnOpen}
                schedule={scheduleData?.charId === char.id && scheduleData.date === charDateKey ? scheduleData : null}
                onClose={() => setProfileCharacterId(null)}
                onSchedule={() => { setProfileCharacterId(null); setModalType('schedule'); }}
                onPlayTheater={index => { setProfileTabOnOpen('日程'); handlePlayTheater(index); }}
                onMemory={() => { setProfileCharacterId(null); openCalibration(); }} />}
            {liveTrial && <ChatTrialControls onReturn={()=>setTrial(null)} onScroll={pixels=>scrollRef.current?.scrollBy(0,pixels)} onUse={async()=>{
                await liveTrial.commit();
                if(liveTrial.characterId!==osActiveCharacterId)setActiveCharacterId(liveTrial.characterId);
                setTrial(null);setModalType('none');
            }}/>}
            {memoryRepairOpen && char && (
                <MemoryRepairPortal key={char.id}
                    initialTab={calibrationTab}
                    canRevise={canReroll && !instantChatPending && !isSummarizing}
                    onPreview={(mode, guidance, signal, targetIds) => previewTurnRevision({
                        char, apiConfig, scene: 'chat.private', userProfile, groups, emojis: aiVisibleEmojis, categories: visibleCategories,
                        realtimeConfig, musicSnapshot: loadMusicPlaybackSnapshot() ?? undefined, homePhoneContext: homePhone?.getContext?.(),
                        translationConfig: { enabled: translationEnabled, sourceLang: translateSourceLang, targetLang: translateTargetLang },
                        htmlMode: { enabled: !!char.htmlModeEnabled, customPrompt: char.htmlModeCustomPrompt },
                        thinkingChain: getThinkingChainSettings(char, userProfile), visionApiConfig: apiConfig.visionApi,
                    }, mode, guidance, signal, targetIds)}
                    onAccept={applyCalibration}
                    inline={!!homePhone}
                    char={char}
                    user={userProfile}
                    apiConfig={apiConfig}
                    embeddingConfig={memoryPalaceConfig.embedding}
                    remoteVectorConfig={remoteVectorConfig}
                    sinceTs={memoryRepairRound.sinceTs}
                    userMessage={memoryRepairRound.userMessage}
                    assistantReply={memoryRepairRound.assistantReply} roundRows={memoryRepairRound.rows}
                    onClose={() => {
                        setMemoryRepairOpen(false);
                        setShowPanel('none');
                    }}
                />
            )}

            {favoritesOpen && (
                <VoiceFavoritesPortal
                    inline={!!homePhone}
                    onClose={() => setFavoritesOpen(false)}
                    onJumpToMessage={handleOpenFavoriteMessage}
                />
            )}

            {char && (
                <React.Suspense fallback={collaborationOpen ? <div className="absolute inset-0 z-[120] grid place-items-center bg-slate-50 text-xs text-slate-400">正在打开协同工作…</div> : null}>
                    <CollaborationWindow
                        open={collaborationOpen}
                        character={char}
                        user={userProfile}
                        theme={activeTheme}
                        backgroundUrl={resolvedChatBackground}
                        chatApi={apiConfig}
                        apiPresets={apiPresets}
                        availableModels={availableModels}
                        characters={characters}
                        groups={groups}
                        emojis={emojis}
                        emojiCategories={categories}
                        recentChatMessages={messages}
                        realtimeConfig={realtimeConfig}
                        chatCollaborationEnabled={!!char.chatCollaborationEnabled}
                        requestedPreviewAssetId={collaborationPreviewAssetId}
                        onRequestedPreviewHandled={handleCollaborationPreviewHandled}
                        onClose={() => { setCollaborationOpen(false); setCollaborationPreviewAssetId(null); }}
                        onSendToChat={handleCollaborationTransfer}
                        onInstallArtifact={handleCollaborationInstall}
                        onArchiveToMemory={handleCollaborationArchiveToMemory}
                        onToggleChatCollaboration={enabled => updateCharacter(char.id, { chatCollaborationEnabled: enabled })}
                        notify={handleCollaborationNotify}
                    />
                </React.Suspense>
            )}

            <McdMiniApp
                open={mcdAppOpen}
                onClose={() => setMcdAppOpen(false)}
                char={char}
                userProfile={userProfile}
                messages={messages}
                isTyping={isTyping}
                onSendMessage={handleMcdMiniAppSend}
                onStateChange={handleMcdMiniAppStateChange}
                onConfirmOrder={handleMcdAppConfirm}
            />

            {/* 🦌 瑞幸小程序 - 与麦当劳同构 */}
            <LuckinMiniApp
                open={luckinAppOpen}
                onClose={() => setLuckinAppOpen(false)}
                char={char}
                userProfile={userProfile}
                messages={messages}
                isTyping={isTyping}
                onSendMessage={handleLuckinMiniAppSend}
                onStateChange={handleLuckinMiniAppStateChange}
                onConfirmOrder={handleLuckinAppConfirm}
            />

            {/* 🦌 瑞一杯定位选择 */}
            <LuckinLocationModal
                open={showLuckinLoc}
                onClose={() => setShowLuckinLoc(false)}
                onPick={onLuckinLocationPick}
            />

            {/* 🦌 瑞一杯使用说明 (首次自动弹 + banner ? 调出) */}
            <LuckinHelpModal
                open={showLuckinHelp}
                onClose={() => setShowLuckinHelp(false)}
            />


            {/* Forward Modal */}
            {char && <MemoryContextSelfCheck key={`memory-self-check:${char.id}`} character={char} active={activeApp === AppID.Chat && modalType === 'none'} onDisable={months => {
                const closing = new Set(months);
                updateCharacter(char.id, current => ({ activeMemoryMonths: (current.activeMemoryMonths || []).filter(month => !closing.has(month)) }));
            }} />}
            <ForwardTargetModal isOpen={showForwardModal} onClose={() => setShowForwardModal(false)}
                candidates={characters.filter(c => c.id !== activeCharacterId)} characterGroups={characterGroups}
                selectedCount={selectedMsgIds.size} onPick={handleForwardToCharacter} />
        </div>
    );
};

export default Chat;
