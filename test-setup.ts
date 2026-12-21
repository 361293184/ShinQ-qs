/**
 * vitest 全局 setup — 为 Node 环境补齐浏览器 API.
 *  - fake-indexeddb/auto: 把 indexedDB / IDBKeyRange 等挂到 globalThis,
 *    让 activeMsgStore.ts 在 Node 里能直接跑.
 *  - localStorage stub: 不少模块在模块加载时不读 localStorage, 但运行时会读
 *    (pushVapid / activeMsgClient 等), 给最简易 in-memory 实现.
 *  - 构建注入常量: vite.config.ts 的 define 在 Node 里没人替换, 而 utils/buildInfo.ts
 *    模块顶层就要读它们, 不补的话 import 到它的测试直接 ReferenceError.
 */

import 'fake-indexeddb/auto';

// jsdom does not implement native dialog methods. Match the open/close contract
// for component tests; real top-layer layout/focus is verified in browser fixtures.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
}


class MemStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.has(k) ? this.store.get(k)! : null; }
  setItem(k: string, v: string) { this.store.set(k, String(v)); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
  key(i: number) { return Array.from(this.store.keys())[i] ?? null; }
  get length() { return this.store.size; }
}

// Node 22 lacks Web Locks; several suites (storage optimize, blob GC, custom app running markers)
// assume a spec-compliant navigator.locks exists in Node test runs. This is a minimal in-process
// implementation with shared/exclusive modes, ifAvailable and FIFO queuing per lock name.
if (typeof navigator !== 'undefined' && !(navigator as any).locks) {
  interface LockEntry { name: string; mode: 'shared' | 'exclusive'; clientId: string }
  interface Waiter { mode: 'shared' | 'exclusive'; ifAvailable: boolean; start: (lock: any) => void }
  const held = new Map<string, Map<symbol, LockEntry>>();
  const queues = new Map<string, Waiter[]>();
  const clientId = 'test-client';
  const pump = (name: string) => {
    const queue = queues.get(name);
    if (!queue) return;
    while (queue.length) {
      const next = queue[0];
      const active = [...(held.get(name)?.values() ?? [])];
      const compatible = next.mode === 'shared'
        ? active.every(lock => lock.mode === 'shared')
        : active.length === 0;
      if (!compatible) {
        if (next.ifAvailable) {
          queue.shift();
          next.start(null);
        }
        return;
      }
      queue.shift();
      const token = Symbol(name);
      if (!held.has(name)) held.set(name, new Map());
      held.get(name)!.set(token, { name, mode: next.mode, clientId });
      next.start({
        name,
        mode: next.mode,
        release: () => {
          held.get(name)?.delete(token);
          if (held.get(name)?.size === 0) held.delete(name);
          pump(name);
        },
      });
    }
  };
  Object.defineProperty(Object.getPrototypeOf(navigator) ?? navigator, 'locks', {
    value: (() => {
      const manager = Object.create({
      request: (name: string, optionsOrCallback: any, maybeCallback?: any): Promise<any> => {
        const options = typeof optionsOrCallback === 'function' ? {} : optionsOrCallback ?? {};
        const callback = typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
        const mode: 'shared' | 'exclusive' = options.mode === 'shared' ? 'shared' : 'exclusive';
        const ifAvailable = options.ifAvailable === true;
        return new Promise((resolve, reject) => {
          const start = (lock: any) => {
            Promise.resolve()
              .then(() => callback(lock))
              .then(
                value => { lock?.release(); resolve(value); },
                error => { lock?.release(); reject(error); },
              );
          };
          const waiter: Waiter = { mode, ifAvailable, start };
          if (!queues.has(name)) queues.set(name, []);
          queues.get(name)!.push(waiter);
          pump(name);
        });
      },
      query: async () => ({
        held: [...held.values()].flatMap(map => [...map.values()]).map(lock => ({ ...lock })),
        pending: [...queues.entries()].flatMap(([name, queue]) =>
          queue.map(waiter => ({ name, mode: waiter.mode, clientId }))),
      }),
      });
      return manager;
    })(),
    configurable: true,
  });
}

if (typeof (globalThis as any).localStorage === 'undefined') {
  (globalThis as any).localStorage = new MemStorage();
}

const BUILD_DEFINES: Record<string, string | boolean> = {
  __BUILD_BRANCH__: 'test',
  __BUILD_COMMIT__: '0000000',
  __BUILD_TIME__: '1970-01-01 00:00',
  __BUILD_BADGE_VISIBLE__: false,
};
for (const [name, value] of Object.entries(BUILD_DEFINES)) {
  if (typeof (globalThis as any)[name] === 'undefined') {
    (globalThis as any)[name] = value;
  }
}
