/**
 * The mock's content port: serves posts and FAQs from the fixtures.
 */
import type { ContentPort } from '../../../ports/content';
import type { MockContext } from '../context';

export const contentService = ({ catalog }: MockContext): ContentPort => ({
  listPosts: async () => catalog.posts(),
  getPost: async (slug) => catalog.post(slug),
  listFaqs: async () => catalog.faqs(),
});
