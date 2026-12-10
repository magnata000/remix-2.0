import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Confere o cabeçalho `Authorization: Bearer <segredo>` contra o CRON_SECRET.
 * - Falha fechada: sem segredo configurado, ninguém entra.
 * - Compara resumos SHA-256 (mesmo tamanho) com timingSafeEqual, para que o
 *   tempo de resposta não revele quantos caracteres estão certos.
 */
export function isValidCronAuth(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16) return false;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length);
  if (!token) return false;
  const a = createHash("sha256").update(token).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}
