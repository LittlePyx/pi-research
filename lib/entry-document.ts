import { requestLocal } from "./request-local.ts";

// Share only the script position between this document's layout and page.
// Standalone renders and client navigations keep the page's normal script.
export const entryDocument = requestLocal(() => ({startInHead:false}));
