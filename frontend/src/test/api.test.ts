import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, getSummary, runCasting, updateDevice } from "../lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("HotelNet API client", () => {
  it("sends a GET request and returns the parsed JSON body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ simulated: true, totals: { total_devices: 27 } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getSummary();

    expect(result.simulated).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/network/summary");
    expect(options.method).toBeUndefined();
    expect((options.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("parses a structured API error with code, message, fields and details", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "DUPLICATE_IP",
            message: "IP address 10.10.20.102 is already used by Guest Phone 102.",
            fields: { ip_address: "This IP address is already in use." },
            details: ["Guest Phone 102 already uses 10.10.20.102."],
          },
        },
        409,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    let caught: unknown;
    try {
      await updateDevice("phone-101", { ip_address: "10.10.20.102" });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiRequestError);
    const apiError = caught as ApiRequestError;
    expect(apiError.name).toBe("ApiRequestError");
    expect(apiError.code).toBe("DUPLICATE_IP");
    expect(apiError.status).toBe(409);
    expect(apiError.message).toBe("IP address 10.10.20.102 is already used by Guest Phone 102.");
    expect(apiError.fields).toEqual({ ip_address: "This IP address is already in use." });
    expect(apiError.details).toEqual(["Guest Phone 102 already uses 10.10.20.102."]);
  });

  it("sends JSON bodies with the correct method for POST and PUT helpers", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await runCasting("phone-101", "tv-101");
    await updateDevice("tv-101", { vlan_id: 20 });

    const [castingUrl, castingOptions] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(castingUrl).toBe("/api/diagnostics/casting");
    expect(castingOptions.method).toBe("POST");
    expect(JSON.parse(String(castingOptions.body))).toEqual({ phone_id: "phone-101", tv_id: "tv-101" });

    const [deviceUrl, deviceOptions] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(deviceUrl).toBe("/api/devices/tv-101");
    expect(deviceOptions.method).toBe("PUT");
    expect(JSON.parse(String(deviceOptions.body))).toEqual({ vlan_id: 20 });
  });

  it("falls back to a readable message when an error body is not structured", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not json", { status: 500 })));

    await expect(getSummary()).rejects.toMatchObject({
      name: "ApiRequestError",
      code: "HTTP_ERROR",
      status: 500,
      message: "Request failed with HTTP 500.",
    });
  });

  it("reports a network error when the backend cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    let caught: unknown;
    try {
      await getSummary();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiRequestError);
    expect((caught as ApiRequestError).code).toBe("NETWORK_ERROR");
    expect((caught as ApiRequestError).status).toBe(0);
    expect((caught as ApiRequestError).message).toContain("Cannot reach the HotelNet API");
  });
});
