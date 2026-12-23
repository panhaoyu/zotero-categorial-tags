jest.mock("./hooks", () => ({
  __esModule: true,
  default: { onStartup: jest.fn() },
}));

jest.mock("./utils/ztoolkit", () => ({
  createZToolkit: jest.fn(() => ({ marker: "toolkit" })),
}));

import Addon from "./addon";
import hooks from "./hooks";
import { createZToolkit } from "./utils/ztoolkit";

describe("Addon", () => {
  test("构造函数应初始化插件数据与环境", () => {
    (globalThis as unknown as { __env__: string }).__env__ = "test";

    const addon = new Addon();

    expect(createZToolkit).toHaveBeenCalledTimes(1);
    expect(addon.data.alive).toBe(true);
    expect(addon.data.env).toBe("test");
    expect(addon.data.ztoolkit).toEqual({ marker: "toolkit" });
    expect(addon.data.prefs).toEqual({});
    expect(addon.hooks).toBe(hooks);
    expect(addon.api).toEqual({});
  });
});
