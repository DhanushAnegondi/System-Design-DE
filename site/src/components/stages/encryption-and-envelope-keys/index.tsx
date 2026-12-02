import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { envelopeBoards } from "./boards";
import { BucketPolicy, KeyCalls, PlainConnections, SseCalls } from "./data";
import { trace } from "./scenes";
import { EnvelopeStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Protect data at rest and in transit, so that a copied disk, file or network capture cannot be read without a key.",
    walk: { label: "One zone file written and read walkthrough", empty: "One zone file is ready to be written.", fit: true },
    boards: <BoardDeck label="Encryption boards" boards={[...envelopeBoards, productionEntry("encryption-and-envelope-keys", "The nightly export from the rider app to the partner's job, with the key service, its audit trail and alerts.")]} />,
    stage: <EnvelopeStage />,
    // The article styles bullets only; this page's ordered steps need their numbers.
    components: { BucketPolicy, KeyCalls, PlainConnections, SseCalls,ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
