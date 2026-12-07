import type { Media } from './common';

/** Editorial content: posts and FAQs. */

/** Color treatment of a post's cover tile; presentation data that travels with the post. */
export type PostTone = 'tint' | 'yellow' | 'paper' | 'mint' | 'navy';

export interface PostSummary {
  id: string;
  slug: string;
  tag: string;
  tone: PostTone;
  image: Media;
  readMinutes: number;
  title: string;
  excerpt: string;
  publishedAt: string;
}

export interface Post extends PostSummary {
  body: string[];
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
}
