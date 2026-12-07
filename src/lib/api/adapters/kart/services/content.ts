import type { StorefrontApi } from '../../../contracts';
import type { Faq, Post, PostSummary } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../state';
import type { KartList } from '../transport/client';

export const contentService = ({ kart }: KartContext): StorefrontApi['content'] => ({
  listPosts: async () => adapt.page<PostSummary>(await kart.request<KartList<unknown>>(ROUTES.posts, { query: { kind: 'post', sort: '-published_at' } })).items,
  getPost: async (slug) => adapt.resource<Post>(await kart.request(ROUTES.post(slug))),
  listFaqs: async () => adapt.page<Faq>(await kart.request<KartList<unknown>>(ROUTES.faqs)).items,
});
