import { expect, it } from "vitest";
import { contentSecurityPolicy } from "./csp";

it("allows nonce scripts without broad production script exceptions", () => {
  const policy = contentSecurityPolicy("test-nonce", false);
  expect(policy).toContain(
    "script-src 'self' 'nonce-test-nonce' 'strict-dynamic';",
  );
  expect(policy).not.toContain("unsafe-eval");
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("base-uri 'none'");
  expect(policy).toContain("frame-ancestors 'none'");
});
