import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as api from "../lib/api";
import { resetApiDefaults, type ApiMock } from "./apiMock";
import { makeCastingResult } from "./fixtures";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  const { createApiMock } = await import("./apiMock");
  return { ...actual, ...createApiMock() };
});

const mockApi = api as unknown as ApiMock;

beforeEach(() => {
  window.localStorage.clear();
  resetApiDefaults(mockApi);
});

async function openCastingPage(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await screen.findByTestId("metric-total-devices");
  await user.click(screen.getByRole("button", { name: "Smart-TV Casting" }));
  await screen.findByLabelText("Source: guest phone");
}

describe("Smart-TV casting diagnostics page", () => {
  it("runs the casting diagnostic for the selected phone and TV and shows a passing nine-step checklist", async () => {
    const user = userEvent.setup();
    mockApi.runCasting.mockResolvedValue(makeCastingResult(null));
    await openCastingPage(user);

    expect(screen.getByLabelText("Source: guest phone")).toHaveValue("phone-101");
    expect(screen.getByLabelText("Destination: smart TV")).toHaveValue("tv-101");
    expect(screen.getByText("No casting diagnostic has been run yet")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Run casting diagnostic$/ }));

    await screen.findByTestId("casting-result");
    expect(mockApi.runCasting).toHaveBeenCalledWith("phone-101", "tv-101");
    expect(screen.getByText("Casting successful")).toBeInTheDocument();
    expect(screen.getByText("9 / 9 checks passed")).toBeInTheDocument();

    const checkIds = [
      "phone_wifi",
      "tv_powered",
      "tv_network",
      "phone_ip",
      "tv_ip",
      "vlan_compatibility",
      "guest_isolation",
      "discovery",
      "communication_rules",
    ];
    for (const id of checkIds) {
      expect(screen.getByTestId(`cast-check-${id}`)).toHaveAttribute("data-status", "PASS");
    }
    expect(screen.getByText(/Simulated result/)).toBeInTheDocument();
    expect(screen.getByText(/No real traffic is sent and no radio signal is measured/)).toBeInTheDocument();
  });

  it("shows the first failing step, blocked later checks and troubleshooting guidance, then can rerun successfully", async () => {
    const user = userEvent.setup();
    mockApi.runCasting
      .mockResolvedValueOnce(makeCastingResult("discovery"))
      .mockResolvedValueOnce(makeCastingResult(null));
    await openCastingPage(user);

    await user.click(screen.getByRole("button", { name: /^Run casting diagnostic$/ }));
    await screen.findByTestId("casting-result");

    expect(screen.getByText("Casting failed")).toBeInTheDocument();
    expect(screen.getByTestId("cast-check-phone_wifi")).toHaveAttribute("data-status", "PASS");
    expect(screen.getByTestId("cast-check-guest_isolation")).toHaveAttribute("data-status", "PASS");
    expect(screen.getByTestId("cast-check-discovery")).toHaveAttribute("data-status", "FAIL");
    expect(screen.getByTestId("cast-check-communication_rules")).toHaveAttribute("data-status", "BLOCKED");
    expect(screen.getByText("First failing step")).toBeInTheDocument();
    expect(screen.getByText("7 / 9 checks passed")).toBeInTheDocument();
    expect(screen.getAllByText(/Likely cause/).length).toBeGreaterThan(0);
    expect(screen.getByText("Recommended troubleshooting steps")).toBeInTheDocument();
    expect(screen.getByText(/Casting failed at the discovery check/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Run again" }));
    await screen.findByText("Casting successful");
    expect(mockApi.runCasting).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("cast-check-discovery")).toHaveAttribute("data-status", "PASS");
  });

  it("uses the phone and TV chosen in the selectors", async () => {
    const user = userEvent.setup();
    mockApi.runCasting.mockResolvedValue(makeCastingResult(null));
    await openCastingPage(user);

    await user.selectOptions(screen.getByLabelText("Source: guest phone"), "phone-102");
    await user.selectOptions(screen.getByLabelText("Destination: smart TV"), "tv-102");
    await user.click(screen.getByRole("button", { name: /^Run casting diagnostic$/ }));

    await screen.findByTestId("casting-result");
    expect(mockApi.runCasting).toHaveBeenCalledWith("phone-102", "tv-102");
  });

  it("shows an error alert when the casting request fails", async () => {
    const user = userEvent.setup();
    mockApi.runCasting.mockRejectedValue(new api.ApiRequestError("TV-999 was not found.", "DEVICE_NOT_FOUND", 404));
    await openCastingPage(user);

    await user.click(screen.getByRole("button", { name: /^Run casting diagnostic$/ }));

    expect(await screen.findByText("Casting diagnostic could not run")).toBeInTheDocument();
    expect(screen.getByText("TV-999 was not found.")).toBeInTheDocument();
    expect(screen.queryByTestId("casting-result")).not.toBeInTheDocument();
  });
});
