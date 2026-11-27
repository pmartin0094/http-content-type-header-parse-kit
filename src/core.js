/**
 * Parsing for the HTTP Content-Type header.
 *
 * The header grammar (RFC 7231 section 3.1.1.1, building on RFC 7230
 * token/quoted-string rules) is more permissive than most callers assume:
 * parameters may be quoted, whitespace is allowed around separators, and
 * parameter names are case-insensitive. This module deliberately stops at
 * the media type and its parameters; it does not validate that a given
 * parameter is legal for a given media type, because that knowledge lives
 * with the consumer.
 */

/**
 * Thrown when the header value cannot be understood at all. Recoverable
 * oddities (duplicate parameters, unknown parameter names) are reported
 * through the result object instead of throwing, because callers almost
 * always want to keep going with whatever was parseable.
 */
export class ContentTypeParseError extends Error {
  constructor(message) {
    super(message);
    this.name = "ContentTypeParseError";
  }
}

const TOKEN_CHARS = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

function isToken(value) {
  return TOKEN_CHARS.test(value);
}

/**
 * Split a header value on `separator`, honouring quoted strings so that a
 * semicolon inside `boundary="a;b"` does not split the value. Returns the
 * raw pieces with surrounding whitespace trimmed.
 */
function splitUnquoted(input, separator) {
  const parts = [];
  let current = "";
  let inQuotes = false;
  let escaped = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }

    if (inQuotes && ch === "\\") {
      // Keep the backslash so unquoting can decide what to do with it.
      current += ch;
      escaped = true;
      continue;
    }

    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }

    if (ch === separator && !inQuotes) {
      parts.push(current);
      current = "";
      continue;
    }

    current += ch;
  }

  parts.push(current);
  return parts.map((part) => part.trim());
}

/**
 * Remove the surrounding quotes from a quoted-string and unescape it.
 * Returns the value unchanged when it is not quoted.
 */
function unquote(value) {
  if (value.length < 2 || value[0] !== '"' || value[value.length - 1] !== '"') {
    return value;
  }

  const inner = value.slice(1, -1);
  let result = "";

  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch === "\\" && i + 1 < inner.length) {
      result += inner[i + 1];
      i += 1;
      continue;
    }
    result += ch;
  }

  return result;
}

function parseParameter(raw) {
  const eq = raw.indexOf("=");
  if (eq === -1) {
    return { name: raw.toLowerCase(), value: "", hasEquals: false };
  }

  const name = raw.slice(0, eq).trim().toLowerCase();
  const rawValue = raw.slice(eq + 1).trim();
  return { name, value: unquote(rawValue), hasEquals: true };
}

/**
 * Parse a Content-Type header value.
 *
 * Returns a plain object:
 *   { type, subtype, mediaType, parameters }
 * where `parameters` is a lowercase-keyed object of the first occurrence of
 * each parameter. Duplicate parameter names keep the first value and are
 * listed in `duplicates` so callers can decide how strict to be.
 *
 * Throws ContentTypeParseError when there is no media type at all, or when
 * the media type is not `type/subtype` made of tokens.
 */
export function parseContentType(headerValue) {
  if (typeof headerValue !== "string") {
    throw new ContentTypeParseError("Content-Type value must be a string");
  }

  const trimmed = headerValue.trim();
  if (trimmed === "") {
    throw new ContentTypeParseError("Content-Type value is empty");
  }

  const segments = splitUnquoted(trimmed, ";");
  const mediaTypeRaw = segments[0];

  if (mediaTypeRaw === "") {
    throw new ContentTypeParseError("Content-Type value has no media type");
  }

  const slash = mediaTypeRaw.indexOf("/");
  if (slash === -1) {
    throw new ContentTypeParseError(
      `Content-Type media type is missing a subtype: ${mediaTypeRaw}`,
    );
  }

  const rawType = mediaTypeRaw.slice(0, slash);
  const rawSubtype = mediaTypeRaw.slice(slash + 1);

  if (!isToken(rawType) || !isToken(rawSubtype)) {
    throw new ContentTypeParseError(
      `Content-Type media type is not a valid token pair: ${mediaTypeRaw}`,
    );
  }

  const type = rawType.toLowerCase();
  const subtype = rawSubtype.toLowerCase();

  const parameters = Object.create(null);
  const duplicates = [];

  for (let i = 1; i < segments.length; i += 1) {
    const segment = segments[i];
    if (segment === "") {
      // A trailing semicolon or an empty parameter is tolerated; it carries
      // no information and rejecting it would break real-world headers.
      continue;
    }

    const { name, value } = parseParameter(segment);
    if (name === "") {
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(parameters, name)) {
      duplicates.push(name);
      continue;
    }

    parameters[name] = value;
  }

  return {
    type,
    subtype,
    mediaType: `${type}/${subtype}`,
    parameters,
    duplicates,
  };
}

/**
 * Serialise a parsed result back into a header value. Quoting is applied to
 * parameter values that are not valid tokens, matching what a well-behaved
 * client would send.
 */
export function formatContentType(parsed) {
  if (!parsed || typeof parsed !== "object") {
    throw new ContentTypeParseError("formatContentType expects a parsed object");
  }

  const { type, subtype, parameters } = parsed;
  if (typeof type !== "string" || typeof subtype !== "string") {
    throw new ContentTypeParseError("parsed object is missing type or subtype");
  }

  let output = `${type}/${subtype}`;
  const params = parameters || {};

  for (const key of Object.keys(params)) {
    const value = String(params[key]);
    output += isToken(value) ? `; ${key}=${value}` : `; ${key}="${value.replace(/(["\\])/g, "\\$1")}"`;
  }

  return output;
}
