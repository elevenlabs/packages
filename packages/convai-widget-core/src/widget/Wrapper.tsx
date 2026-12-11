import { memo, useEffect, useLayoutEffect } from "preact/compat";
import {
  batch,
  useComputed,
  useSignal,
  useSignalEffect,
} from "@preact/signals";
import {
  useTriggerEntryPoints,
  useWidgetConfig,
} from "../contexts/widget-config";
import { clsx } from "clsx";
import { Root } from "../contexts/root-portal";
import { Sheet } from "./Sheet";
import { PageLayout } from "./PageLayout";
import { Trigger } from "./Trigger";
import { Placement } from "../types/config";
import {
  useConversation,
  useRequestTermsForNewConversation,
} from "../contexts/conversation";
import { InOutTransition } from "../components/InOutTransition";
import { useTerms } from "../contexts/terms";
import { TermsModal } from "./TermsModal";
import { useEndConfirmation } from "../contexts/end-confirmation";
import { EndConfirmationDialog } from "./EndConfirmationDialog";
import { ErrorModal } from "./ErrorModal";
import { PoweredBy } from "./PoweredBy";
import { useWidgetSize } from "../contexts/widget-size";
import { cn } from "../utils/cn";
import { useShadowHost } from "../contexts/shadow-host";
import { ExpandButton } from "../components/ExpandButton";
import { useNavigationResumeLifecycle } from "../utils/useNavigationResumeLifecycle";
import { useSessionConfig } from "../contexts/session-config";
import { useSheetContent } from "../contexts/sheet-content";
import { rememberMinimized, wasMinimized } from "../utils/minimizedWidget";

const HORIZONTAL = {
  left: "items-start",
  center: "items-center",
  right: "items-end",
};

const VERTICAL = {
  top: "flex-col-reverse justify-end",
  bottom: "flex-col justify-end",
};

const PLACEMENT_CLASSES: Record<Placement, string> = {
  "top-left": `${VERTICAL.top} ${HORIZONTAL.left}`,
  top: `${VERTICAL.top} ${HORIZONTAL.center}`,
  "top-right": `${VERTICAL.top} ${HORIZONTAL.right}`,
  "bottom-left": `${VERTICAL.bottom} ${HORIZONTAL.left}`,
  bottom: `${VERTICAL.bottom} ${HORIZONTAL.center}`,
  "bottom-right": `${VERTICAL.bottom} ${HORIZONTAL.right}`,
};

// Keep the contents hidden initially to avoid FOUC in Safari
// Once styles are loaded they will override this
const HIDDEN_STYLE = {
  display: "none",
};

export const Wrapper = memo(function Wrapper() {
  const config = useWidgetConfig();
  const { error, isDisconnected, hasStoredSession, pendingNavigationResume } =
    useConversation();
  const sessionConfig = useSessionConfig();
  const { variant, isMobile } = useWidgetSize();
  const resumesConversation =
    hasStoredSession.peek() || !!pendingNavigationResume.peek();
  // Reopen a conversation the visitor left mid-way, unless they minimized it or it would cover the page
  const resumesOpen =
    resumesConversation &&
    variant.peek() !== "fullscreen" &&
    variant.peek() !== "panel";
  const expanded = useSignal(
    (config.peek().default_expanded || resumesOpen) &&
      !wasMinimized(sessionConfig.peek())
  );
  // Saves the visitor's own opens and closes, synchronously so a quick reload sees them
  useEffect(() => {
    let initial = true;
    return expanded.subscribe(open => {
      if (initial) {
        initial = false;
        return;
      }
      rememberMinimized(sessionConfig.peek(), !open);
    });
  }, [expanded, sessionConfig]);
  useNavigationResumeLifecycle();
  const startCollapsed = config.peek().start_collapsed;
  // A conversation in progress keeps its launcher in view
  const hidden = useSignal(
    (startCollapsed === "always" ||
      (startCollapsed === "mobile" && isMobile.peek())) &&
      !resumesConversation
  );
  // A chat opened straight from the logo closes back to it, keeping the sheet mounted
  const chatFromLogo = useSignal(false);
  const chatClosedToLogo = useComputed(
    () => chatFromLogo.value && !expanded.value
  );
  const collapsed = useComputed(
    () => hidden.value || chatClosedToLogo.value
  );
  const sawError = useSignal(false);
  const terms = useTerms();
  const requestTerms = useRequestTermsForNewConversation();
  const { showCall, showMessage } = useTriggerEntryPoints();
  const { pendingInputFocus } = useSheetContent();
  const { confirmationShown, cancelEnd } = useEndConfirmation();
  const expandable = useComputed(
    () => config.value.transcript_enabled || config.value.text_input_enabled
  );
  const shadowHost = useShadowHost();
  const isPage = useComputed(() => config.value.layout === "page");
  const className = useComputed(() =>
    isPage.value
      ? // Fills the host, and centers the dialogs shown over the page behind a backdrop
        "absolute inset-0 z-10 !flex items-center justify-center p-4 pointer-events-auto bg-[rgba(0,0,0,0.2)] transition-[opacity] duration-200 data-hidden:opacity-0"
      : cn(
          "overlay !flex transition-[opacity] duration-200 data-hidden:opacity-0",
          PLACEMENT_CLASSES[config.value.placement]
        )
  );
  const sheetVisible = useComputed(
    () => config.value.always_expanded || (expandable.value && expanded.value)
  );
  const panelOpen = useComputed(
    () => variant.value === "panel" && sheetVisible.value && !hidden.value
  );
  const dialogClassName = useComputed(() =>
    panelOpen.value
      ? // Centers the dialogs over the open panel
        cn(
          "absolute inset-y-0 w-[var(--el-panel-width)] max-w-full z-10 !flex items-center justify-center p-4 pointer-events-auto bg-[rgba(0,0,0,0.2)] transition-[opacity] duration-200 data-hidden:opacity-0",
          config.value.placement.endsWith("left") ? "left-0" : "right-0"
        )
      : className.value
  );
  // Powered by should always at bottom of the viewport in fullscreen mode
  const poweredByClassName = useComputed(() => (
    variant.value === "fullscreen" && sheetVisible.value ? cn(className.value, PLACEMENT_CLASSES["bottom"]) : className.value
  ));

  useSignalEffect(() => {
    if (error.value) {
      if (expandable.value) {
        sawError.value = true;
        expanded.value = true;
      } else {
        sawError.value = false;
      }
    }
  });

  // Collapsing the sheet dismisses a confirmation shown on top of it
  useSignalEffect(() => {
    if (!expanded.value) {
      cancelEnd();
    }
  });

  // Listen before paint, so events sent once the launcher shows aren't missed
  const host = shadowHost.value;
  useLayoutEffect(() => {
    const handleExpandEvent = ((event: CustomEvent) => {
      if (!event.detail || event.detail._convaiEventHandled) {
        return;
      }

      event.detail._convaiEventHandled = true;
      // Opening also reveals a collapsed widget
      if (event.detail.action === "expand") {
        expanded.value = true;
        hidden.value = false;
      } else if (event.detail.action === "collapse") {
        expanded.value = false;
      } else if (event.detail.action === "toggle") {
        expanded.value = !expanded.value;
        if (expanded.value) hidden.value = false;
      }
    }) as EventListener;

    // Listen for custom events on the document
    document.addEventListener("elevenlabs-agent:expand", handleExpandEvent);
    host?.addEventListener("elevenlabs-agent:expand", handleExpandEvent);

    return () => {
      document.removeEventListener("elevenlabs-agent:expand", handleExpandEvent);
      host?.removeEventListener("elevenlabs-agent:expand", handleExpandEvent);
    };
  }, [host]);

  const state = useComputed(() => {
    if (!expandable.value && !!error.value && !sawError.value) {
      return "error";
    }
    if (!terms.termsAccepted.value && terms.termsShown.value) {
      return "terms";
    }
    // A page shows the confirmation over all of it, like its other dialogs
    if (confirmationShown.value && (isPage.value || !sheetVisible.value)) {
      return "end-confirmation";
    }
    return "conversation";
  });

  const isError = useComputed(() => state.value === "error");
  const isTerms = useComputed(() => state.value === "terms");
  const isConversation = useComputed(() => state.value === "conversation");
  const isEndConfirmation = useComputed(
    () => state.value === "end-confirmation"
  );

  useSignalEffect(() => {
    if (
      config.value.layout !== "side-panel" ||
      config.value.always_expanded ||
      !expanded.value
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      // Escape belongs to a dialog shown over the panel, like terms or end confirmation
      if (!isConversation.peek() || confirmationShown.peek()) {
        return;
      }
      expanded.value = false;
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });

  const handleClose = () => {
    expanded.value = false;
  };

  const handleDismiss = () => {
    hidden.value = true;
  };

  // With chat as the only choice, the logo skips the launcher
  const handleExpand = async () => {
    const chatOnly = showMessage.peek() && !showCall.peek();
    chatFromLogo.value = chatOnly;
    if (!chatOnly) {
      hidden.value = false;
      return;
    }
    try {
      await requestTerms();
    } catch {
      return;
    }
    // Opens in one step, so the launcher never shows its entry points
    batch(() => {
      pendingInputFocus.value = true;
      expanded.value = true;
      hidden.value = false;
    });
  };

  // A page or open panel stays in place behind its dialogs
  const showConversation = useComputed(
    () =>
      (isPage.value || panelOpen.value || isConversation.value) && !hidden.value
  );
  // The logo asks for terms while the widget is collapsed
  const showTerms = useComputed(() => isTerms.value);
  const showError = useComputed(() => isError.value && !hidden.value);
  const showEndConfirmation = useComputed(
    () => isEndConfirmation.value && !hidden.value
  );
  // A page or open panel places it inside itself
  const showPoweredBy = useComputed(
    () => !collapsed.value && !isPage.value && !panelOpen.value
  );

  // Only show dismiss button if dismissible is enabled AND call is not active
  const showDismiss = useComputed(() => config.value.dismissible && isDisconnected.value);

  const showExpandButton = useComputed(
    () => collapsed.value && !isTerms.value
  );

  return (
    <>
      <InOutTransition initial={false} active={showConversation}>
        <Root
          className={isPage.value ? "absolute inset-0 !flex" : className}
          style={HIDDEN_STYLE}
        >
          {isPage.value ? (
            <PageLayout />
          ) : config.value.always_expanded ? (
            <Sheet key="always-expanded" open />
          ) : (
            <>
              {expandable.value && (
                <Sheet
                  key="toggleable"
                  open={expanded}
                  onClose={handleClose}
                />
              )}
              {/* The open panel covers the trigger, and a chat closing to the logo drops it at once */}
              {!panelOpen.value && !chatClosedToLogo.value && (
                <Trigger
                  expandable={expandable.value}
                  expanded={expanded}
                  onDismiss={showDismiss.value ? handleDismiss : undefined}
                />
              )}
            </>
          )}
        </Root>
      </InOutTransition>
      <InOutTransition initial={false} active={showTerms}>
        <Root className={dialogClassName} style={HIDDEN_STYLE}>
          <TermsModal />
        </Root>
      </InOutTransition>
      <InOutTransition initial={false} active={showEndConfirmation}>
        <Root className={dialogClassName} style={HIDDEN_STYLE}>
          <EndConfirmationDialog />
        </Root>
      </InOutTransition>
      <InOutTransition initial={false} active={showError}>
        <Root className={dialogClassName} style={HIDDEN_STYLE}>
          <ErrorModal sawError={sawError} />
        </Root>
      </InOutTransition>
      <InOutTransition initial={false} active={showPoweredBy}>
        <Root className={poweredByClassName} style={HIDDEN_STYLE}>
          <PoweredBy />
        </Root>
      </InOutTransition>
      <InOutTransition initial={false} active={showExpandButton}>
        <Root className={className} style={HIDDEN_STYLE}>
          <ExpandButton onExpand={handleExpand} />
        </Root>
      </InOutTransition>
    </>
  );
});
