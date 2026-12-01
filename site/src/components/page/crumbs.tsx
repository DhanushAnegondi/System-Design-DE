import Link from "next/link";
import { Fragment } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import curriculum from "@/generated/curriculum.json";

/** Home / track / topic over a topic's title. Each part but the last links up; the track links to its section on the home page.
 *  The topic is named by its curriculum title, as in the menu: shorter than the h1 on question pages. */
export function TopicCrumbs({ slug, title }: { slug: string; title: string }) {
  const topic = curriculum.topics.find((t) => t.slug === slug);
  const track = curriculum.sections.find((s) => s.id === topic?.track);
  const parts = [{ label: "Home", href: "/" }, ...(track ? [{ label: track.short, href: `/#section-${track.id}` }] : [])];
  return (
    <Breadcrumb className="mb-1">
      <BreadcrumbList>
        {parts.map(({ label, href }) => (
          <Fragment key={href}>
            <BreadcrumbItem className="shrink-0">
              <BreadcrumbLink render={<Link href={href} prefetch={false} />}>{label}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>{(topic?.title ?? title).replaceAll("`", "")}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
