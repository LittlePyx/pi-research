export type WorkspaceView = "today" | "threads" | "thread-detail" | "learn" | "library" | "memory" | "paper-detail" | "workbook";
export type TodayPanel = "home"|"reading"|"discovery"|"records"|"settings";
export type PaperPanel='reading'|'notes'|'record';
export type LibraryScope='related'|'all';
export type GraphMode='similarity'|'citations';
type SavedGraphMode=GraphMode|'materials'|'path';
export type RouteMaterialLocation={ materialQuery?:string; materialPage?:number; materialPaper?:string; materialGroup?:'backbone'|'supplement'|'library'|'pending'; materialSearch?:true };
export const routeMaterialLocation = ({materialQuery,materialPage,materialPaper,materialGroup,materialSearch}:RouteMaterialLocation):RouteMaterialLocation=>({materialQuery,materialPage,materialPaper,materialGroup,materialSearch});
export type ResearchRouteTab = 'evidence' | 'problem';
export type ResearchRouteSubview = 'judgment' | 'tasks' | 'question' | 'manage' | 'related';
export type ResearchRouteFocus = ResearchRouteSubview | 'reading';
function researchRouteFocus(tab: ResearchRouteTab, focus?: string | null): ResearchRouteFocus | undefined {
  if (focus === 'manage' || focus === 'related') return focus;
  if (tab === 'problem' && (focus === 'reading' || focus === 'tasks' || focus === 'judgment' || focus === 'question')) return focus;
}
export const researchRouteTab = (tab?: string): ResearchRouteTab =>
  tab === 'problem' || tab === 'agenda' || tab === 'assessment' ? 'problem' : 'evidence';
export type GraphScope='all'|'one-hop'|'multi-seed';
export type WorkbookPanel='evidence'|'relations'|'task';
export type MemorySection='comparisons'|'reading'|'preferences';
export type MemoryLocation={memorySection?:MemorySection;memoryTrack?:string;memoryQuery?:string;memoryPage?:number;memoryFocus?:string};
export type WorkspaceLocation = MemoryLocation & RouteMaterialLocation & { todayEdition?:string; routeFocus?:ResearchRouteFocus; routeQuery?:string; graphCompareTrack?:string; graphSecond?:string; libraryCollection?:string; libraryNeighbor?:string; libraryDisplay?:'list'; practiceId?:string; workbookId?:string; returnTo?:string; readingFocus?:string; focus?: 'recovery'; graphFrom?: 'library'|'thread-detail'; paperPanel?:PaperPanel; panel?:TodayPanel; view: WorkspaceView; id?: string; tab?: string; space?: string; from?: WorkspaceView; track?: string; graph?: string; step?: string; path?: string; libraryQuery?:string; libraryScope?:LibraryScope; libraryPage?:number; libraryFocus?:string; libraryFilter?:'inbox'|'accepted'|'all'|'dismissed'; libraryStage?:'all'|'evaluated'; libraryInbox?:'all'|'unseen'|'seen'|'snoozed'; librarySort?:'priority'|'newest'|'published'|'quality'; libraryTag?:'all'|'saved'|'notes'; graphSurface?:'library'|'routes'; graphMode?:SavedGraphMode; graphScope?:GraphScope; graphTrack?:string; graphFocus?:string; workbookPanel?:WorkbookPanel; workbookFocus?:string;workbookDimension?:string };
const views = new Set<WorkspaceView>(["today", "threads", "thread-detail", "learn", "library", "memory", "paper-detail", "workbook"]);
const tabs = new Set(["start", "evidence", "problem", "agenda"]);
const identifier = (value: string | null | undefined) => value && /^[a-zA-Z0-9_-]{1,120}$/.test(value) ? value : undefined;
const text = (value:string|null,max:number) => value && value.length<=max && !Array.from(value).some(character=>character.charCodeAt(0)<32||character.charCodeAt(0)===127) ? value : undefined;
const positiveInteger = (value:string|null) => { const parsed=Number(value); return Number.isInteger(parsed)&&parsed>=1&&parsed<=10000?parsed:undefined; };
const memorySections = new Set<MemorySection>(['comparisons','reading','preferences']);
// The memory API accepts offsets through 100,000, with 24 notes or 12 comparisons per page.
const maxMemoryPage = (section?:MemorySection) => section==='reading'?4167:8334;
export const memoryLocation = ({memorySection,memoryTrack,memoryQuery,memoryPage,memoryFocus}:MemoryLocation):MemoryLocation=>({memorySection,memoryTrack,memoryQuery,memoryPage,memoryFocus});
export function readWorkspaceLocation(hash: string): WorkspaceLocation {
  return parseWorkspaceLocation(hash, 0);
}
function parseWorkspaceLocation(hash: string, depth: number): WorkspaceLocation {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const [segment, rawId, rawTab] = path.split("/");
  const view = segment === "paper" ? "paper-detail" : segment === "thread" ? "thread-detail" : segment as WorkspaceView;
  const params = new URLSearchParams(query);
  const id = identifier(rawId);
  if (!views.has(view) || (["paper-detail", "thread-detail", "workbook"].includes(view) && !id)) return { view: "today" };
  const tab = rawTab || params.get("tab") || "start";
  const from = params.get("from") as WorkspaceView;
  const paperPanel=params.get('paperPanel');
  const libraryRoute=view==='library'||view==='thread-detail'||view==='threads'&&Boolean(identifier(params.get('graph')));
  const graphRoute=view==='threads'&&Boolean(identifier(params.get('graph')));
  const workbookRoute=view==='workbook';
  const practiceRoute=view==='learn'&&Boolean(identifier(params.get('track')))&&Boolean(text(params.get('workbookId'),240));
  const location: WorkspaceLocation = { view, id,
    ...(view==='today'&&identifier(params.get('edition'))?{todayEdition:identifier(params.get('edition'))}:{}),
    ...(view === 'today' && params.get('panel') === 'discovery' && params.get('focus') === 'recovery' ? {focus: 'recovery' as const} : {}),
    ...((view === 'threads' || view === 'paper-detail' && from === 'threads') && identifier(params.get('graph')) && ['library','thread-detail'].includes(params.get('graphFrom')||'') ? {graphFrom: params.get('graphFrom') as WorkspaceLocation['graphFrom']} : {}),
    ...(view==='paper-detail'&&['reading','notes','record'].includes(paperPanel||'')?{paperPanel:paperPanel as PaperPanel}:{}), ...(["home","reading","discovery","records","settings"].includes(params.get("panel")||"") ? {panel:params.get("panel") as TodayPanel} : {}), tab: tabs.has(tab) ? tab : "start", space: identifier(params.get("space")), from: views.has(from) && from !== "paper-detail" ? from : undefined, track: identifier(params.get("track")), graph: identifier(params.get("graph")), step: identifier(params.get("step")), path: identifier(params.get("path")),
    ...(view==='paper-detail'&&(from==='workbook'||['thread-detail','today'].includes(from)&&identifier(params.get('track')))&&text(params.get('readingFocus'),['thread-detail','today'].includes(from)?1000:600)?{readingFocus:text(params.get('readingFocus'),['thread-detail','today'].includes(from)?1000:600)}:{}),
    ...(libraryRoute&&text(params.get('q'),300)?{libraryQuery:text(params.get('q'),300)}:{}),
    ...(libraryRoute&&params.get('scope')==='all'?{libraryScope:'all' as const}:{}),
    ...(libraryRoute&&positiveInteger(params.get('page'))?{libraryPage:positiveInteger(params.get('page'))}:{}),
    ...(libraryRoute&&identifier(params.get('libraryFocus'))?{libraryFocus:identifier(params.get('libraryFocus'))}:{}),
    ...(view==='library'&&['inbox','accepted','all','dismissed'].includes(params.get('filter')||'')?{libraryFilter:params.get('filter') as WorkspaceLocation['libraryFilter']}:{}),
    ...(view==='library'&&identifier(params.get('collection'))?{libraryCollection:identifier(params.get('collection'))}:{}),
    ...(view==='library'&&params.get('stage')==='evaluated'?{libraryStage:'evaluated' as const}:{}),
    ...(view==='library'&&['all','unseen','seen','snoozed'].includes(params.get('inbox')||'')?{libraryInbox:params.get('inbox') as WorkspaceLocation['libraryInbox']}:{}),
    ...(view==='library'&&['priority','newest','published','quality'].includes(params.get('sort')||'')?{librarySort:params.get('sort') as WorkspaceLocation['librarySort']}:{}),
    ...(view==='library'&&['all','saved','notes'].includes(params.get('tag')||'')?{libraryTag:params.get('tag') as WorkspaceLocation['libraryTag']}:{}),
    ...(graphRoute&&params.get('graphSurface')==='routes'?{graphSurface:'routes' as const}:{}),
    ...(graphRoute&&['materials','similarity','citations','path'].includes(params.get('graphMode')||'')?{graphMode:params.get('graphMode') as SavedGraphMode}:{}),
    ...(graphRoute&&['all','one-hop','multi-seed'].includes(params.get('graphScope')||'')?{graphScope:params.get('graphScope') as GraphScope}:{}),
    ...(graphRoute&&identifier(params.get('graphTrack'))?{graphTrack:identifier(params.get('graphTrack'))}:{}),
    ...(graphRoute&&identifier(params.get('graphFocus'))?{graphFocus:identifier(params.get('graphFocus'))}:{}),
    ...(graphRoute&&params.get('graphSurface')!=='routes'&&identifier(params.get('graphSecond'))?{graphSecond:identifier(params.get('graphSecond'))}:{}),
    ...(graphRoute&&identifier(params.get('graphCompareTrack'))?{graphCompareTrack:identifier(params.get('graphCompareTrack'))}:{}),
    ...(graphRoute&&text(params.get('libraryNeighbor'),260)?{libraryNeighbor:text(params.get('libraryNeighbor'),260)}:{}),
    ...(graphRoute&&params.get('libraryDisplay')==='list'?{libraryDisplay:'list' as const}:{}),
    ...((workbookRoute||practiceRoute)&&text(params.get('workbookId'),240)?{workbookId:text(params.get('workbookId'),240)}:{}),
    ...(workbookRoute&&['evidence','relations','task'].includes(params.get('workbookPanel')||'')?{workbookPanel:params.get('workbookPanel') as WorkbookPanel}:{}),
    ...(workbookRoute&&identifier(params.get('workbookDimension'))?{workbookDimension:identifier(params.get('workbookDimension'))}:{}),
    ...(workbookRoute&&text(params.get('workbookFocus'),260)?{workbookFocus:text(params.get('workbookFocus'),260)}:{}) };
  if(practiceRoute&&/^(learning|task-[0-9]{1,2})$/.test(params.get('practice')||''))location.practiceId=params.get('practice')!;
  if(view==='thread-detail'){
    location.tab=researchRouteTab(tab);
    const focus=researchRouteFocus(researchRouteTab(tab),params.get('routeFocus')) ?? (tab==='agenda'?'tasks':undefined);
    if(focus)location.routeFocus=focus;
  }
  if(view==='threads'&&!graphRoute&&text(params.get('routeQuery'),160))location.routeQuery=text(params.get('routeQuery'),160);
  if(graphRoute&&location.graphSurface==='routes'||view==='thread-detail'){
    const query=text(params.get('materialQuery'),160);
    const page=positiveInteger(params.get('materialPage'));
    const paper=identifier(params.get('materialPaper'));
    if(query)location.materialQuery=query;
    if(page)location.materialPage=page;
    if(paper)location.materialPaper=paper;
    const group=params.get('materialGroup');
    if(group==='backbone'||group==='supplement'||group==='library'||group==='pending')location.materialGroup=group;
    if(view==='thread-detail'&&(tab==='gaps'||params.get('materialSearch')==='1'))location.materialSearch=true;
  }
  if(view==='memory'){
    const section=(params.get('section')==='insights'?'reading':params.get('section')) as MemorySection;
    if(memorySections.has(section))location.memorySection=section;
    if(!location.memorySection||location.memorySection==='comparisons'){
      location.memoryTrack=identifier(params.get('route'));
      location.memoryFocus=text(params.get('record'),240);
    }
    if(location.memorySection!=='preferences'){
      location.memoryQuery=text(params.get('q'),160);
      const page=positiveInteger(params.get('page'));
      location.memoryPage=page&&page<=maxMemoryPage(location.memorySection)?page:undefined;
    }
  }
  const returnTo = validatedReturnHash({ ...location, returnTo: params.get('returnTo') || undefined }, depth);
  if(returnTo&&view==='paper-detail'&&from==='learn'){const origin=parseWorkspaceLocation(returnTo,depth+1);if(origin.workbookId&&origin.track&&text(params.get('readingFocus'),600))location.readingFocus=text(params.get('readingFocus'),600);}
  return returnTo ? { ...location, returnTo } : location;
}

/** A bounded, same-workspace return chain preserves a reading task across refresh. */
function validatedReturnHash(location: WorkspaceLocation, depth = 0): string | undefined {
  const hash = location.returnTo;
  const graphOrigin = location.view === 'threads' && location.graph && location.graphFrom;
  const fromMaterials = location.view === 'library' && location.libraryCollection && location.from === 'thread-detail';
  const fromRouteTasks = location.view === 'learn' && location.track && !location.workbookId && location.from === 'thread-detail';
  if (!hash || !(['paper-detail', 'workbook'].includes(location.view)||location.view==='learn'&&location.workbookId&&location.track||graphOrigin||fromMaterials||fromRouteTasks) || !location.space || depth >= 5 || !hash.startsWith('#') || hash.length > 8000) return;
  try { if (!text(decodeURIComponent(hash), 8000)) return; } catch { return; }
  const segment = hash.slice(1).split(/[/?]/)[0];
  const view = segment === 'thread' ? 'thread-detail' : segment;
  if (!views.has(view as WorkspaceView) || view === 'paper-detail' || segment === 'paper' || view !== (graphOrigin || location.from)) return;
  const origin = parseWorkspaceLocation(hash, depth + 1);
  if (origin.view !== view || origin.space !== location.space || (fromMaterials && (origin.id !== location.libraryCollection || origin.tab !== 'evidence'))) return;
  if (fromRouteTasks && (origin.id !== location.track || origin.tab !== 'problem')) return;
  if (new URLSearchParams(hash.split('?')[1] || '').has('returnTo') && !origin.returnTo) return;
  return hash;
}
export function workspaceHash(location: WorkspaceLocation): string {
  const segment = location.view === "paper-detail" ? "paper" : location.view === "thread-detail" ? "thread" : location.view;
  const routeTab = researchRouteTab(location.tab);
  const path = segment + (location.id ? "/" + location.id : "") + (location.view === "thread-detail" ? "/" + routeTab : "");
  const params = new URLSearchParams();
  for (const key of ["space", "from", "track", "graph", "step", "path", "panel"] as const) if (location[key]) params.set(key, location[key]);
  if(location.view==='today'&&identifier(location.todayEdition))params.set('edition',location.todayEdition!);
  if (location.tab && location.view !== "thread-detail") params.set("tab", location.tab);
  if(location.view==='paper-detail'&&location.paperPanel)params.set('paperPanel',location.paperPanel);
  if(location.view==='paper-detail'&&(location.from==='workbook'||['thread-detail','today'].includes(location.from||'')&&location.track||location.from==='learn'&&Boolean(readWorkspaceLocation(location.returnTo||'').workbookId))&&text(location.readingFocus||null,['thread-detail','today'].includes(location.from||'')?1000:600))params.set('readingFocus',location.readingFocus!);
  if(location.view==='today'&&location.panel==='discovery'&&location.focus==='recovery')params.set('focus','recovery');
  if(location.graph&&(location.view==='threads'||location.view==='paper-detail'&&location.from==='threads')&&location.graphFrom)params.set('graphFrom',location.graphFrom);
  if(location.view==='library'||location.view==='thread-detail'||location.view==='threads'&&Boolean(location.graph)){
    if(location.libraryQuery)params.set('q',location.libraryQuery);
    if(location.libraryScope==='all')params.set('scope','all');
    if(location.libraryPage&&location.libraryPage>1)params.set('page',String(location.libraryPage));
    if(location.libraryFocus)params.set('libraryFocus',location.libraryFocus);
  }
  if(location.view==='library'){
    if(identifier(location.libraryCollection))params.set('collection',location.libraryCollection!);
    if(location.libraryFilter&&location.libraryFilter!=='all')params.set('filter',location.libraryFilter);
    if(location.libraryStage==='evaluated')params.set('stage','evaluated');
    if(location.libraryInbox&&location.libraryInbox!=='all')params.set('inbox',location.libraryInbox);
    if(location.librarySort&&location.librarySort!=='priority')params.set('sort',location.librarySort);
    if(location.libraryTag&&location.libraryTag!=='all')params.set('tag',location.libraryTag);
  }
  if(location.view==='thread-detail'||location.view==='threads'&&location.graph&&location.graphSurface==='routes'){
    if(text(location.materialQuery||null,160))params.set('materialQuery',location.materialQuery!);
    if(location.materialPage&&location.materialPage>1)params.set('materialPage',String(location.materialPage));
    if(identifier(location.materialPaper))params.set('materialPaper',location.materialPaper!);
    if(location.materialGroup)params.set('materialGroup',location.materialGroup);
    if(location.view==='thread-detail'&&(location.materialSearch||location.tab==='gaps'))params.set('materialSearch','1');
    if(location.view==='thread-detail'){
      const focus=researchRouteFocus(routeTab,location.routeFocus) ?? (location.tab==='agenda'?'tasks':undefined);
      if(focus)params.set('routeFocus',focus);
    }
  }
  if(location.view==='threads'&&!location.graph&&text(location.routeQuery||null,160))params.set('routeQuery',location.routeQuery!);
  if(location.view==='threads'&&location.graph){
    if(location.graphSurface==='routes')params.set('graphSurface','routes');
    if(location.graphMode)params.set('graphMode',location.graphMode);
    if(location.graphScope&&location.graphScope!=='all')params.set('graphScope',location.graphScope);
    if(location.graphTrack&&location.graphTrack!=='all')params.set('graphTrack',location.graphTrack);
    if(location.graphFocus)params.set('graphFocus',location.graphFocus);
    if(location.graphSurface!=='routes'&&identifier(location.graphSecond))params.set('graphSecond',location.graphSecond!);
    if(identifier(location.graphCompareTrack))params.set('graphCompareTrack',location.graphCompareTrack!);
    if(text(location.libraryNeighbor||null,260))params.set('libraryNeighbor',location.libraryNeighbor!);
    if(location.libraryDisplay==='list')params.set('libraryDisplay','list');
  }
  if(location.view==='learn'&&location.workbookId&&location.track){params.set('workbookId',location.workbookId);if(location.practiceId&&/^(learning|task-[0-9]{1,2})$/.test(location.practiceId))params.set('practice',location.practiceId);}
  if(location.view==='memory'){
    if(location.memorySection&&memorySections.has(location.memorySection))params.set('section',location.memorySection);
    if(!location.memorySection||location.memorySection==='comparisons'){
      if(identifier(location.memoryTrack))params.set('route',location.memoryTrack!);
      if(text(location.memoryFocus||null,240))params.set('record',location.memoryFocus!);
    }
    if(location.memorySection!=='preferences'){
      if(text(location.memoryQuery||null,160))params.set('q',location.memoryQuery!);
      if(location.memoryPage&&Number.isInteger(location.memoryPage)&&location.memoryPage>1&&location.memoryPage<=maxMemoryPage(location.memorySection))params.set('page',String(location.memoryPage));
    }
  }
  if(location.view==='workbook'){
    if(text(location.workbookId||null,240))params.set('workbookId',location.workbookId!);
    if(location.workbookPanel&&location.workbookPanel!=='evidence')params.set('workbookPanel',location.workbookPanel);
    if(location.workbookDimension)params.set('workbookDimension',location.workbookDimension);
    if(location.workbookFocus)params.set('workbookFocus',location.workbookFocus);
  }
  const returnTo = validatedReturnHash(location);
  if (returnTo) params.set('returnTo', returnTo);
  return "#" + path + (params.size ? "?" + params : "");
}
