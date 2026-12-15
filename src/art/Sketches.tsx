// Ink drawings for the three ways into a position.
const drawings={
  camera:<g transform="rotate(-6 36 34)">
    <path d="M7 23 Q10 21 24 22 L29 14 43 14 47 21 62 22 Q66 22 65 29 L64 52 Q64 55 60 55 L9 54 Q6 54 7 47Z"/>
    <path d="M11 21L11 17 20 17 20 21 M8 29 L22 29 M49 29 L65 30 M8 49L22 49 M49 50 L64 50 M32 19 L40 19"/>
    <ellipse cx="36" cy="38" rx="14.8" ry="15.3"/>
    <path d="M45 32C39 23 25 27 25 38 C24 52 47 54 47 38 Q47 34 45 32Z" fill="var(--wash)" fillOpacity=".31"/>
    <path d="M30 37 Q30 33 35 32 M52 25 L57 25" strokeWidth="2.9"/>
    <path d="M42 35l-7 11 8-7-3 6 M54 47l8-14-6 14 6-9-3 9 3-4 M9 52l6-3-1 4 5-3 1 4 M9 56Q38 58 61 55" strokeWidth="1.1"/>
    <path d="M52 15l4-7 M57 18l7-5 M47 12l1-5" stroke="var(--accent)"/>
  </g>,
  library:<g transform="rotate(6 35 35)">
    <path d="M13 44L6 19 47 4 51 15 M8 23L45 9 M13 39L10 22" />
    <path d="M15 16L64 15 63 55 16 56Z M20 20L59 19 58 47 21 47Z"/>
    <path d="M22 44L32 32 40 39 48 28 58 40 58 47 22 47Z" fill="var(--wash)" fillOpacity=".38"/>
    <path d="M22 46l10-11-3 8 5-6-3 9 5-6-3 6 M40 47l8-16-3 12 5-9-3 12 5-9-3 10 5-7-2 7 4-6 M16 52l5-3-1 4 6-5 M19 58L60 57" strokeWidth="1"/>
    <circle cx="30" cy="26.4" r="3.1" fill="var(--accent)" stroke="var(--accent)"/>
  </g>,
  setup:<g transform="rotate(-5 35 35)">
    <path d="M7 48L23 22 64 23 54 52Z M7 48 L8 53 53 57 54 52 M54 56 L64 27 64 23 M16 35L59 36 M36 23L24 49 M50 23L39 49"/>
    <path fill="var(--wash)" stroke="none" fillOpacity=".87" d="M16 35L30 35 24 48 9 47Z M45 36L59 36 54 51 39 49Z M30 35L36 23 50 23 45 35Z"/>
    <path d="M24 37Q22 34 27 32Q32 29 32 23Q28 22 31 19C22 10 34 3 39 8Q46 12 40 19 Q43 22 39 23Q38 29 44 32Q49 34 46 37Q37 41 24 37Z" fill="var(--paper)"/>
    <path d="M30 20Q35 21 40 19 M32 23L39 23 M27 32Q35 34 44 32 M10 52L16 49 15 53 21 50 20 53 26 50 25 53 31 51 30 54 37 51 36 54 42 52 40 55 50 52" strokeWidth="1.25"/>
    <path d="M38 10L35 17 40 12 38 17 M37 24l-3 7 4-4-1 5 3-3 M26 36l14-1 M12 56L50 59" strokeWidth="1.1"/>
  </g>
};

export function SourceIcon({type}: {type: keyof typeof drawings}){
  return <svg viewBox="0 0 72 66" className="source-art" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <g transform="translate(-.6 .8)" opacity=".34" strokeWidth="1">{drawings[type]}</g>
    {drawings[type]}
  </svg>;
}

const preferences={
  Language:<g transform="rotate(15 29 28)">
    <path d="M29 7C5 6 1 43 23 48C56 55 60 8 29 7Z"/>
    <path d="M29 7C17 8 14 43 29 48C41 45 45 11 29 7ZM9 26Q22 32 50 26M14 15Q29 22 46 15M13 39Q27 34 47 39M29 8Q28 25 29 48"/>
    <path d="M42 13C59 37 34 52 24 47L33 45L30 47L40 42L35 45L43 38L39 40L46 32L42 34L48 25L45 28L46 20" fill="var(--wash)" fillOpacity=".37" strokeWidth="1.3"/>
    <path d="M10 24Q14 8 32 8M16 40Q30 34 46 40" strokeWidth="1"/>
  </g>,
  Model:<g transform="rotate(-5 30 30)">
    <path d="M22 33Q17 45 41 44L51 51L49 41Q55 39 54 29Q54 18 42 21Z" fill="var(--wash)" fillOpacity=".31"/>
    <path d="M17 37L7 43L10 33Q3 30 5 19Q7 7 24 7C41 7 46 13 44 24Q43 38 17 37Z" fill="var(--paper)"/>
    <path d="M14 18Q24 17 36 18M14 25Q22 25 29 24" stroke="var(--accent)" strokeWidth="2.9"/>
    <path d="M24 39L28 37L26 40L34 36L31 42L41 34L36 42L45 31L42 38L51 27L47 36L52 32M9 35L7 40M9 13Q21 3 39 12" strokeWidth="1.2"/>
  </g>,
  ChatGPT:<g transform="rotate(-4 30 29)">
    <path d="M30 7C43 7 42 26 30 27C18 27 16 7 30 7ZM9 47Q11 31 29 31Q47 31 50 48Q26 51 9 47Z"/>
    <path d="M14 44Q15 36 25 34M21 15Q21 8 31 8M11 49Q32 52 51 48" strokeWidth="1"/>
    <path d="M35 10Q41 21 29 26L37 19L32 21M34 32Q46 33 49 47L31 48L42 43L33 45L41 39L35 41L39 36L35 38Z" strokeWidth="1.3" fill="var(--wash)" fillOpacity=".32"/>
  </g>
};

export function Drawing({type}: {type: keyof typeof preferences}){
  return <svg viewBox="0 0 60 56" className="preference-art" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round">
    <g transform="translate(-.9 .95)" opacity=".38" strokeWidth="1.3">{preferences[type]}</g>
    {preferences[type]}
  </svg>;
}

export function Tick(){
  return <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pencil-tick">
    <path d="M3 12.5Q8 16 10 20Q16 10 25 3" strokeWidth="2.7"/>
    <path d="M4.5 11.6l5.1 6.1Q17 8 24.2 2M8 16l2.4 4.8 4-6.3" strokeWidth="1.1"/>
  </svg>;
}

export function SketchBulb(){
  return <svg className="sketch-bulb" viewBox="0 0 36 36" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
    <path className="bulb-rays" d="M17.3 4L17 1M9.3 6.7L6.7 3.8M5.5 14.4L1.7 13.9M6.4 21.3L3.1 23M26.4 6.6L29 3.3M30.6 13.4L34 12.6M30 20.8L33.3 22.2" strokeWidth="1.85"/>
    <g transform="rotate(-7 18 18)">
      <path className="bulb-glass" d="M13.8 25.6C13 21.9 9 21.2 9 15.6C9 10.1 13 6.9 17.7 6.8C23.2 6.7 27.1 10.1 27.1 15.3C27 20 23.2 21.8 22.3 25.3Z" strokeWidth="1.9"/>
      <path d="M16.4 25.1Q16.2 20.3 14.3 16.3L17.1 18L18.6 15.5L20 17.8L21.9 15.8Q20.2 19.8 19.5 25" strokeWidth="1.4"/>
      <path d="M12.1 14.5Q12.7 11 15.8 10.1M23.6 9Q29 13.5 25.2 20.3M9 17.9Q9.2 20 12.2 22.9" opacity=".65" strokeWidth="1.25"/>
      <path d="M13.6 26L14.6 31L21.6 30.7L22.4 25.3Z" fill="currentColor" opacity=".22"/>
      <path d="M13.7 28.5L22.4 27.4M14.4 31.3L21.6 30.4M16.5 33Q18.4 34.3 20 32.8" strokeWidth="2"/>
    </g>
  </svg>;
}

export function SketchPencil(){
  return <svg className="sketch-pencil" viewBox="0 0 28 28" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.3 24.7L5 17.5Q11 10.7 18.9 3.4Q20.4 1.8 22.2 3.3L24.6 5.7Q26 7 24.2 8.8L10.3 23Z" strokeWidth="1.85"/>
    <path d="M5 17.5L8.4 19.1L10.3 23M16.4 6.1L21.9 11.4M8.4 19.1L19 8.8" strokeWidth="1.5"/>
    <path d="M8.4 19.2L19 8.8L21.7 11.3L10.4 22.6Z" fill="currentColor" stroke="none" opacity=".23"/>
    <path d="M4.3 21.3L6.6 23.8L3.4 24.6Z" fill="currentColor"/>
    <path d="M4 17.2L12 9.5M14.2 20.1L20.9 13M18 4.7L23.1 10" opacity=".65"/>
  </svg>;
}

export function SketchBin(){
  return <svg className="sketch-bin" viewBox="0 0 32 32" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6.5 10.7Q7.1 19 9 27.1Q15.6 29 23.2 27.3L25.4 10.2Z" strokeWidth="1.85"/>
    <path d="M20 11L23.7 11 21.9 27 16.3 27.7Z" stroke="none" fill="currentColor" opacity=".16"/>
    <path d="M11.5 14L12.7 24M16 14.3L16.3 24.9M20.7 14L19.6 24.1" strokeWidth="1.45"/>
    <path d="M6.4 12.6L8.3 25.8M10 28.1Q17 29.5 23 27.8M23 15L20.4 19M23 18L20 23M22.8 21.2L19 26.4" opacity=".6"/>
    <g className="bin-lid" strokeWidth="1.85">
      <path d="M3.3 8.3Q4.5 5.5 7.7 5.6L24 5Q27.2 5 28 7.5Q16 7.4 3.3 8.3Z"/>
      <path d="M11.8 5L12.5 2.4Q16 1.6 19.2 2L20 4.9"/>
    </g>
  </svg>;
}
