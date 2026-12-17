'use client';

import { useId, useState, type ReactNode } from 'react';
import { InterfaceIcon } from './interface-icon';

export function BulletinReadingTools({guide, label}:{guide:ReactNode; label:string}) {
  const [open,setOpen]=useState(false);
  const id=useId();

  return <div className="pi-bulletin-reading-tools">
    <button className="pi-bulletin-guide-toggle" type="button" aria-expanded={open}
      aria-controls={id} onClick={()=>setOpen(!open)}><InterfaceIcon name="lightbulb"/>{label}</button>
    <div className="pi-bulletin-reading-guide" id={id} hidden={!open}>{guide}</div>
  </div>;
}
