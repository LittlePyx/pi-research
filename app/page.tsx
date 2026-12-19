import {entryDocument} from "../lib/entry-document";
import {WorkspaceEntry} from "./components/workspace-entry";
import welcomeStyle from "./workspace-welcome.css?inline";
import accessStyle from "./workspace-recovery.css?inline";
import spacesStyle from "./space-management.css?inline";

// Vite supplies the fixed script from lib/first-visit-script.ts at build time.
declare const __PI_FIRST_VISIT_SCRIPT__: string;
declare const __PI_FIRST_VISIT_DRAFT__: string;

export default function Home() {
  return <>
    {/* Keep the first visible page and recovery controls independent of stylesheet downloads. */}
    {!entryDocument().startInHead && <script dangerouslySetInnerHTML={{__html:__PI_FIRST_VISIT_SCRIPT__}}/>}
    <script dangerouslySetInnerHTML={{__html:__PI_FIRST_VISIT_DRAFT__}}/>
    <style data-pi-welcome="" dangerouslySetInnerHTML={{__html:welcomeStyle}}/>
    <WorkspaceEntry/>
    {/* These panels only exist after the client has checked access. The
        initial fields should not wait for them in a streamed document. */}
    <style data-pi-management="" dangerouslySetInnerHTML={{__html:accessStyle + spacesStyle}}/>
  </>;
}
