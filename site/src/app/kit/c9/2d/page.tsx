"use client";

import entry from "@/lab/entries/c9-2d";
import { Specimen } from "../specimen";

export default function C92dPage() {
  return <Specimen entry={entry} view="2d" />;
}
