import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as api from "../lib/api";
import { resetApiDefaults, type ApiMock } from "./apiMock";
import { makeDevice, makeWifiNetworks } from "./fixtures";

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

function phoneFixture(overrides: Record<string, unknown> = {}) {
  return makeDevice({
    id: "phone-101",
    name: "Guest Phone 101",
    type: "phone",
    type_label: "Guest phone",
    ip_address: "10.10.20.101",
    default_gateway: "10.10.20.1",
    mac_address: "02:10:20:01:01:01",
    vlan_id: 20,
    vlan_name: "Guest",
    wifi_connected: true,
    ssid: "HotelNet-Guest",
    ap_id: "ap-1",
    ap_name: "AP1 (Lobby)",
    band: "5 GHz",
    signal_strength: -58,
    signal_ok: true,
    room: "101",
    location: "Room 101",
    ...overrides,
  });
}

async function openWifi(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await screen.findByTestId("metric-total-devices");
  await user.click(screen.getByRole("button", { name: "Wi-Fi" }));
  await screen.findByTestId("wifi-network-HotelNet-Guest");
  await screen.findByTestId("selected-phone-summary");
  await waitFor(() => expect(screen.getByLabelText("Password")).toHaveValue("sunrise2026"));
}

describe("Wi-Fi simulation page", () => {
  it("shows the default phone state, SSID catalogue and keeps the password in sync with the SSID", async () => {
    const user = userEvent.setup();
    await openWifi(user);

    const summary = screen.getByTestId("selected-phone-summary");
    expect(within(summary).getByText("Guest Phone 101")).toBeInTheDocument();
    expect(within(summary).getByText("Associated")).toBeInTheDocument();
    expect(within(summary).getByText("HotelNet-Guest · AP1 (Lobby)")).toBeInTheDocument();
    expect(within(summary).getByText("10.10.20.101")).toBeInTheDocument();
    expect(within(summary).getByText("-58 dBm")).toBeInTheDocument();

    expect(screen.getByLabelText("Guest phone")).toHaveValue("phone-101");
    expect(screen.getByLabelText("SSID")).toHaveValue("HotelNet-Guest");
    expect(screen.getByLabelText("Access point")).toHaveValue("ap-1");
    expect(screen.getByLabelText("Band")).toHaveValue("5 GHz");

    await user.selectOptions(screen.getByLabelText("SSID"), "HotelNet-Staff");
    expect(screen.getByLabelText("Password")).toHaveValue("staff-2026");
    expect(screen.getByText(/Maps to VLAN 10 \(Management\)/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("SSID"), "HotelNet-Guest");
    expect(screen.getByLabelText("Password")).toHaveValue("sunrise2026");
    expect(screen.getByText(/Maps to VLAN 20 \(Guest\)/)).toBeInTheDocument();

    expect(screen.getByTestId("wifi-network-HotelNet-Guest")).toHaveTextContent("AP1 (Lobby)");
    expect(screen.getByTestId("wifi-network-HotelNet-Staff")).toHaveTextContent("AP2 (West Wing)");
  });

  it("shows an authentication error for a wrong password, joins with the correct password and can disconnect", async () => {
    const user = userEvent.setup();
    await openWifi(user);

    // Wrong password → backend-style structured error.
    mockApi.connectWifi.mockRejectedValueOnce(
      new api.ApiRequestError(
        "Incorrect Wi-Fi password for HotelNet-Guest.",
        "WIFI_AUTH_FAILED",
        400,
        {},
        ["The simulated password did not match."],
      ),
    );
    const passwordInput = screen.getByLabelText("Password");
    await user.clear(passwordInput);
    await user.type(passwordInput, "wrong-password");
    await user.click(screen.getByRole("button", { name: /Join network/ }));

    expect(await screen.findByText("Wi-Fi request failed")).toBeInTheDocument();
    expect(screen.getAllByText("Incorrect Wi-Fi password for HotelNet-Guest.").length).toBeGreaterThan(0);
    expect(screen.getByText("The simulated password did not match.")).toBeInTheDocument();
    expect(mockApi.connectWifi).toHaveBeenCalledWith("phone-101", {
      ssid: "HotelNet-Guest",
      password: "wrong-password",
      ap_id: "ap-1",
      band: "5 GHz",
    });

    // Correct password → simulated join.
    mockApi.connectWifi.mockResolvedValueOnce({
      message: "Guest Phone 101 joined HotelNet-Guest.",
      device: phoneFixture(),
      simulated: true,
    });
    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), "sunrise2026");
    await user.click(screen.getByRole("button", { name: /Join network/ }));

    await waitFor(() => expect(mockApi.connectWifi).toHaveBeenCalledTimes(2));
    expect(mockApi.connectWifi).toHaveBeenLastCalledWith("phone-101", {
      ssid: "HotelNet-Guest",
      password: "sunrise2026",
      ap_id: "ap-1",
      band: "5 GHz",
    });
    expect(await screen.findByText("Guest Phone 101 joined HotelNet-Guest.")).toBeInTheDocument();
    expect(screen.queryByText("Wi-Fi request failed")).not.toBeInTheDocument();

    // Disconnect the phone.
    mockApi.disconnectWifi.mockResolvedValueOnce({
      message: "Guest Phone 101 disconnected from Wi-Fi.",
      device: phoneFixture({
        wifi_connected: false,
        connection_status: "offline",
        status_reason: "Disconnected from Wi-Fi",
        ip_address: null,
        default_gateway: null,
        ssid: null,
        ap_id: null,
        ap_name: null,
        band: null,
        signal_strength: null,
        signal_ok: null,
      }),
      simulated: true,
    });
    await user.click(screen.getByRole("button", { name: /^Disconnect$/ }));
    await waitFor(() => expect(mockApi.disconnectWifi).toHaveBeenCalledWith("phone-101"));
    expect(await screen.findByText("Guest Phone 101 disconnected from Wi-Fi.")).toBeInTheDocument();
  });

  it("renders simulated band and channel details for each access point", async () => {
    const user = userEvent.setup();
    await openWifi(user);

    const guest5 = screen.getByTestId("wifi-band-HotelNet-Guest-ap-1-5 GHz");
    expect(guest5).toHaveTextContent(/channel 36/);
    expect(guest5).toHaveTextContent("Guest Phone 101");
    expect(guest5).toHaveTextContent("-58 dBm");

    const guest24 = screen.getByTestId("wifi-band-HotelNet-Guest-ap-1-2.4 GHz");
    expect(guest24).toHaveTextContent(/channel 6/);
    expect(guest24).toHaveTextContent("No connected clients on this band.");

    // The Wi-Fi fixture is used by the mocked API, so check the page shows the simulated note.
    expect(screen.getByText(/No radio hardware is used/)).toBeInTheDocument();
    expect(makeWifiNetworks().networks[0].password).toBe("sunrise2026");
  });
});
