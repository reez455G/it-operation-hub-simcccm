import { fail } from '@sveltejs/kit';
import { getAllDnsRecords, updateDnsRecord, deleteDnsRecord } from '$lib/server/dns-records';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  return { dnsRecords: getAllDnsRecords() };
};

export const actions: Actions = {
  updateDnsRecord: async ({ request }) => {
    const formData = await request.formData();
    const id = parseInt(formData.get('id')?.toString() ?? '0', 10);
    const domain = formData.get('domain')?.toString().trim() ?? '';
    const record_type = formData.get('record_type')?.toString().toUpperCase() ?? '';
    const value = formData.get('value')?.toString().trim() ?? '';
    const ttl = parseInt(formData.get('ttl')?.toString() ?? '3600', 10);
    const status = formData.get('status')?.toString() ?? '';
    const priority = formData.get('priority')?.toString().trim();
    const notes = formData.get('notes')?.toString().trim() ?? '';

    if (!id || !domain || !value) {
      return fail(400, { message: 'ID, domain, and value are required.' });
    }

    const validTypes = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SRV'];
    if (!validTypes.includes(record_type)) {
      return fail(400, { message: 'Invalid record type.' });
    }

    const validStatuses = ['active', 'inactive', 'pending', 'failed'];
    if (!validStatuses.includes(status)) {
      return fail(400, { message: 'Invalid status.' });
    }

    updateDnsRecord(id, {
      domain,
      record_type,
      value,
      ttl: isNaN(ttl) ? 3600 : ttl,
      status: status as 'active' | 'inactive' | 'pending' | 'failed',
      priority: priority ? parseInt(priority, 10) : null,
      notes
    });

    return { success: true };
  },

  deleteDnsRecord: async ({ request }) => {
    const formData = await request.formData();
    const id = parseInt(formData.get('id')?.toString() ?? '0', 10);

    if (!id) {
      return fail(400, { message: 'ID is required.' });
    }

    deleteDnsRecord(id);
    return { success: true };
  }
};
