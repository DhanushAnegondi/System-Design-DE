"use client";

// The menu's data arrives as props: importing the curriculum and registry here shipped both as JavaScript.
// Boundaryless: header, side menu and content share one ground and are separated by space, not lines.
import Link from "next/link";
import { useRef, useState } from "react";
import { BranchedMenu, type Section } from "@/components/nav/branched-menu";
import { ReadingBar, type BuiltPage } from "@/components/nav/reading-bar";
import { SectionNav } from "@/components/nav/section-nav";

const BUTTON = "min-h-8 cursor-pointer rounded-xs bg-row-hover px-3 text-body";

// Built pages in curriculum order: the header's progress and "next up".
const readable = (sections: Section[]): BuiltPage[] => sections.flatMap((s) => s.topics.flatMap((t) => (t.href ? [{ href: t.href, title: t.title }] : [])));

export function SiteMenu({ sections, pages = readable(sections) }: { sections: Section[]; pages?: BuiltPage[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The drawer's copy of the menu is built when it is first opened, not on every page load.
  const [opened, setOpened] = useState(false);
  const open = () => {
    dialog.current?.showModal();
    setOpened(true);
  };
  return (
    <>
      <header className="sticky top-0 z-30 grid shrink-0 grid-cols-[1fr_auto] items-center gap-x-4 glass-bar px-4 py-1 max-sm:contents sm:gap-y-1 sm:px-6 sm:py-2 lg:h-16 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:py-0">
        {/* Phone: only this box sticks, and the reading links scroll away with their titles whole (DL-SR2).
            From sm up it is no box at all, and the header's grid places its children. */}
        <div data-site-bar className="sticky top-0 z-30 grid grid-cols-[1fr_auto] items-center gap-x-4 glass-bar px-4 py-1 sm:contents">
          <Link href="/" className="flex min-h-8 items-center text-name max-sm:text-body max-sm:font-semibold">
            System design for data engineers
          </Link>
          <button type="button" className={`${BUTTON} lg:hidden`} onClick={open} aria-haspopup="dialog">
            Menu
          </button>
          <SectionNav sections={sections} className="col-span-2 w-full max-w-sm justify-self-center lg:col-span-1 lg:w-80" />
        </div>
        <div className="col-span-2 min-w-0 max-sm:px-4 max-sm:py-1 lg:col-span-1">
          <ReadingBar pages={pages} />
        </div>
      </header>
      <aside className="fixed bottom-0 left-0 top-16 hidden w-64 overflow-y-auto overscroll-contain bg-ground lg:block">
        <BranchedMenu sections={sections} />
      </aside>
      <dialog ref={dialog} aria-label="Curriculum menu" className="m-0 h-dvh max-h-none w-[min(22rem,90vw)] max-w-none overflow-y-auto bg-ground text-ink backdrop:bg-black/40">
        <div className="flex justify-end p-4">
          <button type="button" className={BUTTON} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {opened && <BranchedMenu sections={sections} close={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}
