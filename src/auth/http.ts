import { NextResponse } from "next/server";

import { AuthError } from "@/src/auth/errors";

export function authFailureResponse(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { ok: false as const, code: error.code },
      { status: error.status },
    );
  }

  return NextResponse.json(
    { ok: false as const, code: "server_error" as const },
    { status: 500 },
  );
}

export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/json") {
    throw new AuthError("invalid_input", 415);
  }

  const maxBytes = 64 * 1024;
  const reader = request.body?.getReader();
  if (!reader) throw new AuthError("invalid_input", 400);
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new AuthError("invalid_input", 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError("invalid_input", 400);
  } finally {
    reader.releaseLock();
  }
}
