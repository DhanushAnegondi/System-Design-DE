"use client";

import entry from "@/lab/entries/c9-3d";
import { Specimen } from "../specimen";

export default function C93dPage() {
  return <Specimen entry={entry} view="3d" />;
}
