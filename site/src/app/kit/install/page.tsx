import { TextEffect } from "@/components/motion-primitives/text-effect";
import { BarChart } from "@/components/charts/bar-chart";
import { Bar } from "@/components/charts/bar";
import { AccordionApp } from "@/components/card-split-accordian";

const data = [
  { name: "A", value: 3 },
  { name: "B", value: 7 },
  { name: "C", value: 5 },
];

export default function KitInstallPage() {
  return (
    <main>
      <section data-kit="text-effect">
        <TextEffect per="word" preset="fade">
          Text effect kit check
        </TextEffect>
      </section>
      <section data-kit="bklit-bar-chart" style={{ width: "100%", maxWidth: 400 }}>
        <BarChart data={data} xDataKey="name">
          <Bar dataKey="value" />
        </BarChart>
      </section>
      <section data-kit="watermelon-accordion">
        <AccordionApp />
      </section>
    </main>
  );
}
