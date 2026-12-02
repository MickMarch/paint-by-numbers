/** Light bulb with a magnifying glass inside the glass. */
export function HintIcon() {
  return (
    <svg className="hint-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        className="hint-bulb"
        d="M12 2.5a6.8 6.8 0 0 0-4 12.3c.6.5 1 1.2 1 2v.4h6v-.4c0-.8.4-1.5 1-2a6.8 6.8 0 0 0-4-12.3z"
      />
      <path className="hint-base" d="M9.3 19.3h5.4M10.3 21.6h3.4" />
      <circle className="hint-lens" cx="11.3" cy="8.9" r="2.3" />
      <path className="hint-handle" d="M13 10.6l1.8 1.8" />
    </svg>
  );
}
