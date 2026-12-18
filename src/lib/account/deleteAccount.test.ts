import { describe, expect, it, vi } from "vitest";
import { deleteAccount } from "./deleteAccount";

const ok = () => Promise.resolve({ error: null });
const fail = (message: string) => () => Promise.resolve({ error: new Error(message) });

describe("deleteAccount", () => {
  it("toglie la foto e poi l'utente, in quest'ordine", async () => {
    const calls: string[] = [];
    const result = await deleteAccount("u1", {
      removeAvatar: async (id) => (calls.push(`avatar:${id}`), { error: null }),
      deleteUser: async (id) => (calls.push(`user:${id}`), { error: null }),
    });
    expect(result).toEqual({ ok: true });
    expect(calls).toEqual(["avatar:u1", "user:u1"]);
  });

  it("se la foto non si toglie, non cancella l'utente", async () => {
    const deleteUser = vi.fn(ok);
    const result = await deleteAccount("u1", { removeAvatar: fail("storage giù"), deleteUser });
    expect(result).toMatchObject({ ok: false, step: "avatar" });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("segnala l'errore della cancellazione dell'utente", async () => {
    const result = await deleteAccount("u1", { removeAvatar: ok, deleteUser: fail("auth giù") });
    expect(result).toMatchObject({ ok: false, step: "user" });
  });
});
