import "server-only";
import { readFileSync } from "node:fs";
import Ajv2020, { type ErrorObject } from "ajv/dist/2020.js";
import type { Trace } from "@/generated/trace";

// Same path form as the Python side: $.steps[1].diff, $.final.files['a/b.json'].bytes
function jsonPath(pointer: string): string {
  const parts = pointer.split("/").slice(1).map((p) => p.replaceAll("~1", "/").replaceAll("~0", "~"));
  return parts.reduce((path, part) => {
    if (/^\d+$/.test(part)) return `${path}[${part}]`;
    return /^[A-Za-z_]\w*$/.test(part) ? `${path}.${part}` : `${path}['${part}']`;
  }, "$");
}

function describe({ instancePath, message, params }: ErrorObject): string {
  const extra = params.additionalProperty ? `: ${params.additionalProperty}` : "";
  return `${jsonPath(instancePath)}: ${message}${extra}`;
}

/** Compile a JSON Schema into a parser that returns the value typed, or throws naming each bad JSON path. */
export function compileParser<T>(schema: object): (data: unknown) => T {
  const validate = new Ajv2020({ allErrors: true }).compile<T>(schema);
  return (data) => {
    if (validate(data)) return data;
    throw new Error((validate.errors ?? []).map(describe).join("\n"));
  };
}

// What the schema cannot say (its description); the first three mirror src/sdde/trace/model.py.
function crossFieldProblems(trace: Trace, cardIds: ReadonlySet<string>): string[] {
  const phases = new Set(trace.phases.map((phase) => phase.id));
  const seen = new Set<string>();
  const problems: string[] = [];
  trace.steps.forEach((step, position) => {
    const at = `$.steps[${position}]`;
    if (step.index !== position) problems.push(`${at}.index: ${step.index} is not the array position ${position}`);
    if (!phases.has(step.phase)) problems.push(`${at}.phase: '${step.phase}' is not a phases[].id`);
    if (seen.has(step.id)) problems.push(`${at}.id: '${step.id}' is used by an earlier step`);
    seen.add(step.id);
    step.cards.forEach((card, i) => {
      if (!cardIds.has(card)) problems.push(`${at}.cards[${i}]: '${card}' is not a card in cards.json`);
    });
  });
  return problems;
}

/** A parser for sdde.trace/1, compiled from the schema file at `schemaPath`. Does not check fold == final. */
export function traceParser(schemaPath: string, cardIds: ReadonlySet<string>): (data: unknown) => Trace {
  const parse = compileParser<Trace>(JSON.parse(readFileSync(schemaPath, "utf8")));
  return (data) => {
    const trace = parse(data);
    const problems = crossFieldProblems(trace, cardIds);
    if (problems.length) throw new Error(problems.join("\n"));
    return trace;
  };
}
