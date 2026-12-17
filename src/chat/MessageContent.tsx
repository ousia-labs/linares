import { useMemo, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Play } from "lucide-react";
import { external, errorText, type Message } from "../api";
import { parseVariation, type Variation } from "../board/variation";
import { useTranslation } from "../i18n";

function MessageTable({children}: {children?: ReactNode}) {
  return <div className="message-table" tabIndex={0}><table>{children}</table></div>;
}

export function MessageContent({message, onVariation, onError}: {
  message: Message;
  onVariation: (line: Variation) => void;
  onError: (error: string) => void;
}) {
  const t = useTranslation();
  const components = useMemo(() => ({
    table: MessageTable,
    a: ({href, children}: {href?: string; children?: ReactNode}) => {
      if (href?.startsWith("#variation=")) {
        const line = parseVariation(message.fen, href);
        return line ? <button className="variation-link" title={t("Explore variation")} aria-label={`${t("Explore variation")}: ${line.label}`} onClick={() => onVariation(line)}><Play size={12} aria-hidden="true" /><span>{line.label}</span></button> : <span>{children}</span>;
      }
      return <a href={href} onClick={(event) => {
        event.preventDefault();
        if (href) void external(href).catch((failure) => onError(errorText(failure)));
      }}>{children}</a>;
    },
  }), [message.fen, onVariation, onError, t]);
  return <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={components}>
    {message.content}
  </ReactMarkdown>;
}
