import * as React from "react";
import court from "./launch/court.webp";
import bend from "./launch/bend.webp";
import rivals from "./launch/rivals.webp";
import gambit from "./launch/gambit.webp";
import "./launch.css";

export const launchScenes = [
  { name: "Court", image: court },
  { name: "Bend", image: bend },
  { name: "Rivals", image: rivals },
  { name: "Gambit", image: gambit },
];

export function randomLaunchScene(previous?: typeof launchScenes[number]) {
  const choices = launchScenes.filter(scene => scene !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

// Keep the specks in the same places when the appearance changes.
const specks = Array.from({ length: 31 }, (_, i) => ({
  x: (i * 37 + 9) % 100,
  y: (i * 51 + 33) % 56 + 36,
  radius: .1 + ((i * 7) % 13 / 13) ** 3 * .36,
  style: { animationDuration: `${4 + i * 5 % 9}s`, animationDelay: `-${i * 1.37}s` },
}));

type Props = {
  image: string;
  dark: boolean;
  paused?: boolean;
  className?: string;
  children?: React.ReactNode;
};

export function LaunchArtwork({ image, dark, paused, className = "square", children }: Props) {
  return <div className={`labyrinth-load ${className}`} aria-hidden="true" data-dark={dark} data-paused={paused}>
    <div className="passage" style={{ backgroundImage: `url("${image}")`, backgroundPositionY: image === gambit ? "88%" : undefined }} />
    <svg viewBox="0 0 100 100" className="motes">
      {specks.map(({ x, y, radius, style }, i) => <circle key={i} cx={x} cy={y} r={radius} style={style} />)}
    </svg>
    <div className="film-signature">
      <svg className="launch-logo" viewBox="0 0 80 80">
        <path d="M0 0h36v36H0zM44 44h36v36H44z" />
        <path className="launch-blue" d="M0 44h36v36H0z" />
      </svg>{children}
    </div>
  </div>;
}
