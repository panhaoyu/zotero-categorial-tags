import { getLocaleID, getString, initLocale } from "./locale";

const addonMock = {
  data: {} as {
    locale?: {
      current: {
        formatMessagesSync: jest.Mock;
      };
    };
  },
};

describe("locale", () => {
  beforeEach(() => {
    addonMock.data = {};
    (globalThis as unknown as { addon: unknown }).addon = addonMock;
    delete (globalThis as unknown as Record<string, unknown>).Localization;
  });

  test("未初始化本地化数据时应返回带前缀的键名", () => {
    expect(getString("dialog-title")).toBe("categorialtags-dialog-title");
  });

  test("应格式化消息并传递参数", () => {
    const formatMessagesSync = jest.fn(() => [{ value: "共 2 项" }]);
    addonMock.data.locale = { current: { formatMessagesSync } };

    expect(getString("selection-titles", { args: { length: 2 } })).toBe(
      "共 2 项",
    );
    expect(formatMessagesSync).toHaveBeenCalledWith([
      { id: "categorialtags-selection-titles", args: { length: 2 } },
    ]);
  });

  test("应支持通过字符串参数指定分支", () => {
    const formatMessagesSync = jest.fn(() => [
      {
        value: "默认值",
        attributes: [{ name: "sub", value: "分支值" }],
      },
    ]);
    addonMock.data.locale = { current: { formatMessagesSync } };

    expect(getString("example", "sub")).toBe("分支值");
  });

  test("应支持通过选项指定分支", () => {
    const formatMessagesSync = jest.fn(() => [
      {
        value: "默认值",
        attributes: [{ name: "sub", value: "分支值" }],
      },
    ]);
    addonMock.data.locale = { current: { formatMessagesSync } };

    expect(getString("example", { branch: "sub" })).toBe("分支值");
  });

  test("分支不存在时应返回消息默认值", () => {
    const formatMessagesSync = jest.fn(() => [
      {
        value: "默认值",
        attributes: [{ name: "sub", value: "分支值" }],
      },
    ]);
    addonMock.data.locale = { current: { formatMessagesSync } };

    expect(getString("example", { branch: "missing" })).toBe("默认值");
  });

  test("消息不存在或没有默认值时回退到带前缀键名", () => {
    const formatMessagesSync = jest
      .fn()
      .mockReturnValueOnce([undefined])
      .mockReturnValueOnce([{}]);
    addonMock.data.locale = { current: { formatMessagesSync } };

    expect(getString("missing")).toBe("categorialtags-missing");
    expect(getString("empty")).toBe("categorialtags-empty");
  });

  test("initLocale 应初始化 Fluent 本地化实例", () => {
    const constructorSpy = jest.fn();
    class MockLocalization {
      constructor(resources: string[], sync: boolean) {
        constructorSpy(resources, sync);
      }
    }
    (
      globalThis as unknown as { Localization: typeof MockLocalization }
    ).Localization = MockLocalization;

    initLocale();

    expect(constructorSpy).toHaveBeenCalledWith(
      ["categorialtags-addon.ftl"],
      true,
    );
    expect(addonMock.data.locale?.current).toBeInstanceOf(MockLocalization);
  });

  test("getLocaleID 应添加插件前缀", () => {
    expect(getLocaleID("prefs-title")).toBe("categorialtags-prefs-title");
  });
});
