import { Manager } from "./manager";
import { logger } from "../utils/logger";
import { createMockItem, createMockZotero } from "../testUtils/mockZotero";

const fixtures = [
  { name: "#Subject/Math", itemIds: [1, 2, 3] },
  { name: "#Subject/Physics", itemIds: [1] },
  { name: "#Status/Read", itemIds: [2, 3] },
  { name: "#Empty/None", itemIds: [] },
  { name: "plain-tag", itemIds: [1] },
];

describe("Manager", () => {
  describe("updateCache", () => {
    test("应缓存分类标签并保持分类按总数排序", async () => {
      createMockZotero(fixtures);
      const manager = new Manager();
      await manager.updateCache();

      expect(
        manager.getAllCategories().map((category) => category.name),
      ).toEqual(["Subject", "Status", "Empty"]);
      expect(manager.getAllTags().map((tag) => tag.fullName)).toEqual([
        "#Subject/Math",
        "#Subject/Physics",
        "#Status/Read",
        "#Empty/None",
      ]);
    });

    test("getAllTags 不应包含重复项（回归：name/tagId 双索引）", async () => {
      createMockZotero(fixtures);
      const manager = new Manager();
      await manager.updateCache();

      const tags = manager.getAllTags();
      expect(tags).toHaveLength(4);
      expect(new Set(tags).size).toBe(4);
    });

    test("非分类标签应被忽略", async () => {
      createMockZotero(fixtures);
      const manager = new Manager();
      await manager.updateCache();

      expect(manager.getTag("plain-tag")).toBeUndefined();
      expect(manager.getTag(5)).toBeUndefined();
    });

    test("分类内的标签应按 itemCount 降序排列", async () => {
      const items = new Map<number, Zotero.Item>([
        [1, createMockItem(1) as unknown as Zotero.Item],
        [2, createMockItem(2) as unknown as Zotero.Item],
        [3, createMockItem(3) as unknown as Zotero.Item],
      ]);
      createMockZotero(fixtures, { items });
      const manager = new Manager();
      await manager.updateCache();

      const subject = manager
        .getAllCategories()
        .find((category) => category.name === "Subject");
      expect(subject?.tags.map((tag) => tag.tagName)).toEqual([
        "Math",
        "Physics",
      ]);
      expect(subject?.itemCount).toBe(4);
    });

    test("同一标签应按全名与 tagId 均可查询", async () => {
      createMockZotero(fixtures);
      const manager = new Manager();
      await manager.updateCache();

      const byName = manager.getTag("#Subject/Math");
      const byId = manager.getTag(1);
      expect(byName).toBeDefined();
      expect(byId).toBe(byName);
    });

    test("无法解析 id 的标签应跳过而不是导致整体失败", async () => {
      const zotero = createMockZotero(fixtures);
      zotero.Tags.getID.mockReturnValue(false);
      const manager = new Manager();

      await expect(manager.updateCache()).resolves.toBeUndefined();
      expect(manager.getAllTags()).toEqual([]);
    });

    test("条目 id 无效时应过滤掉（Items.get 返回 false）", async () => {
      createMockZotero(fixtures);
      const manager = new Manager();
      await manager.updateCache();

      const math = manager.getTag("#Subject/Math");
      expect(math?.itemCount).toBe(0);
    });

    test("应使用 ZoteroPane 当前库", async () => {
      const zotero = createMockZotero(fixtures, { libraryId: 3 });
      const manager = new Manager();
      await manager.updateCache();

      expect(zotero.Tags.getAll).toHaveBeenCalledWith(3);
    });

    test("等待库选择超时时应报错", async () => {
      jest.useFakeTimers();
      try {
        createMockZotero(fixtures, { libraryId: undefined });
        const manager = new Manager();
        const promise = manager.updateCache();
        const assertion = expect(promise).rejects.toThrow(
          "Timed out waiting for a selected library",
        );
        await jest.advanceTimersByTimeAsync(10100);
        await assertion;
      } finally {
        jest.useRealTimers();
      }
    });

    test("ZoteroPane 未定义时也应等待并超时", async () => {
      jest.useFakeTimers();
      const originalPane = (globalThis as unknown as { ZoteroPane?: unknown })
        .ZoteroPane;
      try {
        createMockZotero(fixtures);
        delete (globalThis as unknown as { ZoteroPane?: unknown }).ZoteroPane;
        const manager = new Manager();
        const promise = manager.updateCache();
        const assertion = expect(promise).rejects.toThrow(
          "Timed out waiting for a selected library",
        );
        await jest.advanceTimersByTimeAsync(10100);
        await assertion;
      } finally {
        (globalThis as unknown as { ZoteroPane?: unknown }).ZoteroPane =
          originalPane;
        jest.useRealTimers();
      }
    });
  });

  describe("getTagsOfItem", () => {
    test("应返回条目上命中的分类标签", async () => {
      const item = createMockItem(1, ["#Subject/Math", "plain-tag"]);
      const items = new Map<number, Zotero.Item>([
        [1, item as unknown as Zotero.Item],
      ]);
      createMockZotero(fixtures, { items });
      const manager = new Manager();
      await manager.updateCache();

      const tags = manager.getTagsOfItem(item as unknown as Zotero.Item);
      expect(tags.map((tag) => tag.tagName)).toEqual(["Math"]);
    });

    test("无 getTags 的条目应返回空数组", async () => {
      createMockZotero(fixtures);
      const manager = new Manager();
      await manager.updateCache();

      const note = createMockItem(9);
      (note as unknown as { getTags?: unknown }).getTags = undefined;
      expect(manager.getTagsOfItem(note as unknown as Zotero.Item)).toEqual([]);
    });
  });

  describe("register / unregister", () => {
    test("register 应挂接 Zotero API，unregister 应恢复原始实现", async () => {
      const zotero = createMockZotero(fixtures);
      const originalCreate = zotero.Tags.create;
      const originalAddTag = zotero.Item.prototype.addTag;
      const manager = new Manager();

      await manager.register();
      expect(zotero.Tags.create).not.toBe(originalCreate);
      expect(zotero.Item.prototype.addTag).not.toBe(originalAddTag);

      manager.unregister();
      expect(zotero.Tags.create).toBe(originalCreate);
      expect(zotero.Item.prototype.addTag).toBe(originalAddTag);
    });

    test("通过 Zotero.Tags.create 创建标签应立即刷新缓存", async () => {
      const zotero = createMockZotero(fixtures);
      const manager = new Manager();
      await manager.register();
      const calls = zotero.Tags.getAll.mock.calls.length;

      await zotero.Tags.create("#Subject/New");

      expect(zotero.Tags.getAll.mock.calls.length).toBe(calls + 1);
      manager.unregister();
    });

    test("通过 removeFromLibrary 与 rename 变更标签应立即刷新缓存", async () => {
      const zotero = createMockZotero(fixtures);
      const manager = new Manager();
      await manager.register();
      const calls = zotero.Tags.getAll.mock.calls.length;

      await zotero.Tags.removeFromLibrary(1);
      expect(zotero.Tags.getAll.mock.calls.length).toBe(calls + 1);

      await zotero.Tags.rename(1, "#A/a", "#A/b");
      expect(zotero.Tags.getAll.mock.calls.length).toBe(calls + 2);
      manager.unregister();
    });

    test("条目标签变更应防抖触发一次缓存刷新", async () => {
      jest.useFakeTimers();
      try {
        const zotero = createMockZotero(fixtures);
        const manager = new Manager();
        await manager.register();
        const calls = zotero.Tags.getAll.mock.calls.length;

        zotero.Item.prototype.addTag("plain-tag");
        zotero.Item.prototype.removeTag("plain-tag");
        zotero.Item.prototype.replaceTag("a", "b");
        zotero.Item.prototype.removeAllTags();
        zotero.Item.prototype.setTags(["plain-tag"]);

        await jest.advanceTimersByTimeAsync(499);
        expect(zotero.Tags.getAll.mock.calls.length).toBe(calls);

        await jest.advanceTimersByTimeAsync(1);
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        expect(zotero.Tags.getAll.mock.calls.length).toBe(calls + 1);

        manager.unregister();
        await jest.advanceTimersByTimeAsync(1000);
        expect(zotero.Tags.getAll.mock.calls.length).toBe(calls + 1);
      } finally {
        jest.useRealTimers();
      }
    });

    test("unregister 应取消待处理的缓存刷新", async () => {
      jest.useFakeTimers();
      try {
        const zotero = createMockZotero(fixtures);
        const manager = new Manager();
        await manager.register();
        const calls = zotero.Tags.getAll.mock.calls.length;

        zotero.Item.prototype.addTag("plain-tag");
        manager.unregister();
        await jest.advanceTimersByTimeAsync(1000);

        expect(zotero.Tags.getAll.mock.calls.length).toBe(calls);
      } finally {
        jest.useRealTimers();
      }
    });

    test("后台刷新失败时应记录错误且不抛出", async () => {
      jest.useFakeTimers();
      const errorSpy = jest
        .spyOn(logger, "error")
        .mockImplementation(() => undefined);
      try {
        const zotero = createMockZotero(fixtures);
        const manager = new Manager();
        await manager.register();
        zotero.Tags.getAll.mockRejectedValueOnce(new Error("refresh failed"));

        zotero.Item.prototype.addTag("plain-tag");
        await jest.advanceTimersByTimeAsync(500);
        await Promise.resolve();

        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining("refresh failed"),
        );
        manager.unregister();
      } finally {
        errorSpy.mockRestore();
        jest.useRealTimers();
      }
    });

    test("重复 register 不应重复挂接", async () => {
      const zotero = createMockZotero(fixtures);
      const manager = new Manager();
      await manager.register();
      const patched = zotero.Tags.create;

      await manager.register();
      expect(zotero.Tags.create).toBe(patched);
      manager.unregister();
    });
  });

  describe("getSelectedLibraryId 兼容性", () => {
    test("应优先使用 Zotero 10 的 getSelectedLibraryIDs", async () => {
      createMockZotero(fixtures);
      const pane = (
        globalThis as unknown as {
          ZoteroPane: { getSelectedLibraryIDs: jest.Mock };
        }
      ).ZoteroPane;
      const spy = jest.fn(() => [1]);
      pane.getSelectedLibraryIDs = spy;

      const manager = new Manager();
      await manager.updateCache();

      expect(spy).toHaveBeenCalled();
    });

    test("缺少 getSelectedLibraryIDs 时应回退 getSelectedLibraryID", async () => {
      createMockZotero(fixtures);
      const pane = (
        globalThis as unknown as {
          ZoteroPane: Record<string, unknown>;
        }
      ).ZoteroPane;
      delete pane.getSelectedLibraryIDs;

      const manager = new Manager();
      await manager.updateCache();

      expect(manager.getAllTags().length).toBeGreaterThan(0);
    });
  });
});
