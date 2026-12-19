import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as api from "../lib/api";
import { resetApiDefaults, type ApiMock } from "./apiMock";
import { makeDiagnosticResult, makePortDiagnostic } from "./fixtures";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  const { createApiMock } = await import("./apiMock");
  return { ...actual, ...createApiMock() };
});

const mockApi = api as unknown as ApiMock;

function destinationSelect() {
  return screen.getByLabelText(/^Destination device/);
}

beforeEach(() => {
  window.localStorage.clear();
  resetApiDefaults(mockApi);
});

async function openTroubleshooting(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await screen.findByTestId("metric-total-devices");
  await user.click(screen.getByRole("button", { name: "Troubleshooting" }));
  await screen.findByLabelText("Diagnostic operation");
}

describe("Troubleshooting tool page", () => {
  it("runs a simulated ping for the chosen source and destination and shows the full result card", async () => {
    const user = userEvent.setup();
    mockApi.runDiagnostic.mockResolvedValue(makeDiagnosticResult());
    await openTroubleshooting(user);

    expect(screen.getByLabelText("Diagnostic operation")).toHaveValue("ping");
    expect(screen.getByLabelText("Source device")).toHaveValue("phone-101");
    expect(destinationSelect()).toHaveValue("tv-101");
    expect(screen.getByText("No diagnostic has been run yet")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Run simulated diagnostic$/ }));

    const card = await screen.findByTestId("diagnostic-result");
    expect(mockApi.runDiagnostic).toHaveBeenCalledWith({
      source_id: "phone-101",
      destination_id: "tv-101",
      operation: "ping",
    });
    expect(within(card).getByText("PASS")).toBeInTheDocument();
    expect(within(card).getByText("Simulated ping: Guest Phone 101 → TV-101")).toBeInTheDocument();
    expect(within(card).getByText("What was checked")).toBeInTheDocument();
    expect(within(card).getByText(/All four simulated replies arrived/)).toBeInTheDocument();
    expect(within(card).getByText("Recommended troubleshooting steps")).toBeInTheDocument();
    expect(within(card).getByText("Packets sent")).toBeInTheDocument();
    expect(within(card).getByText("6 ms (simulated)")).toBeInTheDocument();
    expect(within(card).getByText(/not a real ping, DNS query, port scan or network connection/)).toBeInTheDocument();
  });

  it("runs a one-click TCP port test and shows a failing result when the port is closed", async () => {
    const user = userEvent.setup();
    mockApi.runDiagnostic.mockResolvedValue(makePortDiagnostic(8009, true));
    await openTroubleshooting(user);

    const quickTests = screen.getByRole("region", { name: "Quick tests" });
    await user.click(within(quickTests).getByRole("button", { name: /TCP 8009 Phone 101/ }));

    const card = await screen.findByTestId("diagnostic-result");
    expect(mockApi.runDiagnostic).toHaveBeenCalledWith({
      source_id: "phone-101",
      destination_id: "tv-101",
      operation: "port",
      port: 8009,
    });
    expect(within(card).getByText("Simulated TCP port test: Guest Phone 101 → TV-101 port 8009")).toBeInTheDocument();
    expect(within(card).getByText("8009")).toBeInTheDocument();
    expect(screen.getByLabelText("Diagnostic operation")).toHaveValue("port");
    expect(screen.getByLabelText("TCP port")).toHaveValue(8009);

    // Now fail a port test on a different port.
    mockApi.runDiagnostic.mockResolvedValueOnce(makePortDiagnostic(8080, false));
    const portInput = screen.getByLabelText("TCP port");
    await user.clear(portInput);
    await user.type(portInput, "8080");
    await user.click(screen.getByRole("button", { name: /^Run simulated diagnostic$/ }));

    await waitFor(() => expect(mockApi.runDiagnostic).toHaveBeenCalledTimes(2));
    expect(mockApi.runDiagnostic).toHaveBeenLastCalledWith({
      source_id: "phone-101",
      destination_id: "tv-101",
      operation: "port",
      port: 8080,
    });
    const failedCard = await screen.findByTestId("diagnostic-result");
    expect(within(failedCard).getByText("FAIL")).toBeInTheDocument();
    expect(within(failedCard).getByText("Simulated TCP port test: Guest Phone 101 → TV-101 port 8080")).toBeInTheDocument();
    expect(within(failedCard).getByText(/No simulated service listens on TCP port 8080/)).toBeInTheDocument();
  });

  it("validates the TCP port locally and does not call the API for an invalid port", async () => {
    const user = userEvent.setup();
    await openTroubleshooting(user);

    await user.selectOptions(screen.getByLabelText("Diagnostic operation"), "port");
    const portInput = screen.getByLabelText("TCP port");
    await user.clear(portInput);
    await user.type(portInput, "70000");
    await user.click(screen.getByRole("button", { name: /^Run simulated diagnostic$/ }));

    expect(await screen.findByText("Diagnostic could not run")).toBeInTheDocument();
    expect(screen.getByText("Port must be a whole number between 1 and 65535.")).toBeInTheDocument();
    expect(mockApi.runDiagnostic).not.toHaveBeenCalled();
  });

  it("adapts the form for the discovery operation: phone source and TV destination only", async () => {
    const user = userEvent.setup();
    await openTroubleshooting(user);

    await user.selectOptions(screen.getByLabelText("Diagnostic operation"), "ip_config");
    expect(screen.queryByLabelText("Destination device")).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Diagnostic operation"), "discovery");
    const sourceSelect = screen.getByLabelText("Source device");
    const destSelect = destinationSelect();
    expect(sourceSelect).toHaveValue("phone-101");
    expect(destSelect).toHaveValue("tv-101");
    const sourceOptions = within(sourceSelect).getAllByRole("option");
    expect(sourceOptions.every((option) => option.textContent?.includes("Phone"))).toBe(true);
    const destOptions = within(destSelect).getAllByRole("option");
    expect(destOptions).toHaveLength(2);
    expect(destOptions.every((option) => option.textContent?.includes("TV"))).toBe(true);
  });

  it("shows a validation message when the ping has neither a destination device nor a target IP", async () => {
    const user = userEvent.setup();
    await openTroubleshooting(user);

    await user.selectOptions(destinationSelect(), "");
    expect(screen.getByLabelText("Target IP address (optional)")).toBeEnabled();
    await user.click(screen.getByRole("button", { name: /^Run simulated diagnostic$/ }));

    expect(await screen.findByText("Diagnostic could not run")).toBeInTheDocument();
    expect(screen.getByText("Choose a destination device or enter a target IPv4 address for the ping.")).toBeInTheDocument();
    expect(mockApi.runDiagnostic).not.toHaveBeenCalled();
  });
});
