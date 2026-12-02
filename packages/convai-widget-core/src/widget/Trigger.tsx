import { Signal } from "@preact/signals";
import { useWidgetConfig } from "../contexts/widget-config";
import { useConversation } from "../contexts/conversation";
import { HTMLAttributes, useCallback } from "preact/compat";
import { FullExpandableTrigger } from "./FullExpandableTrigger";
import { CompactExpandableTrigger } from "./CompactExpandableTrigger";
import { clsx } from "clsx";
import { FullTrigger } from "./FullTrigger";
import { CompactTrigger } from "./CompactTrigger";
import { useTerms } from "../contexts/terms";

export interface ExpandableProps extends HTMLAttributes<HTMLDivElement> {
  expanded: Signal<boolean>;
}

interface TriggerProps {
  expandable?: boolean;
  expanded: Signal<boolean>;
  onDismiss?: () => void;
}

export function Trigger({ expandable, expanded, onDismiss }: TriggerProps) {
  const variant = useWidgetConfig().value.variant;
  const terms = useTerms();
  const { isDisconnected, hasStoredSession, pendingNavigationResume } =
    useConversation();
  const toggleExpanded = useCallback(async () => {
    // A waiting conversation was started behind the terms
    if (!hasStoredSession.peek() && !pendingNavigationResume.peek()) {
      await terms.requestTerms();
    }
    expanded.value = !expanded.peek();
  }, [expanded, terms, hasStoredSession, pendingNavigationResume]);

  const isFull = variant === "full";
  if (expandable) {
    const Layout = isFull ? FullExpandableTrigger : CompactExpandableTrigger;
    return (
      <Layout
        expanded={expanded}
        onDismiss={onDismiss}
        className={clsx(
          "launcher bg-base shadow-md pointer-events-auto overflow-hidden",
          (isDisconnected.value || expanded.value) && "cursor-pointer"
        )}
        onClick={
          isDisconnected.value || expanded.value ? toggleExpanded : undefined
        }
      />
    );
  }

  const Layout = isFull ? FullTrigger : CompactTrigger;
  return (
    <Layout
      onDismiss={onDismiss}
      className="launcher bg-base shadow-md pointer-events-auto overflow-hidden"
    />
  );
}
