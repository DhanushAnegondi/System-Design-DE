import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { SiteLink } from "@/components/page/link";
import Colophon from "@/content/colophon.mdx";

export const metadata: Metadata = {
  title: "Colophon",
};

// Underlined at rest: the skiper40 styles only draw a line on hover.
const a = ({ href = "", children }: ComponentProps<"a">) => (
  <SiteLink href={href} className="inline-flex underline decoration-lo underline-offset-4">
    {children}
  </SiteLink>
);

export default function ColophonPage() {
  return (
    <main className="w-full max-w-2xl px-4 py-12 wrap-anywhere sm:px-6 [&_h1]:text-h1 [&_li]:mt-3 [&_p]:mt-4 [&_code]:text-mono-md">
      <Colophon components={{ a }} />
    </main>
  );
}
