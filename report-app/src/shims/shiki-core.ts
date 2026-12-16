// UISet's optional markdown/code-block elements lazily import "shiki/core", which is not a
// dependency of this report. Aliasing it to this stub keeps the IIFE bundle self-contained
// (Rollup would otherwise inline a module that throws "Could not resolve" at startup).
export default {}
