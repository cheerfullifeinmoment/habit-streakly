import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { addDays, todayLocal } from "./domain/dates";
import { STORAGE_KEY } from "./store/storage";
import type { CheckIn, Habit, PersistedState } from "./types";
import { formatShortDate } from "./utils/dateFormat";

function seedState(state: PersistedState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function readStoredState(): PersistedState {
  return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as PersistedState;
}

function habit(overrides: Partial<Habit> & { startDate: string }): Habit {
  return {
    id: "habit-1",
    name: "Read",
    icon: "book-open",
    color: "persimmon",
    schedule: { type: "daily" },
    status: "active",
    createdAt: `${overrides.startDate}T01:00:00.000Z`,
    ...overrides,
  };
}

function checkIn(overrides: Partial<CheckIn> & { date: string }): CheckIn {
  return {
    id: `checkin-${overrides.date}`,
    habitId: "habit-1",
    createdAt: `${overrides.date}T01:00:00.000Z`,
    ...overrides,
  };
}

function makeState(habits: Habit[], checkIns: CheckIn[] = []): PersistedState {
  return { version: 1, habits, checkIns, settings: { language: "en", theme: "system" } };
}

function mockFile(text: string, size = text.length): File {
  return { text: () => Promise.resolve(text), size } as unknown as File;
}

function chooseImportFile(file: File) {
  const input = screen.getByTestId("import-file-input");
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  fireEvent.change(input);
}

function statCard(label: string): HTMLElement {
  const labelElement = screen.getByText(label);
  const card = labelElement.parentElement;
  if (!card) throw new Error(`No stat card for ${label}`);
  return card;
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  document.documentElement.lang = "en";
  document.title = "Streakly";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Today page workflow", () => {
  it("creates a daily habit, checks in, undoes, and persists to localStorage", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    render(<App />);

    expect(screen.getByText("Pick one small thing to stick with.")).toBeInTheDocument();
    expect(screen.getByText("Small habits, stamped one day at a time.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New habit" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("New habit")).toBeInTheDocument();
    expect(within(dialog).getByText("Check in once a day · starting today")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Name"), "Read 20 minutes");
    await user.click(within(dialog).getByRole("button", { name: "Start tracking" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "To check in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View history for Read 20 minutes" })).toBeInTheDocument();
    expect(screen.getByText("Filled dot = checked in · Hollow dot = not checked in")).toBeInTheDocument();
    expect(screen.getByText("Read 20 minutes")).toBeInTheDocument();
    expect(screen.getByText("Every day")).toBeInTheDocument();
    expect(screen.getByText("1 habit still to check in today")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Check in Read 20 minutes" }));
    expect(screen.getByRole("heading", { name: "Done today" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read 20 minutes is checked in today" })).toBeDisabled();
    expect(screen.getByText(/1 day in a row/)).toBeInTheDocument();
    expect(screen.getByText("Checked in")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();

    const stored = readStoredState();
    expect(stored.version).toBe(1);
    expect(stored.habits).toHaveLength(1);
    expect(stored.habits[0]).toMatchObject({
      name: "Read 20 minutes",
      startDate: today,
      status: "active",
      schedule: { type: "daily" },
    });
    expect(stored.checkIns).toHaveLength(1);
    expect(stored.checkIns[0]).toMatchObject({ habitId: stored.habits[0].id, date: today });

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("heading", { name: "To check in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check in Read 20 minutes" })).toBeInTheDocument();
    expect(readStoredState().checkIns).toHaveLength(0);
  });

  it("creates weekly and interval habits and shows live preview text", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "New habit" }));
    let dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Gym");
    await user.click(within(dialog).getByRole("button", { name: "Weekly" }));
    await user.click(within(dialog).getByRole("button", { name: "Increase Times per week" }));
    expect(within(dialog).getByText(/4× per week/)).toBeInTheDocument();
    expect(within(dialog).getAllByText(/Monday to Sunday/).length).toBeGreaterThan(0);
    expect(within(dialog).getByText(/4× \/ week/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Start tracking" }));
    expect(screen.getByText("Gym")).toBeInTheDocument();
    expect(screen.getByText(/4× per week/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New habit" }));
    dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Walk");
    await user.click(within(dialog).getByRole("button", { name: "Custom" }));
    await user.click(within(dialog).getByRole("button", { name: "Increase Days per cycle" }));
    expect(within(dialog).getAllByText(/Check in once every 4 days/).length).toBeGreaterThan(0);
    expect(within(dialog).getByText(/First cycle/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Start tracking" }));
    expect(screen.getByText("Walk")).toBeInTheDocument();
    expect(screen.getByText(/Every 4 days/)).toBeInTheDocument();
    expect(screen.getByText("2 habits still to check in today")).toBeInTheDocument();
  });

  it("shows a prominent warning with export action when local storage fails", async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("export a JSON backup now");
    expect(within(alert).getByRole("button", { name: "Export backup now" })).toBeInTheDocument();
    setItemSpy.mockRestore();
  });

  it("allows choosing a future start date and lists the habit under Upcoming without check-in", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    const future = addDays(today, 5);
    render(<App />);

    await user.click(screen.getByRole("button", { name: "New habit" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Future habit");
    const dateInput = within(dialog).getByLabelText("Start date");
    expect(dateInput).toHaveAttribute("min", today);
    expect(dateInput).toHaveValue(today);

    fireEvent.change(dateInput, { target: { value: future } });
    expect(within(dialog).getByText(/Check in once a day · starting \d{2}\/\d{2}/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Start tracking" }));

    expect(screen.getByRole("heading", { name: "Upcoming" })).toBeInTheDocument();
    expect(screen.getByText(/Starts on/)).toBeInTheDocument();
    const scheduled = screen.getByRole("button", { name: /Future habit starts on/ });
    expect(scheduled).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Check in Future habit" })).not.toBeInTheDocument();
    expect(readStoredState().habits[0].startDate).toBe(future);

    await user.click(screen.getByRole("button", { name: "Open details for Future habit" }));
    expect(screen.getByText(/No cycles yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check in Future habit today" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getByRole("menuitem", { name: "Archive" })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeEnabled();
  });

  it("creates and edits a habit with notes and the expanded icon and color choices", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "New habit" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Photo walk");
    await user.type(within(dialog).getByLabelText("Notes (optional)"), "Bring the 35mm lens");
    await user.click(within(dialog).getByRole("button", { name: "Photography" }));
    await user.click(within(dialog).getByRole("button", { name: "Rose" }));
    await user.click(within(dialog).getByRole("button", { name: "Start tracking" }));

    const stored = readStoredState();
    expect(stored.habits[0]).toMatchObject({
      name: "Photo walk",
      notes: "Bring the 35mm lens",
      icon: "camera",
      color: "rose",
    });

    await user.click(screen.getByRole("button", { name: "Open details for Photo walk" }));
    expect(screen.getByText("Notes")).toBeInTheDocument();
    expect(screen.getByText("Bring the 35mm lens")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit habit" }));
    const editDialog = screen.getByRole("dialog");
    const notesInput = within(editDialog).getByLabelText("Notes (optional)");
    expect(notesInput).toHaveValue("Bring the 35mm lens");
    await user.clear(notesInput);
    await user.type(notesInput, "Bring the 50mm lens");
    await user.click(within(editDialog).getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Bring the 50mm lens")).toBeInTheDocument();
    expect(readStoredState().habits[0].notes).toBe("Bring the 50mm lens");
  });

  it("shows today's progress hero, history buttons and Today / All habits / Archived tabs", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    seedState(
      makeState([
        habit({ id: "one", name: "Active One", startDate: today }),
        habit({ id: "two", name: "Active Two", startDate: today, icon: "dumbbell" }),
        habit({
          id: "archived-one",
          name: "Archived Habit",
          startDate: today,
          status: "archived",
          archivedOn: today,
        }),
      ]),
    );
    render(<App />);

    expect(screen.getByRole("heading", { name: "Today's progress" })).toBeInTheDocument();
    expect(screen.getByText("0 of 2 habits completed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View history for Active One" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "To check in" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /All habits/ }));
    expect(screen.queryByRole("heading", { name: "To check in" })).not.toBeInTheDocument();
    expect(screen.getByText("Active One")).toBeInTheDocument();
    expect(screen.getByText("Active Two")).toBeInTheDocument();
    expect(screen.queryByText("Archived Habit")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Archived/ }));
    expect(screen.getByText("Archived Habit")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open archived habit Archived Habit" })).toBeInTheDocument();
    expect(screen.queryByText("Active One")).not.toBeInTheDocument();
  });
});

describe("Habit detail, history and recalculation", () => {
  it("checks in from detail, edits a past period in the popover, recalculates streaks and undoes", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    const firstDay = addDays(today, -2);
    const secondDay = addDays(today, -1);
    seedState(
      makeState([habit({ startDate: firstDay })], [checkIn({ date: firstDay }), checkIn({ date: secondDay })]),
    );
    render(<App />);

    expect(screen.getByText(/2 days in a row/)).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Last 14 days: 2 days checked in, 12 days not checked in" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open details for Read" }));

    expect(screen.getByRole("heading", { level: 1, name: "Read" })).toBeInTheDocument();
    expect(within(statCard("Current streak")).getByText("2")).toBeInTheDocument();
    expect(within(statCard("Best streak")).getByText("2")).toBeInTheDocument();
    expect(within(statCard("Cycles completed")).getByText("2")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Habit strength" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Cycle completion rate" })).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
    expect(screen.getByText("Today · not checked in")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Check in Read today" }));
    expect(screen.getByText("Today · checked in")).toBeInTheDocument();
    expect(within(statCard("Current streak")).getByText("3")).toBeInTheDocument();
    expect(within(statCard("Best streak")).getByText("3")).toBeInTheDocument();
    expect(within(statCard("Cycles completed")).getByText("3")).toBeInTheDocument();

    const firstRange = formatShortDate(firstDay, "en");
    const periodButton = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-label")?.includes(`Cycle ${firstRange}`));
    expect(periodButton).toBeTruthy();
    await user.click(periodButton as HTMLElement);

    const popover = screen.getByRole("dialog");
    expect(within(popover).getByText("Add a check-in")).toBeInTheDocument();
    expect(within(popover).getByText("Adjusting past check-ins recalculates your streaks.")).toBeInTheDocument();
    const dateCheckbox = within(popover).getByRole("checkbox");
    expect(dateCheckbox).toHaveAttribute("aria-checked", "true");
    await user.click(dateCheckbox);
    expect(dateCheckbox).toHaveAttribute("aria-checked", "false");

    expect(within(statCard("Current streak")).getByText("2")).toBeInTheDocument();
    expect(within(statCard("Best streak")).getByText("2")).toBeInTheDocument();
    expect(within(statCard("Cycles completed")).getByText("2")).toBeInTheDocument();

    const undoButtons = screen.getAllByRole("button", { name: "Undo" });
    await user.click(undoButtons[undoButtons.length - 1]);
    expect(within(statCard("Current streak")).getByText("3")).toBeInTheDocument();
    expect(within(statCard("Cycles completed")).getByText("3")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")[0]).toHaveAttribute("aria-checked", "true");

    await user.click(within(popover).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("locks the period rule once check-ins exist and keeps name editing available", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    seedState(makeState([habit({ startDate: today })], [checkIn({ date: today })]));
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Open details for Read" }));
    await user.click(screen.getByRole("button", { name: "Edit habit" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/period rule is locked/i)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Weekly" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Custom" })).toBeDisabled();
    const nameInput = within(dialog).getByLabelText("Name");
    await user.clear(nameInput);
    await user.type(nameInput, "Read daily");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(screen.getByRole("heading", { level: 1, name: "Read daily" })).toBeInTheDocument();
  });

  it("saves edits on a habit created before today and lets the start date change up to the earliest check-in", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    const start = addDays(today, -1);
    seedState(makeState([habit({ startDate: start })], [checkIn({ date: start })]));
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Open details for Read" }));
    await user.click(screen.getByRole("button", { name: "Edit habit" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeEnabled();

    const dateInput = within(dialog).getByLabelText("Start date");
    expect(dateInput).toHaveValue(start);

    fireEvent.change(dateInput, { target: { value: today } });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/can't be after your earliest check-in/);
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeDisabled();

    const earlier = addDays(start, -3);
    fireEvent.change(dateInput, { target: { value: earlier } });
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeEnabled();
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readStoredState().habits[0].startDate).toBe(earlier);
  });

  it("archives to read-only, hides from Today, opens from settings and permanently deletes", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    seedState(makeState([habit({ startDate: today })], [checkIn({ date: today })]));
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Open details for Read" }));
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    const archiveDialog = screen.getByRole("alertdialog");
    expect(within(archiveDialog).getByText(/no longer appear on Today/i)).toBeInTheDocument();
    expect(within(archiveDialog).getByText(/can't be restored/i)).toBeInTheDocument();
    await user.click(within(archiveDialog).getByRole("button", { name: "Archive" }));

    expect(screen.getByText("Archived")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit habit" })).not.toBeInTheDocument();
    expect(screen.queryByText("Current cycle")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cycle .*Open to view/ })).not.toBeInTheDocument();
    expect(readStoredState().habits[0]).toMatchObject({ status: "archived", archivedOn: today });

    await user.click(screen.getByRole("button", { name: "Back to Today" }));
    expect(screen.getByText("Pick one small thing to stick with.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Settings" }));
    const settings = screen.getByRole("dialog");
    await user.click(within(settings).getByRole("button", { name: "View archived habits (1)" }));
    expect(screen.getByRole("heading", { name: "Archived habits (1)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open archived habit Read" }));
    expect(screen.getByText("Archived")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit habit" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    const deleteDialog = screen.getByRole("alertdialog");
    expect(within(deleteDialog).getByText(/all of its check-ins will be permanently deleted/i)).toBeInTheDocument();
    expect(within(deleteDialog).getByText("You showed up. That's worth remembering.")).toBeInTheDocument();
    await user.click(within(deleteDialog).getByRole("button", { name: "Delete permanently" }));
    expect(screen.getByRole("heading", { name: "Archived habits (0)" })).toBeInTheDocument();
    expect(screen.getByText("No archived habits yet.")).toBeInTheDocument();
    const stored = readStoredState();
    expect(stored.habits).toHaveLength(0);
    expect(stored.checkIns).toHaveLength(0);
  });
});

describe("Settings", () => {
  it("switches language and theme immediately and remembers them", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(document.documentElement.dataset.palette).toBe("seal");

    await user.click(screen.getByRole("button", { name: "Settings" }));
    const settings = screen.getByRole("dialog");
    expect(within(settings).getByRole("heading", { name: "Settings" })).toBeInTheDocument();

    await user.click(within(settings).getByRole("button", { name: "Dark" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(readStoredState().settings.theme).toBe("dark");

    await user.click(within(settings).getByRole("button", { name: "Light" }));
    expect(document.documentElement).not.toHaveClass("dark");

    await user.click(within(settings).getByRole("button", { name: "Indigo" }));
    expect(document.documentElement.dataset.palette).toBe("indigo");
    expect(readStoredState().settings.palette).toBe("indigo");

    await user.click(within(settings).getByRole("button", { name: "中文" }));
    expect(screen.getByRole("heading", { name: "设置" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(document.title).toBe("打卡");
    expect(readStoredState().settings.language).toBe("zh");
    expect(screen.getByRole("button", { name: "靛青" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "完成" }));
    expect(screen.getByRole("button", { name: "设置" })).toBeInTheDocument();
    expect(screen.getByText("今天没有待打卡的习惯。")).toBeInTheDocument();
  });

  it("exports with the local-date filename and imports only after summary confirmation", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    const existing = habit({ id: "existing", name: "Existing", startDate: addDays(today, -1) });
    seedState(makeState([existing], [checkIn({ id: "c-existing", habitId: "existing", date: addDays(today, -1) })]));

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

    render(<App />);
    await user.click(screen.getByRole("button", { name: "Settings" }));
    const settings = screen.getByRole("dialog");
    await user.click(within(settings).getByRole("button", { name: "Export JSON" }));
    expect(downloadedName).toBe(`streakly-backup-${today}.json`);
    expect(within(settings).getByText("Backup exported.")).toBeInTheDocument();

    chooseImportFile(mockFile("{not valid json"));
    expect(await within(settings).findByRole("alert")).toHaveTextContent("isn't a valid Streakly backup");
    expect(readStoredState().habits[0].name).toBe("Existing");

    chooseImportFile(mockFile(JSON.stringify({ version: 2, habits: [], checkIns: [] })));
    expect(await within(settings).findByRole("alert")).toHaveTextContent("version (2)");
    expect(readStoredState().habits[0].name).toBe("Existing");

    const imported = makeState(
      [
        habit({ id: "imported-1", name: "Imported Reading", startDate: addDays(today, -1) }),
        habit({ id: "imported-2", name: "Imported Walk", startDate: today, icon: "footprints", color: "moss" }),
      ],
      [checkIn({ id: "c-imported", habitId: "imported-1", date: addDays(today, -1) })],
    );
    imported.settings = { language: "en", theme: "light" };
    chooseImportFile(mockFile(JSON.stringify(imported)));

    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText(/2 habits, 1 check-in/)).toBeInTheDocument();
    await user.click(within(confirm).getByRole("button", { name: "Import" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText("Imported Reading")).toBeInTheDocument();
    expect(screen.getByText("Imported Walk")).toBeInTheDocument();
    expect(readStoredState()).toEqual(imported);

    // The invalid import never replaced data; the confirmed one did.
    expect(readStoredState().habits.map((entry) => entry.id)).toEqual(["imported-1", "imported-2"]);
  });

  it("closes only the top dialog when Escape is pressed over a nested confirm", async () => {
    const user = userEvent.setup();
    const today = todayLocal();
    const existing = habit({ id: "existing", name: "Existing", startDate: today });
    seedState(makeState([existing]));
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const imported = makeState([habit({ id: "imported", name: "Imported", startDate: today })]);
    chooseImportFile(mockFile(JSON.stringify(imported)));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(readStoredState().habits[0].name).toBe("Existing");
  });
});
