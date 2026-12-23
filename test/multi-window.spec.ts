import { expect } from "chai";
import {
  closeAllDialogs,
  createItemWithTags,
  delay,
  findDialogWindow,
  pressKey,
  waitForPlugin,
  waitUntil,
} from "./helpers";

interface MultiWindowPane {
  libraryView?: { loaded?: boolean };
  selectItems: (ids: number[]) => Promise<void>;
  getSelectedItems: () => Zotero.Item[];
}

interface MultiWindow extends Window {
  ZoteroPane: MultiWindowPane;
}

describe("多窗口集成测试", () => {
  it("新窗口与关闭窗口后快捷键应保持可用", async () => {
    await waitForPlugin();
    const openMainWindow = (
      Zotero as unknown as { openMainWindow?: () => MultiWindow }
    ).openMainWindow;
    if (typeof openMainWindow !== "function") {
      // Zotero 10 及更早版本没有多窗口能力
      return;
    }

    const item = await createItemWithTags("多窗口测试条目", [
      "#多窗口测试/标签",
    ]);
    await delay(2000);

    const beforeCount = Zotero.getMainWindows().length;
    const newWindow = openMainWindow();
    try {
      await waitUntil(
        () => Zotero.getMainWindows().length === beforeCount + 1,
        "新窗口创建",
        10000,
      );
      await waitUntil(
        () => !!newWindow.ZoteroPane?.libraryView?.loaded,
        "新窗口库视图加载",
        15000,
      );
      await delay(1000);

      const pane = newWindow.ZoteroPane;
      await pane.selectItems([item.id]);
      await waitUntil(
        () =>
          pane.getSelectedItems().some((selected) => selected.id === item.id),
        "新窗口选中条目",
        10000,
      );
      newWindow.focus();
      await delay(500);

      pressKey(newWindow, {
        key: "t",
        code: "KeyT",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      await waitUntil(() => !!findDialogWindow(), "新窗口应打开标签对话框");
      await closeAllDialogs();
    } finally {
      await closeAllDialogs();
      if (newWindow && !newWindow.closed) {
        newWindow.close();
      }
      await waitUntil(
        () => Zotero.getMainWindows().length === beforeCount,
        "新窗口关闭",
        10000,
      );
    }

    await delay(500);
    await waitForPlugin();
    const mainWindow = Zotero.getMainWindow();
    const mainPane = mainWindow.ZoteroPane;
    await mainPane.selectItems([item.id]);
    await waitUntil(
      () =>
        mainPane.getSelectedItems().some((selected) => selected.id === item.id),
      "主窗口选中条目",
      10000,
    );
    pressKey(mainWindow, {
      key: "t",
      code: "KeyT",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    await waitUntil(
      () => !!findDialogWindow(),
      "关闭新窗口后主窗口应仍能打开标签对话框",
    );
    await closeAllDialogs();
    expect(findDialogWindow(), "对话框应已关闭").to.equal(null);
  });
});
