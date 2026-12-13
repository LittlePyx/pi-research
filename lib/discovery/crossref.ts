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

/** First publication at the supplied precision. A year or month has no known publication day. */
export function crossrefPublicationDate(item: {
  published?: CrossrefDate; "published-online"?: CrossrefDate; "published-print"?: CrossrefDate;
}) {
  const dates = [item.published, item["published-print"], item["published-online"]].flatMap((value, index) => {
    const parts = value?.["date-parts"]?.[0];
    if (!Array.isArray(parts) || parts.length>3 || !Number.isInteger(parts[0]) || parts[0] < 1000 || parts[0] > 9999) return [];
    const [year, month = 1, day = 1] = parts;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isInteger(month) || !Number.isInteger(day)
      || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return [];
    return [{ date: date.toISOString().slice(0, [0,4,7,10][parts.length]), parts, general: index === 0 }];
  });
  // A generic year/month is often a less precise copy of the online edition.
  const distinct = dates.filter(value => !value.general || !dates.some(edition => !edition.general
    && edition.parts.length > value.parts.length && value.parts.every((part, i) => edition.parts[i] === part)));
  return distinct.map(value => value.date).sort()[0] || null;
}

// For an older printed edition, an online archive can be dated much later.
// Keep the original year in discovery, on the card and during metadata repair.
export function crossrefOnlineDate(item: {"published-online"?: CrossrefDate; "published-print"?: CrossrefDate}) {
  const online=crossrefPublicationDate({"published-online":item["published-online"]});
  if (online?.length!==10) return null;
  const printed=crossrefPublicationDate({"published-print":item["published-print"]});
  return printed && printed.slice(0,4)<online.slice(0,4) ? null : online;
}
