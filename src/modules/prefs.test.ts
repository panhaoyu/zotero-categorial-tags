jest.mock("../utils/locale", () => ({
  getString: (key: string) => key,
}));

import { preferenceManager } from "./prefs";

describe("PreferencesManager", () => {
  test("register 应向 Zotero 注册插件偏好面板", async () => {
    const register = jest.fn(async () => undefined);
    (globalThis as unknown as { rootURI: string }).rootURI =
      "resource://categorialtags/";
    (globalThis as unknown as { Zotero: unknown }).Zotero = {
      PreferencePanes: { register },
    };

    await preferenceManager.register();

    expect(register).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledWith({
      pluginID: "categorialtags@panhaoyu.com",
      src: "resource://categorialtags/chrome/content/preferences.xhtml",
      label: "prefs-title",
      image: "chrome://categorialtags/content/icons/favicon.png",
      defaultXUL: true,
    });
  });
});
