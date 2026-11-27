'use client';

import { useId, useState, type ReactNode } from 'react';

export function BulletinReadingTools({guide, label, children}:{
  guide?:ReactNode; label:string; children?:ReactNode;
}) {
  const [open,setOpen]=useState(false);
  const id=useId();
  if(!guide&&!children)return null;

  return <>
    <div className="pi-bulletin-reading-tools">
      {guide&&<button className="pi-bulletin-guide-toggle" type="button" aria-expanded={open}
        aria-controls={id} onClick={()=>setOpen(!open)}><span aria-hidden="true"/>{label}</button>}
      {children}
    </div>
    {guide&&<div className="pi-bulletin-reading-guide" id={id} hidden={!open}>{guide}</div>}
  </>;
}
