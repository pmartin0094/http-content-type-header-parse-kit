import { test } from "node:test";
import assert from "node:assert/strict";

import {
  parseContentType,
  formatContentType,
  ContentTypeParseError,
} from "../src/index.js";

test("parses a bare media type", () => {
  const result = parseContentType("text/plain");
  assert.equal(result.type, "text");
  assert.equal(result.subtype, "plain");
  assert.equal(result.mediaType, "text/plain");
  assert.deepEqual({ ...result.parameters }, {});
  assert.deepEqual(result.duplicates, []);
});

test("parses charset parameter", () => {
  const result = parseContentType("text/html; charset=UTF-8");
  assert.equal(result.mediaType, "text/html");
  assert.equal(result.parameters.charset, "UTF-8");
});

test("lowercases media type but preserves parameter values", () => {
  const result = parseContentType("Text/HTML; Charset=Utf-8");
  assert.equal(result.mediaType, "text/html");
  assert.equal(result.parameters.charset, "Utf-8");
});

test("handles quoted boundary containing a semicolon", () => {
  const result = parseContentType(
    'multipart/form-data; boundary="----=_Part;123"; charset=utf-8',
  );
  assert.equal(result.mediaType, "multipart/form-data");
  assert.equal(result.parameters.boundary, "----=_Part;123");
  assert.equal(result.parameters.charset, "utf-8");
});

test("unescapes backslash escapes inside quoted values", () => {
  const result = parseContentType('text/plain; name="a\\"b"');
  assert.equal(result.parameters.name, 'a"b');
});

test("tolerates extra whitespace and a trailing semicolon", () => {
  const result = parseContentType("  application/json ;  charset = utf-8 ; ");
  assert.equal(result.mediaType, "application/json");
  assert.equal(result.parameters.charset, "utf-8");
});

test("keeps the first value for duplicate parameters and records the name", () => {
  const result = parseContentType("text/plain; charset=utf-8; charset=iso-8859-1");
  assert.equal(result.parameters.charset, "utf-8");
  assert.deepEqual(result.duplicates, ["charset"]);
});

test("treats a valueless parameter as an empty string", () => {
  const result = parseContentType("text/plain; charset");
  assert.equal(result.parameters.charset, "");
});

test("rejects an empty header", () => {
  assert.throws(() => parseContentType("   "), ContentTypeParseError);
});

test("rejects a media type with no slash", () => {
  assert.throws(() => parseContentType("text"), ContentTypeParseError);
});

test("rejects a media type with an empty subtype", () => {
  assert.throws(() => parseContentType("text/"), ContentTypeParseError);
});

test("rejects a media type containing a space", () => {
  assert.throws(() => parseContentType("text/ plain"), ContentTypeParseError);
});

test("rejects non-string input", () => {
  assert.throws(() => parseContentType(null), ContentTypeParseError);
});

test("formatContentType round-trips a simple value", () => {
  const parsed = parseContentType("text/plain; charset=utf-8");
  assert.equal(formatContentType(parsed), "text/plain; charset=utf-8");
});

test("formatContentType quotes values that are not tokens", () => {
  const parsed = parseContentType('multipart/form-data; boundary="a b"');
  assert.equal(formatContentType(parsed), 'multipart/form-data; boundary="a b"');
});

test("formatContentType escapes quotes inside values", () => {
  const parsed = parseContentType('text/plain; name="a\\"b"');
  assert.equal(formatContentType(parsed), 'text/plain; name="a\\"b"');
});
