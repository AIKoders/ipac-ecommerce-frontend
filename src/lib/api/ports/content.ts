import type { Faq, Post, PostSummary } from '../domain';

/** Editorial content. Also read while the site builds. */
export interface ContentPort {
  listPosts(): Promise<PostSummary[]>;
  getPost(slug: string): Promise<Post>;
  listFaqs(): Promise<Faq[]>;
}
