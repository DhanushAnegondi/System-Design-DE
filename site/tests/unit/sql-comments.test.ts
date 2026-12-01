import { describe, expect, it } from "vitest";
import capture from "@/generated/modeling/bike-share.json";
import { stripSqlComments } from "@/lib/sql";

describe("stripSqlComments", () => {
  it("drops header lines, trailing comments and block comments", () => {
    expect(stripSqlComments("-- question: Why?\n-- reader: Me.\nSELECT 1, -- one\n  /* two\n  lines */\n  2;\n"))
      .toBe("SELECT 1,\n  2;\n");
  });

  it("keeps comment markers inside quoted text, and the author's blank lines", () => {
    const sql = "select '--not', \"a/*b\", 'it''s -- here'\n\nfrom t";
    expect(stripSqlComments(sql)).toBe(sql);
  });

  it("reads backslash escapes in a PostgreSQL E string", () => {
    const sql = "SELECT E'it\\'s -- text' AS label, e'a\\\\' AS b";
    expect(stripSqlComments(`${sql} -- gone`)).toBe(sql);
  });

  it("does not take the last letter of a word for the E prefix", () => {
    expect(stripSqlComments("select name'a\\' -- gone")).toBe("select name'a\\'");
  });

  it("is not confused by an apostrophe inside a comment", () => {
    expect(stripSqlComments("-- station's name\nselect 'x'")).toBe("select 'x'");
  });

  it.each(capture.queries)("$id has no comment left and keeps its statement", ({ sql }) => {
    const shown = stripSqlComments(sql);
    expect(shown).not.toContain("--");
    expect(shown).toBe(sql.split("\n").filter((line) => !line.startsWith("--")).join("\n"));
  });
});
