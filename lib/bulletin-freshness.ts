// Compare paper dates with the date printed on the edition, including archived editions.
export function recentInEdition(publishedAt: string | null | undefined, editionDay: string) {
  const day = publishedAt?.slice(0, 10);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const age = (Date.parse(editionDay.slice(0, 10)) - Date.parse(day)) / 86_400_000;
  return age >= 0 && age < 14;
}

type Review = { recommendationTier: "must_read" | "browse" | "reserve"; relevanceScore: number };

export function compareBulletinReviews(left: Review, right: Review, leftRecent: boolean, rightRecent: boolean) {
  const rank = { must_read: 3, browse: 2, reserve: 1 };
  return rank[right.recommendationTier] - rank[left.recommendationTier]
    || Math.floor(right.relevanceScore / 5) - Math.floor(left.relevanceScore / 5)
    || Number(rightRecent) - Number(leftRecent)
    || right.relevanceScore - left.relevanceScore;
}