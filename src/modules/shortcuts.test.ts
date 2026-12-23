jest.mock("../utils/locale", () => ({
  getString: jest.fn((key: string, options?: { args?: unknown }) =>
    options?.args ? `${key}:${JSON.stringify(options.args)}` : key,
  ),
}));

jest.mock("../utils/prefs", () => ({
  getPref: jest.fn(),
}));

jest.mock("./message", () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("./tagDialogUI", () => ({
  TagDialogUI: jest.fn().mockImplementation(() => ({
    open: jest.fn(async () => undefined),
  })),
}));

import { ShortcutManager } from "./shortcuts";
import { TagDialogUI } from "./tagDialogUI";
import Message from "./message";
import { getPref } from "../utils/prefs";
import {
  createMockItem,
  createMockZotero,
  type MockItem,
  type MockZotero,
} from "../testUtils/mockZotero";

interface KeyEventLike {
  type: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  key: string;
  preventDefault: jest.Mock;
}

interface AddonLike {
  hooks: { onShortcuts: jest.Mock };
  data: Record<string, unknown>;
}

const messageMock = Message as unknown as {
  info: jest.Mock;
  warning: jest.Mock;
  error: jest.Mock;
};

const dialogConstructorMock = TagDialogUI as unknown as jest.Mock;
const getPrefMock = getPref as jest.Mock;

let keyboardCallbacks: Array<(event: KeyboardEvent) => void> = [];
const keyboardMock = {
  register: jest.fn((callback: (event: KeyboardEvent) => void) => {
    keyboardCallbacks.push(callback);
  }),
  unregister: jest.fn(),
};
const addonMock: AddonLike = {
  hooks: { onShortcuts: jest.fn() },
  data: {},
};

function makeKeyEvent(overrides: Partial<KeyEventLike> = {}): KeyEventLike {
  return {
    type: "keydown",
    ctrlKey: true,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    key: "t",
    preventDefault: jest.fn(),
    ...overrides,
  };
}

function triggerRegisteredShortcut(event: KeyEventLike): void {
  const callback = keyboardCallbacks[0];
  if (!callback) throw new Error("快捷键回调未注册");
  callback(event as unknown as KeyboardEvent);
}

function setupActivePane(pane: unknown): MockZotero & {
  getActiveZoteroPane: jest.Mock;
} {
  const zotero = createMockZotero([]);
  const getActiveZoteroPane = jest.fn(() => pane);
  (zotero as unknown as Record<string, unknown>).getActiveZoteroPane =
    getActiveZoteroPane;
  return zotero as MockZotero & { getActiveZoteroPane: jest.Mock };
}

function createLibraryPane(selectedItems: Zotero.Item[]): {
  getState: () => { tabs: Array<{ type: string; selected: boolean }> };
  getSelectedItems: jest.Mock;
} {
  return {
    getState: () => ({ tabs: [{ type: "library", selected: true }] }),
    getSelectedItems: jest.fn(() => selectedItems),
  };
}

describe("ShortcutManager", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    keyboardCallbacks = [];
    createMockZotero([]);
    getPrefMock.mockReturnValue(undefined);
    (globalThis as unknown as { ztoolkit: unknown }).ztoolkit = {
      Keyboard: keyboardMock,
    };
    (globalThis as unknown as { addon: unknown }).addon = addonMock;
  });

  describe("register / unregister", () => {
    test("匹配默认快捷键时应阻止默认行为并触发打开回调", async () => {
      const manager = new ShortcutManager();
      await manager.register();

      expect(keyboardCallbacks).toHaveLength(1);
      const event = makeKeyEvent({ key: "T" });
      triggerRegisteredShortcut(event);

      expect(event.preventDefault).toHaveBeenCalledTimes(1);
      expect(addonMock.hooks.onShortcuts).toHaveBeenCalledWith("open-tag-tab");
    });

    test("快捷键不匹配时不应阻止默认行为或触发回调", async () => {
      const manager = new ShortcutManager();
      await manager.register();

      const events = [
        makeKeyEvent({ type: "keyup" }),
        makeKeyEvent({ key: "k" }),
        makeKeyEvent({ ctrlKey: false }),
        makeKeyEvent({ shiftKey: true }),
        makeKeyEvent({ altKey: true }),
        makeKeyEvent({ metaKey: true }),
      ];
      for (const event of events) {
        triggerRegisteredShortcut(event);
        expect(event.preventDefault).not.toHaveBeenCalled();
      }
      expect(addonMock.hooks.onShortcuts).not.toHaveBeenCalled();
    });

    test("应使用偏好中的自定义快捷键", async () => {
      getPrefMock.mockReturnValue("Alt+Shift+P");
      const manager = new ShortcutManager();
      await manager.register();

      const event = makeKeyEvent({
        key: "P",
        ctrlKey: false,
        altKey: true,
        shiftKey: true,
      });
      triggerRegisteredShortcut(event);

      expect(event.preventDefault).toHaveBeenCalledTimes(1);
      expect(addonMock.hooks.onShortcuts).toHaveBeenCalledWith("open-tag-tab");
    });

    test("unregister 应注销注册的回调且可重复调用", async () => {
      const manager = new ShortcutManager();
      await manager.register();
      const callback = keyboardCallbacks[0];

      manager.unregister();
      expect(keyboardMock.unregister).toHaveBeenCalledTimes(1);
      expect(keyboardMock.unregister).toHaveBeenCalledWith(callback);

      manager.unregister();
      expect(keyboardMock.unregister).toHaveBeenCalledTimes(1);
    });

    test("未注册时 unregister 不应报错", () => {
      const manager = new ShortcutManager();
      expect(() => manager.unregister()).not.toThrow();
    });
  });

  describe("openTagsTabCallback", () => {
    test("没有活动面板时应提示错误", async () => {
      setupActivePane(null);
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(messageMock.error).toHaveBeenCalledWith(
        "categorial-tags-error-no-active-tab",
      );
      expect(dialogConstructorMock).not.toHaveBeenCalled();
    });

    test("没有选中标签页时应提示错误", async () => {
      setupActivePane({
        getState: () => ({ tabs: [{ type: "library", selected: false }] }),
        getSelectedItems: jest.fn(() => []),
      });
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(messageMock.error).toHaveBeenCalledWith(
        "categorial-tags-error-no-active-tab",
      );
      expect(dialogConstructorMock).not.toHaveBeenCalled();
    });

    test("不支持的标签页类型应提示对应类型", async () => {
      setupActivePane({
        getState: () => ({ tabs: [{ type: "note", selected: true }] }),
        getSelectedItems: jest.fn(() => []),
      });
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(messageMock.error).toHaveBeenCalledWith(
        'categorial-tags-error-unsupported-tab:{"type":"note"}',
      );
      expect(dialogConstructorMock).not.toHaveBeenCalled();
    });

    test("阅读器标签页应按条目 ID 打开对话框", async () => {
      const item = createMockItem(7);
      const zotero = setupActivePane({
        getState: () => ({
          tabs: [{ type: "reader", selected: true, data: { itemID: 7 } }],
        }),
        getSelectedItems: jest.fn(() => []),
      });
      zotero.Items.get.mockImplementation(
        (id: number) =>
          (id === 7 ? item : false) as unknown as Zotero.Item | false,
      );
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(dialogConstructorMock).toHaveBeenCalledWith([
        item as unknown as Zotero.Item,
      ]);
      const instance = dialogConstructorMock.mock.results[0]?.value as {
        open: jest.Mock;
      };
      expect(instance.open).toHaveBeenCalledTimes(1);
    });

    test("阅读器标签页缺少条目 ID 时应提示错误", async () => {
      setupActivePane({
        getState: () => ({
          tabs: [{ type: "reader", selected: true, data: {} }],
        }),
        getSelectedItems: jest.fn(() => []),
      });
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(messageMock.error).toHaveBeenCalledWith(
        "categorial-tags-error-no-item-id",
      );
      expect(dialogConstructorMock).not.toHaveBeenCalled();
    });

    test("阅读器标签页的条目不存在时应视为无有效选择", async () => {
      setupActivePane({
        getState: () => ({
          tabs: [{ type: "reader", selected: true, data: { itemID: 999 } }],
        }),
        getSelectedItems: jest.fn(() => []),
      });
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(messageMock.info).toHaveBeenCalledWith(
        "categorial-tags-no-selection-hint",
      );
      expect(dialogConstructorMock).not.toHaveBeenCalled();
    });

    test("库标签页应把子条目归到顶层父条目", async () => {
      const root = createMockItem(1) as MockItem;
      const middle = createMockItem(2) as MockItem;
      const child = createMockItem(3) as MockItem;
      (middle as unknown as { parentItem?: unknown }).parentItem = root;
      (child as unknown as { parentItem?: unknown }).parentItem = middle;
      const pane = createLibraryPane([child as unknown as Zotero.Item]);
      setupActivePane(pane);
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(pane.getSelectedItems).toHaveBeenCalledTimes(1);
      expect(dialogConstructorMock).toHaveBeenCalledWith([
        root as unknown as Zotero.Item,
      ]);
    });

    test("库标签页没有选中条目时应提示无选择", async () => {
      setupActivePane(createLibraryPane([]));
      const manager = new ShortcutManager();

      await manager.openTagsTabCallback();

      expect(messageMock.info).toHaveBeenCalledWith(
        "categorial-tags-no-selection-hint",
      );
      expect(dialogConstructorMock).not.toHaveBeenCalled();
    });
  });
});
