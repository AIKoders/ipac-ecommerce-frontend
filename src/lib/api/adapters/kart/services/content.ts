/**
 * The Kart adapter's content port: posts and FAQs over Kart's store routes,
 * mapped into the domain model.
 */
import type { ContentPort } from '../../../ports/content';
import type { Faq, Post, PostSummary } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';
import type { KartList } from '../transport/client';

export const contentService = ({ kart }: KartContext): ContentPort => ({
  listPosts: async () => adapt.page<PostSummary>(await kart.request<KartList<unknown>>(ROUTES.posts, { query: { kind: 'post', sort: '-published_at' } })).items,
  getPost: async (slug) => adapt.resource<Post>(await kart.request(ROUTES.post(slug))),
  listFaqs: async () => adapt.page<Faq>(await kart.request<KartList<unknown>>(ROUTES.faqs)).items,
});
