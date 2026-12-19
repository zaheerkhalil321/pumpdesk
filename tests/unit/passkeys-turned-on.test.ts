import { afterEach, describe, expect, it, vi } from "vitest";

import { arePasskeysTurnedOn } from "@/lib/auth/passkey-service";

const answer = (body: unknown, ok = true) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => body })));

describe("arePasskeysTurnedOn", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("follows the login service's own setting", async () => {
    answer({ passkeys_enabled: true });
    expect(await arePasskeysTurnedOn()).toBe(true);
    answer({ passkeys_enabled: false });
    expect(await arePasskeysTurnedOn()).toBe(false);
  });

  it("counts as off when the service does not say or cannot be reached", async () => {
    answer({});
    expect(await arePasskeysTurnedOn()).toBe(false);
    answer({ passkeys_enabled: true }, false);
    expect(await arePasskeysTurnedOn()).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await arePasskeysTurnedOn()).toBe(false);
  });
});
