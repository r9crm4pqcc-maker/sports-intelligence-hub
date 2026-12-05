import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { readDeskStorage, writeDeskStorage } from "../lib/desk-storage";
import { emptyDesk, loadDesk, saveDesk } from "../lib/sports-desk";

describe("desk persistence", () => {
  beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("saves and reloads a desk larger than localStorage quota without using setItem", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    const desk = emptyDesk();
    desk.favorites = ["Cincinnati", "x".repeat(6 * 1024 * 1024)];
    expect(await saveDesk(desk)).toBe(true);
    expect(await loadDesk()).toEqual(desk);
  });

  it("migrates all existing data and preserves unrelated storage", async () => {
    const desk = emptyDesk();
    desk.favorites = ["New Orleans"];
    localStorage.setItem("sauce-desk-v1", JSON.stringify(desk));
    localStorage.setItem("other-app-data", "keep");
    expect(await loadDesk()).toEqual(desk);
    expect(localStorage.getItem("sauce-desk-v1")).toBeNull();
    expect(localStorage.getItem("other-app-data")).toBe("keep");
    expect(await loadDesk()).toEqual(desk);
  });

  it("preserves the prior save and reports failure when both stores are unavailable", async () => {
    const previous = JSON.stringify(emptyDesk());
    localStorage.setItem("sauce-desk-v1", previous);
    vi.stubGlobal("indexedDB", undefined);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    expect(await writeDeskStorage("new data")).toBe(false);
    expect(localStorage.getItem("sauce-desk-v1")).toBe(previous);
    expect(await readDeskStorage()).toBe(previous);
  });

  it("keeps the latest write when multiple saves arrive together", async () => {
    expect(await Promise.all([writeDeskStorage("first"), writeDeskStorage("second"), writeDeskStorage("latest")])).toEqual([true, true, true]);
    expect(await readDeskStorage()).toBe("latest");
  });

  it("falls back to localStorage when IndexedDB is unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);
    expect(await writeDeskStorage("fallback")).toBe(true);
    expect(await readDeskStorage()).toBe("fallback");
  });
});