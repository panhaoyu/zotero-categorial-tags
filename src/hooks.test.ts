jest.mock("./utils/locale", () => ({
  initLocale: jest.fn(),
}));

jest.mock("./modules/preferenceScript", () => ({
  registerPrefsScripts: jest.fn(async () => undefined),
}));

jest.mock("./modules/column", () => ({
  columnManager: {
    register: jest.fn(async () => undefined),
    unregister: jest.fn(),
  },
}));

jest.mock("./modules/shortcuts", () => ({
  shortcutsManager: {
    register: jest.fn(async () => undefined),
    unregister: jest.fn(),
    openTagsTabCallback: jest.fn(async () => undefined),
  },
}));

jest.mock("./modules/prefs", () => ({
  preferenceManager: {
    register: jest.fn(async () => undefined),
  },
}));

jest.mock("./modules/manager", () => ({
  tagManager: {
    register: jest.fn(async () => undefined),
    unregister: jest.fn(),
  },
}));

jest.mock("./utils/logger", () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    log: jest.fn(),
  },
}));

import hooks from "./hooks";
import { initLocale } from "./utils/locale";
import { registerPrefsScripts } from "./modules/preferenceScript";
import { columnManager } from "./modules/column";
import { shortcutsManager } from "./modules/shortcuts";
import { preferenceManager } from "./modules/prefs";
import { tagManager } from "./modules/manager";
import { config } from "../package.json";

const addonMock = {
  data: {
    alive: true,
    ztoolkit: undefined as unknown,
    dialog: undefined as { window?: { close: jest.Mock } } | undefined,
  },
};

const zoteroMock: Record<string, unknown> = {};

describe("hooks", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    addonMock.data.alive = true;
    addonMock.data.dialog = undefined;
    for (const key of Object.keys(zoteroMock)) delete zoteroMock[key];
    zoteroMock.initializationPromise = Promise.resolve();
    zoteroMock.unlockPromise = Promise.resolve();
    zoteroMock.uiReadyPromise = Promise.resolve();
    (globalThis as unknown as { addon: unknown }).addon = addonMock;
    (globalThis as unknown as { Zotero: unknown }).Zotero = zoteroMock;
    (globalThis as unknown as { ztoolkit: unknown }).ztoolkit = {
      unregisterAll: jest.fn(),
    };
  });

  test("onStartup 应按顺序初始化各管理器", async () => {
    await hooks.onStartup();

    expect(initLocale).toHaveBeenCalledTimes(1);
    expect(tagManager.register).toHaveBeenCalledTimes(1);
    expect(columnManager.register).toHaveBeenCalledTimes(1);
    expect(preferenceManager.register).toHaveBeenCalledTimes(1);
    expect(shortcutsManager.register).toHaveBeenCalledTimes(1);
    expect((initLocale as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      (tagManager.register as jest.Mock).mock.invocationCallOrder[0]!,
    );
    expect(
      (tagManager.register as jest.Mock).mock.invocationCallOrder[0],
    ).toBeLessThan(
      (columnManager.register as jest.Mock).mock.invocationCallOrder[0]!,
    );
    expect(
      (columnManager.register as jest.Mock).mock.invocationCallOrder[0],
    ).toBeLessThan(
      (preferenceManager.register as jest.Mock).mock.invocationCallOrder[0]!,
    );
    expect(
      (preferenceManager.register as jest.Mock).mock.invocationCallOrder[0],
    ).toBeLessThan(
      (shortcutsManager.register as jest.Mock).mock.invocationCallOrder[0]!,
    );
  });

  test("onMainWindowLoad 不应覆盖已有 ztoolkit", async () => {
    const toolkit = { unregisterAll: jest.fn() };
    addonMock.data.ztoolkit = toolkit;

    await hooks.onMainWindowLoad({} as Window);
    await hooks.onMainWindowLoad({} as Window);

    expect(addonMock.data.ztoolkit).toBe(toolkit);
  });

  test("onMainWindowUnload 应关闭对话框但不注销 ztoolkit", async () => {
    const unregisterAll = jest.fn();
    const close = jest.fn();
    (globalThis as unknown as { ztoolkit: unknown }).ztoolkit = {
      unregisterAll,
    };
    addonMock.data.dialog = { window: { close } };

    await hooks.onMainWindowUnload({} as Window);

    expect(unregisterAll).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });

  test("onShutdown 应注销全部资源并移除插件实例", () => {
    const unregisterAll = jest.fn();
    const close = jest.fn();
    (globalThis as unknown as { ztoolkit: unknown }).ztoolkit = {
      unregisterAll,
    };
    addonMock.data.dialog = { window: { close } };
    zoteroMock[config.addonInstance] = {};

    hooks.onShutdown();

    expect(shortcutsManager.unregister).toHaveBeenCalledTimes(1);
    expect(tagManager.unregister).toHaveBeenCalledTimes(1);
    expect(columnManager.unregister).toHaveBeenCalledTimes(1);
    expect(unregisterAll).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(addonMock.data.alive).toBe(false);
    expect(zoteroMock[config.addonInstance]).toBeUndefined();
  });

  test("onPrefsEvent 仅在 load 时注册偏好脚本", async () => {
    const window = {} as Window;

    await hooks.onPrefsEvent("load", { window });
    expect(registerPrefsScripts).toHaveBeenCalledWith(window);

    await hooks.onPrefsEvent("other", { window });
    expect(registerPrefsScripts).toHaveBeenCalledTimes(1);
  });

  test("onShortcuts 应分发打开标签页命令并限制触发频率", () => {
    const nowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(1050)
      .mockReturnValueOnce(1100);

    hooks.onShortcuts("open-tag-tab");
    expect(shortcutsManager.openTagsTabCallback).toHaveBeenCalledTimes(1);

    hooks.onShortcuts("open-tag-tab");
    expect(shortcutsManager.openTagsTabCallback).toHaveBeenCalledTimes(1);

    hooks.onShortcuts("open-tag-tab");
    expect(shortcutsManager.openTagsTabCallback).toHaveBeenCalledTimes(2);

    hooks.onShortcuts("unknown-command");
    expect(shortcutsManager.openTagsTabCallback).toHaveBeenCalledTimes(2);

    nowSpy.mockRestore();
  });
});
