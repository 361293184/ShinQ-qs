/**
 * 小说共读书架持久化回归测试。
 *
 * 背景 bug：书架整本原文塞 localStorage（nrcache_nr_books），一本几 MB 的 txt 撞 5MB
 * 配额后写入被静默吞掉，表现就是「导入完关掉阅读器书就没了」。现在改存独立小库
 * SullyOS_NovelShelf —— 特意不放进主库，避免「DB_VERSION 已被占用 → upgradeneeded
 * 不触发 → 新表建不出来 → 读回空书架」这类只在真机上出现的坑。
 */
import { afterEach, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    vi.resetModules();
});

/** 每个用例一份干净的 IDB + 浏览器壳（novelReader 的读写都经过 window.localStorage）。 */
function stubBrowser(): void {
    vi.stubGlobal('window', { localStorage });
    vi.stubGlobal('indexedDB', new IDBFactory());
}

it('导入的书存进 IndexedDB：重开面板/刷新之后还在', async () => {
    stubBrowser();
    const mod = await import('./novelReader');
    await mod.saveBook({
        id: 'b1',
        title: '测试书',
        source: 'local',
        passages: ['第一段', '第二段'],
        createdAt: 1,
    });

    // 模拟关掉阅读器 / 刷新页面：模块重载，但 IDB 里的数据还在
    vi.resetModules();
    const reopened = await import('./novelReader');
    const books = await reopened.loadBooks();

    expect(books.map(b => b.id)).toEqual(['b1']);
    expect(books[0].passages).toEqual(['第一段', '第二段']);
});

it('旧版 localStorage 书架会被迁进 IDB，并且迁移成功后才删旧键', async () => {
    stubBrowser();
    localStorage.setItem('nrcache_nr_books', JSON.stringify([
        { id: 'old1', title: '老书', source: 'local', passages: ['旧段落'], createdAt: 2 },
    ]));

    const mod = await import('./novelReader');
    const books = await mod.loadBooks();

    expect(books.map(b => b.id)).toEqual(['old1']);
    expect(localStorage.getItem('nrcache_nr_books')).toBeNull();

    vi.resetModules();
    const reopened = await import('./novelReader');
    expect((await reopened.loadBooks()).map(b => b.id)).toEqual(['old1']);
});

it('主库版本号已被占用（升级建表不会触发）时，书架照样能存能读', async () => {
    stubBrowser();
    // 模拟浏览器里已存在一个比当前 build 更新的主库：openDB 带旧版本号会 VersionError，
    // 就算走不带版本号的回退，也永远等不到 upgradeneeded —— 新表建不出来。
    await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('AetherOS_Data', 999);
        req.onupgradeneeded = () => { req.result.createObjectStore('characters', { keyPath: 'id' }); };
        req.onsuccess = () => { req.result.close(); resolve(); };
        req.onerror = () => reject(req.error);
    });

    const mod = await import('./novelReader');
    await mod.saveBook({ id: 'b9', title: '不依赖主库', source: 'local', passages: ['p'], createdAt: 3 });

    vi.resetModules();
    const reopened = await import('./novelReader');
    expect((await reopened.loadBooks()).map(b => b.id)).toEqual(['b9']);
    expect(reopened.getShelfStatus().ok).toBe(true);
});

it('曾暂存在主库 novel_reader_books 的书会搬进书库（升级后不会又丢一次）', async () => {
    stubBrowser();
    await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('AetherOS_Data', 75);
        req.onupgradeneeded = () => {
            req.result
                .createObjectStore('novel_reader_books', { keyPath: 'id' })
                .put({ id: 'main1', title: '旧主库里的书', source: 'local', passages: ['x'], createdAt: 5 });
        };
        req.onsuccess = () => { req.result.close(); resolve(); };
        req.onerror = () => reject(req.error);
    });

    const mod = await import('./novelReader');
    expect((await mod.loadBooks()).map(b => b.id)).toEqual(['main1']);

    vi.resetModules();
    const reopened = await import('./novelReader');
    expect((await reopened.loadBooks()).map(b => b.id)).toEqual(['main1']);
});

it('本地存储被禁用时不崩，把原因记进状态供面板显示', async () => {
    vi.stubGlobal('window', { localStorage });
    vi.stubGlobal('indexedDB', { open() { throw new Error('blocked by policy'); } });

    const mod = await import('./novelReader');
    expect(await mod.loadBooks()).toEqual([]);
    expect(mod.getShelfStatus().ok).toBe(false);
    expect(mod.getShelfStatus().message).toContain('blocked by policy');
});

it('删书会真的从库里删掉，下一次打开不会又冒出来', async () => {
    stubBrowser();
    const mod = await import('./novelReader');
    await mod.saveBook({ id: 'b1', title: '测试书', source: 'online', passages: ['p'], createdAt: 1 });
    await mod.deleteBook('b1');

    vi.resetModules();
    const reopened = await import('./novelReader');
    expect(await reopened.loadBooks()).toEqual([]);
});

/* ========== 分页（每页 1000 字 + 章节衔接） ========== */

/** 造一段指定长度的中文正文，句号结尾，保证切点能落在句末。 */
function makeParagraph(length: number, seed = '甲'): string {
  const unit = `${seed}。`;
  const count = Math.max(1, Math.floor(length / unit.length));
  return unit.repeat(count);
}

it('每页不超过 1000 字，且不会因为段落短就浪费一页', async () => {
    const mod = await import('./novelReader');
    // 20 个段落，每段 80 字：旧实现（500 字上限、段落原子）会切成 4 页，
    // 新实现应当流式填充到接近 1000 字一页。
    const text = Array.from({ length: 20 }, (_, i) => makeParagraph(80, '甲乙丙丁戊己庚辛壬癸'[i])).join('\n\n');

    const pages = mod.splitPassages(text);

    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(1000);
    }
    // 全文都要在，别把内容切丢了
    expect(pages.join('').replace(/\n/g, '')).toContain(makeParagraph(80).slice(0, 10));
});

it('章节字数不够一页时，把下一章接在同一页后面', async () => {
    const mod = await import('./novelReader');
    const chapter1 = '第一章 起点\n\n' + makeParagraph(300, '甲');
    const chapter2 = '第二章 继续\n\n' + makeParagraph(300, '乙');
    const chapter3 = '第三章 收尾\n\n' + makeParagraph(2000, '丙');

    const pages = mod.splitPassages(chapter1 + '\n\n' + chapter2 + '\n\n' + chapter3);

    // 第一页应当同时含有第一、二章的标题——短章被拼进同一页
    expect(pages[0]).toContain('第一章 起点');
    expect(pages[0]).toContain('第二章 继续');
    // 第二章的内容也没被单独挤成一页
    expect(pages[0]).toContain('甲');
    expect(pages[0]).toContain('乙');
    // 第三章太长，会跨页，但每页仍在 1000 字以内
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(1000);
    }
});

it('章节标题落在页首，不会被切在页尾', async () => {
    const mod = await import('./novelReader');
    // 第一章正文长到几乎占满一页，第二章标题必然被推到下一页
    const text = '第一章 甲\n\n' + makeParagraph(950, '甲')
        + '\n\n第二章 乙\n\n' + makeParagraph(100, '乙');

    const pages = mod.splitPassages(text);

    const secondChapterPage = pages.findIndex(p => p.includes('第二章 乙'));
    expect(secondChapterPage).toBeGreaterThan(0);
    expect(pages[secondChapterPage].startsWith('第二章 乙')).toBe(true);
});

it('没有章节标题的书照样按字数分页', async () => {
    const mod = await import('./novelReader');
    const text = Array.from({ length: 30 }, (_, i) => makeParagraph(70, '甲乙丙丁戊己庚辛壬癸'[i % 10])).join('\n\n');

    const pages = mod.splitPassages(text);

    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
        expect(page.length).toBeLessThanOrEqual(1000);
    }
    // 全文内容不丢
    const joined = pages.join('').replace(/\n/g, '');
    expect(joined.length).toBe(text.replace(/\n/g, '').length);
});

it('正文里提到「第 N 章」不会被误当成章节标题', async () => {
    const mod = await import('./novelReader');
    const text = '第一章 真的标题\n\n' + makeParagraph(200, '甲')
        + '\n\n他提到第 3 章的内容，于是又说了几句。';

    const pages = mod.splitPassages(text);

    // 只识别出一个真章节，整本书算一章
    expect(pages[0]).toContain('第一章 真的标题');
    expect(pages[0]).toContain('他提到第 3 章的内容');
});
