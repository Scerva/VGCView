export const homeSprite = (slug: string) =>
  `https://r2.limitlesstcg.net/sprites/home-sv/${slug}.png`;

export const officialArt = (slug: string) =>
  `https://r2.limitlesstcg.net/sprites/home-sv/${slug}.png`;

// Fallback for missing sprites
export const spriteWithFallback = (slug: string, _fallbackSlug = 'substitute') =>
  homeSprite(slug);
