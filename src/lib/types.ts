export type TokenCounts = {
  input: number
  input_cache_hit?: number
  output: number
}

export type UserMessage = {
  role: 'user'
  content: string
  cache?: boolean
  /** Think toggle state when this message was last sent. Adapters replay it
   * as per-message effort so the prompt cache survives toggling mid-chat. */
  think?: boolean
}

/** Provider-specific assistant-message data. Discriminated on `type` so we
 * can add fields for other providers without widening every consumer.
 * Anthropic has no chaining handle (it resends full history), so it sets none. */
export type ProviderData =
  | {
      type: 'openai'
      /** Responses API response.id, used as previous_response_id on the next turn
       * so reasoning items carry over and prompt caching hits. */
      responseId: string
      /** Fixed request-level effort for this response chain. Later Think
       * changes are configuration_update items. Absent on older saved chats. */
      initialEffort?: 'low' | 'high'
    }
  | {
      type: 'google'
      /** Interactions API interaction.id, used as previous_interaction_id on the
       * next turn so context carries over server-side. */
      interactionId: string
    }

/** Persistable reference to an in-flight provider request. Durable handles can
 * be re-polled after reload; non-durable handles only key an in-memory promise
 * and become unrecoverable after reload. */
export type JobHandle = {
  provider: 'openai' | 'google' | 'anthropic'
  id: string
  durable: boolean
  /** Provider's timestamp for the submission, where the finished job no longer
   * has it. */
  createdAt?: string
}

/** An assistant turn that has been submitted but not yet committed. Persisted on
 * the chat so a reload can resume polling instead of losing the response. */
export type PendingJob = {
  job: JobHandle
  /** ISO timestamp of submission; used for elapsed-time display and the poll
   * timeout that converts a stuck job into an interrupted message. */
  startedAt: string
  /** Model id (Model.id) so commit can recompute cost and label the message
   * even after a reload, when the live request closure is gone. */
  modelId: string
  /** Whether web search was on, recorded on the committed message. */
  search: boolean
}

export type Source = {
  url: string
  domain: string
  /** Page title when distinct from domain. */
  title?: string
  /** Relative or absolute age reported by the provider (e.g. "30 days ago"). */
  age?: string
  /** Cited passage or claim excerpt, used when neither title nor URL path is descriptive. */
  snippet?: string
  /** True when referenced by at least one inline citation in the answer. */
  cited?: boolean
}

export type InlineCitation = {
  /** UTF-16 code-unit offset in AssistantMessage.content where the badge appears. */
  offset: number
  /** Indices into AssistantMessage.sources (deduped, in citation order). */
  sourceIndices: number[]
}

export type AssistantMessage = {
  role: 'assistant'
  model: string
  /** Model response text */
  content: string
  /** Reasoning text. May be blank. Not rendered in --raw mode. */
  reasoning?: string
  /** Whether search was on when this was generated */
  search?: boolean
  /** Grounding / search sources (cited first, then additional search results). */
  sources?: Source[]
  /** Inline citation markers into `content` referencing `sources`. */
  citations?: InlineCitation[]
  /** Web search queries executed during this turn. */
  searchQueries?: string[]
  tokens: TokenCounts
  stop_reason: string
  cost: number
  timeMs: number
  cache?: boolean
  provider?: ProviderData
}

export type ChatMessage = UserMessage | AssistantMessage

export type NewChat = {
  // For now we don't allow system prompt to be changed in the middle
  // of a chat. Otherwise we'd have to annotate each message with it.
  systemPrompt: string
  messages: ChatMessage[]
  createdAt: Date
  /** In-flight assistant turn, if any. Present iff a request has been submitted
   * but not yet committed to `messages`. Drives the loading placeholder and
   * enables resume-after-reload. */
  pending?: PendingJob
}

export type Chat = NewChat & { id: number }
