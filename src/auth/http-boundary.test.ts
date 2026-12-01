import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { readJson } from "./http";

function request(body: BodyInit, contentType = "application/json") {
  return new Request("http://localhost/test", {
    method: "POST",
    headers: { "content-type": contentType },
    body,
    duplex: "half",
  } as RequestInit);
}

describe("JSON reader boundary regressions", () => {
  it("accepts exactly 64 KiB of valid JSON", async () => {
    const value = "x".repeat(65534);
    expect(await readJson(request(JSON.stringify(value)))).toBe(value);
  });

  it("rejects one byte above the boundary", async () => {
    await expect(
      readJson(request(JSON.stringify("x".repeat(65535)))),
    ).rejects.toMatchObject({ status: 413 });
  });

  it("rejects invalid UTF-8 instead of substituting replacement characters", async () => {
    await expect(
      readJson(request(new Uint8Array([34, 0xc3, 0x28, 34]))),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("decodes Arabic split between stream chunks and releases its lock", async () => {
    const bytes = new TextEncoder().encode('"غزة"');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 2));
        controller.enqueue(bytes.slice(2));
        controller.close();
      },
    });
    const streamed = request(body);
    expect(await readJson(streamed)).toBe("غزة");
    expect(streamed.body?.locked).toBe(false);
  });

  it("rejects an absent body and a misleading JSON suffix type", async () => {
    await expect(
      readJson(
        new Request("http://localhost/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      readJson(request("{}", "application/problem+json")),
    ).rejects.toMatchObject({ status: 415 });
  });
});
