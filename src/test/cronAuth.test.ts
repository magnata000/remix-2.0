import { describe, it, expect } from "vitest";
import { isValidCronAuth } from "@/lib/security/cronAuth.server";

const SECRET = "s3cr3t-de-teste-com-32-caracteres!";

describe("isValidCronAuth", () => {
  it("aceita o segredo correto", () => {
    expect(isValidCronAuth(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });
  it("recusa qualquer outro texto (ex.: 'batata')", () => {
    expect(isValidCronAuth("Bearer batata", SECRET)).toBe(false);
  });
  it("recusa cabeçalho ausente ou sem Bearer", () => {
    expect(isValidCronAuth(null, SECRET)).toBe(false);
    expect(isValidCronAuth(SECRET, SECRET)).toBe(false);
    expect(isValidCronAuth("Bearer ", SECRET)).toBe(false);
  });
  it("falha fechada quando o segredo não está configurado", () => {
    expect(isValidCronAuth("Bearer qualquer", undefined)).toBe(false);
    expect(isValidCronAuth("Bearer ", "")).toBe(false);
  });
});
