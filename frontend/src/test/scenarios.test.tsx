import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as api from "../lib/api";
import { resetApiDefaults, type ApiMock } from "./apiMock";
import { makeCastingResult, makeChallengeState, makeScenarioState, makeSummary } from "./fixtures";
import type { ScenarioMode, ScenarioState } from "../lib/types";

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

async function openScenarios(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await screen.findByTestId("metric-total-devices");
  await user.click(screen.getByRole("button", { name: /^Scenarios/ }));
  await screen.findByTestId("scenario-card-tv-disconnected");
}

describe("Troubleshooting scenarios page", () => {
  it("lists all 12 scenarios and runs the complete training flow: test, reveal, fix, verify, exit", async () => {
    const user = userEvent.setup();
    let activeState: ScenarioState | null = null;

    mockApi.getActiveScenario.mockImplementation(async () => ({
      active: activeState !== null,
      state: activeState,
    }));
    mockApi.executeScenario.mockImplementation(async (_id: string, mode: ScenarioMode) => {
      activeState = makeScenarioState({
        mode,
        mode_label: mode === "training" ? "Beginner training" : "Technician challenge",
      });
      return activeState;
    });
    mockApi.runCasting.mockImplementation(async () => {
      activeState = {
        ...(activeState as ScenarioState),
        diagnosed: true,
        completed_tests: [
          {
            id: "test-1",
            timestamp: "2026-12-18T10:05:00.000Z",
            kind: "casting",
            operation: "casting",
            title: "Casting diagnostic: Guest Phone 101 → TV-101",
            status: "FAIL",
            passed: false,
            summary: "Casting failed at the discovery check.",
            source_id: "phone-101",
            destination_id: "tv-101",
          },
        ],
      };
      return makeCastingResult("discovery");
    });
    mockApi.revealScenario.mockImplementation(async () => {
      activeState = {
        ...(activeState as ScenarioState),
        root_cause_revealed: true,
        root_cause: "Inter-VLAN routing is disabled in the simulated router.",
        solution: ["Enable inter-VLAN routing in Network Controls.", "Rerun the casting diagnostic."],
        learning: "VLANs isolate broadcast domains, so a router must forward traffic between them.",
      };
      return activeState;
    });
    mockApi.fixScenario.mockImplementation(async () => {
      activeState = { ...(activeState as ScenarioState), resolved: true };
      return {
        state: activeState,
        verification: makeCastingResult(null),
        resolved: true,
        message: "Scenario resolved: the simulated fix was verified.",
      };
    });
    mockApi.exitScenario.mockImplementation(async () => {
      const wasActive = activeState !== null;
      activeState = null;
      return { message: "Scenario exited.", was_active: wasActive, summary: makeSummary() };
    });

    await openScenarios(user);

    expect(screen.getAllByTestId(/^scenario-card-/)).toHaveLength(12);
    expect(screen.getByRole("radio", { name: /Beginner training/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("scenario-card-vlan-separation")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Start scenario 10: Phone cannot discover TV because of VLAN separation in training mode",
      }),
    );

    const player = await screen.findByTestId("scenario-player");
    expect(mockApi.executeScenario).toHaveBeenCalledWith("vlan-separation", "training");
    expect(within(player).getByText("Training hints (beginner mode)")).toBeInTheDocument();
    expect(within(player).getAllByText(/Root cause locked\./).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("reveal-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("root-cause-section")).not.toBeInTheDocument();

    // Run the guided full casting diagnostic.
    await user.click(screen.getByTestId("scenario-test-cast-101-101"));
    await screen.findByTestId("casting-result");
    expect(mockApi.runCasting).toHaveBeenCalledWith("phone-101", "tv-101");
    expect(screen.getByTestId("cast-check-discovery")).toHaveAttribute("data-status", "FAIL");
    expect(await screen.findByTestId("reveal-panel")).toBeInTheDocument();
    expect(screen.getByText("Evidence log (1)")).toBeInTheDocument();
    expect(screen.getByText("Casting diagnostic: Guest Phone 101 → TV-101")).toBeInTheDocument();
    expect(screen.queryByTestId("root-cause-section")).not.toBeInTheDocument();

    // Reveal the root cause and solution.
    await user.click(screen.getByRole("button", { name: /Reveal root cause & solution/ }));
    const rootSection = await screen.findByTestId("root-cause-section");
    expect(mockApi.revealScenario).toHaveBeenCalledTimes(1);
    expect(within(rootSection).getByText("Inter-VLAN routing is disabled in the simulated router.")).toBeInTheDocument();
    expect(within(rootSection).getByText("Enable inter-VLAN routing in Network Controls.")).toBeInTheDocument();
    expect(within(rootSection).getByText("Rerun the casting diagnostic.")).toBeInTheDocument();
    expect(within(rootSection).getByText(/VLANs isolate broadcast domains/)).toBeInTheDocument();
    expect(screen.queryByTestId("reveal-panel")).not.toBeInTheDocument();

    // Apply the fix and verify with a passing casting diagnostic.
    await user.click(screen.getByTestId("apply-fix-button"));
    expect(await screen.findByText("Scenario resolved")).toBeInTheDocument();
    expect(mockApi.fixScenario).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Casting successful")).toBeInTheDocument();
    expect(screen.getByTestId("cast-check-discovery")).toHaveAttribute("data-status", "PASS");
    expect(screen.getByTestId("apply-fix-button")).toHaveTextContent("Apply fix & verify again");

    // Exit the scenario and restore the library view.
    await user.click(screen.getAllByRole("button", { name: /Exit scenario/i })[0]);
    await waitFor(() => expect(screen.queryByTestId("scenario-player")).not.toBeInTheDocument());
    expect(mockApi.exitScenario).toHaveBeenCalledTimes(1);

    // Starting again after exit works with the library still visible.
    expect(screen.getAllByTestId(/^scenario-card-/)).toHaveLength(12);
  });

  it("runs technician challenge mode without hints or presets and unlocks diagnosis only after the key casting test", async () => {
    const user = userEvent.setup();
    let activeState: ScenarioState | null = null;

    mockApi.getActiveScenario.mockImplementation(async () => ({
      active: activeState !== null,
      state: activeState,
    }));
    mockApi.executeScenario.mockImplementation(async () => {
      activeState = makeChallengeState();
      return activeState;
    });
    mockApi.runCasting.mockImplementation(async () => {
      activeState = {
        ...(activeState as ScenarioState),
        diagnosed: true,
        completed_tests: [
          {
            id: "test-1",
            timestamp: "2026-12-18T10:05:00.000Z",
            kind: "casting",
            operation: "casting",
            title: "Casting diagnostic: Guest Phone 101 → TV-101",
            status: "FAIL",
            passed: false,
            summary: "Casting failed at the discovery check.",
            source_id: "phone-101",
            destination_id: "tv-101",
          },
        ],
      };
      return makeCastingResult("discovery");
    });

    await openScenarios(user);

    await user.click(screen.getByRole("radio", { name: /Technician challenge/ }));
    expect(screen.getByRole("radio", { name: /Technician challenge/ })).toHaveAttribute("aria-checked", "true");

    await user.click(
      screen.getByRole("button", {
        name: "Start scenario 10: Phone cannot discover TV because of VLAN separation in challenge mode",
      }),
    );

    const player = await screen.findByTestId("scenario-player");
    expect(mockApi.executeScenario).toHaveBeenCalledWith("vlan-separation", "challenge");
    expect(within(player).getByText(/Hints are hidden in technician challenge mode/)).toBeInTheDocument();
    expect(screen.queryByText("Training hints (beginner mode)")).not.toBeInTheDocument();
    expect(screen.queryByTestId("scenario-test-cast-101-101")).not.toBeInTheDocument();
    expect(screen.queryByTestId("scenario-test-vlan-check")).not.toBeInTheDocument();
    expect(screen.getByTestId("challenge-run-test")).toBeInTheDocument();
    expect(screen.getByLabelText("Test tool")).toHaveValue("casting");
    expect(screen.queryByTestId("reveal-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("root-cause-section")).not.toBeInTheDocument();

    // The generic challenge runner defaults to a full casting test on Phone 101 → TV 101.
    await user.click(screen.getByTestId("challenge-run-test"));
    await screen.findByTestId("casting-result");
    expect(mockApi.runCasting).toHaveBeenCalledWith("phone-101", "tv-101");
    expect(await screen.findByTestId("reveal-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("root-cause-section")).not.toBeInTheDocument();
    expect(screen.queryByTestId("scenario-test-cast-101-101")).not.toBeInTheDocument();

    // A diagnostic tool (not casting) can be selected from the challenge runner.
    await user.selectOptions(screen.getByLabelText("Test tool"), "vlan");
    expect(screen.getByLabelText("Source device")).toBeInTheDocument();
    expect(screen.getByLabelText("Destination device")).toBeInTheDocument();
  });
});
