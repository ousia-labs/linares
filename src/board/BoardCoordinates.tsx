export function BoardCoordinates({ orientation = "white" }: { orientation?: "white" | "black" }) {
  const white = orientation === "white";
  const ranks = white ? "87654321" : "12345678";
  const files = white ? "abcdefgh" : "hgfedcba";
  return <>
    <span className="board-ranks" aria-hidden="true">{[...ranks].map(rank => <span key={rank}>{rank}</span>)}</span>
    <span className="board-files" aria-hidden="true">{[...files].map(file => <span key={file}>{file}</span>)}</span>
  </>;
}
