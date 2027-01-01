import type { SupabaseClient } from "@supabase/supabase-js";
import { readdirSync } from "node:fs";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { UsernameDialog } from "@/components/profile/username-dialog";
import { syncProfile } from "@/lib/profile";
import { getSupabaseClient } from "@/lib/supabase/client";
import { defaultUsername, usernameSchema } from "@/lib/validation/profile";

jest.mock("@/lib/supabase/client", () => ({ getSupabaseClient: jest.fn() }));

const USER_ID = "0a1b2c3d-4e5f-6789-abcd-ef0123456789";

type Result = { data?: unknown; error: { message: string; code?: string } | null };

function makeClient({
  read = { data: null, error: null },
  write = { data: null, error: null },
}: { read?: Result; write?: Result }) {
  const update = jest.fn();
  const upsert = jest.fn();
  const from = () => {
    let result = read;
    const builder = {
      select: () => builder,
      eq: () => builder,
      update: (values: unknown) => {
        update(values);
        result = write;
        return builder;
      },
      upsert: (...args: unknown[]) => {
        upsert(...args);
        result = write;
        return builder;
      },
      maybeSingle: () => Promise.resolve(result),
      then: (resolve: (value: Result) => unknown) =>
        Promise.resolve(result).then(resolve),
    };
    return builder;
  };
  return { client: { from } as unknown as SupabaseClient, update, upsert };
}

describe("usernameSchema", () => {
  it("normalizes case and whitespace", () => {
    expect(usernameSchema.parse("  Vinyl_Fan9 ")).toBe("vinyl_fan9");
  });

  it.each(["ab", "a".repeat(21), "has space", "a/b", "naïve", defaultUsername(USER_ID)])(
    "rejects %p",
    (value) => {
      expect(usernameSchema.safeParse(value).success).toBe(false);
    },
  );

  it("rejects every top-level route, so no profile is shadowed", () => {
    const routes = readdirSync("app", { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^[a-z]/.test(entry.name))
      .map((entry) => entry.name);
    expect(routes).toContain("logbook");
    for (const route of routes) {
      expect(usernameSchema.safeParse(route).success).toBe(false);
    }
  });
});

describe("syncProfile", () => {
  it("keeps a chosen username on later sign-ins", async () => {
    const { client, update, upsert } = makeClient({
      read: { data: { username: "vinyl_fan", avatar_url: "old" }, error: null },
    });
    await expect(syncProfile(client, USER_ID, "new")).resolves.toBe("vinyl_fan");
    expect(upsert).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ avatar_url: "new" });
  });

  it("creates a profile with the default username on first sign-in", async () => {
    const { client, upsert } = makeClient({});
    await expect(syncProfile(client, USER_ID, null)).resolves.toBe(
      "u_0a1b2c3d4e5f",
    );
    expect(upsert).toHaveBeenCalledWith(
      { id: USER_ID, username: "u_0a1b2c3d4e5f", avatar_url: null },
      { onConflict: "id", ignoreDuplicates: true },
    );
  });

  it("does not write anything when the profile can't be read", async () => {
    const { client, upsert } = makeClient({
      read: { error: { message: "boom" } },
    });
    await expect(syncProfile(client, USER_ID, null)).rejects.toThrow("boom");
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("UsernameDialog", () => {
  async function submit(write: Result, text: string) {
    const { client, update } = makeClient({ write });
    (getSupabaseClient as jest.Mock).mockReturnValue(client);
    const onSaved = jest.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UsernameDialog userId={USER_ID} username="u_old" onSaved={onSaved} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Edit username" }));
    const input = await screen.findByLabelText("Username");
    await userEvent.clear(input);
    await userEvent.type(input, text);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    return { onSaved, update };
  }

  it("saves the normalized username and closes", async () => {
    const { onSaved, update } = await submit(
      { data: { username: "vinyl_fan" }, error: null },
      "Vinyl_Fan",
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("vinyl_fan"));
    expect(update).toHaveBeenCalledWith({ username: "vinyl_fan" });
    await waitFor(() => expect(screen.queryByLabelText("Username")).toBeNull());
  });

  it.each<[string, Result, string, RegExp]>([
    ["a taken name", { error: { message: "duplicate key", code: "23505" } }, "taken", /already taken/],
    ["a missing profile", { data: null, error: null }, "someone", /could not be found/],
    ["a reserved name", { data: null, error: null }, "logbook", /reserved/],
  ])("explains %s", async (_name, write, text, message) => {
    const { onSaved } = await submit(write, text);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(onSaved).not.toHaveBeenCalled();
  });
});
