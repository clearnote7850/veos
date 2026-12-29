# Canonical page

`index.html` in this folder is the source of truth for the physiology page.

- sha256: 70c7256abfcf3dc7fe0f9d62350b7b3ed5a627878715c28f24b3f67d38638984
  (also in index.html.sha256 next to this file; check with `sha256sum -c index.html.sha256`).
- Do not regenerate over this file. A generator may replace it only when a
  rebuild from source is byte-identical to it, proven by hash.
- Every change from here is a targeted patch to this file, verified on the
  served page afterwards.
- A pristine copy sits outside the build folder at
  /workspace/physio/canonical/index.html, so a bad build cannot overwrite it.

Hash line is written by the freeze step and checked with `sha256sum -c`.
