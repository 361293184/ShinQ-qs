/**
 * 桌面 App 注册完整性回归测试。
 *
 * 背景 bug：上游同步把 `components/PhoneShell.tsx` 里本地自研 App 的路由整段覆盖掉了，
 * 结果拾光（Fanwai）、游戏大厅（GameHub）、现实桥（RealityBridge）、微信读书（Weread）
 * 四个 App 在桌面上有图标、点了却什么都不出——activeApp 被设成了对应 id，
 * 但 PhoneShell 的 switch 里没有这个分支，渲染成空白。
 *
 * 这个测试锁住两件事：
 *   1. INSTALLED_APPS 里出现的每个 AppID，PhoneShell 的 APP_BY_ID 必须有映射；
 *   2. APP_BY_ID 里每个 App 都得在 switch 里有对应分支（否则同样点开是空白）。
 *
 * 只查「桌面可见」的 App：隐藏 App（注释掉的入口）允许暂时不接路由。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { INSTALLED_APPS } from '../constants';
import { AppID } from '../types';

const phoneShellSource = readFileSync('components/PhoneShell.tsx', 'utf8');

/**
 * 源码里写的是属性名（AppID.Fanwai），枚举值却是 'fanwai'，两边对不上就没法比。
 * 先把属性名映射回枚举值，后面统一用值比较。
 */
const appIdValueByName = new Map<string, string>(
  (Object.entries(AppID) as Array<[string, string]>).map(([name, value]) => [name, value]),
);
const toAppIdValue = (name: string): string => appIdValueByName.get(name) ?? name;

/** 从源码里抽出 APP_BY_ID 的映射块。 */
function appByIdBlock(): string {
  const start = phoneShellSource.indexOf('const APP_BY_ID');
  if (start < 0) throw new Error('PhoneShell 里找不到 APP_BY_ID');
  const end = phoneShellSource.indexOf('};', start);
  return phoneShellSource.slice(start, end);
}

/** 从源码里抽出 switch (activeApp) 的分支块。 */
function switchBlock(): string {
  const start = phoneShellSource.indexOf('switch (activeApp)');
  if (start < 0) throw new Error('PhoneShell 里找不到 switch (activeApp)');
  return phoneShellSource.slice(start, start + 8000);
}

const mappedIds = new Set(
  [...appByIdBlock().matchAll(/\[AppID\.(\w+)\]\s*:/g)].map(m => toAppIdValue(m[1])),
);
const switchedIds = new Set(
  [...switchBlock().matchAll(/case AppID\.(\w+)\s*:/g)].map(m => toAppIdValue(m[1])),
);

describe('桌面 App 注册完整性', () => {
  it('桌面上出现的每个 App 都在 PhoneShell 的 APP_BY_ID 里有映射', () => {
    const missing = INSTALLED_APPS
      .map(app => app.id)
      .filter(id => !mappedIds.has(id));
    expect(missing, `这些桌面 App 没有路由映射，点了会白屏：${missing.join(', ')}`).toEqual([]);
  });

  it('每个映射的 App 在 switch 里都有渲染分支', () => {
    const missing = [...mappedIds].filter(id => !switchedIds.has(id));
    expect(missing, `这些 App 在 APP_BY_ID 里但 switch 里没有分支：${missing.join(', ')}`).toEqual([]);
  });

  it('拾光等本地自研 App 的路由不能在上游同步时丢', () => {
    // 这四个是本地自研、上游没有的 App，同步时最容易整段被覆盖掉
    for (const id of [AppID.Fanwai, AppID.GameHub, AppID.RealityBridge, AppID.Weread]) {
      expect(mappedIds.has(id), `${id} 的 APP_BY_ID 映射丢了`).toBe(true);
      expect(switchedIds.has(id), `${id} 的 switch 分支丢了`).toBe(true);
    }
  });
});
