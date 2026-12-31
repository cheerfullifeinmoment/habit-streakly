import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Dispatch } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HabitsContext, type HabitsContextValue } from "../store/context";
import type { HabitAction } from "../store/reducer";
import type { PersistedState } from "../types";
import { CloudSyncDialog } from "./CloudSyncDialog";

const localState: PersistedState = {
  version: 1,
  habits: [],
  checkIns: [],
  settings: { language: "en", theme: "system" },
};

const remoteState: PersistedState = {
  version: 1,
  habits: [
    {
      id: "remote-habit",
      name: "Remote habit",
      icon: "moon",
      color: "indigo",
      schedule: { type: "daily" },
      startDate: "2026-12-29",
      status: "active",
      createdAt: "2026-12-29T00:00:00.000Z",
    },
  ],
  checkIns: [],
  settings: { language: "zh", theme: "dark" },
};

function makeContext(resolveConflict = vi.fn()): HabitsContextValue {
  return {
    habits: localState.habits,
    checkIns: localState.checkIns,
    settings: localState.settings,
    today: "2026-12-30",
    storageError: false,
    cloudSync: {
      status: "conflict",
      conflict: {
        kind: "update",
        remote: { state: remoteState, etag: '"e2"', updatedAt: "2026-12-30T10:00:00.000Z" },
      },
      resolveConflict,
      syncNow: vi.fn(),
    },
    dispatch: vi.fn() as unknown as Dispatch<HabitAction>,
    state: localState,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CloudSyncDialog", () => {
  it("explains both copies and lets the owner overwrite the cloud or confirm using cloud data", async () => {
    const user = userEvent.setup();
    const resolveConflict = vi.fn();
    render(
      <HabitsContext.Provider value={makeContext(resolveConflict)}>
        <CloudSyncDialog />
      </HabitsContext.Provider>,
    );

    expect(screen.getByText("Cloud data was updated")).toBeInTheDocument();
    const detail = screen.getByText(/Cloud:/);
    expect(detail).toHaveTextContent("1 habit");
    expect(detail).toHaveTextContent("This browser");
    expect(detail).toHaveTextContent("last modified");

    await user.click(screen.getByRole("button", { name: "Use cloud data" }));
    expect(screen.getByText("Use cloud data?")).toBeInTheDocument();
    expect(resolveConflict).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Cloud data was updated")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Overwrite cloud with this browser" }));
    expect(resolveConflict).toHaveBeenCalledWith("local");
  });

  it("requires a second confirmation for cloud data and offers a local export first", async () => {
    const user = userEvent.setup();
    const resolveConflict = vi.fn();
    const onAnnounce = vi.fn();
    let downloadedName = "";
    Object.defineProperty(URL, "createObjectURL", {
      value: vi.fn(() => "blob:test"),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloadedName = this.download;
    });

    render(
      <HabitsContext.Provider value={makeContext(resolveConflict)}>
        <CloudSyncDialog onAnnounce={onAnnounce} />
      </HabitsContext.Provider>,
    );

    await user.click(screen.getByRole("button", { name: "Use cloud data" }));
    expect(screen.getByText("Use cloud data?")).toBeInTheDocument();
    expect(screen.getByText(/Unsynced changes in this browser will be discarded/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Export local copy" }));
    expect(downloadedName).toBe("streakly-backup-2026-12-30.json");
    expect(onAnnounce).toHaveBeenCalledWith("Exported backup.");

    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Use cloud data" }));
    expect(resolveConflict).toHaveBeenCalledWith("cloud");
  });
});
