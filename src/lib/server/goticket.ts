import { numberEnv, requireEnv } from './env';

export interface GoTicketIncident {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in progress' | 'resolved';
  organization: string;
  center: string;
  creator: string;
  appName: string;
  slaResponseDeadline?: string;
  createdAt: string;
  updatedAt: string;
}

interface GoTicketLoginResponse {
  access_token?: string;
}

interface GoTicketTicketResponse {
  id: string;
  ticket_number?: string;
  title?: string;
  description?: string;
  status?: string;
  priority?: string;
  app_name?: string | null;
  sla_response_deadline?: string | null;
  created_at?: string;
  updated_at?: string;
  creator?: {
    full_name?: string;
  } | null;
  organization?: {
    name?: string;
  } | null;
  center?: {
    name?: string;
  } | null;
}

const requestTimeoutMs = numberEnv('GOTICKET_TIMEOUT_MS', 5000);

let cachedToken: { token: string; expiresAt: number } | undefined;

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now) {
    return cachedToken.token;
  }

  const baseUrl = requireEnv('GOTICKET_API_BASE_URL');
  const email = requireEnv('GOTICKET_EMAIL');
  const password = requireEnv('GOTICKET_PASSWORD');

  const response = await fetchWithTimeout(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify({ email, password })
  });

  if (!response.ok) {
    throw new Error(`GoTicket login failed with status ${response.status}`);
  }

  const result = (await response.json()) as GoTicketLoginResponse;
  if (!result.access_token) {
    throw new Error('GoTicket login did not return an access token');
  }

  cachedToken = {
    token: result.access_token,
    expiresAt: now + 5 * 60 * 1000
  };

  return result.access_token;
}

function normalizePriority(priority?: string): GoTicketIncident['priority'] {
  if (priority === 'critical' || priority === 'high' || priority === 'medium' || priority === 'low') {
    return priority;
  }

  return 'medium';
}

function normalizeStatus(status?: string): GoTicketIncident['status'] {
  if (status === 'open' || status === 'in progress' || status === 'resolved') {
    return status;
  }

  return 'open';
}

function mapIncident(ticket: GoTicketTicketResponse): GoTicketIncident {
  return {
    id: ticket.id,
    ticketNumber: ticket.ticket_number ?? ticket.id,
    title: ticket.title ?? 'Untitled incident',
    description: ticket.description ?? '',
    priority: normalizePriority(ticket.priority),
    status: normalizeStatus(ticket.status),
    organization: ticket.organization?.name ?? 'Unknown organization',
    center: ticket.center?.name ?? 'Unknown center',
    creator: ticket.creator?.full_name ?? 'Unknown reporter',
    appName: ticket.app_name ?? 'General',
    slaResponseDeadline: ticket.sla_response_deadline ?? undefined,
    createdAt: ticket.created_at ?? new Date().toISOString(),
    updatedAt: ticket.updated_at ?? ticket.created_at ?? new Date().toISOString()
  };
}

async function fetchOpenIncidents(limit = 5): Promise<GoTicketIncident[]> {
  const token = await getAccessToken();
  const baseUrl = requireEnv('GOTICKET_API_BASE_URL');
  const url = new URL(`${baseUrl}/tickets`);
  url.searchParams.set('status', 'open');
  url.searchParams.set('type', 'incident');
  url.searchParams.set('limit', String(limit));

  const response = await fetchWithTimeout(url.toString(), {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json'
    }
  });

  if (!response.ok) {
    throw new Error(`GoTicket tickets failed with status ${response.status}`);
  }

  const tickets = (await response.json()) as GoTicketTicketResponse[];
  return tickets.map(mapIncident);
}

export async function getOpenIncidents(limit = 5): Promise<GoTicketIncident[]> {
  try {
    return await fetchOpenIncidents(limit);
  } catch (error) {
    console.error('GoTicket integration failed', error);
    return [];
  }
}

export async function getOpenIncidentsStatus(limit = 5): Promise<{ connected: boolean; incidents: GoTicketIncident[] }> {
  try {
    return {
      connected: true,
      incidents: await fetchOpenIncidents(limit)
    };
  } catch (error) {
    console.error('GoTicket integration failed', error);
    return {
      connected: false,
      incidents: []
    };
  }
}
