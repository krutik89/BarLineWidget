export const STAGING_BASE = 'https://stagingsv.iosense.io/api';
export const GRAPH = 'iosense_test_uns';

export async function validateSSOToken(ssoToken: string): Promise<string | null> {
  try {
    const res = await fetch(`${STAGING_BASE}/account/validateSSOToken`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: ssoToken }),
    });
    const json = await res.json();
    return json?.data?.token ?? json?.token ?? null;
  } catch {
    return null;
  }
}

export async function resolveAndCompute(
  authentication: string,
  config: Array<{ key: string; topic: string }>,
  startTime: number,
  endTime: number,
  periodicity?: string,
): Promise<Array<{ key: string; value: unknown }>> {
  const body: Record<string, unknown> = { graph: GRAPH, config, startTime, endTime };
  if (periodicity) body.periodicity = periodicity;
  const res = await fetch(`${STAGING_BASE}/account/uns/resolveAndCompute`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authentication}`,
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return (json?.data ?? []) as Array<{ key: string; value: unknown }>;
}
