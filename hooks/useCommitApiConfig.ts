import { useOS } from '../context/OSContext';
import type { APIConfig } from '../types';
import { syncAmsgLlmCredentials } from '../utils/amsgStateSync';
import { ActiveMsgClient } from '../utils/activeMsgClient';

/**
 * Keep existing scheduled conversations on the same credentials as the foreground.
 * 已排程的主动消息 2.0 AI 任务里冻结的是排程那一刻的凭据——换 Key / 换模型后
 * 不重传的话，到点全拿旧凭据打请求（旧 Key 一吊销就是连环 401）。best-effort：
 * 切换本身不等它，失败只提示；没配 2.0 / 没有 pending AI 任务时它是 no-op。
 */
export function useCommitApiConfig() {
  const { apiConfig, updateApiConfig } = useOS();
  return (patch: Partial<APIConfig>) => {
    updateApiConfig(patch);
    syncAmsgLlmCredentials({ ...apiConfig, ...patch });
    void ActiveMsgClient.refreshApiCredentialsForPendingTasks({ ...apiConfig, ...patch })
      .then((result) => {
        if (result.status === 'partial') {
          console.warn(`[Settings] API 已保存，但有 ${result.failed} 条已排程的主动消息没换上新凭据，稍后再保存一次可重试。`);
        }
      })
      .catch((error) => {
        console.warn('[Settings] 刷新已排程任务的 API 凭据失败', error);
      });
  };
}
