// prices are per million tokens
import type { Provider } from './settings.svelte'

export type Model = {
  provider: Provider
  /** Key provided to API call */
  key: string
  /** ID for display and usability purposes */
  id: string
  default?: true
  // prices
  input: number
  output: number
  input_cached?: number
  /** Cost per web search in dollars */
  search_cost?: number
}

/** Picker order: grouped by provider, most expensive first within each. */
export const models: Model[] = [
  {
    provider: 'anthropic',
    key: 'claude-fable-5-2',
    id: 'Claude Fable 5.2',
    input: 8,
    input_cached: 0.2,
    output: 40,
    search_cost: 0.01,
  },
  {
    provider: 'anthropic',
    key: 'claude-opus-5-6',
    id: 'Claude Opus 5.6',
    input: 4,
    input_cached: 0.2,
    output: 20,
    search_cost: 0.01,
    default: true,
  },
  {
    provider: 'openai',
    key: 'gpt-6.3-astra',
    id: 'GPT-6.3 Astra',
    input: 8,
    input_cached: 0.4,
    output: 40,
    search_cost: 0.01,
  },
  {
    provider: 'openai',
    key: 'gpt-6.2-sol',
    id: 'GPT-6.2 Sol',
    input: 2,
    input_cached: 0.1,
    output: 10,
    search_cost: 0.01,
  },
  {
    provider: 'google',
    key: 'gemini-4-carbon',
    id: 'Gemini 4 Carbon',
    input: 4,
    input_cached: 0.2,
    output: 20,
    // 5,000 search queries per month free, then $14/1000
    search_cost: 0,
  },
  {
    provider: 'google',
    key: 'gemini-4-neon',
    id: 'Gemini 4 Neon',
    input: 3,
    input_cached: 0.15,
    output: 15,
    // 5,000 search queries per month free, then $14/1000
    search_cost: 0,
  },
  {
    provider: 'google',
    key: 'gemini-helium',
    id: 'Gemini Helium',
    input: 1.5,
    input_cached: 0.075,
    output: 7.5,
    // 5,000 search queries per month free, then $14/1000
    search_cost: 0,
  },
]
