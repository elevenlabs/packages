import { describe, expect, it } from "vitest";
import { parseIncompleteMarkdown } from "./parse-incomplete-markdown";

describe("parseIncompleteMarkdown", () => {
  it("leaves the text of an incomplete link unformatted", () => {
    expect(parseIncompleteMarkdown("See [snake_case](https://exa")).toBe(
      "See [snake_case](streamdown:incomplete-link)"
    );
  });

  it("drops an incomplete image and still closes other formatting", () => {
    expect(parseIncompleteMarkdown("**Bold ![alt](https://exa")).toBe(
      "**Bold **"
    );
  });

  it.each([
    "Run `SELECT * FROM users` to see all rows.",
    "Pass `**kwargs` to the function.",
    "Rename `_id` in the table.",
    "Remove the `~~old` tag.",
    "```py\n__slots = 1\n```",
    "2 * 3 is 6.",
  ])("adds no marker to the complete message %j", text => {
    expect(parseIncompleteMarkdown(text)).toBe(text);
  });

  it("closes the formatting around code", () => {
    expect(parseIncompleteMarkdown("Run `rm *`, then **restart")).toBe(
      "Run `rm *`, then **restart**"
    );
    expect(parseIncompleteMarkdown("*Match `*.t")).toBe("*Match `*.t*`");
  });
});
