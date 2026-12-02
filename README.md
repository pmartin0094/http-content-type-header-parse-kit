# http-content-type-header-parse-kit

Extract the media type, charset, and boundary parameters from an HTTP
`Content-Type` header value.

```js
import { parseContentType } from "http-content-type-header-parse-kit";

const parsed = parseContentType(
  'multipart/form-data; boundary="----=_Part;123"; charset=utf-8',
);

parsed.mediaType;          // "multipart/form-data"
parsed.type;               // "multipart"
parsed.subtype;            // "form-data"
parsed.parameters.charset; // "utf-8"
parsed.parameters.boundary;// "----=_Part;123"
```

`parseContentType` returns an object with `type`, `subtype`, `mediaType`,
`parameters`, and `duplicates`. It throws `ContentTypeParseError` when the
value has no usable media type. `formatContentType` turns a parsed object back
into a header string.

## Why this exists

The `Content-Type` grammar is deceptively simple. Parameters may be quoted,
quoted values may contain semicolons, and parameter names are case-insensitive
while values are not. Splitting on `;` and then on `=` gets the common cases
right and silently mangles the rest, which is exactly the kind of bug that
shows up when a multipart boundary happens to contain a semicolon.

This library does one pass over the header, respecting quoted strings, and
returns a plain object. It does not validate that `charset` is meaningful for
the given media type, and it does not attempt to be a full RFC 7230 parser.
The trade-off is a small, predictable surface: media type plus a flat
parameter map.

## The awkward edge

Duplicate parameters are common in the wild. The first occurrence wins and the
name is appended to `duplicates`, so a caller that cares can reject the header
without the parser having to guess. A parameter with no `=` is returned with an
empty string value rather than being dropped, because `charset` and
`charset=` are indistinguishable once trimmed and callers usually want to see
that the parameter was present.

## Performance

The window keeps a bounded buffer, so `push` is constant time and memory does not
grow with the length of the stream. `peak` and `trough` are linear in the window
size, which is the trade that keeps `push` cheap.

