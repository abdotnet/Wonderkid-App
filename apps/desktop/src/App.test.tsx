import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { api } from "./lib/api";
import { useApp } from "./lib/store";

const account = { id: "1", name: "Ada", email: "ada@example.com" };

function open(bootstrap: { hasAccounts: boolean; account: typeof account | null }, hasPin = false) {
  vi.spyOn(api, "bootstrap").mockResolvedValue({ ...bootstrap, hasPin });
  vi.spyOn(api, "listProfiles").mockResolvedValue([]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  vi.restoreAllMocks();
  useApp.setState({ screen: "loading", account: null });
  vi.spyOn(api, "syncStatus").mockResolvedValue({ state: "offline", lastSyncedAt: null, pending: 0, failed: 0 });
});

describe("onboarding", () => {
  it("welcomes a first-time parent and registers them", async () => {
    const register = vi.spyOn(api, "register").mockResolvedValue(account);
    const user = open({ hasAccounts: false, account: null });

    await user.click(await screen.findByRole("button", { name: "Create parent account" }));
    await user.type(screen.getByLabelText("Your name"), "Ada");
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "correct horse");
    await user.type(screen.getByLabelText("Confirm password"), "correct horse");
    await user.click(screen.getByLabelText("Keep me signed in on this device"));
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(register).toHaveBeenCalledWith("Ada", "ada@example.com", "correct horse", true);
    expect(await screen.findByText("Create a parent PIN")).toBeInTheDocument();
  });

  it("does not submit invalid details", async () => {
    const register = vi.spyOn(api, "register");
    const user = open({ hasAccounts: false, account: null });

    await user.click(await screen.findByRole("button", { name: "Create parent account" }));
    await user.type(screen.getByLabelText("Password"), "short");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Enter your name")).toBeInTheDocument();
    expect(screen.getByText("Use at least 8 characters")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("shows the reason when sign in fails", async () => {
    vi.spyOn(api, "login").mockRejectedValue({ code: "credentials", message: "Wrong email or password." });
    const user = open({ hasAccounts: true, account: null });

    await user.type(await screen.findByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "nope");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong email or password.");
  });

  it("opens the parent area with the PIN and signs out", async () => {
    const logout = vi.spyOn(api, "logout").mockResolvedValue();
    const unlock = vi.spyOn(api, "unlockParent").mockResolvedValue();
    const user = open({ hasAccounts: true, account }, true);

    await user.click(await screen.findByRole("button", { name: "Grown-ups" }));
    await user.type(screen.getByLabelText("Parent PIN"), "2468");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    expect(unlock).toHaveBeenCalledWith("2468");
    expect(await screen.findByRole("status")).toHaveTextContent("Offline");

    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    await user.click(screen.getByRole("button", { name: "Yes, sign out" }));

    expect(logout).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "Parent Sign In" })).toBeInTheDocument();
  });

  it("lets a child's screen sign out only with the parent PIN", async () => {
    const logout = vi
      .spyOn(api, "logout")
      .mockRejectedValueOnce({ code: "parent_locked", message: "Enter the parent PIN first." })
      .mockResolvedValue();
    const unlock = vi.spyOn(api, "unlockParent").mockResolvedValue();
    const user = open({ hasAccounts: true, account }, true);

    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    await user.click(screen.getByRole("button", { name: "Yes, sign out" }));
    await user.type(await screen.findByLabelText("Parent PIN"), "2468");
    await user.click(screen.getByRole("button", { name: "Yes, sign out" }));

    expect(unlock).toHaveBeenCalledWith("2468");
    expect(logout).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole("heading", { name: "Parent Sign In" })).toBeInTheDocument();
  });

  it("tells the parent a reset needs a connection", async () => {
    vi.spyOn(api, "requestPasswordReset").mockRejectedValue({ code: "offline", message: "Connect to the internet and try again." });
    const user = open({ hasAccounts: true, account: null });

    await user.click(await screen.findByRole("button", { name: "Forgot password?" }));
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Connect to the internet");
  });
});
