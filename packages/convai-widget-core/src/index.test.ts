import { page, userEvent } from "vitest/browser";
import {
  describe,
  it,
  beforeAll,
  beforeEach,
  afterEach,
  expect,
  afterAll,
  vi,
} from "vitest";
import { Worker } from "./mocks/browser";
import { setupWebComponent } from "./mocks/web-component";
import { Variants } from "./types/config";

describe("elevenlabs-convai", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());

  it("should register a custom component", async () => {
    expect(window.customElements.get("elevenlabs-convai")).toBeDefined();
  });

  it.each(Variants)(
    "$0 variant should go through a happy path",
    async variant => {
      setupWebComponent({ "agent-id": "basic", variant });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      await expect.element(page.getByText("Test terms")).toBeInTheDocument();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      const endButton = page.getByRole("button", { name: "End", exact: true });
      await endButton.click();

      await expect.element(startButton).toBeInTheDocument();
    }
  );

  it.each(Variants)(
    "$0 expandable variant should go through a happy path",
    async variant => {
      setupWebComponent({
        "agent-id": "basic",
        transcript: "true",
        "text-input": "true",
        variant,
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      await expect.element(page.getByText("Test terms")).toBeInTheDocument();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      // Status badge
      await expect.element(page.getByText("Connecting")).toBeInTheDocument();
      await expect.element(page.getByText("Listening")).toBeInTheDocument();

      // Received transcript
      await expect
        .element(page.getByText("Agent response"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("User transcript"))
        .toBeInTheDocument();

      // Text input
      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Text message");
      await userEvent.keyboard("{Enter}");
      await expect.element(page.getByText("Text message")).toBeInTheDocument();

      const endButton = page.getByRole("button", { name: "End", exact: true });
      await endButton.click();

      await expect
        .element(page.getByText("You ended the conversation"))
        .toBeInTheDocument();
      await expect.element(page.getByText("ID")).toBeInTheDocument();
      await expect.element(startButton).toBeInTheDocument();

      // Restarting via text-input
      await textInput.fill("New text message");
      await userEvent.keyboard("{Enter}");
      await expect
        .element(page.getByText("New text message"))
        .toBeInTheDocument();

      // Established connection
      await expect
        .element(page.getByText("Chatting with AI agent"))
        .toBeInTheDocument();
    }
  );

  it("should not submit text input while IME composition is active", async () => {
    const widget = setupWebComponent({
      "agent-id": "tool_call",
      variant: "compact",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Composing message");

    const textInputElement = widget.shadowRoot?.querySelector("textarea");
    if (!textInputElement) {
      throw new Error("Expected widget textarea to be rendered");
    }

    textInputElement.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      })
    );

    await expect
      .element(page.getByText("Composing message"))
      .not.toBeInTheDocument();
    await expect.element(textInput).toHaveValue("Composing message");

    textInputElement.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      })
    );

    await expect
      .element(page.getByText("Composing message"))
      .toBeInTheDocument();
  });

  it("consolidates a streamed partial and its final into a single bubble", async () => {
    // The reducer must consolidate a streamed message into one entry. The mock
    // streams "partial" then delivers "full" as an agent_response for the same
    // event_id, so "full" overwrites the partial in place.
    setupWebComponent({
      "agent-id": "stream_consolidation",
      variant: "compact",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("go");
    await userEvent.keyboard("{Enter}");

    const finalMessage = page.getByText("full", { exact: true });
    await expect.element(finalMessage).toBeInTheDocument();
    expect(finalMessage.elements()).toHaveLength(1);
    await expect
      .element(page.getByText("partial", { exact: true }))
      .not.toBeInTheDocument();
  });

  it("ignores streamed chat parts outside text-only conversations", async () => {
    setupWebComponent({
      "agent-id": "voice_chat_stream",
      transcript: "true",
      variant: "compact",
    });

    const startButton = page.getByRole("button", { name: "Start a call" });
    await startButton.click();

    await expect
      .element(page.getByText("How can I help you today?"))
      .toBeInTheDocument();
    await expect
      .element(page.getByText("This draft was never spoken."))
      .not.toBeInTheDocument();
  });

  it("does not duplicate a message finalized after the next tool segment starts", async () => {
    // This mock omits response_id to exercise the legacy fallback.
    setupWebComponent({
      "agent-id": "tool_call_late_final",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Record vulnerability");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByText("Completed", { exact: true }))
      .toBeInTheDocument();

    const message = page.getByText("Recording that for you now…", {
      exact: true,
    });
    await expect.element(message).toBeInTheDocument();
    expect(message.elements()).toHaveLength(1);
  });

  it("does not duplicate the reply that follows an empty tool segment", async () => {
    // This mock omits response_id to exercise the legacy fallback.
    setupWebComponent({
      "agent-id": "empty_tool_segment_before_reply",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("When are you available?");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByText("Completed", { exact: true }))
      .toBeInTheDocument();

    const reply = page.getByText("Tomorrow at 10am is available.", {
      exact: true,
    });
    await expect.element(reply).toBeInTheDocument();
    expect(reply.elements()).toHaveLength(1);
  });

  it("finalizes a refined reply into the streamed slot after a tool segment", async () => {
    setupWebComponent({
      "agent-id": "refined_final_after_tool_segment",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("When are you available?");
    await userEvent.keyboard("{Enter}");

    const reply = page.getByText("Tomorrow at 10am is available.", {
      exact: true,
    });
    await expect.element(reply).toBeInTheDocument();
    expect(reply.elements()).toHaveLength(1);
    await expect
      .element(page.getByText("Tomorrow at 10am", { exact: true }))
      .not.toBeInTheDocument();
  });

  it("does not duplicate the reply when a tool segment splits two messages", async () => {
    setupWebComponent({
      "agent-id": "empty_tool_segment_between_messages",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("yes pls");
    await userEvent.keyboard("{Enter}");

    const preTool = page.getByText("Logging your complaint now…", {
      exact: true,
    });
    const reply = page.getByText(
      "Is there anything else I can help you with today?",
      { exact: true }
    );
    await expect.element(preTool).toBeInTheDocument();
    await expect.element(reply).toBeInTheDocument();
    expect(preTool.elements()).toHaveLength(1);
    expect(reply.elements()).toHaveLength(1);
  });

  it("keeps both replies around a tool call finalized once each", async () => {
    setupWebComponent({
      "agent-id": "messages_around_tool_call",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("When are you available?");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByText("Completed", { exact: true }))
      .toBeInTheDocument();

    const preTool = page.getByText("Let me check that for you.", {
      exact: true,
    });
    const postTool = page.getByText("Tomorrow at 10am is available.", {
      exact: true,
    });
    await expect.element(preTool).toBeInTheDocument();
    await expect.element(postTool).toBeInTheDocument();
    expect(preTool.elements()).toHaveLength(1);
    expect(postTool.elements()).toHaveLength(1);
  });

  it("does not duplicate an agent response streamed before a tool call", async () => {
    setupWebComponent({
      "agent-id": "response_before_stream_tool",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Record a bug");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(
        page.getByText(
          "The bug has been recorded successfully. Is there anything else you would like me to help you with?"
        )
      )
      .toBeInTheDocument();

    const preToolMessage = page.getByText("Recording that for you now…", {
      exact: true,
    });
    await expect.element(preToolMessage).toBeInTheDocument();
    expect(preToolMessage.elements()).toHaveLength(1);
  });

  it("does not duplicate a pre-tool response resent after the tool call", async () => {
    setupWebComponent({
      "agent-id": "tool_call_response_resend",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("What are your Wednesday hours?");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByText("The agent ended the conversation"))
      .toBeInTheDocument();

    const replyText =
      "I don't have specific Wednesday hours to check against - the website is the most reliable spot to confirm that.";
    await expect
      .poll(() => page.getByText(replyText, { exact: true }).elements().length)
      .toBe(1);

    const postToolReply = page.getByText(
      "I've noted that down. In the meantime, the website will have the full weekly schedule for you.",
      { exact: true }
    );
    await expect.element(postToolReply).toBeInTheDocument();
    expect(postToolReply.elements()).toHaveLength(1);
  });

  it("keeps separate responses with identical text", async () => {
    setupWebComponent({
      "agent-id": "same_text_distinct_responses",
      variant: "compact",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Repeat yourself");
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => page.getByText("Okay.", { exact: true }).elements().length)
      .toBe(2);
  });

  it("renders a final agent message received after a tool stream stops", async () => {
    setupWebComponent({
      "agent-id": "final_message_after_tool",
      variant: "compact",
      "show-agent-status": "true",
    });

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Yes");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByText("The agent ended the conversation"))
      .toBeInTheDocument();

    const finalMessage = page.getByText(
      "Thank you for your feedback. Have a great day!",
      { exact: true }
    );
    await expect.element(finalMessage).toBeInTheDocument();
    expect(finalMessage.elements()).toHaveLength(1);

    const completed = page.getByText("Completed", { exact: true });
    await expect.element(completed).toBeInTheDocument();
    expect(completed.elements()).toHaveLength(1);
  });

  it("renders the first streamed reply when the configured first message is interrupted", async () => {
    setupWebComponent({
      "agent-id": "streamed_first_reply",
      variant: "compact",
    });

    await expect.element(page.getByText("Agent response")).toBeInTheDocument();

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Hello");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByText("First streamed reply"))
      .toBeInTheDocument();
  });

  it("renders a reply that matches the streamed configured first message", async () => {
    setupWebComponent({
      "agent-id": "streamed_first_message",
      variant: "compact",
    });

    const firstMessage = page.getByText("Agent response");
    await expect.element(firstMessage).toBeInTheDocument();

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Hello");
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => firstMessage.elements().length).toBe(2);
  });

  it("handles a streamed configured first message with a final response", async () => {
    setupWebComponent({
      "agent-id": "streamed_first_message_with_final",
      variant: "compact",
    });

    const firstMessage = page.getByText("Agent response");
    await expect.element(firstMessage).toBeInTheDocument();

    const textInput = page.getByRole("textbox", {
      name: "Text message input",
    });
    await textInput.fill("Hello");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByText("Production streamed reply"))
      .toBeInTheDocument();
    expect(firstMessage.elements()).toHaveLength(1);
  });

  it.each(Variants)(
    "$0 expandable variant should go through a happy path (text-only)",
    async variant => {
      setupWebComponent({
        "agent-id": "text_only",
        variant,
      });

      const messageButton = page.getByRole("button", { name: "Message" });
      await messageButton.click();

      await expect.element(page.getByText("Test terms")).toBeInTheDocument();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      // Displayed first message
      await expect
        .element(page.getByText("Agent response"))
        .toBeInTheDocument();

      // Text input
      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Text message");
      await userEvent.keyboard("{Enter}");
      await expect.element(page.getByText("Text message")).toBeInTheDocument();

      // Established connection
      await expect.element(page.getByText("Connecting")).toBeInTheDocument();
      await expect
        .element(page.getByText("Chatting with AI agent"))
        .toBeInTheDocument();

      const endChatButton = page.getByRole("button", {
        name: "End chat",
        exact: true,
      });
      await expect.element(endChatButton).toBeVisible();
      await expect
        .element(page.getByRole("tooltip", { name: "End chat" }))
        .toBeInTheDocument();

      // Received another agent message
      await expect
        .element(page.getByText("Another agent response"))
        .toBeInTheDocument();

      // Agent closed the connection
      await expect
        .element(page.getByText("The agent ended the conversation"))
        .toBeInTheDocument();
      await expect.element(page.getByText("ID")).toBeInTheDocument();
    }
  );

  describe("first message for voice-capable agents", () => {
    afterEach(() => {
      localStorage.removeItem("xi:convai-widget-last-used-language");
    });

    it("shows the first message before a text conversation starts", async () => {
      setupWebComponent({ "agent-id": "text_and_voice", variant: "compact" });

      await expect
        .element(page.getByText("Welcome message"))
        .toBeInTheDocument();
    });

    it("shows the first message rich content before a text conversation starts", async () => {
      // The buttons belong to the first message, so a greeting offering choices
      // must not render without them.
      setupWebComponent({
        "agent-id": "text_and_voice_rich_content",
        variant: "compact",
      });

      await expect
        .element(page.getByText("Welcome message"))
        .toBeInTheDocument();
      await expect
        .element(page.getByRole("button", { name: "Track my order" }))
        .toBeInTheDocument();
    });

    it("updates first message buttons when the language changes", async () => {
      setupWebComponent({
        "agent-id": "localized",
        variant: "compact",
        "text-input": "true",
        "default-expanded": "true",
      });

      await expect
        .element(page.getByRole("button", { name: "Track my order" }))
        .toBeInTheDocument();

      await page.getByRole("combobox", { name: "Change language" }).click();
      await page.getByRole("option", { name: "Español" }).click();

      await expect
        .element(page.getByRole("button", { name: "Rastrear mi pedido" }))
        .toBeInTheDocument();
      await expect
        .element(page.getByRole("button", { name: "Track my order" }))
        .not.toBeInTheDocument();
    });

    it("keeps a single first message when the user starts a text chat", async () => {
      setupWebComponent({ "agent-id": "text_and_voice", variant: "compact" });

      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Text message");
      await userEvent.keyboard("{Enter}");

      await expect.element(page.getByText("Text message")).toBeInTheDocument();
      await expect
        .element(page.getByText("Another agent response"))
        .toBeInTheDocument();

      // The server sends the first message too, but it arrives after the user's
      // opening message, so the conversation drops it in favour of the locally
      // rendered one rather than showing it twice or out of order.
      const welcome = page.getByText("Welcome message");
      await expect.element(welcome).toBeInTheDocument();
      expect(welcome.elements()).toHaveLength(1);
    });

    it("does not duplicate the first message when the user starts a call", async () => {
      setupWebComponent({ "agent-id": "text_and_voice", variant: "compact" });

      // The locally rendered preview has to give way to the server-sent first
      // message once the conversation starts in voice mode.
      await expect
        .element(page.getByText("Welcome message"))
        .toBeInTheDocument();

      await page.getByRole("button", { name: "Start a call" }).click();

      await expect
        .element(page.getByText("Another agent response"))
        .toBeInTheDocument();

      const welcome = page.getByText("Welcome message");
      await expect.element(welcome).toBeInTheDocument();
      expect(welcome.elements()).toHaveLength(1);
    });
  });

  it("switches between voice and text mode with the segmented toggle", async () => {
    setupWebComponent({ "agent-id": "mode_toggle", variant: "full" });
    await page.getByRole("button", { name: "Start a call" }).click();
    await expect.element(page.getByText("Agent response")).toBeInTheDocument();

    const voice = page.getByRole("button", { name: "Voice" });
    const textButton = page.getByRole("button", { name: "Text", exact: true });
    await expect.element(voice).toHaveAttribute("aria-pressed", "true");
    await expect.element(textButton).toHaveAttribute("aria-pressed", "false");

    await textButton.click();

    await expect.element(textButton).toHaveAttribute("aria-pressed", "true");
    await expect
      .element(page.getByText("Switched to text mode"))
      .toBeInTheDocument();

    await page.getByRole("button", { name: "End", exact: true }).click();
    await page.getByRole("button", { name: "Start a call" }).click();

    await expect.element(voice).toHaveAttribute("aria-pressed", "true");
    await expect.element(textButton).toHaveAttribute("aria-pressed", "false");
  });

  describe("first message rich content in a voice call", () => {
    it("shows the buttons below the first message", async () => {
      setupWebComponent({ "agent-id": "voice_rich_content", variant: "full" });

      const button = page.getByRole("button", { name: "Track my order" });
      await expect.element(button).not.toBeInTheDocument();

      await page.getByRole("button", { name: "Start a call" }).click();

      const welcome = page.getByText("Welcome message");
      await expect.element(welcome).toBeInTheDocument();
      await expect.element(button).toBeInTheDocument();
      expect(
        welcome.element().compareDocumentPosition(button.element()) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });
  });

  it.each(Variants)(
    "$0 variant should show last message when agent calls end_call",
    async variant => {
      setupWebComponent({
        "agent-id": "end_call_test",
        transcript: "true",
        "text-input": "true",
        variant,
      });

      const messageButton = page.getByRole("button", { name: "Message" });
      await messageButton.click();

      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Bye");
      await userEvent.keyboard("{Enter}");

      await expect.element(page.getByText("Bye")).toBeInTheDocument();

      await expect
        .element(page.getByText("Goodbye! Have a great day!"))
        .toBeInTheDocument();

      await expect
        .element(page.getByText("The agent ended the conversation"))
        .toBeInTheDocument();
    }
  );

  it.each(Variants)("$0 variant should handle errors", async variant => {
    setupWebComponent({ "agent-id": "basic", variant });

    const startButton = page.getByRole("button", { name: "Start a call" });
    await startButton.click();

    const acceptButton = page.getByRole("button", { name: "Accept" });
    await acceptButton.click();

    const endButton = page.getByRole("button", { name: "End" });
    await endButton.click();

    await expect.element(startButton).toBeInTheDocument();
  });

  it.each(Variants)(
    "$0 expandable variant should handle errors",
    async variant => {
      setupWebComponent({
        "agent-id": "fail",
        transcript: "true",
        "text-input": "true",
        variant,
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      // Received transcript
      await expect
        .element(page.getByText("Agent response"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("User transcript"))
        .toBeInTheDocument();

      // Displayed error
      await expect
        .element(page.getByText("An error occurred"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Please try again in a moment."))
        .toBeInTheDocument();
      await expect.element(page.getByText("ID")).toBeInTheDocument();
      await expect
        .element(page.getByText("Test reason"))
        .not.toBeInTheDocument();
      await expect.element(startButton).toBeInTheDocument();
    }
  );

  it("should show a failure and its conversation ID in the error dialog", async () => {
    setupWebComponent({ "agent-id": "fail" });

    await page.getByRole("button", { name: "Start a call" }).click();
    await page.getByRole("button", { name: "Accept" }).click();

    await expect
      .element(page.getByText("An error occurred"))
      .toBeInTheDocument();
    await expect
      .element(page.getByText("Please try again in a moment."))
      .toBeInTheDocument();
    await expect.element(page.getByText("ID:")).toBeInTheDocument();
    await expect
      .element(page.getByRole("button", { name: "Copy ID" }))
      .toBeInTheDocument();
  });

  describe("microphone errors", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    function refuseMicrophone(name: string, message = "Permission denied") {
      const cause = new DOMException(message, name);
      vi.spyOn(navigator.mediaDevices, "getUserMedia").mockRejectedValue(cause);
      vi.spyOn(console, "error").mockImplementation(() => {});
      return cause;
    }

    async function startCall() {
      await page.getByRole("button", { name: "Start a call" }).click();
      await page.getByRole("button", { name: "Accept" }).click();
    }

    it.each([
      [
        "NotAllowedError",
        "Microphone access is blocked",
        "Allow microphone access in your browser settings, then try again.",
      ],
      [
        "NotFoundError",
        "No microphone found",
        "Connect a microphone, then try again.",
      ],
      [
        "NotReadableError",
        "Can't access your microphone",
        "Make sure no other app is using it, then try again.",
      ],
    ])(
      "should explain a %s instead of showing the raw reason",
      async (name, title, description) => {
        const cause = refuseMicrophone(name);
        setupWebComponent({
          "agent-id": "basic",
          transcript: "true",
          "text-input": "true",
        });

        await startCall();

        await expect.element(page.getByText(title)).toBeInTheDocument();
        await expect.element(page.getByText(description)).toBeInTheDocument();
        await expect
          .element(page.getByText("An error occurred"))
          .not.toBeInTheDocument();
        await expect
          .element(page.getByText("Permission denied"))
          .not.toBeInTheDocument();
        expect(console.error).toHaveBeenCalledWith(
          "[ConversationalAI] Could not start a conversation:",
          cause
        );
      }
    );

    it("should explain a blocked microphone in the error dialog", async () => {
      refuseMicrophone("NotAllowedError");
      setupWebComponent({ "agent-id": "basic" });

      await startCall();

      await expect
        .element(page.getByText("Microphone access is blocked"))
        .toBeInTheDocument();
      await expect
        .element(
          page.getByText(
            "Allow microphone access in your browser settings, then try again."
          )
        )
        .toBeInTheDocument();
      // No conversation was started, so there is no ID to copy.
      await expect
        .element(page.getByRole("button", { name: "Copy ID" }))
        .not.toBeInTheDocument();

      await page.getByRole("button", { name: "Close" }).click();
      await expect
        .element(page.getByText("Microphone access is blocked"))
        .not.toBeInTheDocument();
    });

    it("should not quote an earlier conversation's ID", async () => {
      setupWebComponent({
        "agent-id": "basic",
        transcript: "true",
        "text-input": "true",
      });

      await startCall();
      await expect.element(page.getByText("Listening")).toBeInTheDocument();
      await page.getByRole("button", { name: "End", exact: true }).click();
      await expect
        .element(page.getByText("You ended the conversation"))
        .toBeInTheDocument();

      refuseMicrophone("NotAllowedError");
      await page.getByRole("button", { name: "Start a call" }).click();

      const title = page.getByText("Microphone access is blocked");
      await expect.element(title).toBeInTheDocument();
      expect(title.element().parentElement?.textContent).not.toContain("ID:");
    });

    it("should not show the raw reason of a start failure it cannot explain", async () => {
      refuseMicrophone("AbortError", "The operation was aborted");
      setupWebComponent({
        "agent-id": "basic",
        transcript: "true",
        "text-input": "true",
      });

      await startCall();

      await expect
        .element(page.getByText("An error occurred"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Please try again in a moment."))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("The operation was aborted"))
        .not.toBeInTheDocument();
    });
  });

  describe("connection and server failures", () => {
    async function startCall(
      agentId:
        | "unreachable"
        | "start_refused"
        | "limit_reached"
        | "connection_lost"
        | "time_limit"
    ) {
      setupWebComponent({
        "agent-id": agentId,
        transcript: "true",
        "text-input": "true",
      });
      await page.getByRole("button", { name: "Start a call" }).click();
      await page.getByRole("button", { name: "Accept" }).click();
    }

    it("should say when the connection could not be made", async () => {
      await startCall("unreachable");

      const title = page.getByText("Couldn't connect");
      await expect.element(title).toBeInTheDocument();
      await expect
        .element(
          page.getByText("Check your internet connection, then try again.")
        )
        .toBeInTheDocument();
      expect(title.element().parentElement?.textContent).not.toContain("ID:");
    });

    it("should not show the server's reason for refusing to start", async () => {
      await startCall("start_refused");

      const title = page.getByText("An error occurred");
      await expect.element(title).toBeInTheDocument();
      await expect
        .element(page.getByText("Please try again in a moment."))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Invalid configuration"))
        .not.toBeInTheDocument();
      expect(title.element().parentElement?.textContent).not.toContain("ID:");
    });

    it("should show the server's reason when it is worded for the visitor", async () => {
      await startCall("limit_reached");

      await expect
        .element(page.getByText("An error occurred"))
        .toBeInTheDocument();
      await expect
        .element(
          page.getByText("This agent has reached its daily conversation limit.")
        )
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Please try again in a moment."))
        .not.toBeInTheDocument();
    });

    it("should say when the connection was lost", async () => {
      await startCall("connection_lost");

      await expect
        .element(page.getByText("The connection was lost"))
        .toBeInTheDocument();
      await expect
        .element(
          page.getByText("Check your internet connection, then try again.")
        )
        .toBeInTheDocument();
      await expect.element(page.getByText("ID:")).toBeInTheDocument();
      await expect
        .element(page.getByText("An error occurred"))
        .not.toBeInTheDocument();
    });

    it("should say when the conversation reached its time limit", async () => {
      await startCall("time_limit");

      await expect
        .element(page.getByText("This conversation reached its time limit"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Start a new conversation to continue."))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("An error occurred"))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByText("Max call duration exceeded"))
        .not.toBeInTheDocument();
    });
  });

  describe("guardrails", () => {
    const title = "The agent can't help with this topic";
    const description = "Start a new conversation to continue.";

    async function startCall() {
      await page.getByRole("button", { name: "Start a call" }).click();
      await page.getByRole("button", { name: "Accept" }).click();
    }

    it.each([
      ["the close reason", "guardrail"],
      ["the client event", "guardrail_event"],
    ] as const)(
      "should explain a conversation stopped by a guardrail, as told by %s",
      async (_source, agentId) => {
        setupWebComponent({
          "agent-id": agentId,
          transcript: "true",
          "text-input": "true",
        });

        await startCall();

        await expect.element(page.getByText(title)).toBeInTheDocument();
        await expect.element(page.getByText(description)).toBeInTheDocument();
        await expect.element(page.getByText("ID:")).toBeInTheDocument();
        await expect
          .element(page.getByText("An error occurred"))
          .not.toBeInTheDocument();
        await expect
          .element(page.getByText("guardrail was triggered"))
          .not.toBeInTheDocument();
        await expect
          .element(page.getByText("The agent ended the conversation"))
          .not.toBeInTheDocument();
      }
    );

    it("should leave out the conversation ID where endings do not show it", async () => {
      setupWebComponent({
        "agent-id": "guardrail",
        transcript: "true",
        "text-input": "true",
        "show-conversation-id": "false",
      });

      await startCall();

      const note = page.getByText(title);
      await expect.element(note).toBeInTheDocument();
      expect(note.element().parentElement?.textContent).not.toContain("ID:");
    });

    it("should explain a guardrail stop in the error dialog", async () => {
      setupWebComponent({ "agent-id": "guardrail" });

      await startCall();

      await expect.element(page.getByText(title)).toBeInTheDocument();
      await expect.element(page.getByText(description)).toBeInTheDocument();
      await expect
        .element(page.getByText("An error occurred"))
        .not.toBeInTheDocument();

      await page.getByRole("button", { name: "Close" }).click();
      await expect.element(page.getByText(title)).not.toBeInTheDocument();
    });
  });

  describe("concurrency wait queue", () => {
    it("shows the waiting status and blocks sending while queued", async () => {
      setupWebComponent({
        "agent-id": "queued",
        transcript: "true",
        "text-input": "true",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      await expect
        .element(page.getByText("Waiting for an available agent"))
        .toBeInTheDocument();

      // The typing indicator stays hidden while queued.
      await expect
        .element(page.getByText("Agent is typing ..."))
        .not.toBeInTheDocument();

      // Sending is blocked while held in the queue.
      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Queued message");
      await expect
        .element(page.getByRole("button", { name: "Send", exact: true }))
        .toBeDisabled();
      await userEvent.keyboard("{Enter}");
      await expect
        .element(page.getByText("Queued message"))
        .not.toBeInTheDocument();

      // Hanging up while queued goes through the regular disconnect flow.
      const endButton = page.getByRole("button", { name: "End", exact: true });
      await endButton.click();
      await expect
        .element(page.getByText("You ended the conversation"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Waiting for an available agent"))
        .not.toBeInTheDocument();

      // No residual gating: a new conversation can start from the textarea.
      await textInput.fill("New text message");
      await userEvent.keyboard("{Enter}");
      await expect
        .element(page.getByText("New text message"))
        .toBeInTheDocument();
    });

    it("disables rich-content buttons and drops bridged sends while queued", async () => {
      const widget = setupWebComponent({
        "agent-id": "queued",
        transcript: "true",
        "text-input": "true",
        "allow-events": "true",
        "default-expanded": "true",
      });

      // Start via the textarea so the conversation is text-only and rich
      // content renders.
      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Hello");
      await userEvent.keyboard("{Enter}");
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      await expect
        .element(page.getByText("Waiting for an available agent"))
        .toBeInTheDocument();

      // Rich-content buttons received while queued render disabled.
      await expect
        .element(page.getByRole("button", { name: "Quick reply" }))
        .toBeDisabled();

      // Programmatic sends via the event bridge are dropped while queued.
      widget.dispatchEvent(
        new CustomEvent("elevenlabs-agent:user-message", {
          detail: { message: "Bridged message" },
        })
      );
      await expect
        .element(page.getByText("Bridged message"))
        .not.toBeInTheDocument();
    });

    it("shows the full waiting message on the avatar overlay", async () => {
      // The expanded sheet without a transcript shows the avatar overlay,
      // which renders the full waiting copy.
      setupWebComponent({ "agent-id": "queued_overlay" });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      await expect
        .element(page.getByText("All agents are busy right now"))
        .toBeInTheDocument();
    });

    it("keeps the waiting status inside the full trigger", async () => {
      // Regression: the long waiting copy must size the trigger, not get
      // clipped at the card edge.
      setupWebComponent({ "agent-id": "queued", variant: "full" });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      const label = page.getByText("Waiting for an available agent");
      await expect.element(label).toBeInTheDocument();

      const labelElement = label.element() as HTMLElement;
      // The full copy is visible, not ellipsized...
      expect(labelElement.scrollWidth).toBeLessThanOrEqual(
        labelElement.clientWidth + 1
      );
      // ...and the label stays within the trigger card.
      const card = labelElement.closest(".rounded-sheet")!;
      const labelRect = labelElement.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      expect(labelRect.right).toBeLessThanOrEqual(cardRect.right);
      expect(labelRect.left).toBeGreaterThanOrEqual(cardRect.left);
    });

    it("returns to the regular flow when admitted from the queue", async () => {
      setupWebComponent({
        "agent-id": "queue_admit",
        transcript: "true",
        "text-input": "true",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      await expect
        .element(page.getByText("Waiting for an available agent"))
        .toBeInTheDocument();

      // Admitted: the waiting status clears and the agent responds.
      await expect
        .element(page.getByText("Queue cleared response"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Waiting for an available agent"))
        .not.toBeInTheDocument();

      // Sending works again.
      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Hello after queue");
      await userEvent.keyboard("{Enter}");
      await expect
        .element(page.getByText("Hello after queue"))
        .toBeInTheDocument();
    });

    it("does not bring the greeting back when a call times out in the queue", async () => {
      setupWebComponent({
        "agent-id": "queue_timeout_greeting",
        variant: "compact",
      });
      const greeting = page.getByText("Welcome message");
      const quickReply = page.getByRole("button", { name: "Track my order" });
      await expect.element(greeting).toBeInTheDocument();
      await expect.element(quickReply).toBeInTheDocument();

      await page.getByRole("button", { name: "Start a call" }).click();

      await expect
        .element(
          page.getByText("All agents are still busy. Please try again later.")
        )
        .toBeInTheDocument();
      await expect.element(greeting).not.toBeInTheDocument();
      await expect.element(quickReply).not.toBeInTheDocument();
    });

    it("keeps the greeting the visitor replied to when a chat times out in the queue", async () => {
      setupWebComponent({
        "agent-id": "queue_timeout_greeting",
        variant: "compact",
      });
      await page
        .getByRole("textbox", { name: "Text message input" })
        .fill("Where is my order?");
      await userEvent.keyboard("{Enter}");

      await expect
        .element(
          page.getByText("All agents are still busy. Please try again later.")
        )
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Welcome message"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Where is my order?"))
        .toBeInTheDocument();
    });

    it("shows a friendly message when the queue wait times out", async () => {
      setupWebComponent({
        "agent-id": "queue_timeout",
        transcript: "true",
        "text-input": "true",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      await expect
        .element(page.getByText("Waiting for an available agent"))
        .toBeInTheDocument();

      // Friendly copy instead of the raw close reason or error styling.
      await expect
        .element(
          page.getByText("All agents are still busy. Please try again later.")
        )
        .toBeInTheDocument();
      await expect
        .element(page.getByText("An error occurred"))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByText("too many concurrent connections"))
        .not.toBeInTheDocument();
      await expect.element(startButton).toBeInTheDocument();
    });
  });

  describe("expansion events", () => {
    it.each(["document", "widget"])(
      "should expand and collapse widget when elevenlabs-agent:expand event is dispatched (%s)",
      async source => {
        const widget = setupWebComponent({
          "agent-id": "basic",
          "text-input": "true",
          variant: "compact",
        });
        const sourceElement = source === "document" ? document : widget;

        // Initially, the widget should not be expanded
        await expect
          .element(page.getByRole("button", { name: "Start a call" }))
          .toBeInTheDocument();

        // Dispatch expand event
        const expandEvent = new CustomEvent("elevenlabs-agent:expand", {
          detail: { action: "expand" },
          bubbles: true,
          composed: true,
        });
        sourceElement.dispatchEvent(expandEvent);

        // The widget should now be expanded (Sheet should be visible)
        // We can check for the presence of the text input which is only visible when expanded
        await expect
          .element(page.getByRole("textbox", { name: "Text message input" }))
          .toBeInTheDocument();

        // Now collapse it
        const collapseEvent = new CustomEvent("elevenlabs-agent:expand", {
          detail: { action: "collapse" },
          bubbles: true,
          composed: true,
        });
        sourceElement.dispatchEvent(collapseEvent);

        // The text input should no longer be visible
        await expect
          .element(page.getByRole("textbox", { name: "Text message input" }))
          .not.toBeInTheDocument();
      }
    );

    it.each(["document", "widget"])(
      "should toggle widget when elevenlabs-agent:expand event is dispatched with toggle action (%s)",
      async source => {
        const widget = setupWebComponent({
          "agent-id": "basic",
          transcript: "true",
          "text-input": "true",
          variant: "compact",
        });
        const sourceElement = source === "document" ? document : widget;

        // Initially collapsed
        await expect
          .element(page.getByRole("button", { name: "Start a call" }))
          .toBeInTheDocument();

        // First toggle - should expand
        const toggleEvent1 = new CustomEvent("elevenlabs-agent:expand", {
          detail: { action: "toggle" },
          bubbles: true,
          composed: true,
        });
        sourceElement.dispatchEvent(toggleEvent1);

        // Should be expanded now
        await expect
          .element(page.getByRole("textbox", { name: "Text message input" }))
          .toBeInTheDocument();

        // Second toggle - should collapse
        const toggleEvent2 = new CustomEvent("elevenlabs-agent:expand", {
          detail: { action: "toggle" },
          bubbles: true,
          composed: true,
        });
        sourceElement.dispatchEvent(toggleEvent2);

        // Should be collapsed now
        await expect
          .element(page.getByRole("textbox", { name: "Text message input" }))
          .not.toBeInTheDocument();
      }
    );

    it.each(["document", "widget"])(
      "should not expand widget when it's not expandable (no transcript or text input) (%s)",
      async source => {
        const widget = setupWebComponent({
          "agent-id": "basic",
          variant: "compact",
          // No transcript or text-input enabled
        });
        const sourceElement = source === "document" ? document : widget;

        // Dispatch expand event
        const expandEvent = new CustomEvent("elevenlabs-agent:expand", {
          detail: { action: "expand" },
          bubbles: true,
          composed: true,
        });
        sourceElement.dispatchEvent(expandEvent);

        // Widget should remain in its original state (not expanded)
        // The text input should not be present since the widget is not expandable
        await expect
          .element(page.getByRole("textbox", { name: "Text message input" }))
          .not.toBeInTheDocument();
      }
    );
  });

  describe("mobile size", () => {
    it("should open fullscreen with a close button before a transcript exists", async () => {
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
      });
      await expect
        .element(page.getByRole("button", { name: "Start a call" }))
        .toBeInTheDocument();

      document.dispatchEvent(
        new CustomEvent("elevenlabs-agent:expand", {
          detail: { action: "expand" },
          bubbles: true,
          composed: true,
        })
      );

      // The sheet's close button sits before the covered trigger's
      const closeButtons = page.getByRole("button", {
        name: "Collapse",
        exact: true,
      });
      await expect.poll(() => closeButtons.elements().length).toBe(2);
      await expect
        .element(page.getByRole("button", { name: "Collapse widget" }))
        .not.toBeInTheDocument();

      await closeButtons.first().click();
      await expect.poll(() => closeButtons.elements().length).toBe(0);
    });

    it("should keep the resize toggle when mobile fullscreen is off", async () => {
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        "default-expanded": "true",
        "mobile-fullscreen": "false",
      });

      await page.getByRole("button", { name: "Expand widget" }).click();
      await expect
        .element(page.getByRole("button", { name: "Collapse widget" }))
        .toBeVisible();
    });

    it("should use custom text contents for the resize toggle", async () => {
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        "default-expanded": "true",
        "mobile-fullscreen": "false",
        "text-contents": JSON.stringify({
          expand_widget: "Agrandir le widget",
          collapse_widget: "Réduire le widget",
        }),
      });

      await page.getByRole("button", { name: "Agrandir le widget" }).click();
      await expect
        .element(page.getByRole("button", { name: "Réduire le widget" }))
        .toBeVisible();
    });
  });

  describe("page layout", () => {
    const sheetVariant = (widget: HTMLElement) =>
      widget.shadowRoot?.querySelector(".sheet")?.getAttribute("data-variant");
    const speechPane = (widget: HTMLElement) =>
      widget.shadowRoot?.querySelector('[data-pane="speech"]');

    afterEach(() => page.viewport(414, 896));

    it("should show the call pane beside the chat on desktop", async () => {
      await page.viewport(1280, 800);
      // The agent turns chat off, but a page always shows it
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        dismissible: "true",
        layout: "page",
      });

      await expect.poll(() => sheetVariant(widget)).toBe("page");
      await expect.poll(() => !!speechPane(widget)).toBe(true);
      await expect
        .element(page.getByRole("textbox", { name: "Text message input" }))
        .toBeVisible();
      await expect
        .element(page.getByRole("button", { name: "Expand widget" }))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole("button", { name: "Dismiss" }))
        .not.toBeInTheDocument();
    });

    it("should show only the chat on mobile", async () => {
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        layout: "page",
      });

      await expect
        .element(page.getByRole("textbox", { name: "Text message input" }))
        .toBeVisible();
      expect(speechPane(widget)).toBeFalsy();
    });

    it("should leave out the call pane for text-only agents", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        "override-text-only": "true",
        layout: "page",
      });

      await expect.poll(() => sheetVariant(widget)).toBe("page");
      expect(speechPane(widget)).toBeFalsy();
    });

    it("should leave call controls to the call pane", async () => {
      await page.viewport(1280, 800);
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        layout: "page",
      });

      const startCall = page.getByRole("button", { name: "Start a call" });
      await expect.element(startCall).toBeVisible();
      expect(startCall.elements()).toHaveLength(1);
    });

    it("should say a text chat beside the call pane is with an AI agent", async () => {
      await page.viewport(1280, 800);
      setupWebComponent({
        "agent-id": "text_and_voice",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        layout: "page",
      });

      const input = page.getByRole("textbox", { name: "Text message input" });
      await input.fill("Hi there");
      await userEvent.keyboard("{Enter}");

      await expect
        .element(page.getByText("Chatting with AI Agent"))
        .toBeVisible();
    });

    it("should confirm ending a call over the whole page", async () => {
      await page.viewport(1280, 800);
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        "end-confirmation": "true",
        layout: "page",
      });

      await page.getByRole("button", { name: "Start a call" }).click();
      await page.getByRole("button", { name: "Accept" }).click();
      await page.getByRole("button", { name: "End", exact: true }).click();
      await page.getByRole("button", { name: "End call" }).click();

      await expect
        .element(page.getByRole("button", { name: "Start a call" }))
        .toBeVisible();
    });

    it("should float as usual for an unknown layout", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "always-expanded": "true",
        layout: "sidebar",
      });

      await expect.poll(() => sheetVariant(widget)).toBe("compact");
      expect(speechPane(widget)).toBeFalsy();
    });
  });

  describe("side panel layout", () => {
    const sheetVariant = (widget: HTMLElement) =>
      widget.shadowRoot?.querySelector(".sheet")?.getAttribute("data-variant");
    // Repeats until the widget has loaded and is listening
    const openPanel = (widget: HTMLElement) =>
      expect
        .poll(() => {
          document.dispatchEvent(
            new CustomEvent("elevenlabs-agent:expand", {
              detail: { action: "expand" },
            })
          );
          return sheetVariant(widget);
        })
        .toBe("panel");
    const textInput = () =>
      page.getByRole("textbox", { name: "Text message input" });

    afterEach(() => page.viewport(414, 896));

    it("should open as a panel on desktop and close from its header", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        layout: "side-panel",
      });
      await openPanel(widget);
      await expect.element(textInput()).toBeVisible();

      await page.getByRole("button", { name: "Collapse", exact: true }).click();
      await expect.element(textInput()).not.toBeInTheDocument();
    });

    it("should go fullscreen on mobile", async () => {
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        layout: "side-panel",
        "default-expanded": "true",
      });

      await expect.poll(() => sheetVariant(widget)).toBe("fullscreen");
    });

    it("should close with Escape", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        layout: "side-panel",
      });

      await openPanel(widget);
      await expect.element(textInput()).toBeVisible();
      await userEvent.keyboard("{Escape}");
      await expect.element(textInput()).not.toBeInTheDocument();
    });

    it("should leave Escape to the terms dialog over it", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        layout: "side-panel",
      });

      await openPanel(widget);
      await page.getByRole("button", { name: "Start a call" }).click();
      await expect.element(page.getByText("Test terms")).toBeVisible();
      await userEvent.keyboard("{Escape}");
      // Longer than the panel's slide out
      await new Promise(resolve => setTimeout(resolve, 400));

      await expect.element(page.getByText("Test terms")).toBeVisible();
      expect(
        widget.shadowRoot?.querySelector(".sheet")?.getAttribute("data-shown")
      ).toBe("true");
    });

    it("should leave Escape to the end confirmation over it", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        layout: "side-panel",
        "end-confirmation": "true",
      });

      await openPanel(widget);
      await page.getByRole("button", { name: "Start a call" }).click();
      await page.getByRole("button", { name: "Accept" }).click();
      await page.getByRole("button", { name: "End", exact: true }).click();
      const confirm = page.getByRole("button", { name: "End call" });
      await expect.element(confirm).toBeVisible();
      await userEvent.keyboard("{Escape}");

      await expect.element(confirm).not.toBeInTheDocument();
      await expect.element(textInput()).toBeVisible();
    });
  });

  describe("default size", () => {
    const sheetVariant = (widget: HTMLElement) =>
      widget.shadowRoot?.querySelector(".sheet")?.getAttribute("data-variant");

    afterEach(() => page.viewport(414, 896));

    it("should open at the expanded size on desktop", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "always-expanded": "true",
        "default-size": "expanded",
      });

      await expect.poll(() => sheetVariant(widget)).toBe("expanded");
    });

    it("should open fullscreen on mobile even when always expanded", async () => {
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "always-expanded": "true",
        "default-size": "expanded",
      });

      await expect.poll(() => sheetVariant(widget)).toBe("fullscreen");
    });

    it("should fall back to compact for an unknown size", async () => {
      await page.viewport(1280, 800);
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        transcript: "true",
        "always-expanded": "true",
        "default-size": "huge",
      });

      await expect.poll(() => sheetVariant(widget)).toBe("compact");
    });
  });

  describe("launcher colors", () => {
    const launcher = (widget: HTMLElement) =>
      getComputedStyle(widget.shadowRoot!.querySelector(".launcher")!);
    const sheet = (widget: HTMLElement) =>
      getComputedStyle(widget.shadowRoot!.querySelector(".sheet")!);

    it("should color the launcher apart from the sheet", async () => {
      const widget = setupWebComponent({
        "agent-id": "launcher_colors",
        variant: "compact",
        "default-expanded": "true",
      });

      await expect
        .poll(() => widget.shadowRoot?.querySelector(".sheet"))
        .toBeTruthy();
      expect(launcher(widget).backgroundColor).toBe("rgb(0, 0, 0)");
      expect(launcher(widget).color).toBe("rgb(255, 255, 255)");
      expect(sheet(widget).backgroundColor).toBe("rgb(255, 255, 255)");
      expect(sheet(widget).color).toBe("rgb(0, 0, 0)");
      expect(launcher(widget).getPropertyValue("--el-accent")).toBe("#ffffff");
      expect(sheet(widget).getPropertyValue("--el-accent")).toBe("#000000");
    });

    it("should fall back to the base colors", async () => {
      const widget = setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
      });

      await expect
        .poll(() => widget.shadowRoot?.querySelector(".launcher"))
        .toBeTruthy();
      expect(launcher(widget).backgroundColor).toBe("rgb(255, 255, 255)");
      expect(launcher(widget).color).toBe("rgb(0, 0, 0)");
      expect(launcher(widget).getPropertyValue("--el-accent")).toBe("#000000");
    });
  });

  it("should keep the launcher orb when the sheet closes", async () => {
    const widget = setupWebComponent({
      "agent-id": "basic",
      variant: "compact",
      transcript: "true",
      "default-expanded": "true",
    });
    const launcherCanvas = () =>
      Array.from(widget.shadowRoot!.querySelectorAll("canvas")).find(
        canvas => !canvas.closest(".sheet")
      );

    await expect.poll(launcherCanvas).toBeTruthy();
    const canvas = launcherCanvas();
    await page
      .getByRole("button", { name: "Collapse", exact: true })
      .first()
      .click();

    await expect
      .poll(() => widget.shadowRoot?.querySelector(".sheet"))
      .toBeNull();
    expect(launcherCanvas()).toBe(canvas);
  });

  describe("markdown rendering", () => {
    beforeEach(() => {
      setupWebComponent({
        "agent-id": "markdown",
        variant: "compact",
        "default-expanded": "true",
      });
    });

    it("should render headings", async () => {
      const heading = page.getByRole("heading", { name: "Heading 1" });
      await expect.element(heading).toBeInTheDocument();
    });

    it("should render text formatting (bold, italic)", async () => {
      const boldText = page.getByText("bold");
      await expect.element(boldText).toBeInTheDocument();
      await expect.element(boldText).toHaveClass("font-medium");

      const italicText = page.getByText("italic");
      await expect.element(italicText).toBeInTheDocument();
    });

    it("should render lists", async () => {
      // Verify unordered list items
      await expect.element(page.getByText("List item 1")).toBeInTheDocument();
      await expect.element(page.getByText("List item 2")).toBeInTheDocument();

      // Verify ordered list items
      await expect
        .element(page.getByText("Ordered item 1"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Ordered item 2"))
        .toBeInTheDocument();
    });

    it("should render code blocks and inline code", async () => {
      const inlineCode = page.getByText("inline code");
      await expect.element(inlineCode).toBeInTheDocument();

      const codeBlock = page.getByText("const codeBlock = true;");
      await expect.element(codeBlock).toBeInTheDocument();
    });

    it("should render links", async () => {
      const link = page.getByRole("link", { name: "Link text" });
      await expect.element(link).toBeInTheDocument();
      await expect
        .element(link)
        .toHaveAttribute("href", "https://example.com/");
    });

    it("should render images", async () => {
      const image = page.getByRole("img", { name: "Alt text" });
      await expect.element(image).toBeInTheDocument();
    });

    it("should render blockquotes", async () => {
      await expect
        .element(page.getByText("Blockquote text"))
        .toBeInTheDocument();
    });

    it("should render tables", async () => {
      // Verify table headers
      await expect.element(page.getByText("Header 1")).toBeInTheDocument();
      await expect.element(page.getByText("Header 2")).toBeInTheDocument();

      // Verify table cells
      await expect.element(page.getByText("Cell 1")).toBeInTheDocument();
      await expect.element(page.getByText("Cell 2")).toBeInTheDocument();
    });
  });

  describe("right-to-left text", () => {
    beforeEach(() => {
      setupWebComponent({
        "agent-id": "markdown_rtl",
        variant: "compact",
        "default-expanded": "true",
      });
    });

    it("should lay out markdown from the start side of an Arabic reply", async () => {
      const listItem = page.getByText("النقطة الأولى");
      await expect.element(listItem).toBeInTheDocument();

      const list = listItem.element().closest("ul")!;
      expect(getComputedStyle(list).marginRight).toBe("16px");
      expect(getComputedStyle(list).marginLeft).toBe("0px");

      const quote = page
        .getByText("ملاحظة: الرسوم غير مستردة.")
        .element()
        .closest("blockquote")!;
      expect(getComputedStyle(quote).borderRightWidth).toBe("4px");
      expect(getComputedStyle(quote).borderLeftWidth).toBe("0px");
      expect(getComputedStyle(quote).paddingRight).toBe("16px");

      const header = page.getByText("الخدمة").element().closest("th")!;
      expect(getComputedStyle(header).textAlign).toBe("start");
    });

    it("should lay out typed text in the direction of its language", async () => {
      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });

      await textInput.fill("مرحبا، كيف حالك؟");
      expect(getComputedStyle(textInput.element()).direction).toBe("rtl");

      await textInput.fill("Hello, how are you?");
      expect(getComputedStyle(textInput.element()).direction).toBe("ltr");
    });
  });

  describe("markdown link allowlist", () => {
    it("should render links from bare text-only agent responses", async () => {
      setupWebComponent({
        "agent-id": "markdown_agent_response",
        variant: "compact",
      });

      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Text message");
      await userEvent.keyboard("{Enter}");

      const link = page.getByRole("link", { name: "setup guide" });
      await expect.element(link).toBeInTheDocument();
      await expect
        .element(link)
        .toHaveAttribute("href", "https://example.com/setup");
    });

    it("should allow widget domain by default when config omits allowlist", async () => {
      setupWebComponent({
        "agent-id": "markdown_default_domain",
        variant: "compact",
        "default-expanded": "true",
      });

      await expect
        .element(page.getByRole("link", { name: "Relative link" }))
        .toBeInTheDocument();
    });

    it("should deny links when markdown_link_allowed_hosts is empty", async () => {
      setupWebComponent({
        "agent-id": "markdown_no_links",
        variant: "compact",
        "default-expanded": "true",
      });

      await expect
        .element(page.getByText("No links should be clickable:"))
        .toBeInTheDocument();
      await expect.element(page.getByText("Link text")).toBeInTheDocument();
      await expect
        .element(page.getByRole("link", { name: "Link text" }))
        .not.toBeInTheDocument();
    });

    it("should allow only whitelisted domains", async () => {
      setupWebComponent({
        "agent-id": "markdown_domain_allowlist",
        variant: "compact",
        "default-expanded": "true",
      });

      const allowedHttps = page.getByRole("link", {
        name: "Allowed https link",
      });
      await expect.element(allowedHttps).toBeInTheDocument();
      await expect
        .element(allowedHttps)
        .toHaveAttribute("href", "https://example.com/allowed");

      const allowedHttp = page.getByRole("link", { name: "Allowed http link" });
      await expect.element(allowedHttp).toBeInTheDocument();
      await expect
        .element(allowedHttp)
        .toHaveAttribute("href", "http://example.com/http-allowed");

      await expect.element(page.getByText("Blocked link")).toBeInTheDocument();
      await expect
        .element(page.getByRole("link", { name: "Blocked link" }))
        .not.toBeInTheDocument();
    });
  });

  describe("audio alignment", () => {
    it("reveals voice transcripts as the agent speaks", async () => {
      setupWebComponent({ "agent-id": "aligned_voice", variant: "compact" });

      await page.getByRole("button", { name: "Start a call" }).click();

      // The first chunk says "Sure, " and plays for 1.5s
      await expect
        .element(page.getByText("Sure,", { exact: true }))
        .toBeInTheDocument();
      expect(page.getByText(/booking/).query()).toBeNull();

      await expect
        .element(page.getByText("Sure, booking it now."), { timeout: 3000 })
        .toBeInTheDocument();
    });

    it("shows the full message at once when sync is turned off", async () => {
      setupWebComponent({
        "agent-id": "aligned_voice",
        variant: "compact",
        "transcript-speech-sync": "false",
      });

      await page.getByRole("button", { name: "Start a call" }).click();

      // Before the 1.5s first chunk finishes playing
      await expect
        .element(page.getByText("Sure, booking it now."), { timeout: 1000 })
        .toBeInTheDocument();
    });
  });

  describe("voice typing indicator", () => {
    it("shows typing dots after the user's voice turn", async () => {
      setupWebComponent({
        "agent-id": "basic",
        transcript: "true",
        variant: "compact",
      });

      await page.getByRole("button", { name: "Start a call" }).click();
      await page.getByRole("button", { name: "Accept" }).click();

      // The mock ends on a user transcript with no reply
      await expect
        .element(page.getByText("User transcript"))
        .toBeInTheDocument();
      await expect
        .element(page.getByRole("status"), { timeout: 3000 })
        .toHaveTextContent("Thinking...");
    });
  });

  describe("strip audio tags", () => {
    it("should not strip audio tags from text messages even when strip_audio_tags config is true", async () => {
      setupWebComponent({
        "agent-id": "audio_tags_strip",
        variant: "compact",
      });

      // Text messages (isText: true) should preserve tags — stripping only applies to voice transcripts
      await expect.element(page.getByText(/\[happy\]/)).toBeInTheDocument();
    });

    it("should strip audio tags from the locally rendered first message of a voice-capable agent", async () => {
      // first_message is written for TTS, so the local copy has to strip tags
      // even though it renders as a text bubble.
      setupWebComponent({
        "agent-id": "text_and_voice_audio_tags",
        variant: "compact",
      });

      await expect
        .element(page.getByText("Hello there! How can I help you today?"))
        .toBeInTheDocument();
      await expect.element(page.getByText(/\[happy\]/)).not.toBeInTheDocument();
    });

    it("should not strip audio tags when strip_audio_tags config is false", async () => {
      setupWebComponent({
        "agent-id": "audio_tags_no_strip",
        variant: "compact",
      });

      // Tags should be visible when stripping is disabled
      await expect.element(page.getByText(/\[happy\]/)).toBeInTheDocument();
    });

    it("should strip audio tags from voice transcripts when strip_audio_tags is true", async () => {
      setupWebComponent({
        "agent-id": "audio_tags_voice_strip",
        transcript: "true",
        variant: "compact",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      await expect
        .element(page.getByText("Hello there! How can I help you today?"))
        .toBeInTheDocument();
      await expect.element(page.getByText(/\[happy\]/)).not.toBeInTheDocument();
    });

    it("should style audio tags in voice transcripts when strip_audio_tags is false", async () => {
      setupWebComponent({
        "agent-id": "audio_tags_voice_style",
        transcript: "true",
        variant: "compact",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      const happyTag = page.getByText("[happy]");
      await expect.element(happyTag).toBeInTheDocument();
      await expect
        .element(happyTag.element().closest("[data-audio-tag]") as HTMLElement)
        .toBeInTheDocument();
    });

    it("should render markdown in voice transcripts", async () => {
      setupWebComponent({
        "agent-id": "voice_markdown",
        transcript: "true",
        variant: "compact",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      const boldText = page.getByText("bold");
      await expect.element(boldText).toBeInTheDocument();
      await expect.element(boldText).toHaveClass("font-medium");

      const link = page.getByRole("link", { name: "link" });
      await expect.element(link).toBeInTheDocument();
      await expect
        .element(link)
        .toHaveAttribute("href", "https://example.com/");

      const happyTag = page.getByText("[happy]");
      await expect.element(happyTag).toBeInTheDocument();
      await expect
        .element(happyTag.element().closest("[data-audio-tag]") as HTMLElement)
        .toBeInTheDocument();

      // Audio tags inside code must stay literal, not become styled pills
      const codeTag = page.getByText("[sad]");
      await expect.element(codeTag).toBeInTheDocument();
      expect(codeTag.element().closest("[data-audio-tag]")).toBeNull();
    });

    it("should not style the blocked-link indicator as an audio tag", async () => {
      setupWebComponent({
        "agent-id": "voice_markdown_blocked_link",
        transcript: "true",
        variant: "compact",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      // Real audio tags are still styled
      const happyTag = page.getByText("[happy]");
      await expect.element(happyTag).toBeInTheDocument();
      await expect
        .element(happyTag.element().closest("[data-audio-tag]") as HTMLElement)
        .toBeInTheDocument();

      // rehype-harden appends " [blocked]" to disallowed links; it must stay a
      // plain indicator rather than becoming a tag pill
      const blocked = page.getByText("[blocked]");
      await expect.element(blocked).toBeInTheDocument();
      expect(blocked.element().closest("[data-audio-tag]")).toBeNull();
      await expect
        .element(page.getByRole("link", { name: "Evil link" }))
        .not.toBeInTheDocument();
    });
  });

  describe("dismissable behavior", () => {
    it("should not show dismiss button by default (opt-in)", async () => {
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
      });

      await expect
        .element(page.getByRole("button", { name: "Start a call" }))
        .toBeVisible();
      await expect
        .element(page.getByRole("button", { name: "Dismiss" }))
        .not.toBeInTheDocument();
    });

    it.each(Variants)(
      "$0 variant should allow dismiss and restore via orb",
      async variant => {
        setupWebComponent({
          "agent-id": "basic",
          variant,
          dismissible: "true",
        });

        const startButton = page.getByRole("button", { name: "Start a call" });
        const dismissButton = page.getByRole("button", { name: "Dismiss" });

        // Widget and dismiss button should be visible
        await expect.element(startButton).toBeVisible();
        await expect.element(dismissButton).toBeVisible();

        // Dismiss the widget
        await dismissButton.click();

        // Widget should be hidden, orb should appear
        await expect.element(startButton).not.toBeInTheDocument();
        const orbButton = page.getByRole("button", { name: "Open chat" });
        await expect.element(orbButton).toBeVisible();

        // Click orb to restore widget
        await orbButton.click();

        // Widget should be restored
        await expect.element(startButton).toBeVisible();
        await expect.element(dismissButton).toBeVisible();
      }
    );

    it("should hide dismiss button during active call and show after ending", async () => {
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        dismissible: "true",
        transcript: "true",
      });

      const dismissButton = page.getByRole("button", { name: "Dismiss" });
      await expect.element(dismissButton).toBeVisible();

      // Start a call
      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      // Dismiss button should be hidden during active call
      await expect.element(dismissButton).not.toBeInTheDocument();

      // End the call
      const endButton = page.getByRole("button", { name: "End", exact: true });
      await endButton.click();

      // Dismiss button should reappear
      await expect.element(dismissButton).toBeVisible();
    });

    it("should dismiss expandable widget completely", async () => {
      // Fullscreen on mobile covers the trigger's dismiss button
      setupWebComponent({
        "agent-id": "basic",
        variant: "compact",
        dismissible: "true",
        transcript: "true",
        "text-input": "true",
        "default-expanded": "true",
        "mobile-fullscreen": "false",
      });

      // Verify expandable elements are visible
      await expect
        .element(page.getByRole("textbox", { name: "Text message input" }))
        .toBeInTheDocument();

      // Dismiss the widget
      const dismissButton = page.getByRole("button", { name: "Dismiss" });
      await dismissButton.click();

      // All widget elements should be hidden
      await expect
        .element(page.getByRole("button", { name: "Start a call" }))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole("textbox", { name: "Text message input" }))
        .not.toBeInTheDocument();

      // Orb should be visible
      await expect
        .element(page.getByRole("button", { name: "Open chat" }))
        .toBeVisible();
    });
  });

  describe("language auto-select", () => {
    afterEach(() => {
      localStorage.removeItem("xi:convai-widget-last-used-language");
      vi.restoreAllMocks();
    });

    it("should auto-select browser language on first visit", async () => {
      vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-FR", "en"]);

      setupWebComponent({
        "agent-id": "localized",
        variant: "compact",
        "text-input": "true",
        "default-expanded": "true",
      });

      // Sheet header language trigger shows the language name
      const langButton = page.getByRole("combobox", {
        name: "Change language",
      });
      await expect.element(langButton).toHaveTextContent("Français");
    });

    it("should auto-select last-used language over browser language", async () => {
      vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-FR", "en"]);
      localStorage.setItem("xi:convai-widget-last-used-language", "es");

      setupWebComponent({
        "agent-id": "localized",
        variant: "compact",
        "text-input": "true",
        "default-expanded": "true",
      });

      const langButton = page.getByRole("combobox", {
        name: "Change language",
      });
      await expect.element(langButton).toHaveTextContent("Español");
      await expect
        .element(page.getByRole("button", { name: "Rastrear mi pedido" }))
        .toBeInTheDocument();
    });
  });

  describe("show-conversation-id", () => {
    it.each(Variants)(
      "%s variant should NOT show conversation ID after disconnect when show-conversation-id is false",
      async variant => {
        setupWebComponent({
          "agent-id": "text_only",
          variant,
          "show-conversation-id": "false",
        });

        const messageButton = page.getByRole("button", {
          name: "Message",
        });
        await messageButton.click();

        await expect.element(page.getByText("Test terms")).toBeInTheDocument();
        const acceptButton = page.getByRole("button", { name: "Accept" });
        await acceptButton.click();

        await expect
          .element(page.getByText("Agent response"))
          .toBeInTheDocument();

        const textInput = page.getByRole("textbox", {
          name: "Text message input",
        });
        await textInput.fill("Text message");
        await userEvent.keyboard("{Enter}");

        await expect
          .element(page.getByText("The agent ended the conversation"))
          .toBeInTheDocument();
        await expect.element(page.getByText("ID")).not.toBeInTheDocument();
      }
    );

    it("should still show conversation ID in error messages when show-conversation-id is false", async () => {
      setupWebComponent({
        "agent-id": "fail",
        variant: "compact",
        transcript: "true",
        "text-input": "true",
        "show-conversation-id": "false",
      });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("trigger error");
      await userEvent.keyboard("{Enter}");

      await expect
        .element(page.getByText("An error occurred"))
        .toBeInTheDocument();
      await expect.element(page.getByText("ID")).toBeInTheDocument();
    });
  });

  describe("agent status", () => {
    it("should render inline tool status when show-agent-status is enabled", async () => {
      setupWebComponent({
        "agent-id": "tool_call",
        variant: "compact",
        "show-agent-status": "true",
      });

      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Run tool");
      await userEvent.keyboard("{Enter}");

      // Tool status is rendered inline with the associated agent message.
      await expect
        .element(page.getByText("Tool completed successfully"))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Completed", { exact: true }))
        .toBeInTheDocument();
      await expect
        .element(page.getByText("Working..."))
        .not.toBeInTheDocument();
    });

    it("should NOT show tool status when show-agent-status is disabled", async () => {
      setupWebComponent({
        "agent-id": "tool_call",
        variant: "compact",
        "show-agent-status": "false",
      });

      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Run tool");
      await userEvent.keyboard("{Enter}");

      // Tool status should NOT appear
      await expect
        .element(page.getByText("Working..."))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByText("Completed", { exact: true }))
        .not.toBeInTheDocument();

      // But the agent response should still appear
      await expect
        .element(page.getByText("Tool completed successfully"))
        .toBeInTheDocument();
    });

    it("should keep completed status visible after disconnect", async () => {
      setupWebComponent({
        "agent-id": "tool_call",
        variant: "compact",
        "show-agent-status": "true",
      });

      const textInput = page.getByRole("textbox", {
        name: "Text message input",
      });
      await textInput.fill("Run tool");
      await userEvent.keyboard("{Enter}");

      await expect
        .element(page.getByText("Completed", { exact: true }))
        .toBeInTheDocument();

      const endButton = page.getByRole("button", {
        name: "End chat",
        exact: true,
      });
      await endButton.click();

      // Completed status remains visible for historical messages.
      await expect
        .element(page.getByText("Completed", { exact: true }))
        .toBeInTheDocument();
    });
  });

  describe("user-id", () => {
    beforeEach(() => {
      // Clear localStorage before each test to ensure clean slate
      localStorage.clear();
    });

    beforeAll(() => {
      // Mock FingerprintJS for tests
      vi.mock("@fingerprintjs/fingerprintjs", () => ({
        default: {
          load: vi.fn().mockResolvedValue({
            get: vi.fn().mockResolvedValue({
              visitorId: "test-fingerprint-id-123",
            }),
          }),
        },
      }));
    });

    it.each(Variants)(
      "$0 variant should create new user-id in local storage after accepting terms",
      async variant => {
        // Verify localStorage is empty at the beginning
        const STORAGE_KEY = "elevenlabs_convai_user_id";
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

        setupWebComponent({ "agent-id": "basic", variant });

        const startButton = page.getByRole("button", { name: "Start a call" });
        await startButton.click();

        await expect.element(page.getByText("Test terms")).toBeInTheDocument();
        const acceptButton = page.getByRole("button", { name: "Accept" });
        await acceptButton.click();

        // Verify user-id has been set in localStorage
        const userId = localStorage.getItem(STORAGE_KEY);
        expect(userId).not.toBeNull();
        expect(userId).toBeTruthy();
      }
    );

    it.each(Variants)(
      "$0 variant should NOT set localStorage when user-id attribute is provided",
      async variant => {
        const STORAGE_KEY = "elevenlabs_convai_user_id";
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

        setupWebComponent({
          "agent-id": "basic",
          variant,
          "user-id": "explicit-user-123",
        });

        const startButton = page.getByRole("button", { name: "Start a call" });
        await startButton.click();

        await expect.element(page.getByText("Test terms")).toBeInTheDocument();
        const acceptButton = page.getByRole("button", { name: "Accept" });
        await acceptButton.click();

        // Verify localStorage was NOT modified
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
      }
    );

    it.each(Variants)(
      "$0 variant should reuse existing user-id from localStorage",
      async variant => {
        const STORAGE_KEY = "elevenlabs_convai_user_id";
        const existingUserId = "pre-existing-uuid-456";
        localStorage.setItem(STORAGE_KEY, existingUserId);

        setupWebComponent({ "agent-id": "basic", variant });

        const startButton = page.getByRole("button", { name: "Start a call" });
        await startButton.click();

        await expect.element(page.getByText("Test terms")).toBeInTheDocument();
        const acceptButton = page.getByRole("button", { name: "Accept" });
        await acceptButton.click();

        // Verify the same user-id is still in localStorage (not replaced)
        const userId = localStorage.getItem(STORAGE_KEY);
        expect(userId).toBe(existingUserId);
      }
    );

    it("should fallback to random UUID when FingerprintJS fails and conversation is still created", async () => {
      const STORAGE_KEY = "elevenlabs_convai_user_id";

      // Set up FingerprintJS to fail
      const originalFingerprint = await import("@fingerprintjs/fingerprintjs");
      const FingerprintJS = originalFingerprint.default;
      const originalLoad = FingerprintJS.load;

      // Override to throw error
      FingerprintJS.load = async () => {
        throw new Error("FingerprintJS intentionally failed for test");
      };

      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

      setupWebComponent({ "agent-id": "basic", variant: "compact" });

      const startButton = page.getByRole("button", { name: "Start a call" });
      await startButton.click();

      await expect.element(page.getByText("Test terms")).toBeInTheDocument();
      const acceptButton = page.getByRole("button", { name: "Accept" });
      await acceptButton.click();

      const userId = localStorage.getItem(STORAGE_KEY);
      expect(userId).not.toBeNull();
      expect(userId).toBeTruthy();

      const endButton = page.getByRole("button", { name: "End", exact: true });
      await expect.element(endButton).toBeInTheDocument();

      // Restore original function
      FingerprintJS.load = originalLoad;
    });
  });

  describe("terms kill switch", () => {
    it("should not show terms modal when top-level terms are null even if language presets are set", async () => {
      setupWebComponent({
        "agent-id": "terms_disabled_with_stale_presets",
        variant: "compact",
      });

      // The mocked agent has `default_expanded: true`, so the widget opens
      // the chat directly without a "Start a call" button. If the kill
      // switch works, no terms modal blocks the conversation and the
      // agent's first message renders.
      await expect
        .element(page.getByText("Stale preset terms"))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole("button", { name: "Accept" }))
        .not.toBeInTheDocument();

      await expect
        .element(page.getByText("Agent response"))
        .toBeInTheDocument();
    });
  });
});
