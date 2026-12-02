// The two paths of one zone file, each as three small panels read left to right.
import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content: ReactNode = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const thread = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const board = (title: string, description: string, panels: BoardProps["panels"]) => (
  <Board title={title} height={280} description={description} panels={panels} wires={thread} />
);

export const envelopeBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "write", label: "Write a file", caption: "The data key encrypts the file; the wrapping key, which stays in KMS, encrypts the data key.",
    content: board("Write a file", "The export job gets a data key in two copies, encrypts the file with the plain one, drops it, and stores the encrypted file with the wrapped one.", [
      panel(left, "Get a data key", ["KMS returns two copies:", "plain and wrapped"], "Use"),
      panel(middle, "Encrypt the file", ["with the plain copy,", "then forget that copy"], "Store"),
      panel(right, "One stored object", ["wrapped key", "+ encrypted file"]),
    ]),
  },
  {
    id: "read", label: "Read a file", caption: "Reading needs permission on the wrapping key as well as on the object.",
    content: board("Read a file", "The partner fetches the object, asks KMS to unwrap the data key, and decrypts the file with it.", [
      panel(left, "Fetch the object", ["wrapped key", "+ encrypted file"], "Ask"),
      panel(middle, "Unwrap in KMS", ["only if this caller", "may use the key"], "Open"),
      panel(right, "Decrypt the file", ["with the plain key,", "then forget it"]),
    ]),
  },
];
