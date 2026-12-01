import type { ReactNode } from "react";
import { ThemePill } from "@/lab/theme-pill";

// The lab index and every lab page get the theme pill from here.
export default function KitLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="flex justify-end px-4 pt-6 sm:px-6">
        <ThemePill />
      </div>
      {children}
    </>
  );
}
