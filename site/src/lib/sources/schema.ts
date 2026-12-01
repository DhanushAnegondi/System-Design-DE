import "server-only";
import { compileParser } from "../trace/schema";

/** Fields of docs/plan/01 section 3.2. */
export interface SourceCard {
  id: string; // "<tool>--<slug>"
  tool: string;
  claim: string;
  url: string;
  version: string;
  fetched: string; // YYYY-MM-DD
  quote: string | null; // null: "the docs do not say", then `checked` names the page read
  answers: string[];
  used_in?: string[];
  checked?: string;
  short?: boolean;
}

const text = { type: "string", minLength: 1 };
const texts = { type: "array", items: text };
const https = { type: "string", pattern: "^https://" };

const cardList = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["id", "tool", "claim", "url", "version", "fetched", "quote", "answers"],
    properties: {
      id: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*--[a-z0-9]+(-[a-z0-9]+)*$" },
      tool: text,
      claim: text,
      url: https,
      version: text,
      fetched: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      quote: { anyOf: [text, { type: "null" }] },
      answers: texts,
      used_in: texts,
      checked: https,
      short: { type: "boolean" },
    },
    if: { type: "object", properties: { quote: { type: "null" } } },
    then: { type: "object", required: ["checked"] },
  },
};

const parseList = compileParser<SourceCard[]>(cardList);

export function parseCards(data: unknown): SourceCard[] {
  const cards = parseList(data);
  const seen = new Set<string>();
  const problems: string[] = [];
  cards.forEach(({ id, tool }, i) => {
    if (!id.startsWith(`${tool}--`)) problems.push(`$[${i}].id: '${id}' does not start with '${tool}--'`);
    if (seen.has(id)) problems.push(`$[${i}].id: '${id}' is used by an earlier card`);
    seen.add(id);
  });
  if (problems.length) throw new Error(problems.join("\n"));
  return cards;
}
