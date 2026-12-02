// Each kind of data on the left points to where we keep it. No arrow runs between the stores: they are alternatives.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 300;
const height = 104;

type Row = { data: string; when: readonly [string, string]; kind: string; product: string; icon: ArchIconName; does: readonly [string, string] };

const ROWS: readonly Row[] = [
  { data: "Ride event files", when: ["Many readers want whole files", "by name, past any server."], kind: "Object", product: "Amazon S3", icon: "s3", does: ["Each file is stored", "under a key, its name."] },
  { data: "Ride database", when: ["A program updates data", "in place on one server."], kind: "Block", product: "Amazon EBS volume", icon: "ebs", does: ["A disk you attach", "and use like a hard drive."] },
  { data: "Scratch files", when: ["The data can be made again,", "and a host disk is wanted."], kind: "Local disk", product: "EC2 instance store", icon: "store", does: ["Temporary disks inside", "the host machine."] },
];

function panel(id: string, x: number, y: number, title: readonly [string, string?], lines: readonly string[], icon?: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={title} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: id, x, y, width, height, content, nextLabel };
}

const top = (row: number) => 58 + row * 120;

export const placeBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "places", label: "Three places", caption: "Our bike-share keeps three kinds of data. Each points to the store that suits it.",
    content: (
      <Board
        title="Three kinds of data, three places"
        height={418}
        description={ROWS.map((r) => `${r.data}: ${r.when.join(" ")} Use ${r.kind.toLowerCase()} storage, here ${r.product}.`).join(" ")}
        panels={ROWS.flatMap((r, i) => [
          panel(r.data, 150, top(i), [r.data], r.when, undefined, "keep in"),
          panel(`${r.kind}: ${r.product}`, 550, top(i), [r.kind, r.product], r.does, r.icon),
        ])}
        wires={ROWS.map((r, i) => ({ id: r.data, points: [[450, top(i) + 52], [550, top(i) + 52]] }))}
      />
    ),
  },
];
