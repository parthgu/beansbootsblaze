/**
 * The small pictures on buttons, all drawn in one hand: fat, rounded, one colour each.
 * They take their colour from the text around them.
 */

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ART = {
  ball: (
    <>
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M4.4 6.2c3.6 3 3.6 8.6 0 11.6M19.6 6.2c-3.6 3-3.6 8.6 0 11.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
    </>
  ),
  acorn: (
    <>
      <path d="M11 1.8h2v3.4h-2z" fill="currentColor" />
      <path d="M3.6 10.6c0-3.7 3.8-6 8.4-6s8.4 2.3 8.4 6c0 .7-.5 1.2-1.2 1.2H4.8c-.7 0-1.2-.5-1.2-1.2z" fill="currentColor" />
      <path d="M5.8 13.4h12.4c0 4.3-2.7 7.9-6.2 9-3.5-1.1-6.2-4.7-6.2-9z" fill="currentColor" opacity="0.62" />
    </>
  ),
  bone: (
    <>
      <rect x="6" y="9.8" width="12" height="4.4" fill="currentColor" />
      <circle cx="5.6" cy="8.8" r="3" fill="currentColor" />
      <circle cx="5.6" cy="15.2" r="3" fill="currentColor" />
      <circle cx="18.4" cy="8.8" r="3" fill="currentColor" />
      <circle cx="18.4" cy="15.2" r="3" fill="currentColor" />
    </>
  ),
  sound: (
    <>
      <path d="M3.5 9.5h3.3l4.7-4v13l-4.7-4H3.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M15.3 9a4.3 4.3 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  mute: (
    <>
      <path d="M3.5 9.5h3.3l4.7-4v13l-4.7-4H3.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="m15.8 9.5 5 5M20.8 9.5l-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  sliders: (
    <>
      <path d="M3.5 7.5h17M3.5 16.5h17" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="8.5" cy="7.5" r="3" fill="currentColor" />
      <circle cx="15.5" cy="16.5" r="3" fill="currentColor" />
    </>
  ),
  right: <path d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5" {...line} />,
  left: <path d="M20 12H5M11 5.5 4.5 12l6.5 6.5" {...line} />,
  close: <path d="m6 6 12 12M18 6 6 18" {...line} />,
} as const;

export type IconName = keyof typeof ART;

interface Props {
  name: IconName;
  className?: string;
  /** Read out by screen readers. Leave it off when the picture is only decoration. */
  label?: string;
}

export function Icon({ name, className, label }: Props) {
  return (
    <svg className={`icon ${className ?? ''}`} viewBox="0 0 24 24" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {ART[name]}
    </svg>
  );
}
