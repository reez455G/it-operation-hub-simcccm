import { fail, redirect } from '@sveltejs/kit';
import { createUpdate, getAllUpdates, getTodayUpdates } from '$lib/server/ops-updates';
import { findUserBySessionToken, updateUserProfile } from '$lib/server/users';
import { createMeeting, getAllMeetings, getTopUpcomingMeetings } from '$lib/server/meetings';
import { createDnsRecord, getAllDnsRecords, getTopActiveDnsRecords } from '$lib/server/dns-records';
import { getOpenIncidents } from '$lib/server/goticket';
import { getUptimeKumaDnsMonitors, getUptimeKumaStatuses } from '$lib/server/uptime-kuma';
import { getZabbixSummary } from '$lib/server/zabbix';
import type { Actions, PageServerLoad } from './$types';

const priorities = new Set(['Low', 'Normal', 'High']);

export const load: PageServerLoad = async ({ cookies }) => {
  const updates = await getTodayUpdates();
  const meetings = await getTopUpcomingMeetings(3);
  const dnsRecords = await getTopActiveDnsRecords(5);
  const [allUpdates, allMeetings, allDnsRecords, incidents, uptimeKuma, uptimeKumaDnsMonitors, zabbix] = await Promise.all([
    getAllUpdates(),
    getAllMeetings(),
    getAllDnsRecords(),
    getOpenIncidents(),
    getUptimeKumaStatuses(dnsRecords.map((record) => record.domain)),
    getUptimeKumaDnsMonitors(),
    getZabbixSummary()
  ]);
  const sessionToken = cookies.get('auth');
  const user = sessionToken ? await findUserBySessionToken(sessionToken) : undefined;

  return {
    updates,
    meetings,
    dnsRecords,
    incidents,
    uptimeKuma,
    uptimeKumaDnsMonitors,
    zabbix,
    searchItems: [
      ...allUpdates.map((update) => ({
        type: 'Update',
        title: update.title,
        subtitle: `${update.category} · ${update.author} · ${update.priority}`,
        href: `/updates/${update.id}`,
        text: `${update.title} ${update.category} ${update.author} ${update.priority} ${update.details}`
      })),
      ...allMeetings.map((meeting) => ({
        type: 'Meeting',
        title: meeting.title,
        subtitle: `${meeting.pic} · ${meeting.status}`,
        href: '/meetings',
        text: `${meeting.title} ${meeting.pic} ${meeting.status} ${meeting.attendees ?? ''} ${meeting.notes ?? ''}`
      })),
      ...allDnsRecords.map((record) => ({
        type: 'DNS',
        title: record.domain,
        subtitle: `${record.record_type} · ${record.status}`,
        href: '/dns-records',
        text: `${record.domain} ${record.record_type} ${record.value} ${record.status} ${record.notes ?? ''}`
      })),
      ...incidents.map((incident) => ({
        type: 'Incident',
        title: incident.title,
        subtitle: `${incident.ticketNumber} · ${incident.priority}`,
        href: '/',
        text: `${incident.ticketNumber} ${incident.title} ${incident.description} ${incident.priority} ${incident.organization} ${incident.center} ${incident.creator}`
      }))
    ],
    user: user
      ? {
          email: user.email,
          displayName: user.displayName ?? '',
          avatarUrl: user.avatarUrl ?? '',
          about: user.about ?? ''
        }
      : null
  };
};

export const actions: Actions = {
  createMeeting: async ({ request }) => {
    const formData = await request.formData();
    const title = formData.get('title')?.toString().trim() ?? '';
    const pic = formData.get('pic')?.toString().trim() ?? 'Ops Team';
    const scheduled_at = formData.get('scheduled_at')?.toString() ?? '';
    const status = formData.get('status')?.toString() ?? 'scheduled';
    const attendees = formData.get('attendees')?.toString().trim() ?? '';
    const notes = formData.get('notes')?.toString().trim() ?? '';

    if (!title || !scheduled_at) {
      return fail(400, {
        title,
        pic,
        scheduled_at,
        status,
        attendees,
        notes,
        message: 'Title and scheduled date are required.'
      });
    }

    const validStatuses = ['scheduled', 'in progress', 'passed', 'failed', 'postponed'];
    if (!validStatuses.includes(status)) {
      return fail(400, {
        title,
        pic,
        scheduled_at,
        status: 'scheduled',
        attendees,
        notes,
        message: 'Invalid status.'
      });
    }

    await createMeeting({
      title,
      pic,
      scheduled_at,
      status: status as 'scheduled' | 'in progress' | 'passed' | 'failed' | 'postponed',
      attendees: attendees || undefined,
      notes: notes || undefined
    });

    throw redirect(303, '/');
  },

  updateProfile: async ({ request, cookies }) => {
    const sessionToken = cookies.get('auth');
    const user = sessionToken ? await findUserBySessionToken(sessionToken) : undefined;

    if (!user) {
      throw redirect(303, '/login');
    }

    const formData = await request.formData();
    const displayName = formData.get('displayName')?.toString().trim().slice(0, 80) ?? '';
    const avatarUrl = formData.get('avatarUrl')?.toString().trim().slice(0, 500) ?? '';
    const about = formData.get('about')?.toString().trim().slice(0, 500) ?? '';

    await updateUserProfile({
      email: user.email,
      displayName,
      avatarUrl,
      about
    });

    throw redirect(303, '/');
  },

  createUpdate: async ({ request }) => {
    const formData = await request.formData();
    const title = formData.get('title')?.toString().trim() ?? '';
    const category = formData.get('category')?.toString().trim() ?? '';
    const author = formData.get('author')?.toString().trim() ?? '';
    const priority = formData.get('priority')?.toString() ?? 'Normal';
    const details = formData.get('details')?.toString().trim() ?? '';

    if (!title || !category || !author) {
      return fail(400, {
        title,
        category,
        author,
        priority,
        details,
        message: 'Title, category, and PIC are required.'
      });
    }

    if (!priorities.has(priority)) {
      return fail(400, {
        title,
        category,
        author,
        priority: 'Normal',
        details,
        message: 'Invalid priority.'
      });
    }

    await createUpdate({
      title,
      category,
      author,
      priority: priority as 'Low' | 'Normal' | 'High',
      details
    });

    throw redirect(303, '/');
  },

  createDnsRecord: async ({ request }) => {
    const formData = await request.formData();
    const domain = formData.get('domain')?.toString().trim() ?? '';
    const record_type = formData.get('record_type')?.toString().toUpperCase() ?? 'A';
    const value = formData.get('value')?.toString().trim() ?? '';
    const ttl = parseInt(formData.get('ttl')?.toString() ?? '3600', 10);
    const status = formData.get('status')?.toString() ?? 'active';
    const priority = formData.get('priority')?.toString().trim();
    const notes = formData.get('notes')?.toString().trim() ?? '';

    if (!domain || !value) {
      return fail(400, {
        domain,
        record_type,
        value,
        ttl,
        status,
        priority,
        notes,
        message: 'Domain and value are required.'
      });
    }

    const validTypes = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SRV'];
    if (!validTypes.includes(record_type)) {
      return fail(400, {
        domain,
        record_type: 'A',
        value,
        ttl,
        status,
        priority,
        notes,
        message: 'Invalid record type.'
      });
    }

    const validStatuses = ['active', 'inactive', 'pending', 'failed'];
    if (!validStatuses.includes(status)) {
      return fail(400, {
        domain,
        record_type,
        value,
        ttl,
        status: 'active',
        priority,
        notes,
        message: 'Invalid status.'
      });
    }

    await createDnsRecord(
      domain,
      record_type,
      value,
      isNaN(ttl) ? 3600 : ttl,
      status as 'active' | 'inactive' | 'pending' | 'failed',
      priority ? parseInt(priority, 10) : undefined,
      notes || undefined
    );

    throw redirect(303, '/');
  }
};
