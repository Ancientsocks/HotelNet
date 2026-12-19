import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as api from "../lib/api";
import { resetApiDefaults, type ApiMock } from "./apiMock";
import { makeDevice, makeHistory, makeLeases, makeSummary } from "./fixtures";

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

describe("Dashboard, navigation and theme", () => {
  it("shows summary metrics, issues and recent events with PASS/FAIL badges, then navigates with a quick action", async () => {
    const user = userEvent.setup();
    mockApi.getSummary.mockResolvedValue(
      makeSummary({
        recent: makeHistory(),
        issues: [
          {
            id: "setting:guest_isolation",
            severity: "warning",
            source: "setting",
            title: "Guest isolation is enabled",
            detail: "Guest VLAN 20 clients cannot reach other VLANs or clients.",
            device_ids: [],
          },
        ],
      }),
    );

    render(<App />);

    expect(await screen.findByTestId("metric-total-devices")).toHaveTextContent("11");
    expect(screen.getByTestId("metric-online-devices")).toHaveTextContent("11");
    expect(screen.getByTestId("metric-offline-devices")).toHaveTextContent("0");
    expect(screen.getByTestId("metric-active-access-points")).toHaveTextContent("2 / 2");
    expect(screen.getByTestId("metric-connected-tvs")).toHaveTextContent("2 / 2");
    expect(screen.getByTestId("metric-current-simulated-issues")).toHaveTextContent("1");

    expect(screen.getByTestId("issues-list")).toHaveTextContent("Guest isolation is enabled");
    expect(screen.getByText("Casting diagnostic: Guest Phone 101 → TV-101")).toBeInTheDocument();
    expect(screen.getByText("Simulated ping: Guest Phone 101 → TV-101")).toBeInTheDocument();
    expect(screen.getByText("FAIL")).toBeInTheDocument();
    expect(screen.getByText("PASS")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Smart-TV casting test/ }));
    expect(await screen.findByLabelText("Source: guest phone")).toBeInTheDocument();
    expect(screen.queryByTestId("metric-total-devices")).not.toBeInTheDocument();
  });

  it("toggles the dark theme and remembers it in localStorage", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("metric-total-devices");

    expect(document.documentElement.classList.contains("dark")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("hotelnet.theme")).toBe("dark");

    await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem("hotelnet.theme")).toBe("light");
  });
});

describe("Interactive topology", () => {
  it("shows simulated nodes and links and loads device details when a node is selected", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("metric-total-devices");
    await user.click(screen.getByRole("button", { name: "Topology" }));

    const tvNode = await screen.findByTestId("topology-node-tv-101");
    expect(screen.getAllByTestId(/^topology-node-/)).toHaveLength(10);
    expect(screen.getByTestId("topology-edge-access-switch->tv-101")).toHaveAttribute("data-status", "up");
    expect(screen.getByText("Select a device on the topology")).toBeInTheDocument();
    expect(screen.getByText(/All links simulated/)).toBeInTheDocument();

    await user.click(tvNode);
    await waitFor(() => expect(mockApi.getDevice).toHaveBeenCalledWith("tv-101"));
    const panel = await screen.findByTestId("device-detail-panel");
    expect(within(panel).getByRole("heading", { name: "TV-101" })).toBeInTheDocument();
    expect(within(panel).getByText("10.10.30.101")).toBeInTheDocument();
    expect(within(panel).getByText("VLAN 30 · TV", { selector: "dd" })).toBeInTheDocument();
    expect(within(panel).getByText("DHCP (automatic lease)")).toBeInTheDocument();
    expect(within(panel).getByText("Enabled")).toBeInTheDocument();
    expect(within(panel).getByText("Powered on")).toBeInTheDocument();

    // Selecting the external simulated Internet node shows the fake-WAN explanation.
    await user.click(screen.getByTestId("topology-node-internet"));
    expect(await screen.findByText(/A fake outside network used to practise default routes and NAT/)).toBeInTheDocument();
    expect(mockApi.getDevice).not.toHaveBeenCalledWith("internet");

    // Close the panel and check the placeholder returns.
    await user.click(screen.getByRole("button", { name: "Close device details" }));
    expect(await screen.findByText("Select a device on the topology")).toBeInTheDocument();
  });
});

describe("Device inventory and configuration editor", () => {
  it("filters devices, renews a simulated DHCP lease, switches to static addressing and saves valid changes", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("metric-total-devices");
    await user.click(screen.getByRole("button", { name: "Devices" }));

    await screen.findByTestId("device-row-tv-101");
    expect(screen.getByTestId("device-count")).toHaveTextContent("Showing 11 of 11 devices");
    expect(screen.getAllByTestId(/^device-row-/)).toHaveLength(11);

    // Search filter.
    await user.type(screen.getByLabelText("Search devices"), "TV-101");
    expect(screen.getByTestId("device-count")).toHaveTextContent("Showing 1 of 11 devices");
    expect(screen.getByTestId("device-row-tv-101")).toBeInTheDocument();
    expect(screen.queryByTestId("device-row-tv-102")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByTestId("device-count")).toHaveTextContent("Showing 11 of 11 devices");

    // Open the configuration modal for TV-101 (DHCP client).
    await user.click(screen.getByRole("button", { name: "Configure TV-101" }));
    const dialog = await screen.findByRole("dialog", { name: "Configure TV-101" });
    expect(within(dialog).getByLabelText("Addressing mode")).toHaveValue("dhcp");
    expect(within(dialog).getByLabelText("IP address")).toBeDisabled();
    expect(within(dialog).getByLabelText("Subnet mask")).toBeDisabled();
    expect(within(dialog).getByLabelText("Default gateway")).toBeDisabled();
    expect(within(dialog).getByLabelText("DNS server")).toBeDisabled();
    expect(within(dialog).getByText(/IP fields are read-only while this client uses DHCP/)).toBeInTheDocument();

    // Renew the simulated DHCP lease.
    mockApi.simulateDhcp.mockResolvedValueOnce({
      message: "DHCP lease renewed: 10.10.30.101.",
      lease: makeLeases()[2],
      device: makeDevice({ id: "tv-101" }),
      simulated: true,
    });
    await user.click(within(dialog).getByRole("button", { name: /Renew DHCP lease/ }));
    await waitFor(() => expect(mockApi.simulateDhcp).toHaveBeenCalledWith("tv-101"));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(screen.getAllByText("DHCP lease renewed: 10.10.30.101.").length).toBeGreaterThan(0);

    // Switch to static addressing, which enables the IPv4 fields.
    await user.selectOptions(within(dialog).getByLabelText("Addressing mode"), "static");
    const ipInput = within(dialog).getByLabelText("IP address");
    expect(ipInput).toBeEnabled();
    expect(ipInput).toHaveValue("10.10.30.101");
    await user.clear(ipInput);
    await user.type(ipInput, "10.10.30.150");

    await user.click(within(dialog).getByRole("button", { name: /Save changes/ }));
    await waitFor(() =>
      expect(mockApi.updateDevice).toHaveBeenCalledWith("tv-101", {
        ip_mode: "static",
        ip_address: "10.10.30.150",
        subnet_mask: "255.255.255.0",
        default_gateway: "10.10.30.1",
        dns_server: "10.10.10.6",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Configure TV-101" })).not.toBeInTheDocument());
  });

  it("shows backend validation errors in the configuration editor without closing it", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("metric-total-devices");
    await user.click(screen.getByRole("button", { name: "Devices" }));
    await screen.findByTestId("device-row-tv-101");

    mockApi.updateDevice.mockRejectedValueOnce(
      new api.ApiRequestError(
        "TV VLAN addressing check failed.",
        "INVALID_VLAN_ADDRESSING",
        422,
        { ip_address: "Address is not in the selected VLAN subnet." },
        ["TV devices must use an address in 10.10.30.0/24."],
      ),
    );

    await user.click(screen.getByRole("button", { name: "Configure TV-101" }));
    const dialog = await screen.findByRole("dialog", { name: "Configure TV-101" });
    await user.selectOptions(within(dialog).getByLabelText("Addressing mode"), "static");
    const ipInput = within(dialog).getByLabelText("IP address");
    await user.clear(ipInput);
    await user.type(ipInput, "10.10.20.150");
    await user.click(within(dialog).getByRole("button", { name: /Save changes/ }));

    expect(await screen.findByText("Could not save configuration")).toBeInTheDocument();
    expect(screen.getByText("TV VLAN addressing check failed.")).toBeInTheDocument();
    expect(screen.getByText("Address is not in the selected VLAN subnet.")).toBeInTheDocument();
    expect(screen.getByText("TV devices must use an address in 10.10.30.0/24.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Configure TV-101" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Configure TV-101" })).not.toBeInTheDocument());
  });
});
