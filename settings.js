// Shared by content.js and popup.js.
const SOTY_OPTIONS = [
  { key: "site", label: "Style every page" },
  { key: "glass", label: "Liquid glass" },
  { key: "backdrop", label: "Artwork backdrop" },
  { key: "decimals", label: "Decimal scores" },
  { key: "tracks", label: "Track list" },
  { key: "accent", label: "Red accent" },
];

const SOTY_DEFAULTS = { enabled: true };
for (const o of SOTY_OPTIONS) SOTY_DEFAULTS[o.key] = true;
