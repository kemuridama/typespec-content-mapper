/** Marks a part of generated type text that has an origin. Cannot occur in the text itself. */
export const MARK = { end: "\u0003", separator: "\u0002", start: "\u0001" };

/** Type text without the marks and the origins they refer to. */
export const unmarked = (text: string): string =>
  text.replaceAll(new RegExp(`${MARK.start}\\d+${MARK.separator}|${MARK.end}`, "g"), "");

export const arrayOf = (element: string): string =>
  /^[\p{ID_Continue}$.]+(\[\])*$/u.test(unmarked(element)) ? `${element}[]` : `(${element})[]`;

export const unionOf = (members: string[]): string =>
  members.length > 0 ? [...new Set(members)].join(" | ") : "never";

export const objectOf = (members: string[]): string =>
  members.length > 0 ? `{ ${members.join("; ")} }` : "{}";

/** Escapes text that is written in a template literal type. */
export const escapeTemplate = (text: string): string => text.replaceAll(/[`\\]|\$(?=\{)/g, "\\$&");
