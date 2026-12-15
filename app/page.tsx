import {WorkspaceEntry} from "./components/workspace-entry";
import welcomeStyle from "./workspace-access.css?inline";
import spacesStyle from "./space-management.css?inline";

// Vite supplies the fixed script from lib/first-visit-script.ts at build time.
declare const __PI_FIRST_VISIT_SCRIPT__: string;
declare const __PI_FIRST_VISIT_DRAFT__: string;

export default function Home() {
  return <>
    {/* Keep the first visible page and recovery controls independent of stylesheet downloads. */}
    <script dangerouslySetInnerHTML={{__html:__PI_FIRST_VISIT_SCRIPT__}}/>
    <script dangerouslySetInnerHTML={{__html:__PI_FIRST_VISIT_DRAFT__}}/>
    <style data-pi-welcome="" dangerouslySetInnerHTML={{__html:welcomeStyle + spacesStyle}}/>
    <WorkspaceEntry/>
  </>;
}
