/* Auto-generated from AsyncAPI
 * Role: client
 * DO NOT EDIT MANUALLY
 */

export interface UserAudio {
  user_audio_chunk: string;
}

export interface Pong {
  type: "pong";
  event_id: number;
}

export interface UserMessage {
  type: "user_message";
  text?: string;
  rich_content_id?: string;
}

export interface UserActivity {
  type: "user_activity";
}

export interface UserFeedback {
  type: "feedback";
  event_id: number;
  score: ScoreOneOf_0 | null;
}

export type ScoreOneOf_0 = "like" | "dislike";

export interface ClientToolResult {
  type: "client_tool_result";
  tool_call_id: string;
  result: string;
  is_error: boolean;
}

export interface McpToolApprovalResult {
  type: "mcp_tool_approval_result";
  tool_call_id: string;
  is_approved: boolean;
}

export interface ContextualUpdate {
  type: "contextual_update";
  text: string;
  context_id?: string;
}

export interface ConversationInitiation {
  type: "conversation_initiation_client_data";
  conversation_config_override?: ConversationConfigOverride;
  custom_llm_extra_body?: Record<string, any>;
  dynamic_variables?: Record<string, any>;
  user_id?: string;
  source_info?: SourceInfo;
  tool_mock_config?: ToolMockConfig;
  branch_id?: string;
  environment?: string;
  starting_workflow_node_id?: string;
  procedure_ids?: string[];
  start_procedure_ids?: string[];
}

export interface ConversationConfigOverride {
  agent?: ConversationConfigOverrideAgent;
  asr?: ConversationConfigOverrideAsr;
  tts?: ConversationConfigOverrideTts;
  conversation?: ConversationConfigOverrideConversation;
  turn?: ConversationConfigOverrideTurn;
}

export interface ConversationConfigOverrideAgent {
  first_message?: string;
  language?: ConversationConfigOverrideAgentLanguage;
  max_conversation_duration_message?: string;
  prompt?: ConversationConfigOverrideAgentPrompt;
  native_mcp_server_ids?: string[];
}

export type ConversationConfigOverrideAgentLanguage =
  | "en"
  | "ja"
  | "zh"
  | "de"
  | "hi"
  | "fr"
  | "ko"
  | "pt"
  | "pt-br"
  | "it"
  | "es"
  | "id"
  | "nl"
  | "tr"
  | "pl"
  | "sv"
  | "bg"
  | "ro"
  | "ar"
  | "cs"
  | "el"
  | "fi"
  | "ms"
  | "da"
  | "ta"
  | "uk"
  | "ru"
  | "hu"
  | "hr"
  | "sk"
  | "no"
  | "vi"
  | "tl"
  | "af"
  | "hy"
  | "as"
  | "az"
  | "be"
  | "bn"
  | "bs"
  | "ca"
  | "et"
  | "gl"
  | "ka"
  | "gu"
  | "ha"
  | "he"
  | "is"
  | "ga"
  | "jv"
  | "kn"
  | "kk"
  | "ky"
  | "lv"
  | "lt"
  | "lb"
  | "mk"
  | "ml"
  | "mr"
  | "ne"
  | "ps"
  | "fa"
  | "pa"
  | "sr"
  | "sd"
  | "sl"
  | "so"
  | "sw"
  | "te"
  | "th"
  | "ur"
  | "cy";

export interface ConversationConfigOverrideAgentPrompt {
  prompt?: string;
  llm?: string;
  reasoning_effort?: ConversationConfigOverrideAgentPromptReasoningEffort;
  tool_ids?: string[];
  tool_ids_strict?: boolean;
  native_mcp_server_ids?: string[];
  knowledge_base?: ConversationConfigOverrideAgentPromptKnowledgeBaseItem[];
}

export type ConversationConfigOverrideAgentPromptReasoningEffort =
  | "none"
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "max";

export interface ConversationConfigOverrideAgentPromptKnowledgeBaseItem {
  type: ConversationConfigOverrideAgentPromptKnowledgeBaseItemType;
  name: string;
  id: string;
  usage_mode?: ConversationConfigOverrideAgentPromptKnowledgeBaseItemUsageMode;
}

export type ConversationConfigOverrideAgentPromptKnowledgeBaseItemType =
  | "file"
  | "url"
  | "text"
  | "folder";

export type ConversationConfigOverrideAgentPromptKnowledgeBaseItemUsageMode =
  | "prompt"
  | "auto";

export interface ConversationConfigOverrideAsr {
  keywords?: string[];
}

export interface ConversationConfigOverrideTts {
  voice_id?: string;
  model_id?: ConversationConfigOverrideTtsModelId;
  stability?: number;
  speed?: number;
  similarity_boost?: number;
  clone_strength?: number;
  gain_db?: number;
  pronunciation_dictionary_locators?: ConversationConfigOverrideTtsPronunciationDictionaryLocatorsItem[];
  supported_voices?: ConversationConfigOverrideTtsSupportedVoicesItem[];
}

export type ConversationConfigOverrideTtsModelId =
  | "eleven_turbo_v2"
  | "eleven_turbo_v2_5"
  | "eleven_flash_v2"
  | "eleven_flash_v2_5"
  | "eleven_multilingual_v2"
  | "eleven_v3_conversational"
  | "eleven_v4"
  | "eleven_v4_turbo";

export interface ConversationConfigOverrideTtsPronunciationDictionaryLocatorsItem {
  pronunciation_dictionary_id: string;
  version_id: string;
}

export interface ConversationConfigOverrideTtsSupportedVoicesItem {
  label: string;
  voice_id: string;
  description?: string;
  language?: string;
  model_family?: ConversationConfigOverrideTtsSupportedVoicesItemModelFamily;
  optimize_streaming_latency?: ConversationConfigOverrideTtsSupportedVoicesItemOptimizeStreamingLatency;
  stability?: number;
  speed?: number;
  similarity_boost?: number;
  clone_strength?: number;
  gain_db?: number;
}

export type ConversationConfigOverrideTtsSupportedVoicesItemModelFamily =
  | "turbo"
  | "flash"
  | "multilingual"
  | "v3_conversational"
  | "v4"
  | "v4_turbo";

export type ConversationConfigOverrideTtsSupportedVoicesItemOptimizeStreamingLatency =
  0 | 1 | 2 | 3 | 4;

export interface ConversationConfigOverrideConversation {
  text_only?: boolean;
  max_duration_seconds?: number;
  client_events?: ConversationConfigOverrideConversationClientEventsItem[];
}

export type ConversationConfigOverrideConversationClientEventsItem =
  | "audio"
  | "agent_response"
  | "agent_response_correction"
  | "agent_response_metadata"
  | "agent_chat_response_part"
  | "agent_reasoning_response_part"
  | "interruption"
  | "user_transcript"
  | "tentative_user_transcript"
  | "conversation_initiation_metadata"
  | "conversation_history"
  | "client_tool_call"
  | "rich_content"
  | "agent_tool_request"
  | "agent_tool_response"
  | "agent_tool_response_full_payload"
  | "mcp_tool_call"
  | "mcp_connection_status"
  | "vad_score"
  | "ping"
  | "context_usage"
  | "agent_speaker"
  | "asr_initiation_metadata"
  | "guardrail_triggered"
  | "conversation_ended"
  | "internal_turn_probability"
  | "internal_tentative_agent_response"
  | "agent_typing"
  | "external_agent_connected"
  | "external_agent_disconnected";

export interface ConversationConfigOverrideTurn {
  soft_timeout_config?: ConversationConfigOverrideTurnSoftTimeoutConfig;
  noisy_environment_message?: string;
}

export interface ConversationConfigOverrideTurnSoftTimeoutConfig {
  message?: string;
  additional_soft_timeout_messages?: string[];
}

export interface SourceInfo {
  source?: string;
  version?: string;
}

export interface ToolMockConfig {
  mocking_strategy?: ToolMockConfigMockingStrategy;
  mocked_tool_names?: string[];
  fallback_strategy?: ToolMockConfigFallbackStrategy;
}

export type ToolMockConfigMockingStrategy = "none" | "all" | "selected";

export type ToolMockConfigFallbackStrategy = "raise_error" | "call_real_tool";

export interface MultimodalMessage {
  type: "multimodal_message";
  text?: ReservedText;
  file?: File;
  files?: File[];
}

export interface ReservedText {
  type: "user_message";
  text?: string;
  rich_content_id?: string;
}

export interface File {
  type: "file_input";
  file_id: string;
}

export interface Audio {
  type: "audio";
  audio_event: AudioEvent;
}

export interface AudioEvent {
  audio_base_64: string;
  event_id: number;
  alignment?: AudioEventAlignment;
}

export interface AudioEventAlignment {
  chars: string[];
  char_start_times_ms: number[];
  char_durations_ms: number[];
}

export interface UserTranscript {
  type: "user_transcript";
  user_transcription_event: UserTranscriptionEvent;
}

export interface UserTranscriptionEvent {
  user_transcript: string;
  event_id: number;
}

export interface TentativeUserTranscript {
  type: "tentative_user_transcript";
  tentative_user_transcription_event: TentativeUserTranscriptionEvent;
}

export interface TentativeUserTranscriptionEvent {
  user_transcript: string;
  event_id: number;
}

export interface AgentResponse {
  type: "agent_response";
  agent_response_event: AgentResponseEvent;
}

export interface AgentResponseEvent {
  agent_response: string;
  event_id: number;
  response_id?: string;
  attachments?: AgentResponseAttachment[];
}

export interface AgentResponseAttachment {
  url: string;
  name: string;
  mime_type?: string | null;
}

export interface AgentResponseCorrection {
  type: "agent_response_correction";
  agent_response_correction_event: AgentResponseCorrectionEvent;
}

export interface AgentResponseCorrectionEvent {
  original_agent_response: string;
  corrected_agent_response: string;
  event_id: number;
  response_id?: string;
}

export interface AgentResponseMetadata {
  type: "agent_response_metadata";
  agent_response_metadata_event: AgentResponseMetadataEvent;
}

export interface AgentResponseMetadataEvent {
  metadata: Record<string, any>;
  event_id: number;
}

export interface AgentChatResponsePart {
  type: "agent_chat_response_part";
  text_response_part: TextResponsePart;
}

export interface TextResponsePart {
  text: string;
  type: TextResponsePartType;
  event_id: number;
  response_id?: string;
}

export type TextResponsePartType = "start" | "delta" | "stop";

/**
 * @experimental
 */
export interface AgentReasoningResponsePart {
  type: "agent_reasoning_response_part";
  reasoning_response_part: ReasoningResponsePart;
}

/**
 * @experimental
 */
export interface ReasoningResponsePart {
  text: string;
  type: ReasoningResponsePartType;
  event_id: string;
}

/**
 * @experimental
 */
export type ReasoningResponsePartType = "start" | "delta" | "stop";

export interface Interruption {
  type: "interruption";
  interruption_event: InterruptionEvent;
}

export interface InterruptionEvent {
  event_id: number;
}

export interface ConversationMetadata {
  type: "conversation_initiation_metadata";
  conversation_initiation_metadata_event: ConversationInitiationMetadataEvent;
}

export interface ConversationInitiationMetadataEvent {
  conversation_id: string;
  agent_output_audio_format: ConversationInitiationMetadataEventAgentOutputAudioFormat;
  user_input_audio_format: ConversationInitiationMetadataEventUserInputAudioFormat;
  persistent_session_token?: string;
}

export type ConversationInitiationMetadataEventAgentOutputAudioFormat =
  | "pcm_8000"
  | "pcm_16000"
  | "pcm_22050"
  | "pcm_24000"
  | "pcm_44100"
  | "pcm_48000"
  | "ulaw_8000";

export type ConversationInitiationMetadataEventUserInputAudioFormat =
  | "pcm_8000"
  | "pcm_16000"
  | "pcm_22050"
  | "pcm_24000"
  | "pcm_44100"
  | "pcm_48000"
  | "ulaw_8000";

export interface ConversationHistory {
  type: "conversation_history";
  conversation_history_event: ConversationHistoryEvent;
}

export interface ConversationHistoryEvent {
  conversation_id: string;
  rows: ConversationHistoryEventRowsItem[];
  truncated?: boolean;
}

export interface ConversationHistoryEventRowsItem {
  index: number;
  role: ConversationHistoryEventRowsItemRole;
  text: string;
  timestamp_unix_secs: number;
  rich_content?: ConversationHistoryEventRowsItemRichContent;
}

export type ConversationHistoryEventRowsItemRole = "user" | "agent";

export interface ConversationHistoryEventRowsItemRichContent {
  rich_content_id: string;
  component: string;
  props: Record<string, any>;
}

export interface ClientToolCallMessage {
  type: "client_tool_call";
  client_tool_call: ClientToolCall;
}

export interface ClientToolCall {
  tool_name: string;
  tool_call_id: string;
  parameters: Record<string, any>;
  event_id: number;
}

/**
 * @experimental
 */
export interface RichContentMessage {
  type: "rich_content";
  rich_content: RichContent;
}

/**
 * @experimental
 */
export interface RichContent {
  rich_content_id: string;
  component: string;
  props: Record<string, any>;
  event_id: number;
}

export interface AgentToolRequestMessage {
  type: "agent_tool_request";
  agent_tool_request: AgentToolRequest;
}

export interface AgentToolRequest {
  tool_name: string;
  tool_call_id: string;
  tool_type: string;
  event_id: number;
}

export interface AgentToolResponseMessage {
  type: "agent_tool_response";
  agent_tool_response: AgentToolResponse;
}

export interface AgentToolResponse {
  tool_name: string;
  tool_call_id: string;
  tool_type: string;
  is_error: boolean;
  is_called: boolean;
  event_id: number;
}

export interface AgentToolResponseFullPayloadMessage {
  type: "agent_tool_response_full_payload";
  agent_tool_response_full_payload: AgentToolResponseFullPayload;
}

export interface AgentToolResponseFullPayload {
  tool_name: string;
  tool_call_id: string;
  tool_type: string;
  is_error: boolean;
  is_blocked?: boolean;
  is_called: boolean;
  event_id: number;
  full_tool_result: string;
  truncated?: boolean;
}

export interface McpToolCall {
  type: "mcp_tool_call";
  mcp_tool_call:
    | McpToolCallOneOf_0
    | McpToolCallOneOf_1
    | McpToolCallOneOf_2
    | McpToolCallOneOf_3;
}

export interface McpToolCallOneOf_0 {
  service_id: string;
  tool_call_id: string;
  tool_name: string;
  tool_description?: string;
  parameters: Record<string, any>;
  timestamp: string;
  state: "loading";
}

export interface McpToolCallOneOf_1 {
  service_id: string;
  tool_call_id: string;
  tool_name: string;
  tool_description?: string;
  parameters: Record<string, any>;
  timestamp: string;
  state: "awaiting_approval";
  approval_timeout_secs: number;
}

export interface McpToolCallOneOf_2 {
  service_id: string;
  tool_call_id: string;
  tool_name: string;
  tool_description?: string;
  parameters: Record<string, any>;
  timestamp: string;
  state: "success";
  result: Record<string, any>[];
}

export interface McpToolCallOneOf_3 {
  service_id: string;
  tool_call_id: string;
  tool_name: string;
  tool_description?: string;
  parameters: Record<string, any>;
  timestamp: string;
  state: "failure";
  error_message: string;
}

export interface McpConnectionStatusMessage {
  type: "mcp_connection_status";
  mcp_connection_status: McpConnectionStatus;
}

export interface McpConnectionStatus {
  integrations: McpConnectionStatusIntegrationsItem[];
}

export interface McpConnectionStatusIntegrationsItem {
  integration_id: string;
  integration_type: McpConnectionStatusIntegrationsItemIntegrationType;
  is_connected: boolean;
  tool_count: number;
}

export type McpConnectionStatusIntegrationsItemIntegrationType =
  | "mcp_server"
  | "mcp_integration";

export interface VadScore {
  type: "vad_score";
  vad_score_event: VadScoreEvent;
}

export interface VadScoreEvent {
  vad_score: number;
}

export interface Ping {
  type: "ping";
  ping_event: PingEvent;
}

export interface PingEvent {
  event_id: number;
  ping_ms?: number | null;
}

export interface ContextUsage {
  type: "context_usage";
  context_usage_event: ContextUsageEvent;
}

export interface ContextUsageEvent {
  event_id: number;
  model: string;
  context_tokens: number;
  context_limit_tokens: number;
}

export interface AgentSpeaker {
  type: "agent_speaker";
  agent_speaker_event: AgentSpeakerEvent;
}

export interface AgentSpeakerEvent {
  voice_id: string;
  event_id: number;
}

export interface AsrInitiationMetadata {
  type: "asr_initiation_metadata";
  asr_initiation_metadata_event: Record<string, any>;
}

export interface GuardrailTriggered {
  type: "guardrail_triggered";
}

export interface ConversationEnded {
  type: "conversation_ended";
  conversation_ended_event: ConversationEndedEvent;
}

export interface ConversationEndedEvent {
  reason: ConversationEndedEventReason;
}

export type ConversationEndedEventReason = "max_duration_exceeded";

export interface InternalTurnProbability {
  type: "internal_turn_probability";
  turn_probability_internal_event: TurnProbabilityInternalEvent;
}

export interface TurnProbabilityInternalEvent {
  turn_probability: number;
}

export interface InternalTentativeAgentResponse {
  type: "internal_tentative_agent_response";
  tentative_agent_response_internal_event: TentativeAgentResponseInternalEvent;
}

export interface TentativeAgentResponseInternalEvent {
  tentative_agent_response: string;
}

export interface AgentTyping {
  type: "agent_typing";
  agent_typing_event: AgentTypingEvent;
}

export interface AgentTypingEvent {
  is_typing: boolean;
  duration_ms?: number;
}

export interface ExternalAgentConnected {
  type: "external_agent_connected";
  external_agent_connected_event?: Record<string, any>;
}

export interface ExternalAgentDisconnected {
  type: "external_agent_disconnected";
  external_agent_disconnected_event?: Record<string, any>;
}

export interface ErrorMessage {
  type: "error";
  error_event: ErrorEvent;
}

export interface ErrorEvent {
  code: ErrorEventCode;
  message?: string;
  error_type?: ErrorEventErrorType;
  reason?: string;
  debug_message?: string;
  details?: Record<string, any>;
}

export type ErrorEventCode = 1000 | 1002 | 1008 | 1011;

export type ErrorEventErrorType =
  | "unknown"
  | "invalid_message"
  | "telephony_agent_error"
  | "mcp_tool_error"
  | "mcp_https_error"
  | "value_error"
  | "missing_fields"
  | "override_error"
  | "missing_dynamic_variable_transfer"
  | "missing_dynamic_variable"
  | "websocket_disconnect"
  | "safety_violation"
  | "llm_timeout"
  | "transport_receive_timeout"
  | "asyncio_timeout"
  | "http_exception"
  | "max_duration_exceeded"
  | "llm_error"
  | "custom_llm_error"
  | "cascade_brain_error"
  | "asr_transcription_error"
  | "vad_error"
  | "turn_probability_error"
  | "tts_cascade_error"
  | "redis_timeout_error"
  | "unknown_websocket_crash";

export interface AudioClientEvent {
  type: "audio";
  audio_event: AudioEvent;
}

export interface UserTranscriptionClientEvent {
  type: "user_transcript";
  user_transcription_event: UserTranscriptionEvent;
}

export interface TentativeUserTranscriptionClientEvent {
  type: "tentative_user_transcript";
  tentative_user_transcription_event: TentativeUserTranscriptionEvent;
}

export interface AgentResponseClientEvent {
  type: "agent_response";
  agent_response_event: AgentResponseEvent;
}

export interface AgentResponseCorrectionClientEvent {
  type: "agent_response_correction";
  agent_response_correction_event: AgentResponseCorrectionEvent;
}

export interface AgentResponseMetadataClientEvent {
  type: "agent_response_metadata";
  agent_response_metadata_event: AgentResponseMetadataEvent;
}

export interface AgentChatResponsePartClientEvent {
  type: "agent_chat_response_part";
  text_response_part: TextResponsePart;
}

/**
 * @experimental
 */
export interface AgentReasoningResponsePartClientEvent {
  type: "agent_reasoning_response_part";
  reasoning_response_part: ReasoningResponsePart;
}

export interface ConversationHistoryClientEvent {
  type: "conversation_history";
  conversation_history_event: ConversationHistoryEvent;
}

export interface ClientToolCallClientEvent {
  type: "client_tool_call";
  client_tool_call: ClientToolCall;
}

/**
 * @experimental
 */
export interface RichContentClientEvent {
  type: "rich_content";
  rich_content: RichContent;
}

export interface AgentToolRequestClientEvent {
  type: "agent_tool_request";
  agent_tool_request: AgentToolRequest;
}

export interface AgentToolResponseClientEvent {
  type: "agent_tool_response";
  agent_tool_response: AgentToolResponse;
}

export interface AgentToolResponseFullPayloadClientEvent {
  type: "agent_tool_response_full_payload";
  agent_tool_response_full_payload: AgentToolResponseFullPayload;
}

export interface McpToolCallClientEvent {
  type: "mcp_tool_call";
  mcp_tool_call:
    | McpToolCallOneOf_0
    | McpToolCallOneOf_1
    | McpToolCallOneOf_2
    | McpToolCallOneOf_3;
}

export interface McpConnectionStatusClientEvent {
  type: "mcp_connection_status";
  mcp_connection_status: McpConnectionStatus;
}

export interface VadScoreClientEvent {
  type: "vad_score";
  vad_score_event: VadScoreEvent;
}

export interface ContextUsageClientEvent {
  type: "context_usage";
  context_usage_event: ContextUsageEvent;
}

export interface AgentSpeakerClientEvent {
  type: "agent_speaker";
  agent_speaker_event: AgentSpeakerEvent;
}

export interface AsrInitiationMetadataEvent {
  type: "asr_initiation_metadata";
  asr_initiation_metadata_event: Record<string, any>;
}

export interface GuardrailTriggeredClientEvent {
  type: "guardrail_triggered";
}

export interface ConversationEndedClientEvent {
  type: "conversation_ended";
  conversation_ended_event: ConversationEndedEvent;
}

export interface TurnProbabilityInternalClientEvent {
  type: "internal_turn_probability";
  turn_probability_internal_event: TurnProbabilityInternalEvent;
}

export interface TentativeAgentResponseInternalClientEvent {
  type: "internal_tentative_agent_response";
  tentative_agent_response_internal_event: TentativeAgentResponseInternalEvent;
}

export interface AgentTypingClientEvent {
  type: "agent_typing";
  agent_typing_event: AgentTypingEvent;
}

export interface ExternalAgentConnectedClientEvent {
  type: "external_agent_connected";
  external_agent_connected_event?: Record<string, any>;
}

export interface ExternalAgentDisconnectedClientEvent {
  type: "external_agent_disconnected";
  external_agent_disconnected_event?: Record<string, any>;
}

export interface ErrorClientEvent {
  type: "error";
  error_event: ErrorEvent;
}

export interface PongClientToOrchestratorEvent {
  type: "pong";
  event_id: number;
}

export interface UserMessageClientToOrchestratorEvent {
  type: "user_message";
  text?: string;
  rich_content_id?: string;
}

export interface UserActivityClientToOrchestratorEvent {
  type: "user_activity";
}

export interface UserFeedbackClientToOrchestratorEvent {
  type: "feedback";
  event_id: number;
  score: ScoreOneOf_0 | null;
}

export interface ClientToolResultClientToOrchestratorEvent {
  type: "client_tool_result";
  tool_call_id: string;
  result: string;
  is_error: boolean;
}

export interface McpToolApprovalResultClientToOrchestratorEvent {
  type: "mcp_tool_approval_result";
  tool_call_id: string;
  is_approved: boolean;
}

export interface ContextualUpdateClientToOrchestratorEvent {
  type: "contextual_update";
  text: string;
  context_id?: string;
}

export interface ConversationInitiationClientToOrchestratorEvent {
  type: "conversation_initiation_client_data";
  conversation_config_override?: ConversationConfigOverride;
  custom_llm_extra_body?: Record<string, any>;
  dynamic_variables?: Record<string, any>;
  user_id?: string;
  source_info?: SourceInfo;
  tool_mock_config?: ToolMockConfig;
  branch_id?: string;
  environment?: string;
  starting_workflow_node_id?: string;
  procedure_ids?: string[];
  start_procedure_ids?: string[];
}

export interface MultimodalMessageClientToOrchestratorEvent {
  type: "multimodal_message";
  text?: ReservedText;
  file?: File;
  files?: File[];
}

export interface InputAudioChunk {
  message_type: "input_audio_chunk";
  audio_base_64: string;
  commit: boolean;
  sample_rate: number;
  previous_text?: string;
}

export interface SessionStarted {
  message_type: "session_started";
  session_id: string;
  config: Config;
}

export interface Config {
  sample_rate?: number;
  audio_format?: ConfigAudioFormat;
  language_code?: string;
  secondary_languages?: string[];
  timestamps_granularity?: ConfigTimestampsGranularity;
  vad_commit_strategy?: ConfigVadCommitStrategy;
  vad_silence_threshold_secs?: number;
  vad_threshold?: number;
  min_speech_duration_ms?: number;
  min_silence_duration_ms?: number;
  max_tokens_to_recompute?: number;
  model_id?: string;
  enable_logging?: boolean;
  include_language_detection?: boolean;
  keyterms?: string[];
  no_verbatim?: boolean;
  entity_detection?: string[];
  entity_redaction?: string[];
  entity_redaction_mode?: string;
  filter_background_audio?: boolean;
}

export type ConfigAudioFormat =
  | "pcm_8000"
  | "pcm_16000"
  | "pcm_22050"
  | "pcm_24000"
  | "pcm_44100"
  | "pcm_48000"
  | "ulaw_8000";

export type ConfigTimestampsGranularity = "none" | "word" | "character";

export type ConfigVadCommitStrategy = "manual" | "vad";

export interface PartialTranscript {
  message_type: "partial_transcript";
  text: string;
  words?: Word[];
}

export interface Word {
  text: string;
  start?: number | null;
  end?: number | null;
  type: WordType;
  speaker_id?: string | null;
  logprob: number;
  characters?: TranscriptCharacter[] | null;
  channel_index?: number | null;
}

export type WordType = "word" | "spacing" | "audio_event";

export interface TranscriptCharacter {
  text: string;
  start?: number;
  end?: number;
}

export interface FinalTranscript {
  message_type: "final_transcript";
  text: string;
}

export interface FinalTranscriptWithTimestamps {
  message_type: "final_transcript_with_timestamps";
  text: string;
  language_code?: string;
  words?: Word[];
}

export interface CommittedTranscript {
  message_type: "committed_transcript";
  text: string;
  segment_index?: number;
}

export interface CommittedTranscriptWithTimestamps {
  message_type: "committed_transcript_with_timestamps";
  text: string;
  language_code?: string;
  words?: Word[];
}

export interface CommittedTranscriptEntities {
  message_type: "committed_transcript_entities";
  text: string;
  entities: DetectedEntity[];
}

export interface DetectedEntity {
  text: string;
  entity_type: string;
  start_char: number;
  end_char: number;
}

export interface EditedTranscript {
  message_type: "edited_transcript";
  text: string;
  edited_text: string;
}

export interface RedactedTranscript {
  message_type: "redacted_transcript";
  text: string;
  redacted_text: string;
}

export interface DiarizedTranscript {
  message_type: "diarized_transcript";
  segment_index: number;
  text: string;
  words: Word[];
}

export interface SpeakersMerged {
  message_type: "speakers_merged";
  from_speaker_id: string;
  to_speaker_id: string;
}

export interface SpeakerNames {
  message_type: "speaker_names";
  speaker_names: Record<string, string>;
}

export interface Error {
  message_type: MessageType;
  error: string;
}

export type MessageType =
  | "error"
  | "auth_error"
  | "quota_exceeded"
  | "commit_throttled"
  | "transcriber_error"
  | "unaccepted_terms"
  | "rate_limited"
  | "input_error"
  | "invalid_request"
  | "queue_overflow"
  | "resource_exhausted"
  | "session_time_limit_exceeded"
  | "chunk_size_exceeded"
  | "insufficient_audio_activity";

export interface AuthError {
  message_type: "auth_error";
  error: string;
}

export interface QuotaExceededError {
  message_type: "quota_exceeded";
  error: string;
}

export interface CommitThrottledError {
  message_type: "commit_throttled";
  error: string;
}

export interface TranscriberError {
  message_type: "transcriber_error";
  error: string;
}

export interface UnacceptedTermsError {
  message_type: "unaccepted_terms";
  error: string;
}

export interface RateLimitedError {
  message_type: "rate_limited";
  error: string;
}

export interface InputError {
  message_type: "input_error";
  error: string;
}

export interface InvalidRequestError {
  message_type: "invalid_request";
  error: string;
}

export interface QueueOverflowError {
  message_type: "queue_overflow";
  error: string;
}

export interface ResourceExhaustedError {
  message_type: "resource_exhausted";
  error: string;
}

export interface SessionTimeLimitExceededError {
  message_type: "session_time_limit_exceeded";
  error: string;
}

export interface ChunkSizeExceededError {
  message_type: "chunk_size_exceeded";
  error: string;
}

export interface InsufficientAudioActivityError {
  message_type: "insufficient_audio_activity";
  error: string;
}

export interface SessionStartedMessage {
  message_type: "session_started";
  session_id: string;
  config: Config;
}

export interface PartialTranscriptMessage {
  message_type: "partial_transcript";
  text: string;
  words?: Word[];
}

export interface FinalTranscriptMessage {
  message_type: "final_transcript";
  text: string;
}

export interface FinalTranscriptWithTimestampsMessage {
  message_type: "final_transcript_with_timestamps";
  text: string;
  language_code?: string;
  words?: Word[];
}

export interface CommittedTranscriptMessage {
  message_type: "committed_transcript";
  text: string;
  segment_index?: number;
}

export interface CommittedTranscriptWithTimestampsMessage {
  message_type: "committed_transcript_with_timestamps";
  text: string;
  language_code?: string;
  words?: Word[];
}

export interface CommittedTranscriptEntitiesMessage {
  message_type: "committed_transcript_entities";
  text: string;
  entities: DetectedEntity[];
}

export interface EditedTranscriptMessage {
  message_type: "edited_transcript";
  text: string;
  edited_text: string;
}

export interface RedactedTranscriptMessage {
  message_type: "redacted_transcript";
  text: string;
  redacted_text: string;
}

export interface DiarizedTranscriptMessage {
  message_type: "diarized_transcript";
  segment_index: number;
  text: string;
  words: Word[];
}

export interface SpeakersMergedMessage {
  message_type: "speakers_merged";
  from_speaker_id: string;
  to_speaker_id: string;
}

export interface SpeakerNamesMessage {
  message_type: "speaker_names";
  speaker_names: Record<string, string>;
}

export interface ScribeErrorMessage {
  message_type: MessageType;
  error: string;
}

export interface ScribeAuthErrorMessage {
  message_type: "auth_error";
  error: string;
}

export interface ScribeQuotaExceededErrorMessage {
  message_type: "quota_exceeded";
  error: string;
}

export interface ScribeCommitThrottledErrorMessage {
  message_type: "commit_throttled";
  error: string;
}

export interface ScribeTranscriberErrorMessage {
  message_type: "transcriber_error";
  error: string;
}

export interface ScribeUnacceptedTermsErrorMessage {
  message_type: "unaccepted_terms";
  error: string;
}

export interface ScribeRateLimitedErrorMessage {
  message_type: "rate_limited";
  error: string;
}

export interface ScribeInputErrorMessage {
  message_type: "input_error";
  error: string;
}

export interface ScribeInvalidRequestErrorMessage {
  message_type: "invalid_request";
  error: string;
}

export interface ScribeQueueOverflowErrorMessage {
  message_type: "queue_overflow";
  error: string;
}

export interface ScribeResourceExhaustedErrorMessage {
  message_type: "resource_exhausted";
  error: string;
}

export interface ScribeSessionTimeLimitExceededErrorMessage {
  message_type: "session_time_limit_exceeded";
  error: string;
}

export interface ScribeChunkSizeExceededErrorMessage {
  message_type: "chunk_size_exceeded";
  error: string;
}

export interface ScribeInsufficientAudioActivityErrorMessage {
  message_type: "insufficient_audio_activity";
  error: string;
}
