import {
  useIsConversationTextOnly,
  useTriggerEntryPoints,
  useWidgetConfig,
} from "../contexts/widget-config";
import {
  useCallButtonDisabled,
  useConversation,
  useLauncherIdle,
  useRequestTermsForNewConversation,
} from "../contexts/conversation";
import { useTextContents } from "../contexts/text-contents";
import { useTerms } from "../contexts/terms";
import { useSheetContent } from "../contexts/sheet-content";
import { TargetedEvent, useCallback } from "preact/compat";
import { SizeTransition } from "../components/SizeTransition";
import { CallButton } from "./CallButton";
import { TriggerMuteButton } from "./TriggerMuteButton";
import { TriggerLanguageSelect } from "./TriggerLanguageSelect";
import { Button } from "../components/Button";
import { clsx } from "clsx";
import { ExpandableProps } from "./Trigger";
import { Avatar } from "../components/Avatar";
import { DismissButton } from "../components/DismissButton";

interface ExpandableTriggerActionsProps extends ExpandableProps {
  onDismiss?: () => void;
}

export function ExpandableTriggerActions({
  expanded,
  onDismiss,
}: ExpandableTriggerActionsProps) {
  const conversationTextOnly = useIsConversationTextOnly();
  const { showCall, showMessage } = useTriggerEntryPoints();
  const config = useWidgetConfig();
  const variant = config.value.variant;
  const isTiny = variant === "tiny";
  const {
    status,
    startSession,
    pendingNavigationResume,
    continueNavigationCall,
  } = useConversation();
  const callDisabled = useCallButtonDisabled();
  const text = useTextContents();
  const terms = useTerms();
  const { pendingInputFocus } = useSheetContent();
  const launcherIdle = useLauncherIdle();
  const requestTerms = useRequestTermsForNewConversation();

  const toggleExpanded = useCallback(() => {
    expanded.value = !expanded.value;
  }, [expanded]);

  const openSheet = useCallback(
    ({ focusInput = false }: { focusInput?: boolean } = {}) => {
      pendingInputFocus.value = focusInput;
      expanded.value = true;
    },
    [expanded, pendingInputFocus]
  );

  // requestTerms rejects on decline, gating both opening and connecting.
  const handleStartCall = useCallback(
    async (e: TargetedEvent<HTMLElement>) => {
      e.stopPropagation();
      const target = e.currentTarget;
      await terms.requestTerms();
      openSheet();
      void startSession(target);
    },
    [terms, openSheet, startSession]
  );

  // The session starts on the first send (SheetActions), not here.
  const handleMessage = useCallback(
    async (e: TargetedEvent<HTMLElement>) => {
      e.stopPropagation();
      await requestTerms();
      openSheet({ focusInput: true });
    },
    [requestTerms, openSheet]
  );

  // Continues a call a navigation interrupted and reopens the sheet
  const handleResumeCall = useCallback(
    (e: TargetedEvent<HTMLElement>) => {
      e.stopPropagation();
      openSheet();
      void continueNavigationCall(e.currentTarget);
    },
    [openSheet, continueNavigationCall]
  );

  const collapsedDisconnected = !expanded.value && launcherIdle.value;
  const offersResume = !!pendingNavigationResume.value;
  const callLabel =
    status.value === "connecting"
      ? text.connecting_status
      : offersResume
        ? text.resume_call
        : text.start_call;
  const collapsedConnected = !expanded.value && !launcherIdle.value;
  const showTriggerLanguageSelector =
    collapsedDisconnected &&
    (config.value.show_language_selector_on_trigger ?? true);

  return (
    <>
      {/* Active-call controls, collapsed mid-call. */}
      {variant === "full" && (
        <SizeTransition
          visible={collapsedConnected}
          keepMounted
          className="p-1"
        >
          <Avatar />
        </SizeTransition>
      )}
      <SizeTransition
        grow={!isTiny}
        visible={!conversationTextOnly.value && collapsedConnected}
        className="p-1"
      >
        <CallButton iconOnly isDisconnected={false} />
      </SizeTransition>
      <SizeTransition
        visible={!conversationTextOnly.value && collapsedConnected}
        className="p-1"
      >
        <TriggerMuteButton />
      </SizeTransition>

      {/* Disconnected launcher entry points. */}
      <SizeTransition
        grow={!isTiny}
        visible={collapsedDisconnected && showCall.value}
        className="p-1"
      >
        <Button
          // A long resume label truncates so tiny still fits a phone.
          className={clsx("w-full", isTiny && "[&_span]:max-w-32")}
          variant="primary"
          icon="phone"
          disabled={callDisabled.value}
          aria-label={callLabel}
          onClick={offersResume ? handleResumeCall : handleStartCall}
        >
          {/* Tiny still names a resume, which looks like a new call otherwise. */}
          {!isTiny || offersResume ? callLabel : undefined}
        </Button>
      </SizeTransition>
      <SizeTransition
        grow={!isTiny && !showCall.value}
        visible={collapsedDisconnected && showMessage.value}
        className="p-1"
      >
        <Button
          className="w-full"
          variant={showCall.value ? "secondary" : "primary"}
          icon="chat"
          aria-label={text.start_chat}
          onClick={handleMessage}
        >
          {!isTiny && !showCall.value ? text.start_chat : undefined}
        </Button>
      </SizeTransition>
      <TriggerLanguageSelect visible={showTriggerLanguageSelector} />

      {/* Collapse/expand affordance for the connected or expanded states. */}
      <SizeTransition
        grow={launcherIdle.value}
        visible={expanded.value || !launcherIdle.value}
        className="p-1"
      >
        <Button
          className="w-full"
          variant="primary"
          iconClassName={clsx(
            "transition-transform duration-200",
            expanded.value && "-rotate-180"
          )}
          icon="chevron-up"
          aria-label={expanded.value ? text.collapse : text.expand}
          onClick={
            !expanded.value && !launcherIdle.value ? toggleExpanded : undefined
          }
        />
      </SizeTransition>

      <SizeTransition visible={!!onDismiss} className="p-1">
        <DismissButton onDismiss={onDismiss} />
      </SizeTransition>
    </>
  );
}
