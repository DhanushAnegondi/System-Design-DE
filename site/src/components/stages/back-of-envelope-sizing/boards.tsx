// Two ideas as panels: the chain from assumptions to disk, then why the largest count wins. The four counts are
// separate checks, so no arrow joins them (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { ASSUMED, gb, KINESIS, mb, n, size } from "./scenes";

const s = size(1);
const width = 216;
const x = (i: number) => 8 + i * 256;

function panel(i: number, label: string, body: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const height = 70 + body.length * 22;
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {body.map((line) => <text key={line} x={12} y={76 + body.indexOf(line) * 22}>{line}</text>)}
    </HeaderBox>
  );
  // A phone box is wider and shorter: two values to a line.
  const pairs = body.reduce<string[]>((all, line, k) => (k % 2 ? [...all.slice(0, -1), `${all.at(-1)}, ${line}`] : [...all, line]), []);
  const phone = {
    width: 320,
    height: 62 + pairs.length * 22,
    content: (
      <HeaderBox width={320} height={62 + pairs.length * 22} title={[label]}>
        {pairs.map((line, k) => <text key={line} x={12} y={74 + k * 22}>{line}</text>)}
      </HeaderBox>
    ),
  };
  return { id: label, label, x: x(i), y: 64, width, height, nextLabel, content, phone };
}

const chain = [0, 1, 2].map((i) => ({ id: `step-${i}`, points: [[x(i) + width, 140], [x(i + 1), 140]] as const }));

export const sizingBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "chain", label: "The chain", caption: "Each box is worked out from the ones before, so one changed assumption flows to the end.",
    content: (
      <Board title="From assumptions to disk" height={230} wires={chain} description={`${n(ASSUMED.riders)} riders with ${ASSUMED.eventsPerRider} events each make ${n(s.events)} events a day, about ${n(s.peak)} a second at peak, ${gb(s.dayGB)} a day and ${gb(s.diskGB)} of disk.`} panels={[
        panel(0, "Assume", [`${n(ASSUMED.riders)} riders`, `${ASSUMED.eventsPerRider} events each`, `${ASSUMED.eventBytes} B an event`], "Spread"),
        panel(1, "Rate", [`${n(s.events)} a day`, `average ${n(s.average)}/s`, `peak ${n(s.peak)}/s`], "Weigh"),
        panel(2, "Bytes", [`peak ${mb(s.peakMB)}/s`, `${gb(s.dayGB)} a day`], "Keep"),
        panel(3, "Disk", [`${ASSUMED.retentionDays} days, ${ASSUMED.copies} copies`, `${Math.round(ASSUMED.diskFull * 100)}% full at most`, `${gb(s.diskGB)}`]),
      ]} />
    ),
  },
  {
    id: "largest", label: "Largest count wins", caption: "Each limit gives its own shard count. The largest one is the floor.",
    content: (
      <Board title="Provisioned Amazon Kinesis Data Streams shards at peak" height={230} description={`Write records need ${Math.ceil(s.peak / KINESIS.writeRecords)} shards, write bytes ${Math.ceil(s.peakMB / KINESIS.writeMB)}, one reader's records ${Math.ceil(s.peak / KINESIS.readRecords)} and one reader's bytes ${Math.ceil(s.peakMB / KINESIS.readMB)}.`} panels={[
        panel(0, "Write records", [`${n(s.peak)} / ${n(KINESIS.writeRecords)}`, `${Math.ceil(s.peak / KINESIS.writeRecords)} shards`, "largest: the floor"]),
        panel(1, "Write bytes", [`${mb(s.peakMB)} / ${KINESIS.writeMB} MB`, `${Math.ceil(s.peakMB / KINESIS.writeMB)} shards`]),
        panel(2, "Read records", [`${n(s.peak)} / ${n(KINESIS.readRecords)}`, `${Math.ceil(s.peak / KINESIS.readRecords)} shards`, "for one reader"]),
        panel(3, "Read bytes", [`${mb(s.peakMB)} / ${KINESIS.readMB} MB`, `${Math.ceil(s.peakMB / KINESIS.readMB)} shards`, "for one reader"]),
      ]} />
    ),
  },
];
