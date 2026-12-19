import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as api from "../lib/api";
import { resetApiDefaults, type ApiMock } from "./apiMock";
import { makeSummary } from "./fixtures";
import type { NetworkSettingsValues } from "../lib/types";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  const { createApiMock } = await import("./apiMock");
  return { ...actual, ...createApiMock() };
});

const mockApi = api as unknown as ApiMock;

let settingsOverrides: Partial<NetworkSettingsValues> = {};

beforeEach(() => {
  window.localStorage.clear();
  resetApiDefaults(mockApi);
  settingsOverrides = {};
  mockApi.getSummary.mockImplementation(async () => makeSummary({ settings: settingsOverrides }));
  mockApi.updateSettings.mockImplementation(async (changes: Record<string, boolean | number>) => {
    settingsOverrides = { ...settingsOverrides, ...changes };
    return {
      message: "Simulated network settings updated.",
      summary: makeSummary({ settings: settingsOverrides }),
    };
  });
});

async function openControls(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await screen.findByTestId("metric-total-devices");
  await user.click(screen.getByRole("button", { name: "Network Controls" }));
  await screen.findByRole("region", { name: "Simulated services and policies" });
}

describe("Network Controls page", () => {
  it("shows the addressing plan, DNS zone and DHCP lease table", async () => {
    const user = userEvent.setup();
    await openControls(user);

    expect(screen.getByRole("region", { name: "IP addressing plan" })).toHaveTextContent("10.10.20.0/24");
    expect(screen.getByRole("region", { name: "IP addressing plan" })).toHaveTextContent("Simulated Internet (WAN)");
    const dnsZone = screen.getByRole("region", { name: "Simulated DNS records" });
    expect(within(dnsZone).getByText("router.hotelnet.local")).toBeInTheDocument();
    expect(within(dnsZone).getByText("cast.hotelnet.local")).toBeInTheDocument();
    expect(within(dnsZone).getByText("10.10.30.250")).toBeInTheDocument();

    const leaseTable = screen.getByTestId("lease-table");
    expect(within(leaseTable).getByText("10.10.20.101")).toBeInTheDocument();
    expect(within(leaseTable).getByText("Guest Phone 101")).toBeInTheDocument();
    expect(within(leaseTable).getByText("TV-101")).toBeInTheDocument();
    expect(within(leaseTable).getAllByRole("row")).toHaveLength(5); // header + 4 leases
  });

  it("toggles simulated guest isolation and persists the new value after refresh", async () => {
    const user = userEvent.setup();
    await openControls(user);

    const toggle = await screen.findByRole("switch", { name: "Guest isolation: off" });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    await user.click(toggle);

    await waitFor(() => expect(mockApi.updateSettings).toHaveBeenCalledWith({ guest_isolation: true }));
    const enabled = await screen.findByRole("switch", { name: "Guest isolation: on" });
    expect(enabled).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByText("Simulated network settings updated.")).toBeInTheDocument();
  });

  it("validates the DHCP lease time locally and saves a valid value", async () => {
    const user = userEvent.setup();
    await openControls(user);

    const leaseInput = screen.getByLabelText(/Lease time/);
    expect(leaseInput).toHaveValue(24);

    await user.clear(leaseInput);
    await user.type(leaseInput, "0");
    await user.click(screen.getByRole("button", { name: /Save lease time/ }));

    expect(await screen.findByText("Lease time must be a whole number from 1 to 168 hours.")).toBeInTheDocument();
    expect(mockApi.updateSettings).not.toHaveBeenCalled();

    await user.clear(leaseInput);
    await user.type(leaseInput, "12");
    await user.click(screen.getByRole("button", { name: /Save lease time/ }));

    await waitFor(() => expect(mockApi.updateSettings).toHaveBeenCalledWith({ lease_hours: 12 }));
    await waitFor(() => expect(screen.queryByText("Lease time must be a whole number from 1 to 168 hours.")).not.toBeInTheDocument());
    expect(screen.getByText(/Current value: 12 hours\./)).toBeInTheDocument();
    expect(screen.getByLabelText(/Lease time/)).toHaveValue(12);
  });

  it("resets the simulated network from the baseline reset button", async () => {
    const user = userEvent.setup();
    await openControls(user);

    await user.click(screen.getByTestId("reset-simulation-button"));
    await waitFor(() => expect(mockApi.resetNetwork).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/reset to the healthy baseline\. Logs were cleared\./)).toBeInTheDocument();
  });
});
