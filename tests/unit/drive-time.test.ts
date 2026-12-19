import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { estimateDriveMinutes } from "@/features/orders/server/drive-time";
import { previousBlock } from "@/features/orders/travel";

const reply = (body: unknown, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);

describe("estimateDriveMinutes", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("gives Google's drive time to the nearest minute", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply({ routes: [{ duration: "1081s" }] })));
    expect(await estimateDriveMinutes("1 Shop Rd, Warren, ME", "2 Site St, Camden, ME")).toBe(18);
  });

  it("drives from the saved map point when the place has one, else from its address", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() => reply({ routes: [{ duration: "600s" }] }));
    vi.stubGlobal("fetch", fetchMock);
    await estimateDriveMinutes(
      { address: "Randy's yard", latitude: 44.1197918, longitude: -69.2477954 },
      { address: "P Road, Town, ME", latitude: null, longitude: null },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.origin).toEqual({ location: { latLng: { latitude: 44.1197918, longitude: -69.2477954 } } });
    expect(body.destination).toEqual({ address: "P Road, Town, ME" });
  });

  it("asks Google once for the same two places", async () => {
    const fetchMock = vi.fn(() => reply({ routes: [{ duration: "600s" }] }));
    vi.stubGlobal("fetch", fetchMock);
    await estimateDriveMinutes("A Road, Town, ME", "B Road, Town, ME");
    await estimateDriveMinutes("a road, town, me", "B Road, Town, ME");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks with the traffic for when the crew leaves, or for now once that has passed", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() => reply({ routes: [{ duration: "600s" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const onSite = new Date(Date.now() + 24 * 3_600_000);
    await estimateDriveMinutes("I Road, Town, ME", "J Road, Town, ME", onSite);
    await estimateDriveMinutes("I Road, Town, ME", "J Road, Town, ME", new Date(Date.now() - 3_600_000));
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
    expect(bodies[0]).toMatchObject({
      routingPreference: "TRAFFIC_AWARE",
      departureTime: new Date(onSite.getTime() - 30 * 60_000).toISOString(),
    });
    expect(bodies[1].routingPreference).toBe("TRAFFIC_AWARE");
    expect(bodies[1]).not.toHaveProperty("departureTime");
  });

  it("asks again once the traffic answer is old", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(() => reply({ routes: [{ duration: "600s" }] }));
    vi.stubGlobal("fetch", fetchMock);
    await estimateDriveMinutes("K Road, Town, ME", "L Road, Town, ME");
    vi.advanceTimersByTime(11 * 60_000);
    await estimateDriveMinutes("K Road, Town, ME", "L Road, Town, ME");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("returns null when Google refuses or finds no route", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply({ error: {} }, false)));
    expect(await estimateDriveMinutes("C Road, Town, ME", "D Road, Town, ME")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(() => reply({})));
    expect(await estimateDriveMinutes("E Road, Town, ME", "F Road, Town, ME")).toBeNull();
  });

  it("returns null without a key", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    expect(await estimateDriveMinutes("G Road, Town, ME", "H Road, Town, ME")).toBeNull();
  });
});

describe("previousBlock", () => {
  const blocks = [
    { id: "a", pumpId: "p1", startHour: 6 },
    { id: "b", pumpId: "p1", startHour: 10 },
    { id: "c", pumpId: "p2", startHour: 8 },
  ];
  it("picks the latest earlier job on the same pump, or null for the shop", () => {
    expect(previousBlock(blocks, "p1", 12)?.id).toBe("b");
    expect(previousBlock(blocks, "p1", 7)?.id).toBe("a");
    expect(previousBlock(blocks, "p1", 5)).toBeNull();
    expect(previousBlock(blocks, "p1", 12, "b")?.id).toBe("a");
  });
});
