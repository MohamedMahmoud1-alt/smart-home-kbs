// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Page from "@/app/page";
import { DiagnoseInputSchema } from "@/lib/types";
import { diagnose } from "@/lib/diagnose";

/**
 * This mock intentionally does NOT return a canned response. It parses the
 * real request body the same way the API route does (route.ts) and calls
 * the exact same `diagnose()` function, so a bug in the actual engine wiring
 * would fail this test even though no real HTTP request is made. What's
 * *not* covered here is Next.js's own routing/serialization layer — that's
 * what the Playwright spec in e2e/ is for (see tests/e2e/README notes).
 */
function installFetchMock() {
  const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    if (String(url) !== "/api/diagnose") {
      throw new Error(`Unexpected fetch to ${url} in test`);
    }
    const body = JSON.parse(String(init?.body ?? "{}"));
    const parsed = DiagnoseInputSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        json: async () => ({ error: "Invalid diagnose request.", details: parsed.error.issues }),
      } as Response;
    }
    const report = diagnose(parsed.data);
    return { ok: true, json: async () => report } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Page (real component tree + real engine, mocked network transport only)", () => {
  beforeEach(() => {
    installFetchMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it("running a diagnosis with no symptoms enabled shows the no-match state", async () => {
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: /run diagnosis/i }));

    expect(await screen.findByText(/no rule cleared the 50% certainty threshold/i)).toBeInTheDocument();
  });

  it("applying the 'clearly weak signal' preset and running it shows the real diagnosis", async () => {
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: /clearly weak signal/i }));
    await user.click(screen.getByRole("button", { name: /run diagnosis/i }));

    expect(
      (await screen.findAllByText(/move the device closer to the router/i)).length
    ).toBeGreaterThan(0);
    // Both confidence models should be visible, not just one.
    expect(screen.getAllByText("CF").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bayes").length).toBeGreaterThan(0);
  });

  it("the corroborating-evidence preset visibly produces two supporting rules", async () => {
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: /two independent clues/i }));
    await user.click(screen.getByRole("button", { name: /run diagnosis/i }));

    const trace = await screen.findByText(/reasoning trace/i);
    await user.click(trace);
    expect(screen.getByText(/2 rules fired/i)).toBeInTheDocument();
  });

  it("switching device resets the worksheet (no stale symptoms carried over)", async () => {
    const user = userEvent.setup();
    render(<Page />);

    // Enable a smart_light-only-relevant symptom, then switch device away and back.
    const worksheet = screen.getByText("Worksheet").closest("div")!;
    const disconnectedCheckbox = within(worksheet).getByRole("checkbox", {
      name: /app shows the device as disconnected/i,
    });
    await user.click(disconnectedCheckbox);
    expect(disconnectedCheckbox).toBeChecked();

    const deviceSelect = screen.getByRole("combobox", { name: /^device$/i });
    await user.selectOptions(deviceSelect, "multiple_devices");

    // Switch back — the earlier checkbox state must NOT have silently persisted.
    await user.selectOptions(deviceSelect, "smart_light");
    const disconnectedAgain = within(worksheet).getByRole("checkbox", {
      name: /app shows the device as disconnected/i,
    });
    expect(disconnectedAgain).not.toBeChecked();
  });
});
