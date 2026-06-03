import { fail } from '@sveltejs/kit';
import { getAllMeetings, updateMeeting, deleteMeeting } from '$lib/server/meetings';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const meetings = await getAllMeetings();

  return {
    meetings
  };
};

export const actions: Actions = {
  updateMeeting: async ({ request }) => {
    const formData = await request.formData();
    const id = parseInt(formData.get('id')?.toString() ?? '0', 10);
    const title = formData.get('title')?.toString().trim() ?? '';
    const pic = formData.get('pic')?.toString().trim() ?? '';
    const scheduled_at = formData.get('scheduled_at')?.toString() ?? '';
    const status = formData.get('status')?.toString() ?? '';
    const attendees = formData.get('attendees')?.toString().trim() ?? '';
    const notes = formData.get('notes')?.toString().trim() ?? '';

    if (!id || !title || !scheduled_at) {
      return fail(400, { message: 'ID, title, and scheduled date are required.' });
    }

    const validStatuses = ['scheduled', 'in progress', 'passed', 'failed', 'postponed'];
    if (!validStatuses.includes(status)) {
      return fail(400, { message: 'Invalid status.' });
    }

    await updateMeeting(id, {
      title,
      pic,
      scheduled_at,
      status: status as 'scheduled' | 'in progress' | 'passed' | 'failed' | 'postponed',
      attendees: attendees || undefined,
      notes: notes || undefined
    });

    return { success: true };
  },

  deleteMeeting: async ({ request }) => {
    const formData = await request.formData();
    const id = parseInt(formData.get('id')?.toString() ?? '0', 10);

    if (!id) {
      return fail(400, { message: 'ID is required.' });
    }

    await deleteMeeting(id);
    return { success: true };
  }
};
