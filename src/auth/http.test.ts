import { describe, expect, it } from "vitest";

import { readJson } from "./http";

const url = "http://127.0.0.1/api/auth/login";
function request(body: string, contentType = "application/json") {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  });
}

describe("bounded JSON request parsing", () => {
  it("accepts ordinary JSON and Arabic without changing the value", async () => {
    const body = { displayName: "مشارك غزة", locale: "ar" };
    expect(
      await readJson(
        request(JSON.stringify(body), "application/json; charset=utf-8"),
      ),
    ).toEqual(body);
  });

  it("rejects malformed JSON with a controlled error", async () => {
    await expect(readJson(request("{"))).rejects.toMatchObject({
      code: "invalid_input",
      status: 400,
    });
  });

  it("rejects JSON sent using a non-JSON content type", async () => {
    await expect(
      readJson(request('{"locale":"en"}', "text/plain")),
    ).rejects.toMatchObject({ code: "invalid_input", status: 415 });
  });

  it("rejects oversized bodies without relying on Content-Length", async () => {
    await expect(
      readJson(request(JSON.stringify({ value: "a".repeat(65536) }))),
    ).rejects.toMatchObject({ code: "invalid_input", status: 413 });
  });

  it("counts UTF-8 bytes rather than characters", async () => {
    await expect(
      readJson(request(JSON.stringify({ value: "غ".repeat(33000) }))),
    ).rejects.toMatchObject({ code: "invalid_input", status: 413 });
  });

  it("cancels a chunked stream when it exceeds the limit", async () => {
    let cancelled = false;
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls++;
        controller.enqueue(new Uint8Array(16384).fill(32));
        if (pulls === 12) controller.close();
      },
      cancel() {
        cancelled = true;
      },
    });
    const streamed = new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "2" },
      body,
      duplex: "half",
    } as RequestInit);
    await expect(readJson(streamed)).rejects.toMatchObject({
      code: "invalid_input",
      status: 413,
    });
    expect(cancelled).toBe(true);
    expect(pulls).toBeLessThan(12);
  });
});
