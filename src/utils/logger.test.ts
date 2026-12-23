import { logger } from "./logger";

interface ConsoleMock {
  debug: jest.Mock;
  info: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
  log: jest.Mock;
}

function createConsoleMock(): ConsoleMock {
  return {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    log: jest.fn(),
  };
}

describe("Logger", () => {
  test("应把日志输出到主窗口控制台", () => {
    const consoleMock = createConsoleMock();
    (globalThis as unknown as { Zotero: unknown }).Zotero = {
      getMainWindow: () => ({ console: consoleMock }),
    };

    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    logger.error("e");
    logger.log("l");

    expect(consoleMock.debug).toHaveBeenCalledWith("d");
    expect(consoleMock.info).toHaveBeenCalledWith("i");
    expect(consoleMock.warn).toHaveBeenCalledWith("w");
    expect(consoleMock.error).toHaveBeenCalledWith("e");
    expect(consoleMock.log).toHaveBeenCalledWith("l");
  });

  test("主窗口不可用时应回退到全局控制台", () => {
    (globalThis as unknown as { Zotero: unknown }).Zotero = {
      getMainWindow: () => undefined,
    };
    const infoSpy = jest
      .spyOn(globalThis.console, "info")
      .mockImplementation(() => undefined);
    try {
      logger.info("fallback");
      expect(infoSpy).toHaveBeenCalledWith("fallback");
    } finally {
      infoSpy.mockRestore();
    }
  });
});
