import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as api from "../lib/api";
import { resetApiDefaults, type ApiMock } from "./apiMock";
import { makeHistory } from "./fixtures";
import type { HistoryItem } from "../lib/types";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  const { createApiMock } = await import("./apiMock");
  return { ...actual, ...createApiMock() };
});

const mockApi = api as unknown as ApiMock;

let storedItems: HistoryItem[] = [];

beforeEach(() => {
  window.localStorage.clear();
  resetApiDefaults(mockApi);
  storedItems = makeHistory();
  mockApi.getHistory.mockImplementation(async (kind?: string) => {
    const filtered = kind ? storedItems.filter((item) => item.kind === kind) : storedItems;
    return {
      items: filtered,
      count: filtered.length,
      total_stored: storedItems.length,
      simulated: true,
    };
  });
  mockApi.clearHistory.mockImplementation(async () => {
    const cleared = storedItems.length;
    storedItems = [];
    return { message: "Diagnostic history cleared.", cleared, simulated: true };
  });
});

async function openLogs(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await screen.findByTestId("metric-total-devices");
  await user.click(screen.getByRole("button", { name: "Diagnostic Logs" }));
  await screen.findByTestId("logs-list");
}

describe("Diagnostic logs page", () => {
  it("lists stored events, expands structured details, filters by kind and clears the log", async () => {
    const user = userEvent.setup();
    await openLogs(user);

    expect(screen.getAllByTestId(/^log-item-/)).toHaveLength(2);
    expect(screen.getByText("Casting diagnostic: Guest Phone 101 → TV-101")).toBeInTheDocument();
    expect(screen.getByText("Simulated ping: Guest Phone 101 → TV-101")).toBeInTheDocument();
    expect(screen.getByTestId("log-count")).toHaveTextContent("Showing 2 events");

    // Expand the first item to see the structured JSON details.
    const firstItem = screen.getByTestId("log-item-h1");
    expect(within(firstItem).queryByTestId("log-details")).not.toBeInTheDocument();
    await user.click(within(firstItem).getByRole("button"));
    const details = within(firstItem).getByTestId("log-details");
    expect(details).toHaveTextContent(/"failed_check": "discovery"/);
    expect(within(firstItem).getByRole("button")).toHaveAttribute("aria-expanded", "true");

    // Collapse again.
    await user.click(within(firstItem).getByRole("button"));
    expect(within(firstItem).queryByTestId("log-details")).not.toBeInTheDocument();

    // Filter by casting.
    await user.click(screen.getByRole("button", { name: "Casting" }));
    await waitFor(() => expect(mockApi.getHistory).toHaveBeenCalledWith("casting", 100));
    await waitFor(() => expect(screen.getAllByTestId(/^log-item-/)).toHaveLength(1));
    expect(screen.getByTestId("log-item-h1")).toBeInTheDocument();
    expect(screen.queryByTestId("log-item-h2")).not.toBeInTheDocument();
    expect(screen.getByTestId("log-count")).toHaveTextContent("Showing 1 casting event · 2 stored in total");

    // Clear all logs.
    await user.click(screen.getByTestId("clear-logs-button"));
    await waitFor(() => expect(mockApi.clearHistory).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("No casting diagnostics yet")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("clear-logs-button")).toBeDisabled());
    expect(screen.queryAllByTestId(/^log-item-/)).toHaveLength(0);

    // Return to all events (still empty after the clear).
    await user.click(screen.getByRole("button", { name: "Show all events" }));
    expect(await screen.findByText("No simulated events yet")).toBeInTheDocument();
    expect(screen.getByTestId("log-count")).toHaveTextContent("Showing 0 events");
  });

  it("refreshes the visible list when Refresh is clicked", async () => {
    const user = userEvent.setup();
    await openLogs(user);

    const callsBefore = mockApi.getHistory.mock.calls.length;
    await user.click(screen.getByRole("button", { name: /^Refresh$/ }));
    await waitFor(() => expect(mockApi.getHistory.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(screen.getAllByTestId(/^log-item-/)).toHaveLength(2);
  });
});
