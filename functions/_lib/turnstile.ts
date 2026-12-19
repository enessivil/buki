/**
 * Verifies an optional Cloudflare Turnstile token when TURNSTILE_SECRET_KEY is configured.
 * Seamlessly allows local/unconfigured deployments when the secret is unset.
 */
export async function verifyTurnstileIfConfigured(
  secretKey: string | undefined,
  token: string | undefined,
  remoteIp: string | null,
): Promise<boolean> {
  if (!secretKey) return true;
  if (!token || typeof token !== 'string' || token.length > 2048) return false;

  const form = new FormData();
  form.append('secret', secretKey);
  form.append('response', token);
  if (remoteIp) form.append('remoteip', remoteIp);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });

  if (!res.ok) return false;
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}
