interface Props {
  kind: 'rain' | 'snow';
  color: string;
  /** Sole and trim colour. */
  trim?: string;
  className?: string;
}

/** A little boot, seen from the side. Wellies for puddles, fur-topped ones for snow. */
export function Boot({ kind, color, trim = '#ffffff', className }: Props) {
  if (kind === 'rain') {
    return (
      <svg className={className} viewBox="0 0 110 124" aria-hidden="true">
        <path d="M32 8H64Q67 8 67 11L65 62Q65 72 77 76Q98 82 98 96V102H26V70Q30 40 29 11Q29 8 32 8Z" fill={color} />
        <path d="M29 11Q29 8 32 8H64Q67 8 67 11L66.4 23H29.4Z" fill={trim} opacity="0.55" />
        <path d="M24 100H100Q103 100 103 103V108Q103 112 99 112H46V119H28Q24 119 24 115Z" fill={trim} />
        <path d="M39 32V58" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.55" fill="none" />
        <path d="M80 82Q91 86 92 96" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" opacity="0.4" fill="none" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 110 124" aria-hidden="true">
      <path d="M30 30H68L67 62Q68 71 80 75Q100 81 100 95V101H24V70Q28 50 28 30Z" fill={color} />
      <path d="M47 46H65M48 56H65M49 66H66" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.8" fill="none" />
      <path d="M22 99H102Q105 99 105 102V111Q105 116 100 116H27Q22 116 22 111Z" fill={trim} />
      <path d="M34 116V110M48 116V110M62 116V110M76 116V110M90 116V110" stroke={color} strokeWidth="3" strokeLinecap="round" opacity="0.5" />
      {[27, 37, 48, 59, 69].map((cx, i) => (
        <circle key={cx} cx={cx} cy={i % 2 ? 26 : 29} r="9.5" fill="#fff" />
      ))}
    </svg>
  );
}
