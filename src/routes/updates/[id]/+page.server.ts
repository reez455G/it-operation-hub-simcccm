import { error, fail, redirect } from '@sveltejs/kit';
import { deleteUpdate, getUpdateById, updateUpdate } from '$lib/server/ops-updates';
import type { Actions, PageServerLoad } from './$types';

const priorities = new Set(['Low', 'Normal', 'High']);

export const load: PageServerLoad = async ({ params }) => {
  const id = Number(params.id);

  if (!Number.isInteger(id)) {
    throw error(404, 'Update not found');
  }

  const update = await getUpdateById(id);

  if (!update) {
    throw error(404, 'Update not found');
  }

  return { update };
};

export const actions: Actions = {
  updateUpdate: async ({ request, params }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      throw error(404, 'Update not found');
    }

    const formData = await request.formData();
    const title = formData.get('title')?.toString().trim() ?? '';
    const category = formData.get('category')?.toString().trim() ?? '';
    const author = formData.get('author')?.toString().trim() ?? '';
    const priority = formData.get('priority')?.toString() ?? 'Normal';
    const details = formData.get('details')?.toString().trim() ?? '';

    if (!title || !category || !author) {
      return fail(400, { title, category, author, priority, details, message: 'Title, category, and PIC are required.' });
    }

    if (!priorities.has(priority)) {
      return fail(400, { title, category, author, priority: 'Normal', details, message: 'Invalid priority.' });
    }

    await updateUpdate(id, {
      title,
      category,
      author,
      priority: priority as 'Low' | 'Normal' | 'High',
      details
    });

    throw redirect(303, `/updates/${id}`);
  },

  deleteUpdate: async ({ params }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      throw error(404, 'Update not found');
    }

    await deleteUpdate(id);
    throw redirect(303, '/');
  }
};
