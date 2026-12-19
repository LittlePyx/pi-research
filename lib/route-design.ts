export type RouteChoice = { title: string; question: string; reason: string; firstStep: string; queries: string[] };
export type DesignReview = { understanding: string; suggestion: string; question: string; options: string[] };
const field = (value:unknown, max:number) => typeof value === "string" ? value.trim().slice(0,max) : "";
const options = (value:unknown,max:number) => Array.isArray(value) ? [...new Set(value.map(x=>field(x,160)).filter(Boolean))].slice(0,max) : [];
export function readDesignReview(value:unknown): DesignReview | null {
  if (!value || typeof value !== "object") return null;
  const v=value as Partial<DesignReview>, understanding=field(v.understanding,700);
  return understanding ? {understanding,suggestion:field(v.suggestion,400),question:field(v.question,200),options:options(v.options,12)} : null;
}
export function readRouteChoice(value:unknown): RouteChoice | null {
  if (!value || typeof value!=="object") return null;
  const v=value as Partial<RouteChoice>;
  const title=field(v.title,120), question=field(v.question,520).replace(/\s+/g," "), reason=field(v.reason,420), firstStep=field(v.firstStep,400), queries=options(v.queries,3);
  return title && question.length>=10 && reason && firstStep && queries.length ? {title,question,reason,firstStep,queries} : null;
}
