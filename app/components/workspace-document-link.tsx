import type {ReactNode} from "react";

/** Returning from public, signed-out or failed pages needs the Worker's
 * full document response, including a fresh session and entry scripts.
 * It must work even if the client router or hydration has failed. */
export function WorkspaceDocumentLink({className, children}: {className?: string; children: ReactNode}) {
  // eslint-disable-next-line @next/next/no-html-link-for-pages -- require a fresh authenticated document, without client routing
  return <a className={className} href="/">{children}</a>;
}
