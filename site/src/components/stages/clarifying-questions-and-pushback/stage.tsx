"use client";

// The drawing is six boxes. Each step asks one question; its control flips the answer and only that box changes.
// Boxes already asked keep our answer, so one thing moves at a time. No connector is drawn.
import { useState } from "react";
import { BrandIcon } from "@/components/icons/brand-icon";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { QUESTIONS } from "./scenes";

export function QuestionStage() {
  const step = useStep();
  const at = step ? step.index : -1;
  const [pick, setPick] = useState({ at: -1, answer: 0 });
  const question = QUESTIONS[at];
  const chosen = question && (pick.at === at ? pick.answer : question.ours);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[34rem] flex-col items-center gap-2">
      {/* A fixed height, so the boxes and the controls under them hold still. */}
      <div className="flex min-h-28 w-full flex-col items-center justify-center gap-2 text-center">
        {question ? (
          <>
            <p className="text-body text-ink">{question.ask}</p>
            <Segmented
              label="Answer"
              variant="pills"
              value={String(chosen)}
              onChange={(value) => setPick({ at, answer: Number(value) })}
              options={question.answers.map((a, i) => ({ value: String(i), label: a.label }))}
            />
          </>
        ) : (
          <p className="text-body text-muted-foreground">
            {step ? "Our assumed answers for the coffee chain, all six." : "The whole brief: “design sales reporting”."}
          </p>
        )}
      </div>
      <ul aria-label="The drawing, one box for each question" className="grid w-full list-none grid-cols-2 gap-2 p-0">
        {QUESTIONS.map((q, i) => {
          const changing = i === at;
          const asked = at >= 0 && i <= at;
          return (
            <li
              key={q.box}
              data-box={q.box}
              data-changing={changing ? "" : undefined}
              className={`flex min-h-28 min-w-0 flex-col gap-1 rounded-md border p-2 sm:min-h-20 motion-safe:transition-colors motion-safe:duration-500 ${changing ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`}
            >
              <p className="flex items-center gap-2 font-mono text-mono-sm text-muted-foreground">
                <BrandIcon name={q.icon} size={16} />
                <span>
                  {i + 1}. {q.name}
                </span>
              </p>
              <p data-value="" className={`font-mono text-mono-sm ${asked ? "text-ink" : "text-muted-foreground"}`}>
                {asked ? q.answers[changing ? chosen! : q.ours].draw : "Not asked yet"}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
