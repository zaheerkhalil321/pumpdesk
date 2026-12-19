import { describe, expect, it, vi } from "vitest";

import { groupBy } from "@/lib/group-by";
import { ID_BATCH, PAGE_ROWS, readAll, readByIds } from "@/server/read-all";

vi.mock("server-only", () => ({}));

const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `r${i}` }));
/** Answers like the database API: never more than PAGE_ROWS rows at once. */
const table = (count: number) => {
  const all = rows(count);
  return vi.fn(async (from: number, to: number) => ({ data: all.slice(from, Math.min(to + 1, from + PAGE_ROWS)), error: null }));
};

describe("readAll", () => {
  it("reads past the 1,000 rows one answer can hold", async () => {
    const page = table(2300);
    const result = await readAll(page);
    expect(result).toHaveLength(2300);
    expect(new Set(result.map((r) => r.id)).size).toBe(2300);
    expect(page).toHaveBeenCalledTimes(3);
  });

  it("stops after one short answer, and reads nothing from an empty table", async () => {
    const page = table(5);
    expect(await readAll(page)).toHaveLength(5);
    expect(page).toHaveBeenCalledTimes(1);
    expect(await readAll(table(0))).toEqual([]);
  });

  it("is complete when the rows end exactly on a page", async () => {
    expect(await readAll(table(PAGE_ROWS))).toHaveLength(PAGE_ROWS);
  });

  it("throws the database's error", async () => {
    await expect(readAll(async () => ({ data: null, error: new Error("down") }))).rejects.toThrow("down");
  });
});

describe("readByIds", () => {
  it("never puts more ids in one request than its address can hold", async () => {
    const batch = vi.fn(async (ids: string[]) => ({ data: ids.map((id) => ({ id })), error: null }));
    const ids = rows(400).map((r) => r.id);
    expect((await readByIds([...ids, ...ids], batch)).map((r) => r.id)).toEqual(ids);
    expect(batch.mock.calls.map(([part]) => part.length)).toEqual([ID_BATCH, ID_BATCH, 100]);
  });

  it("asks nothing for no ids, and throws when one batch fails", async () => {
    const batch = vi.fn(async () => ({ data: [], error: null }));
    expect(await readByIds([], batch)).toEqual([]);
    expect(batch).not.toHaveBeenCalled();
    await expect(readByIds(["a"], async () => ({ data: null, error: new Error("down") }))).rejects.toThrow("down");
  });
});

describe("groupBy", () => {
  it("keeps the order and leaves out rows without a key", () => {
    const groups = groupBy([{ k: "a", n: 1 }, { k: null, n: 2 }, { k: "b", n: 3 }, { k: "a", n: 4 }], (row) => row.k);
    expect([...groups.keys()]).toEqual(["a", "b"]);
    expect(groups.get("a")?.map((row) => row.n)).toEqual([1, 4]);
  });
});
