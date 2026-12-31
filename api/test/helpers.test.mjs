// @vitest-environment node
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { parsePrincipal, isOwner, getPrincipal } = require("../src/lib/auth.js");
const { validateState } = require("../src/lib/validate.js");
const { getBackupBlobName, getUserBlobName, getContainerName, getPrefix } = require("../src/lib/paths.js");
const { getConnectionString, writeState } = require("../src/lib/store.js");

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64");

const validState = {
  version: 1,
  habits: [
    {
      id: "habit-1",
      name: "Reading 20 minutes",
      icon: "book-open",
      color: "persimmon",
      schedule: { type: "daily" },
      startDate: "2026-01-01",
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "habit-2",
      name: "Strength training",
      icon: "dumbbell",
      color: "teal",
      schedule: { type: "weekly", timesPerWeek: 3 },
      startDate: "2026-01-05",
      status: "archived",
      createdAt: "2026-01-05T00:00:00.000Z",
      archivedOn: "2026-03-01",
    },
  ],
  checkIns: [
    { id: "checkin-1", habitId: "habit-1", date: "2026-01-01", createdAt: "2026-01-01T08:00:00.000Z" },
    { id: "checkin-2", habitId: "habit-1", date: "2026-01-02", createdAt: "2026-01-02T08:00:00.000Z" },
    { id: "checkin-3", habitId: "habit-2", date: "2026-03-01", createdAt: "2026-03-01T08:00:00.000Z" },
  ],
  settings: { language: "zh", theme: "system" },
};

const cloneState = () => JSON.parse(JSON.stringify(validState));
const withHabit = (index, patch) => {
  const state = cloneState();
  state.habits[index] = { ...state.habits[index], ...patch };
  return state;
};
const withSchedule = (schedule) => withHabit(0, { schedule });
const withCheckIn = (index, patch) => {
  const state = cloneState();
  state.checkIns[index] = { ...state.checkIns[index], ...patch };
  return state;
};
/** Archived-habit tests keep only the active habit's check-ins so date bounds stay isolated. */
const withArchivedHabit = (patch) => {
  const state = cloneState();
  state.habits[1] = { ...state.habits[1], ...patch };
  state.checkIns = state.checkIns.filter((checkIn) => checkIn.habitId !== "habit-2");
  return state;
};

describe("auth helpers", () => {
  it("parses the base64 SWA client principal header", () => {
    const principal = parsePrincipal(
      encode({
        identityProvider: "aad",
        userId: "user-1",
        userDetails: "owner@example.com",
        userRoles: ["anonymous", "authenticated", "owner"],
      }),
    );
    expect(principal).toMatchObject({
      identityProvider: "aad",
      userId: "user-1",
      userDetails: "owner@example.com",
      userRoles: ["anonymous", "authenticated", "owner"],
    });
  });

  it("returns null for missing or malformed header values", () => {
    expect(parsePrincipal(undefined)).toBeNull();
    expect(parsePrincipal("")).toBeNull();
    expect(parsePrincipal("not-base64-json")).toBeNull();
  });

  it("requires the owner role", () => {
    expect(isOwner({ userRoles: ["authenticated", "owner"] })).toBe(true);
    expect(isOwner({ userRoles: ["authenticated"] })).toBe(false);
    expect(isOwner(null)).toBe(false);
  });

  it("reads the principal from the request header", () => {
    const request = {
      headers: {
        get: (name) =>
          name === "x-ms-client-principal"
            ? encode({ userId: "abc", userDetails: "me@example.com", userRoles: ["owner"] })
            : undefined,
      },
    };
    expect(getPrincipal(request, {})).toMatchObject({ userId: "abc", userRoles: ["owner"] });
  });

  it("allows the dev bypass only outside Azure and only via HABIT_STREAKLY_DEV_AUTH_BYPASS", () => {
    const request = { headers: { get: () => undefined } };
    const bypass = { HABIT_STREAKLY_DEV_AUTH_BYPASS: "true" };
    expect(isOwner(getPrincipal(request, bypass))).toBe(true);
    expect(getPrincipal(request, { ...bypass, WEBSITE_INSTANCE_ID: "azure-instance" })).toBeNull();
    expect(getPrincipal(request, { ...bypass, WEBSITE_SITE_NAME: "habit-streakly-api" })).toBeNull();
    expect(getPrincipal(request, { ...bypass, AZURE_FUNCTIONS_ENVIRONMENT: "Production" })).toBeNull();
    expect(getPrincipal(request, { ...bypass, AZURE_FUNCTIONS_ENVIRONMENT: "Development" })).not.toBeNull();
    expect(getPrincipal(request, {})).toBeNull();
    expect(getPrincipal(request, { HABIT_STREAKLY_DEV_AUTH_BYPASS: "false" })).toBeNull();
    expect(getPrincipal(request, { BUCKETLIST_DEV_AUTH_BYPASS: "true" })).toBeNull();
  });
});

describe("blob paths", () => {
  it("defaults to the habit-streakly container and prod prefix", () => {
    expect(getContainerName({})).toBe("habit-streakly");
    expect(getPrefix({})).toBe("prod");
    expect(getUserBlobName("user@example.com", {})).toMatch(/^prod\/users\/[a-f0-9]{64}\/state\.json$/);
  });

  it("hashes the user id and honours container / prefix settings", () => {
    const env = { HABIT_STREAKLY_STORAGE_CONTAINER: "my-container", HABIT_STREAKLY_STORAGE_PREFIX: "/dev/" };
    const blobName = getUserBlobName("user@example.com", env);
    expect(getContainerName(env)).toBe("my-container");
    expect(getPrefix(env)).toBe("dev");
    expect(blobName).toMatch(/^dev\/users\/[a-f0-9]{64}\/state\.json$/);
    expect(getBackupBlobName("user@example.com", "2026-12-30T14-22-31-123Z-abcd1234", env)).toMatch(
      /^dev\/backups\/users\/[a-f0-9]{64}\/state-2026-12-30T14-22-31-123Z-abcd1234\.json$/,
    );
    expect(blobName).not.toContain("user@example.com");
    expect(() => getUserBlobName("", env)).toThrow();
  });

  it("ignores the legacy BUCKETLIST_* settings", () => {
    const env = { BUCKETLIST_STORAGE_CONTAINER: "legacy-container", BUCKETLIST_STORAGE_PREFIX: "legacy" };
    expect(getContainerName(env)).toBe("habit-streakly");
    expect(getPrefix(env)).toBe("prod");
  });
});

describe("storage configuration", () => {
  it("requires the explicit Streakly connection string setting", () => {
    expect(
      getConnectionString({ HABIT_STREAKLY_STORAGE_CONNECTION: "primary", AzureWebJobsStorage: "fallback" }),
    ).toBe("primary");
    expect(() => getConnectionString({ AzureWebJobsStorage: "fallback" })).toThrow(
      "HABIT_STREAKLY_STORAGE_CONNECTION is not configured",
    );
    expect(() => getConnectionString({})).toThrow("HABIT_STREAKLY_STORAGE_CONNECTION is not configured");
    expect(() => getConnectionString({ BUCKETLIST_STORAGE_CONNECTION: "legacy" })).toThrow(
      "HABIT_STREAKLY_STORAGE_CONNECTION is not configured",
    );
  });
});

describe("validateState", () => {
  it("accepts a valid Streakly v1 state", () => {
    expect(validateState(validState)).toBe(true);
  });

  it("accepts every documented icon, color, language and theme", () => {
    const icons = [
      "book-open",
      "dumbbell",
      "droplet",
      "moon",
      "pencil",
      "heart",
      "footprints",
      "salad",
      "sun",
      "coffee",
      "music",
      "code",
      "bike",
      "apple",
      "bath",
      "bed",
      "brain",
      "brush",
      "camera",
      "feather",
      "flame",
      "glass-water",
      "guitar",
      "languages",
      "leaf",
      "medal",
      "notebook",
      "palette",
      "pill",
      "plane",
      "smile",
      "sparkles",
      "timer",
      "trophy",
      "wallet",
      "activity",
      "book-heart",
    ];
    for (const icon of icons) expect(validateState(withHabit(0, { icon }))).toBe(true);
    for (const color of [
      "persimmon",
      "ochre",
      "moss",
      "teal",
      "indigo",
      "plum",
      "rose",
      "amber",
      "pine",
      "sky",
      "violet",
      "slate",
    ]) {
      expect(validateState(withHabit(0, { color }))).toBe(true);
    }
    for (const language of ["en", "zh"]) {
      const state = cloneState();
      state.settings.language = language;
      expect(validateState(state)).toBe(true);
    }
    for (const theme of ["light", "dark", "system"]) {
      const state = cloneState();
      state.settings.theme = theme;
      expect(validateState(state)).toBe(true);
    }
    for (const palette of ["seal", "indigo", "pine", "plum", "ochre", "slate", "rose"]) {
      const state = cloneState();
      state.settings.palette = palette;
      expect(validateState(state)).toBe(true);
    }
    const badPalette = cloneState();
    badPalette.settings.palette = "neon";
    expect(validateState(badPalette)).toBe(false);
  });

  it("accepts optional habit notes and rejects notes that are not strings or too long", () => {
    expect(validateState(withHabit(0, { notes: "Read before bed" }))).toBe(true);
    expect(validateState(withHabit(0, { notes: "x".repeat(500) }))).toBe(true);
    expect(validateState(withHabit(0, { notes: "x".repeat(501) }))).toBe(false);
    expect(validateState(withHabit(0, { notes: 42 }))).toBe(false);
    expect(validateState(withHabit(0, { notes: { text: "nope" } }))).toBe(false);
  });

  it("rejects wrong document versions", () => {
    for (const version of [0, 2, 3, 4, "1", null]) {
      const state = cloneState();
      state.version = version;
      expect(validateState(state)).toBe(false);
    }
    const missingVersion = cloneState();
    delete missingVersion.version;
    expect(validateState(missingVersion)).toBe(false);
  });

  it("rejects non-record documents and malformed collections / settings", () => {
    for (const invalid of [null, undefined, [], "state", 1, true]) expect(validateState(invalid)).toBe(false);
    expect(validateState({ ...validState, habits: null })).toBe(false);
    expect(validateState({ ...validState, habits: "nope" })).toBe(false);
    expect(validateState({ ...validState, checkIns: null })).toBe(false);
    expect(validateState({ ...validState, checkIns: {} })).toBe(false);
    expect(validateState({ ...validState, settings: null })).toBe(false);
    expect(validateState({ ...validState, settings: [] })).toBe(false);
    const { settings: _settings, ...withoutSettings } = validState;
    expect(validateState(withoutSettings)).toBe(false);
  });

  it("rejects invalid settings enums", () => {
    const badLanguage = cloneState();
    badLanguage.settings.language = "fr";
    expect(validateState(badLanguage)).toBe(false);
    const missingLanguage = cloneState();
    delete missingLanguage.settings.language;
    expect(validateState(missingLanguage)).toBe(false);
    const numericLanguage = cloneState();
    numericLanguage.settings.language = 1;
    expect(validateState(numericLanguage)).toBe(false);
    const badTheme = cloneState();
    badTheme.settings.theme = "neon";
    expect(validateState(badTheme)).toBe(false);
    const missingTheme = cloneState();
    delete missingTheme.settings.theme;
    expect(validateState(missingTheme)).toBe(false);
  });

  it("rejects unknown habit enums and missing or malformed schedules", () => {
    expect(validateState(withHabit(0, { icon: "rocket" }))).toBe(false);
    expect(validateState(withHabit(0, { icon: 1 }))).toBe(false);
    expect(validateState(withHabit(0, { color: "crimson" }))).toBe(false);
    expect(validateState(withHabit(0, { color: 1 }))).toBe(false);
    expect(validateState(withHabit(0, { status: "deleted" }))).toBe(false);
    expect(validateState(withHabit(0, { status: 1 }))).toBe(false);
    expect(validateState(withHabit(0, { schedule: undefined }))).toBe(false);
    expect(validateState(withHabit(0, { schedule: null }))).toBe(false);
    expect(validateState(withHabit(0, { schedule: "daily" }))).toBe(false);
    expect(validateState(withHabit(0, { schedule: { type: "monthly" } }))).toBe(false);
    expect(validateState(withHabit(0, { schedule: { type: "daily", timesPerWeek: 3 } }))).toBe(false);
  });

  it("enforces weekly and interval schedule ranges with integers only", () => {
    for (const value of [1, 7]) {
      expect(validateState(withSchedule({ type: "weekly", timesPerWeek: value }))).toBe(true);
    }
    for (const value of [0, 8, -1, 1.5, "3", null]) {
      expect(validateState(withSchedule({ type: "weekly", timesPerWeek: value }))).toBe(false);
    }
    expect(validateState(withSchedule({ type: "weekly" }))).toBe(false);
    expect(validateState(withSchedule({ type: "weekly", timesPerWeek: 3, everyDays: 3 }))).toBe(false);
    for (const value of [2, 90]) {
      expect(validateState(withSchedule({ type: "interval", everyDays: value }))).toBe(true);
    }
    for (const value of [0, 1, 91, -2, 2.5, "3", null]) {
      expect(validateState(withSchedule({ type: "interval", everyDays: value }))).toBe(false);
    }
    expect(validateState(withSchedule({ type: "interval" }))).toBe(false);
    expect(validateState(withSchedule({ type: "interval", everyDays: 3, timesPerWeek: 3 }))).toBe(false);
  });

  it("requires a trimmed name of 1 to 30 Unicode code points", () => {
    expect(validateState(withHabit(0, { name: "Reading" }))).toBe(true);
    expect(validateState(withHabit(0, { name: "  读  " }))).toBe(true);
    expect(validateState(withHabit(0, { name: "a".repeat(30) }))).toBe(true);
    expect(validateState(withHabit(0, { name: `  ${"a".repeat(30)}  ` }))).toBe(true);
    expect(validateState(withHabit(0, { name: "a".repeat(31) }))).toBe(false);
    expect(validateState(withHabit(0, { name: "" }))).toBe(false);
    expect(validateState(withHabit(0, { name: "   " }))).toBe(false);
    expect(validateState(withHabit(0, { name: 42 }))).toBe(false);
    expect(validateState(withHabit(0, { name: null }))).toBe(false);
    // 30 emoji are 60 UTF-16 code units but only 30 code points.
    expect(validateState(withHabit(0, { name: "😀".repeat(30) }))).toBe(true);
    expect(validateState(withHabit(0, { name: "😀".repeat(31) }))).toBe(false);
    expect(validateState(withHabit(0, { name: "读".repeat(30) }))).toBe(true);
    expect(validateState(withHabit(0, { name: "读".repeat(31) }))).toBe(false);
  });

  it("rejects empty / duplicate habit ids and malformed habits or timestamps", () => {
    expect(validateState(withHabit(0, { id: "" }))).toBe(false);
    expect(validateState(withHabit(0, { id: 7 }))).toBe(false);
    const duplicateHabit = cloneState();
    duplicateHabit.habits[1].id = "habit-1";
    duplicateHabit.checkIns = duplicateHabit.checkIns.filter((checkIn) => checkIn.habitId !== "habit-2");
    expect(validateState(duplicateHabit)).toBe(false);
    const malformed = cloneState();
    malformed.habits.push({ id: "broken" });
    expect(validateState(malformed)).toBe(false);
    const nullHabit = cloneState();
    nullHabit.habits.push(null);
    expect(validateState(nullHabit)).toBe(false);
    expect(validateState(withHabit(0, { createdAt: "" }))).toBe(false);
    expect(validateState(withHabit(0, { createdAt: 123 }))).toBe(false);
    expect(validateState(withHabit(0, { updatedAt: 123 }))).toBe(false);
    expect(validateState(withHabit(0, { updatedAt: null }))).toBe(false);
    const withoutUpdatedAt = cloneState();
    delete withoutUpdatedAt.habits[0].updatedAt;
    expect(validateState(withoutUpdatedAt)).toBe(true);
    expect(validateState(withHabit(0, { updatedAt: "2026-02-01T00:00:00.000Z" }))).toBe(true);
  });

  it("accepts valid calendar dates and rejects impossible or malformed ones", () => {
    const withStart = (startDate) => withHabit(0, { startDate });
    expect(validateState(withStart("2024-02-29"))).toBe(true);
    expect(validateState(withStart("2000-02-29"))).toBe(true);
    expect(validateState(withStart("2026-02-29"))).toBe(false);
    expect(validateState(withStart("1900-02-29"))).toBe(false);
    expect(validateState(withStart("2026-02-30"))).toBe(false);
    expect(validateState(withStart("2026-04-31"))).toBe(false);
    expect(validateState(withStart("2026-13-01"))).toBe(false);
    expect(validateState(withStart("2026-00-10"))).toBe(false);
    expect(validateState(withStart("2026-01-00"))).toBe(false);
    expect(validateState(withStart("2026-1-01"))).toBe(false);
    expect(validateState(withStart("2026-01-01T00:00:00Z"))).toBe(false);
    expect(validateState(withStart("2026-01-01\n"))).toBe(false);
    expect(validateState(withStart(20260101))).toBe(false);
    expect(validateState(withStart("0000-01-01"))).toBe(false);
    expect(validateState(withCheckIn(0, { date: "2026-02-30" }))).toBe(false);
    expect(validateState(withCheckIn(0, { date: "2026-1-2" }))).toBe(false);
  });

  it("requires archivedOn exactly for archived habits and on or after startDate", () => {
    expect(validateState(withArchivedHabit({ status: "archived", archivedOn: "2026-03-01" }))).toBe(true);
    expect(validateState(withArchivedHabit({ status: "archived", archivedOn: "2026-01-05" }))).toBe(true);
    expect(validateState(withArchivedHabit({ status: "archived", archivedOn: undefined }))).toBe(false);
    expect(validateState(withArchivedHabit({ status: "archived", archivedOn: "2026-01-04" }))).toBe(false);
    expect(validateState(withArchivedHabit({ status: "archived", archivedOn: "2026-02-30" }))).toBe(false);
    expect(validateState(withArchivedHabit({ status: "archived", archivedOn: "" }))).toBe(false);
    expect(validateState(withArchivedHabit({ status: "archived", archivedOn: 20260301 }))).toBe(false);
    expect(validateState(withArchivedHabit({ status: "active", archivedOn: "2026-03-01" }))).toBe(false);
    expect(validateState(withArchivedHabit({ status: "active", archivedOn: null }))).toBe(false);
    expect(validateState(withArchivedHabit({ status: "active", archivedOn: undefined }))).toBe(true);
    const activeHabit = withArchivedHabit({ status: "active" });
    delete activeHabit.habits[1].archivedOn;
    expect(validateState(activeHabit)).toBe(true);
  });

  it("rejects empty / duplicate check-in ids, orphan check-ins and malformed check-ins", () => {
    expect(validateState(withCheckIn(0, { id: "" }))).toBe(false);
    expect(validateState(withCheckIn(0, { id: 1 }))).toBe(false);
    const duplicateId = cloneState();
    duplicateId.checkIns[1].id = "checkin-1";
    expect(validateState(duplicateId)).toBe(false);
    expect(validateState(withCheckIn(0, { habitId: "missing" }))).toBe(false);
    expect(validateState(withCheckIn(0, { habitId: "" }))).toBe(false);
    expect(validateState(withCheckIn(0, { habitId: 42 }))).toBe(false);
    expect(validateState(withCheckIn(0, { createdAt: "" }))).toBe(false);
    expect(validateState(withCheckIn(0, { createdAt: 42 }))).toBe(false);
    const malformed = cloneState();
    malformed.checkIns.push({ id: "broken" });
    expect(validateState(malformed)).toBe(false);
    const nullCheckIn = cloneState();
    nullCheckIn.checkIns.push(null);
    expect(validateState(nullCheckIn)).toBe(false);
  });

  it("rejects duplicate (habitId, date) pairs but allows the same date on another habit", () => {
    const duplicate = cloneState();
    duplicate.checkIns.push({
      ...duplicate.checkIns[0],
      id: "checkin-duplicate",
      createdAt: "2026-01-01T09:00:00.000Z",
    });
    expect(validateState(duplicate)).toBe(false);
    const sharedDate = cloneState();
    sharedDate.checkIns = [
      { id: "c1", habitId: "habit-1", date: "2026-01-05", createdAt: "2026-01-05T08:00:00.000Z" },
      { id: "c2", habitId: "habit-2", date: "2026-01-05", createdAt: "2026-01-05T08:00:00.000Z" },
    ];
    expect(validateState(sharedDate)).toBe(true);
  });

  it("rejects check-ins dated before the habit start date or after its archive date", () => {
    expect(validateState(withCheckIn(0, { date: "2025-12-31" }))).toBe(false);
    expect(validateState(withCheckIn(0, { date: "2026-01-01" }))).toBe(true);
    expect(validateState(withCheckIn(2, { date: "2026-03-02" }))).toBe(false);
    expect(validateState(withCheckIn(2, { date: "2026-03-01" }))).toBe(true);
    expect(validateState(withCheckIn(2, { date: "2026-01-04" }))).toBe(false);
    expect(validateState(withCheckIn(2, { date: "2026-01-05" }))).toBe(true);
  });
});

function createFakeContainer(initialBlobs = {}) {
  const blobs = new Map();
  let revision = 100;
  const uploads = [];

  for (const [name, value] of Object.entries(initialBlobs)) {
    blobs.set(name, {
      body: JSON.stringify(value.state),
      etag: value.etag,
      lastModified: new Date("2026-12-30T10:00:00.000Z"),
    });
  }

  return {
    blobs,
    uploads,
    async createIfNotExists() {},
    getBlockBlobClient(name) {
      return {
        async download() {
          const entry = blobs.get(name);
          if (!entry) {
            const error = new Error("BlobNotFound");
            error.statusCode = 404;
            error.code = "BlobNotFound";
            throw error;
          }
          return {
            etag: entry.etag,
            lastModified: entry.lastModified,
            readableStreamBody: Readable.from([Buffer.from(entry.body, "utf8")]),
          };
        },
        async upload(body, _length, options = {}) {
          const existing = blobs.get(name);
          if (options.conditions?.ifNoneMatch === "*" && existing) {
            const error = new Error("BlobAlreadyExists");
            error.statusCode = 409;
            error.code = "BlobAlreadyExists";
            throw error;
          }
          if (options.conditions?.ifMatch && (!existing || existing.etag !== options.conditions.ifMatch)) {
            const error = new Error("ConditionNotMet");
            error.statusCode = 412;
            error.code = "ConditionNotMet";
            throw error;
          }
          const etag = `"e${++revision}"`;
          blobs.set(name, {
            body: typeof body === "string" ? body : Buffer.from(body).toString("utf8"),
            etag,
            lastModified: new Date("2026-12-30T12:00:00.000Z"),
          });
          uploads.push({ name, etag });
          return { etag };
        },
      };
    },
  };
}

describe("state backups", () => {
  const env = { HABIT_STREAKLY_STORAGE_PREFIX: "test" };
  const userId = "owner-1";
  const stateName = getUserBlobName(userId, env);
  const updatedState = { ...validState, settings: { ...validState.settings, theme: "dark" } };

  it("does not create a backup for a brand-new state", async () => {
    const container = createFakeContainer();

    const result = await writeState(userId, validState, null, env, container);

    expect(result.etag).toBeTruthy();
    expect(result.backupName).toBeNull();
    expect(container.uploads.map((upload) => upload.name)).toEqual([stateName]);
  });

  it("copies the previous state into a dated backup before overwriting it", async () => {
    const container = createFakeContainer({ [stateName]: { state: validState, etag: '"v1"' } });

    const result = await writeState(userId, updatedState, '"v1"', env, container);

    expect(result.backupName).toMatch(
      /^test\/backups\/users\/[a-f0-9]{64}\/state-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{8}\.json$/,
    );
    expect(JSON.parse(container.blobs.get(result.backupName).body)).toEqual(validState);
    expect(JSON.parse(container.blobs.get(stateName).body)).toEqual(updatedState);
    expect(container.uploads.map((upload) => upload.name)).toEqual([result.backupName, stateName]);
  });

  it("skips backup and overwrite when the content is unchanged", async () => {
    const container = createFakeContainer({ [stateName]: { state: validState, etag: '"v1"' } });

    const result = await writeState(userId, { ...validState }, '"v1"', env, container);

    expect(result.etag).toBe('"v1"');
    expect(result.backupName).toBeNull();
    expect(container.uploads).toEqual([]);
  });

  it("does not back up or overwrite when the ETag is stale", async () => {
    const container = createFakeContainer({ [stateName]: { state: validState, etag: '"v1"' } });

    await expect(writeState(userId, updatedState, '"v0"', env, container)).rejects.toMatchObject({
      code: "ConditionNotMet",
      statusCode: 412,
    });
    expect(container.uploads).toEqual([]);
  });

  it("does not back up when the client thinks a state should be created but one already exists", async () => {
    const container = createFakeContainer({ [stateName]: { state: validState, etag: '"v1"' } });

    await expect(writeState(userId, updatedState, null, env, container)).rejects.toMatchObject({
      code: "BlobAlreadyExists",
      statusCode: 409,
    });
    expect(container.uploads).toEqual([]);
  });
});
