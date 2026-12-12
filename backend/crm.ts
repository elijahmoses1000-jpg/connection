// Syncs a visitor to Twenty CRM (https://github.com/twentyhq/twenty) through its REST API.
// Without CRM_BASE_URL and CRM_API_KEY the sync is "skipped", so the app works with no CRM.
// Only name, phone, email and area are sent. Their own words and any care notes never leave the app.

export interface CrmVisitor {
  firstName: string;
  lastName: string | null;
  phoneE164: string | null;
  email: string | null;
  area: string | null;
  crmId: string | null;
}

export interface CrmConfig {
  baseUrl: string;
  apiKey: string;
}

export type SyncResult =
  | { status: 'synced'; crmId: string }
  | { status: 'failed'; error: string }
  | { status: 'skipped' };

export function personBody(v: CrmVisitor) {
  const body: Record<string, unknown> = {
    name: { firstName: v.firstName, lastName: v.lastName ?? '' },
  };
  if (v.email) body.emails = { primaryEmail: v.email };
  if (v.phoneE164) {
    body.phones = v.phoneE164.startsWith('+234')
      ? {
          primaryPhoneNumber: v.phoneE164.slice(4),
          primaryPhoneCountryCode: 'NG',
          primaryPhoneCallingCode: '+234',
        }
      : { primaryPhoneNumber: v.phoneE164 };
  }
  if (v.area) body.city = v.area;
  return body;
}

/** Finds the first record id in a Twenty REST response such as {data:{people:[{id}]}} or {data:{createPerson:{id}}}. */
export function firstId(json: unknown): string | undefined {
  const data = (json as { data?: Record<string, unknown> } | null)?.data;
  if (!data) return undefined;
  for (const value of Object.values(data)) {
    const item = Array.isArray(value) ? value[0] : value;
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as { id?: unknown }).id === 'string'
    ) {
      return (item as { id: string }).id;
    }
  }
  return undefined;
}

async function twenty(
  config: CrmConfig,
  path: string,
  init: RequestInit = {}
): Promise<unknown> {
  const base = config.baseUrl.replace(/\/+$/, '');
  const response = await fetch(`${base}/rest${path}`, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });
  if (!response.ok)
    throw new Error(
      `Twenty answered ${response.status} for ${init.method ?? 'GET'} ${path.split('?')[0]}`
    );
  return response.json();
}

export async function syncVisitor(
  config: CrmConfig | null,
  v: CrmVisitor
): Promise<SyncResult> {
  if (!config) return { status: 'skipped' };
  if (!/^https:\/\//i.test(config.baseUrl))
    return { status: 'failed', error: 'CRM_BASE_URL must start with https://' };
  try {
    const body = JSON.stringify(personBody(v));
    let crmId = v.crmId ?? undefined;
    if (!crmId) {
      const filters: string[] = [];
      if (v.email) filters.push(`emails.primaryEmail[eq]:"${v.email}"`);
      if (v.phoneE164?.startsWith('+234'))
        filters.push(`phones.primaryPhoneNumber[eq]:"${v.phoneE164.slice(4)}"`);
      for (const filter of filters) {
        crmId = firstId(
          await twenty(
            config,
            `/people?limit=1&filter=${encodeURIComponent(filter)}`
          )
        );
        if (crmId) break;
      }
    }
    if (crmId) {
      await twenty(config, `/people/${encodeURIComponent(crmId)}`, {
        method: 'PATCH',
        body,
      });
    } else {
      crmId = firstId(
        await twenty(config, '/people', { method: 'POST', body })
      );
      if (!crmId) throw new Error('Twenty did not return a person id');
    }
    return { status: 'synced', crmId };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.slice(0, 200)
        : 'Unknown CRM error';
    console.error(JSON.stringify({ event: 'crm_sync_failed', message }));
    return { status: 'failed', error: message };
  }
}
