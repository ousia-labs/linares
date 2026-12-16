import * as React from "react";
import "./launch.css";

type Props = {
  image: string;
  dark: boolean;
  paused?: boolean;
  className?: string;
  children?: React.ReactNode;
};

export function LaunchArtwork({ image, dark, paused, className = "square", children }: Props) {
  return <div className={`labyrinth-load ${className}`} aria-hidden="true" data-dark={dark} data-paused={paused}>
    <div className="passage" style={{ backgroundImage: `url("${image}")` }} />
    <div className="film-signature">
      <svg className="launch-logo" viewBox="0 0 80 80">
        <path d="M0 0h36v36H0zM44 44h36v36H44z" />
        <path className="launch-blue" d="M0 44h36v36H0z" />
      </svg>{children}
    </div>
  </div>;
}
