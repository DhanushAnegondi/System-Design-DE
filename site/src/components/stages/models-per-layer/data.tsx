// The page's tables, all from the computed example. Server side.
import { Rows } from "@/components/page/data-blocks";
import { bronze, computed, PLACES, six, sum } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

const asRow = (m: (typeof bronze)[number]) => ({ message: m.message, ride: m.ride, version: String(m.version), station: m.station, fare: m.fare });

export function Messages() {
  return (
    <>
      <Rows caption="Ride r1 arrives three times" rows={bronze.filter((m) => m.ride === "r1").map(asRow)} />
      <Rows caption="Three more rides" rows={bronze.filter((m) => m.ride !== "r1").map(asRow)} />
      <p>{`Add every fare that reads as a number and you get ${computed.bronze_sum_of_readable_fares}. Keep one row for each readable ride and you get ${six.total}.`}</p>
      <Simulated />
    </>
  );
}

export function Silver() {
  const message = (id: string) => bronze.find((m) => m.message === id)!;
  const why: Record<string, string> = {
    quarantine: six.quarantine[0].reason,
    repeats: "same ride, version and content as m1",
    replaced: "r1 has a higher version",
  };
  return (
    <>
      <Rows caption="Silver: one row per ride" rows={six.silver.map((r) => ({ ride: r.ride, version: String(r.version), station: r.station_key, fare: r.fare }))} />
      <Rows
        caption="Messages that are not silver rows"
        rows={PLACES.filter((p) => p.id !== "silver").flatMap((p) => p.ids(six).map((id) => ({ message: id, place: p.label, why: why[p.id], ride: message(id).ride })))}
      />
      <p className="font-mono text-mono-sm">{sum(six)}</p>
    </>
  );
}

export function Gold() {
  return (
    <>
      <Rows caption="Gold: revenue per start station" rows={Object.entries(six.totals).map(([station, revenue]) => ({ station, revenue }))} />
      <p>{`The three add up to ${six.total}, the same as the silver rows.`}</p>
    </>
  );
}
