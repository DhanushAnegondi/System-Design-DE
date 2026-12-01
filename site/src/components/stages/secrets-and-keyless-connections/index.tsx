import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { secretBoards } from "./boards";
import { CredentialChoice, RotationChoice, ScaleMath } from "./data";
import { trace } from "./scenes";
import { RotationStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Connect without storing a credential in code, and change or cut off the secrets that are left.",
    walk: { label: "Change a password without an outage walkthrough", empty: "One database password is about to be rotated.", fit: true },
    boards: <BoardDeck label="Secrets boards" boards={[...secretBoards, productionEntry("secrets-and-keyless-connections", "The nightly payments loader and its deploy pipeline, with who writes each password, file and row.")]} />,
    stage: <RotationStage />,
    // The article styles bullets only; this page's ordered steps need their numbers.
    components: { CredentialChoice, RotationChoice, ScaleMath, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
