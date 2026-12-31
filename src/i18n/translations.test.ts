import { describe, expect, it } from "vitest";
import { dictionaries, en, translate, zh } from "./translations";

describe("translations", () => {
  it("keeps Chinese and English dictionaries in sync", () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const value of [...Object.values(en), ...Object.values(zh)]) {
      expect(value.length).toBeGreaterThan(0);
    }
  });

  it("uses the unified English product terms required by the design", () => {
    expect(en["today.title"]).toBe("Today");
    expect(en["group.doneToday"]).toBe("Done today");
    expect(en["group.completeThisPeriod"]).toBe("Cycle complete");
    expect(en["detail.stats.currentStreak"]).toBe("Current streak");
    expect(en["detail.stats.bestStreak"]).toBe("Best streak");
    expect(en["detail.stats.cyclesCompleted"]).toBe("Cycles completed");
    expect(en["periodPopover.title"]).toBe("Add a check-in");
    expect(en["detail.archive"]).toBe("Archive");
    expect(en["brand.name"]).toBe("Streakly");
  });

  it("uses the Chinese brand name in the Chinese interface", () => {
    expect(zh["brand.name"]).toBe("打卡");
    expect(zh["brand.title"]).toBe("打卡");
    expect(zh["group.upcoming"]).toBe("即将开始");
    expect(zh["today.slogan"]).toContain("印章");
    expect(zh["detail.deleteHighlight"]).toContain("坚持");
    expect(zh["detail.deleteArchivedHighlight"]).toContain("坚持");
    expect(zh["color.rose"]).toBe("玫瑰");
    expect(zh["icon.camera"]).toBe("摄影");
    expect(zh["palette.seal"]).toBe("朱砂");
    expect(zh["palette.indigo"]).toBe("靛青");
    expect(zh["settings.paletteTitle"]).toBe("颜色主题");
  });

  it("uses the required Chinese progress and confirmation wording", () => {
    expect(zh["today.progress.both"]).toBe("今天已打卡 {count} 项，还有 {pending} 项待打卡");
    expect(zh["today.progress.pending.one"]).toBe("今天还有 1 项待打卡");
    expect(zh["today.progress.pending.other"]).toBe("今天还有 {count} 项待打卡");
    expect(zh["today.progress.doneOnly"]).toBe("今天已打卡 {count} 项，没有其他待打卡的习惯。");
    expect(zh["today.progress.none"]).toBe("今天没有待打卡的习惯。");
    expect(zh["group.due"]).toBe("待打卡");
    expect(zh["group.doneToday"]).toBe("今日已打卡");
    expect(zh["group.completeThisPeriod"]).toBe("本周期已完成");
    expect(zh["today.empty.text"]).toBe("先选一件想坚持的小事。");
    expect(zh["detail.archiveMessage"]).toContain("不再出现在今天页");
    expect(zh["detail.archiveMessage"]).toContain("不能再打卡");
    expect(zh["detail.archiveMessage"]).toContain("不能恢复");
    expect(zh["detail.deleteMessage"]).toContain("习惯和全部打卡记录将永久删除");
  });

  it("interpolates parameters and falls back to the key name for missing params", () => {
    expect(translate("en", "schedule.weekly", { count: 3 })).toBe("3× per week");
    expect(translate("zh", "detail.stats.currentStreak")).toBe("当前连续");
    expect(translate("en", "announce.checkedIn", { name: "Read" })).toBe("Checked in Read.");
    expect(translate("en", "habitDialog.nameRequired")).toBe("Name is required.");
    expect(translate("zh", "streak.badge", { count: 5, unit: "天" })).toBe("连续 5 天");
    expect(translate("en", "streak.badge", { count: 5, unit: "days" })).toBe("5 days in a row");
  });

  it("exposes both language dictionaries", () => {
    expect(dictionaries.en).toBe(en);
    expect(dictionaries.zh).toBe(zh);
  });
});
