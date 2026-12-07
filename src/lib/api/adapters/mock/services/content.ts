import type { StorefrontApi } from '../../../contracts';
import type { MockContext } from '../context';

export const contentService = ({ catalog }: MockContext): StorefrontApi['content'] => ({
  listPosts: async () => catalog.posts(),
  getPost: async (slug) => catalog.post(slug),
  listFaqs: async () => catalog.faqs(),
});
