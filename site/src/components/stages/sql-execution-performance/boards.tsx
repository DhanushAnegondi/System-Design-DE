// The captured join drawn as a tree (content/claims/h4.md, claim 1): rows go up from the two scans to the sort.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;
const height = 112;

function panel(x: number, y: number, label: string, lines: readonly string[], extra: Partial<BoardProps["panels"][number]> = {}): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={78 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y, width, height, content, ...extra };
}

// A phone stacks the panels under one arrow, so both scans share the first one.
const bothScans = {
  width,
  height: 156,
  content: (
    <HeaderBox width={width} height={156} title={["Two index scans"]}>
      {["rides for one day", "payments for one day", "the bottom of the tree"].map((line, i) => <text key={line} x={12} y={78 + i * 26}>{line}</text>)}
    </HeaderBox>
  ),
};

const wires = [
  { id: "rides", points: [[308, 100], [356, 164]] },
  { id: "payments", points: [[308, 236], [356, 172]] },
  { id: "joined", points: [[644, 168], [692, 168]] },
] as const;

export const planBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "tree", label: "A plan is a tree", caption: "Rows move up from the scans, through the join, to the sort.",
    content: (
      <Board title="A plan is a tree" height={300} wires={wires} description="A query plan for rides joined to payments. Two index scans at the bottom, one on rides and one on payments, hand their rows to a join. The join hands its rows to a sort, which returns the result. Each step shows how many rows it expected and how many it got." panels={[
        panel(20, 44, "Scan rides", ["rides for one day", "a bottom step"], { phone: bothScans, nextLabel: "Rows up" }),
        panel(20, 180, "Scan payments", ["payments for one day", "a bottom step"], { phone: null }),
        panel(356, 112, "Join", ["matches the two", "on ride_id"], { nextLabel: "Rows up" }),
        panel(692, 112, "Sort", ["orders by ride_id", "the top step"]),
      ]} />
    ),
  },
];
