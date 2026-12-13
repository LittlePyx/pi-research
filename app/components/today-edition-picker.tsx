"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { focusDisclosureButton } from "./use-action-disclosure";

type Edition = { id: string; date: string; source?: string };

export function TodayEditionPicker({ editions, value, locale, compact = false, disabled = false, onChange }: {
  editions: Edition[];
  value: string;
  locale: "zh" | "en";
  compact?: boolean;
  disabled?: boolean;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLUListElement>(null);
  const panelId = useId();
  const zh = locale === "zh";
  const label = zh ? "快报期次" : "Edition";
  const choices: Edition[] = [{ id: "", date: zh ? "最新一期" : "Latest edition" }, ...editions];
  const selected = choices.find(item => item.id === value);
  const selectedLabel = selected?.date || (zh ? "历史期次" : "Past edition");
  const visibleLabel = disabled ? label : compact && value ? (zh ? "历史期次" : "Past edition") : selectedLabel;

  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      if (!root.current || !panel.current) return;
      const { left } = root.current.getBoundingClientRect();
      const maxLeft = document.documentElement.clientWidth - panel.current.offsetWidth - 12;
      panel.current.style.left = Math.max(12, Math.min(left, maxLeft)) - left + "px";
    };
    position();
    (panel.current?.querySelector<HTMLButtonElement>("[aria-current]") || panel.current?.querySelector("button"))?.focus({ preventScroll: true });
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("resize", position);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("resize", position);
    };
  }, [open]);

  function close() {
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  }

  function handleKeys(event: KeyboardEvent<HTMLButtonElement>) {
    if (open && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    const buttons = Array.from(panel.current?.querySelectorAll("button") || []);
    const current = buttons.findIndex(button => button === document.activeElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    buttons[Math.max(0, Math.min(buttons.length - 1, current + step))]?.focus();
  }

  return <div className="pi-edition-picker" ref={root} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} onMouseDown={focusDisclosureButton} onKeyDown={handleKeys} type="button" className="pi-edition-trigger" aria-label={disabled ? label : label + " · " + selectedLabel}
      disabled={disabled} title={disabled ? label : selectedLabel}
      aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => open ? close() : setOpen(true)}>
      <span className="pi-edition-label">{visibleLabel}</span><span className="pi-edition-chevron" aria-hidden="true" />
    </button>
    {open && <ul className="pi-edition-list pi-action-list" id={panelId} ref={panel} aria-label={label}>
      {choices.map(choice => <li key={choice.id}>
        <button type="button" onMouseDown={focusDisclosureButton} onKeyDown={handleKeys} aria-current={choice.id === value ? "true" : undefined}
          data-edition-id={choice.id} onClick={() => { close(); onChange(choice.id); }}>
          <span>{choice.date}{choice.source && <small>{choice.source}</small>}</span>
          {choice.id === value && <span className="pi-edition-check" aria-hidden="true">✓</span>}
        </button>
      </li>)}
    </ul>}
  </div>;
}
