type CrossrefDate = { "date-parts"?: number[][] };

// Some scholarly societies register individual conference papers as chapters.
// Require both the proceedings and the meeting, plus an attributable work.
export function isConferenceChapter(item: {
  type?: string; DOI?: string; author?: {family?: string; name?: string}[];
  "container-title"?: string[]; title?: string[];
}) {
  const venue = item["container-title"]?.[0] || "";
  return item.type === "book-chapter" && /^10\.\d{4,9}\/\S+$/i.test(item.DOI?.trim() || "") &&
    Boolean(item.author?.some(author => (author.family || author.name || "").trim())) &&
    /\bproceedings\b/iu.test(venue) && /\b(?:conference|symposium|workshop|congress|meeting)\b/iu.test(venue) &&
    !/^(?:preface|front matter|foreword|index|contents|committees?|acknowledg(?:e)?ments?|invited talks?|proceedings of)\b/iu.test(item.title?.[0]?.trim() || "");
}

/** First publication, not a later digitization date. Missing precision uses the period's start. */
export function crossrefPublicationDate(item: {
  published?: CrossrefDate; "published-online"?: CrossrefDate; "published-print"?: CrossrefDate;
}) {
  const dates = [item.published, item["published-print"], item["published-online"]].flatMap((value, index) => {
    const parts = value?.["date-parts"]?.[0];
    if (!parts || !Number.isInteger(parts[0]) || parts[0] < 1000 || parts[0] > 9999) return [];
    const [year, month = 1, day = 1] = parts;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isInteger(month) || !Number.isInteger(day)
      || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return [];
    return [{ day: date.toISOString().slice(0, 10), parts, general: index === 0 }];
  });
  // A generic year/month is often a less precise copy of the online edition.
  const distinct = dates.filter(value => !value.general || !dates.some(edition => !edition.general
    && edition.parts.length > value.parts.length && value.parts.every((part, i) => edition.parts[i] === part)));
  return distinct.map(value => value.day).sort()[0] || null;
}
