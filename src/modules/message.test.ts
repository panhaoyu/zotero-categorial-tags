jest.mock("../utils/locale", () => ({
  getString: (key: string) => key,
}));

import Message from "./message";

interface DialogInstance {
  addCell: jest.Mock;
  addButton: jest.Mock;
  open: jest.Mock;
}

const dialogConstructorMock = jest.fn();
let dialogInstance: DialogInstance;

function getDialogInstance(): DialogInstance {
  return dialogInstance;
}

describe("Message", () => {
  beforeEach(() => {
    dialogConstructorMock.mockReset();
    dialogConstructorMock.mockImplementation(() => {
      dialogInstance = {
        addCell: jest.fn(),
        addButton: jest.fn(),
        open: jest.fn(),
      };
      return dialogInstance;
    });
    (globalThis as unknown as { ztoolkit: unknown }).ztoolkit = {
      Dialog: dialogConstructorMock,
    };
  });

  test("info 应显示信息对话框", () => {
    Message.info("完成");

    expect(dialogConstructorMock).toHaveBeenCalledWith(1, 1);
    expect(getDialogInstance().addCell).toHaveBeenCalledWith(0, 0, {
      tag: "span",
      properties: { innerHTML: "完成" },
    });
    expect(getDialogInstance().open).toHaveBeenCalledWith(
      "categorial-tags-dialog-title-info",
    );
    expect(getDialogInstance().addButton).toHaveBeenCalledWith(
      "categorial-tags-ok",
    );
  });

  test("warning 应显示警告对话框且不追加错误提示", () => {
    Message.warning("注意");

    expect(getDialogInstance().addCell).toHaveBeenCalledWith(0, 0, {
      tag: "span",
      properties: { innerHTML: "注意" },
    });
    expect(getDialogInstance().open).toHaveBeenCalledWith(
      "categorial-tags-dialog-title-warning",
    );
  });

  test("error 应追加 GitHub 反馈提示并显示错误标题", () => {
    Message.error("失败");

    expect(getDialogInstance().addCell).toHaveBeenCalledWith(0, 0, {
      tag: "span",
      properties: {
        innerHTML: "失败<br/>categorial-tags-error-github-hint",
      },
    });
    expect(getDialogInstance().open).toHaveBeenCalledWith(
      "categorial-tags-dialog-title-error",
    );
    expect(getDialogInstance().addButton).toHaveBeenCalledWith(
      "categorial-tags-ok",
    );
  });
});
