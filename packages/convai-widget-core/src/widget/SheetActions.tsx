import {
  ReadonlySignal,
  Signal,
  useComputed,
  useSignal,
  useSignalEffect,
} from "@preact/signals";
import {
  KeyboardEventHandler,
  TargetedEvent,
  useCallback,
  useRef,
} from "preact/compat";
import { Button } from "../components/Button";
import { SizeTransition } from "../components/SizeTransition";
import {
  useCallButtonDisabled,
  useConversation,
} from "../contexts/conversation";
import { useTextContents } from "../contexts/text-contents";
import {
  useDictationEnabled,
  useFileInputEnabled,
  useFileInputMaxFiles,
  useIsConversationTextOnly,
  useTextInputEnabled,
} from "../contexts/widget-config";
import { cn } from "../utils/cn";
import { CallButton } from "./CallButton";
import { useEndConfirmation } from "../contexts/end-confirmation";
import { TriggerMuteButton } from "./TriggerMuteButton";
import { useConversationMode } from "../contexts/conversation-mode";
import { useSheetContent } from "../contexts/sheet-content";
import { useWidgetSize } from "../contexts/widget-size";
import { UploadFileButton } from "./UploadFileButton";
import { PendingFilePreview } from "./PendingFilePreview";
import { ACCEPTED_FILE_EXTENSIONS, useFileUpload } from "./useFileUpload";
import { DictationButton } from "./DictationButton";
import { useDictationCaret } from "./dictation/useDictationCaret";
import { useDictation, type Dictation } from "./useDictation";

export function SheetActions({
  showTranscript,
  scrollPinned,
}: {
  showTranscript: boolean;
  scrollPinned: Signal<boolean>;
}) {
  const textInputEnabled = useTextInputEnabled();
  const fileInputEnabled = useFileInputEnabled();
  const maxFiles = useFileInputMaxFiles();
  const userMessage = useSignal("");
  const isFocused = useSignal(false);
  const text = useTextContents();
  const {
    isDisconnected,
    status,
    lastId,
    startSession,
    sendUserMessage,
    sendMultimodalMessage,
    isWaitingForAgent,
  } = useConversation();

  const inputError = useSignal<string | null>(null);
  const showDictationError = useCallback(() => {
    inputError.value = text.dictation_unavailable.peek();
  }, [inputError, text]);
  const dictation = useDictation(userMessage, showDictationError);
  const cancelDictation = dictation.cancel;
  // Auto-dismiss the validation toast 4s after it's set; a new message resets
  // the timer because useSignalEffect re-runs (and cleans up) on change.
  useSignalEffect(() => {
    if (!inputError.value) return;
    const id = setTimeout(() => {
      inputError.value = null;
    }, 4000);
    return () => clearTimeout(id);
  });

  // Only expose the conversation id while fully connected — during the
  // "connecting" phase of a reconnect, `lastId` still holds the previous
  // conversation's id, which would cause uploads to target the wrong endpoint.
  const conversationId = status.value === "connected" ? lastId.value : null;
  const {
    pendingFile,
    isUploading,
    hasReachedLimit,
    addFile,
    removeFile,
    markFileAsSent,
  } = useFileUpload({ conversationId, maxFiles: maxFiles.value });

  // File upload is only exposed alongside the text input — without a
  // textarea there's nowhere to preview the attachment or send it.
  const showUploadButton = useComputed(
    () =>
      fileInputEnabled.value && textInputEnabled.value && !isDisconnected.value
  );
  const uploadEnabled = useComputed(
    () =>
      !pendingFile.value &&
      !hasReachedLimit.value &&
      status.value === "connected" &&
      !isWaitingForAgent.value
  );

  const handleFileSelect = useCallback(
    (file: File) => {
      const error = addFile(file);
      if (!error) return;
      if (error === "unsupported_type") {
        inputError.value = `${text.file_type_unsupported.peek()} ${ACCEPTED_FILE_EXTENSIONS.join(", ")}.`;
        return;
      }
      const messageByCode = {
        too_large: text.file_too_large,
        limit_reached: text.file_limit_reached,
      };
      inputError.value = messageByCode[error].peek();
    },
    [addFile, text, inputError]
  );

  const canSend = useComputed(() => {
    const hasText = !!userMessage.value.trim();
    const hasReadyFile = pendingFile.value?.status === "ready";
    return (
      (hasText || hasReadyFile) &&
      !isUploading.value &&
      !isWaitingForAgent.value
    );
  });

  const handleSendMessage = useCallback(
    async (e: TargetedEvent<HTMLElement>) => {
      e.preventDefault();
      // Runtime guard — the send button's `disabled` prop and the keydown
      // canSend check both reflect render-time state, so a click/keypress
      // racing with an upload starting could otherwise fall through to the
      // text-only path and silently drop the in-flight file.
      if (!canSend.peek()) return;
      cancelDictation();

      const message = userMessage.value.trim();
      const pending = pendingFile.value;

      if (pending?.status === "ready" && !isDisconnected.value) {
        scrollPinned.value = true;
        sendMultimodalMessage({
          text: message || undefined,
          file: {
            fileId: pending.fileId,
            fileName: pending.file.name,
            mimeType: pending.file.type,
            previewUrl: pending.previewUrl,
          },
        });
        markFileAsSent();
        userMessage.value = "";
        return;
      }

      if (message) {
        scrollPinned.value = true;
        userMessage.value = "";
        if (isDisconnected.value) {
          await startSession(e.currentTarget, message);
        } else {
          sendUserMessage(message);
        }
      }
    },
    [
      userMessage,
      scrollPinned,
      isDisconnected,
      startSession,
      sendUserMessage,
      sendMultimodalMessage,
      pendingFile,
      markFileAsSent,
      canSend,
      cancelDictation,
    ]
  );

  return (
    <div className="sticky bottom-0 pointer-events-none z-10 max-h-[50%] flex flex-col">
      <div className="absolute top-0 left-0 right-0 h-4 -translate-y-full bg-gradient-to-t from-base group-data-muted/sheet:from-base-hover to-transparent pointer-events-none backdrop-blur-[1px] [mask-image:linear-gradient(to_top,black,transparent)] shadow-scroll-fade-top" />
      <div className="relative w-full px-3 pb-3 flex flex-col items-center pointer-events-auto min-h-0">
        {inputError.value && (
          <div className="w-full px-1 pb-1.5 text-xs text-base-error text-center">
            {inputError.value}
          </div>
        )}
        {textInputEnabled.value && (
          <div
            className={cn(
              "bg-base relative flex flex-col min-h-0 rounded-[calc(var(--el-sheet-radius)-8px)] border border-base-border w-full transition-shadow overflow-hidden",
              isFocused.value && "ring-2 ring-accent"
            )}
          >
            {pendingFile.value && (
              <div className="px-3 pt-3">
                <PendingFilePreview
                  pendingFile={pendingFile.value}
                  onRemove={removeFile}
                />
              </div>
            )}
            <SheetTextarea
              userMessage={userMessage}
              isFocused={isFocused}
              canSend={canSend}
              dictating={dictation.isActive.value}
              onSendMessage={handleSendMessage}
            />
            <div className="absolute bottom-0 left-0 right-0 flex items-center justify-end px-3 pb-3 pt-2 pointer-events-none">
              <div className="pointer-events-none flex w-full items-center">
                <SheetButtons
                  canSend={canSend}
                  onSendMessage={handleSendMessage}
                  showTranscript={showTranscript}
                  showUploadButton={showUploadButton}
                  uploadEnabled={uploadEnabled}
                  onFileSelect={handleFileSelect}
                  dictation={dictation}
                />
              </div>
            </div>
          </div>
        )}
        {!textInputEnabled.value && (
          <div className="w-full flex items-center justify-end">
            <SheetButtons
              canSend={canSend}
              onSendMessage={handleSendMessage}
              showTranscript={showTranscript}
              showUploadButton={showUploadButton}
              uploadEnabled={uploadEnabled}
              onFileSelect={handleFileSelect}
              dictation={dictation}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function SheetTextarea({
  userMessage,
  isFocused,
  canSend,
  dictating,
  onSendMessage,
}: {
  userMessage: Signal<string>;
  isFocused: Signal<boolean>;
  canSend: ReadonlySignal<boolean>;
  dictating: boolean;
  onSendMessage: (e: TargetedEvent<HTMLElement>) => Promise<void>;
}) {
  const text = useTextContents();
  const textOnly = useIsConversationTextOnly();
  const {
    isDisconnected,
    conversationIndex,
    hasStoredSession,
    sendUserActivity,
  } = useConversation();
  const { pendingInputFocus } = useSheetContent();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useDictationCaret(inputRef, dictating, userMessage);

  // The message entry point opens the sheet and requests focus here; consume
  // the request once so later opens (e.g. via the call button) don't steal it.
  useSignalEffect(() => {
    if (pendingInputFocus.value) {
      inputRef.current?.focus();
      pendingInputFocus.value = false;
    }
  });

  const handleChange = useCallback(
    (e: TargetedEvent<HTMLTextAreaElement>) => {
      userMessage.value = e.currentTarget.value;
    },
    [userMessage]
  );

  const handleKeyDown = useCallback<KeyboardEventHandler<HTMLTextAreaElement>>(
    async e => {
      if (e.isComposing) {
        return;
      }

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (canSend.peek()) {
          await onSendMessage(e);
        }
      }
    },
    [onSendMessage, canSend]
  );

  const handleFocus = useCallback(() => {
    isFocused.value = true;
  }, [isFocused]);

  const handleBlur = useCallback(() => {
    isFocused.value = false;
  }, [isFocused]);

  return (
    <textarea
      ref={inputRef}
      dir="auto"
      aria-label={text.input_label}
      value={userMessage.value}
      readOnly={dictating}
      onInput={sendUserActivity}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onFocus={handleFocus}
      onBlur={handleBlur}
      placeholder={
        textOnly.value
          ? isDisconnected.value &&
            conversationIndex.value > 0 &&
            !hasStoredSession.value
            ? text.input_placeholder_new_conversation.value
            : text.input_placeholder_text_only.value
          : text.input_placeholder.value
      }
      className="w-full h-full resize-none bg-base leading-5 outline-hidden text-sm pointer-coarse:text-md text-base-primary placeholder:text-base-subtle p-3 pb-[60px] max-h-full field-sizing-content"
    />
  );
}

function SheetButtons({
  canSend,
  onSendMessage,
  showTranscript = false,
  showUploadButton,
  uploadEnabled,
  onFileSelect,
  dictation,
}: {
  canSend: ReadonlySignal<boolean>;
  onSendMessage: (e: TargetedEvent<HTMLElement>) => Promise<void>;
  showTranscript?: boolean;
  showUploadButton: ReadonlySignal<boolean>;
  uploadEnabled: ReadonlySignal<boolean>;
  onFileSelect: (file: File) => void;
  dictation: Dictation;
}) {
  const text = useTextContents();
  const dictationEnabled = useDictationEnabled();
  const textOnly = useIsConversationTextOnly();
  const textInputEnabled = useTextInputEnabled();
  const { isDisconnected } = useConversation();
  const { requestEndSession } = useEndConfirmation();
  const callDisabled = useCallButtonDisabled();
  const { isTextMode } = useConversationMode();
  const { showSpeechPane } = useWidgetSize();

  // Beside the page layout's call pane, only a text chat's stop button stays here
  const showCallButton = useComputed(() => {
    if (showSpeechPane.value) {
      return textOnly.value && !isDisconnected.value;
    }
    return !isDisconnected.value || (!textOnly.value && showTranscript);
  });
  // A voice call already owns the microphone
  const showDictationButton = useComputed(
    () =>
      dictationEnabled.value &&
      (isDisconnected.value || textOnly.value || isTextMode.value)
  );
  const cancelDictation = dictation.cancel;
  useSignalEffect(() => {
    if (!showDictationButton.value) cancelDictation();
  });
  const showMuteButton = useComputed(() => {
    return (
      !showSpeechPane.value &&
      !textOnly.value &&
      !isDisconnected.value &&
      !isTextMode.value
    );
  });

  return (
    <>
      <SizeTransition visible={showUploadButton.value} className="pr-1.5">
        <UploadFileButton
          iconOnly
          disabled={!uploadEnabled.value}
          onFileSelect={onFileSelect}
          className="pointer-events-auto bg-base text-base-primary hover:bg-base-hover active:bg-base-active"
        />
      </SizeTransition>
      <SizeTransition visible={showDictationButton.value} className="pr-1.5">
        <DictationButton dictation={dictation} />
      </SizeTransition>
      <SizeTransition visible={showMuteButton.value}>
        <TriggerMuteButton className="pointer-events-auto bg-base text-base-primary hover:bg-base-hover active:bg-base-active" />
      </SizeTransition>
      <div className="grow" />
      <SizeTransition visible={showCallButton.value} className="pr-1.5">
        {textOnly.value ? (
          <div className="group relative pointer-events-auto">
            <div
              id="end-chat-tooltip"
              role="tooltip"
              className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-button bg-accent px-3 py-1.5 text-sm text-accent-primary whitespace-nowrap opacity-0 transition-opacity pointer-events-none group-hover:opacity-100 group-focus-within:opacity-100"
            >
              {text.end_chat}
            </div>
            <Button
              variant="secondary"
              icon="stop"
              onClick={requestEndSession}
              disabled={callDisabled.value}
              aria-label={text.end_chat}
              aria-describedby="end-chat-tooltip"
            />
          </div>
        ) : (
          <CallButton
            iconOnly={isDisconnected.value}
            isDisconnected={isDisconnected.value}
            disabled={callDisabled.value}
            className={cn(
              "pointer-events-auto",
              isDisconnected.value &&
                "bg-base text-base-primary hover:bg-base-hover active:bg-base-active"
            )}
          />
        )}
      </SizeTransition>
      {textInputEnabled.value && (
        <Button
          icon="send"
          onClick={onSendMessage}
          variant="primary"
          disabled={!canSend.value}
          aria-label={text.send_message.value}
          className="pointer-events-auto"
        />
      )}
    </>
  );
}
