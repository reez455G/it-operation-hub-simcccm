import { parseMarkdown } from '$lib/parser';
import path from 'path';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const filePath = path.resolve('book-repo/README.md');
  const categories = parseMarkdown(filePath);
  
  return {
    categories
  };
};
