import { test, expect } from '@playwright/test'
import { setKeysThroughSettings } from './helpers/settings'
import { mockAnthropic, mockOpenAI } from './helpers/mocks'
import {
  send,
  newChat,
  assistantMessages,
  loadingPlaceholder,
  messageInput,
  selectChat,
  selectModel,
  selectedModel,
} from './helpers/app'
import { models } from '../../src/lib/models'
import { answer, savedChat, seedChats } from './helpers/history'

test('Search and Think toggles affect the next request', async ({ page }) => {
  const openai = await mockOpenAI(page, { auto: true })
  await setKeysThroughSettings(page, { openai: 'sk-test' })

  const search = page.getByRole('button', { name: 'Search' })
  const think = page.getByRole('button', { name: 'Think' })

  await expect(search).toHaveAttribute('aria-pressed', 'true')
  await expect(think).toHaveAttribute('aria-pressed', 'false')

  await send(page, 'defaults')
  await expect(assistantMessages(page)).toHaveCount(1)

  await newChat(page)
  await search.click()
  await think.click()

  await expect(search).toHaveAttribute('aria-pressed', 'false')
  await expect(think).toHaveAttribute('aria-pressed', 'true')

  await send(page, 'changed')
  await expect(assistantMessages(page)).toHaveCount(1)

  const [defaults, changed] = openai.bodies()
  expect(defaults.model).toBe(models.find((m) => m.provider === 'openai')!.key)
  expect(defaults.tools).toEqual([{ type: 'web_search' }])
  expect(defaults.include).toEqual(['web_search_call.action.sources'])
  expect(defaults.reasoning).toEqual({ effort: 'low', context: 'all_turns', summary: 'auto' })
  expect(changed.tools).toBeUndefined()
  expect(changed.include).toBeUndefined()
  expect(changed.reasoning).toEqual({ effort: 'high', context: 'all_turns', summary: 'auto' })
})

test('Anthropic: toggling Think mid-chat keeps top-level effort fixed', async ({ page }) => {
  const anthropic = await mockAnthropic(page, { auto: true })
  const betaHeaders: (string | null)[] = []
  page.on('request', (req) => {
    if (req.url().startsWith('https://api.anthropic.com/v1/messages') && req.method() === 'POST')
      betaHeaders.push(req.headers()['anthropic-beta'] ?? null)
  })
  await setKeysThroughSettings(page, { anthropic: 'sk-ant-test' })
  await selectModel(page, models.find((m) => m.provider === 'anthropic')!.id)
  const think = page.getByRole('button', { name: 'Think' })

  await send(page, 'one')
  await expect(assistantMessages(page)).toHaveCount(1)
  await think.click()
  await send(page, 'two')
  await expect(assistantMessages(page)).toHaveCount(2)
  await think.click()
  await page.getByRole('button', { name: 'Search' }).click()
  await send(page, 'three')
  await expect(assistantMessages(page)).toHaveCount(3)

  const bodies = anthropic.bodies()
  // Search was on until the third request.
  expect(bodies.map((b) => Array.isArray(b.tools))).toEqual([true, true, false])
  expect(bodies.map((b) => b.output_config)).toEqual([
    { effort: 'low' },
    { effort: 'low' },
    { effort: 'low' },
  ])
  // The third request replays both Think flips as effort changes.
  const replayed = bodies[2]?.messages as { role: string }[]
  expect(replayed.filter((message) => message.role === 'system')).toHaveLength(2)
  expect(betaHeaders).toHaveLength(3)
  for (const header of betaHeaders)
    expect(header).toContain('mid-conversation-output-config-2026-07-01')
})

test('OpenAI: Think changes preserve the response chain across reloads', async ({ page }) => {
  const openai = await mockOpenAI(page, { auto: true })
  await setKeysThroughSettings(page, { openai: 'sk-test' })
  const think = page.getByRole('button', { name: 'Think' })

  await send(page, 'one')
  await expect(assistantMessages(page)).toHaveCount(1)
  await think.click()
  await send(page, 'two')
  await expect(assistantMessages(page)).toHaveCount(2)
  await send(page, 'three')
  await expect(assistantMessages(page)).toHaveCount(3)

  // Selecting the chat after a reload restores Think from its last turn.
  // Turning it off must then send an update, so the response's original
  // effort and the last user turn's applied effort must both survive in
  // stored history. Creating a new chat waits for the current chat's save
  // before switching.
  await newChat(page)
  await expect(assistantMessages(page)).toHaveCount(0)
  await page.reload()
  await selectChat(page, 'one')
  await expect(think).toHaveAttribute('aria-pressed', 'true')
  await think.click()
  await send(page, 'four')
  await expect(assistantMessages(page)).toHaveCount(4)

  const bodies = openai.bodies()
  expect(bodies.map((body) => body.reasoning)).toEqual(
    Array.from({ length: 4 }, () => ({ effort: 'low', context: 'all_turns', summary: 'auto' })),
  )
  expect(bodies.map((body) => body.previous_response_id)).toEqual([
    undefined,
    'resp_test_openai_1',
    'resp_test_openai_2',
    'resp_test_openai_3',
  ])
  expect(bodies.map((body) => body.input)).toEqual([
    [{ role: 'user', content: 'one' }],
    [
      { type: 'configuration_update', reasoning: { effort: 'high' } },
      { role: 'user', content: 'two' },
    ],
    [{ role: 'user', content: 'three' }],
    [
      { type: 'configuration_update', reasoning: { effort: 'low' } },
      { role: 'user', content: 'four' },
    ],
  ])
})

test('the next message can be drafted while a response loads', async ({ page }) => {
  const openai = await mockOpenAI(page, { reply: (u) => `Reply: ${u}` })
  await setKeysThroughSettings(page, { openai: 'sk-test' })
  const sendButton = page.getByRole('button', { name: 'Send' })

  await send(page, 'first')
  await expect(loadingPlaceholder(page)).toBeVisible()

  await messageInput(page).fill('second')
  await expect(sendButton).toBeDisabled()
  // The shortcut must not send, or clear the draft, while loading.
  await messageInput(page).press('ControlOrMeta+Enter')
  await expect(messageInput(page)).toHaveValue('second')
  expect(openai.calls()).toBe(1)

  openai.completeRequest('first')
  await expect(assistantMessages(page)).toContainText('Reply: first')
  await expect(sendButton).toBeEnabled()
  await messageInput(page).press('ControlOrMeta+Enter')
  await expect(messageInput(page)).toHaveValue('')
  await expect.poll(openai.calls).toBe(2)
  openai.completeRequest('second')
  await expect(assistantMessages(page).last()).toContainText('Reply: second')
})

test('a draft typed while loading stays editable after the response fails', async ({ page }) => {
  await mockOpenAI(page)
  await setKeysThroughSettings(page, { openai: 'sk-test' })

  await send(page, 'first')
  await expect(loadingPlaceholder(page)).toBeVisible()
  await messageInput(page).fill('draft')

  // Stopping leaves the chat in the error state.
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(assistantMessages(page)).toContainText('Stopped by user')

  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled()
  await expect(messageInput(page)).toBeEditable()
  await messageInput(page).fill('draft, edited')
  await expect(messageInput(page)).toHaveValue('draft, edited')
})

test('Stop cancels an in-flight response and gates the input', async ({ page }) => {
  const openai = await mockOpenAI(page)
  await setKeysThroughSettings(page, { openai: 'sk-test' })

  await send(page, 'stop this')
  await expect(loadingPlaceholder(page)).toBeVisible()

  await page.getByRole('button', { name: 'Stop', exact: true }).click()

  await expect(loadingPlaceholder(page)).toHaveCount(0)
  await expect(assistantMessages(page)).toContainText('Stopped by user')
  await expect(page.getByText('Stop: stopped')).toBeVisible()
  await expect(page.getByPlaceholder('Regen or fork to continue after error')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled()
  await expect.poll(openai.cancels).toBe(1)
})

test('selecting a chat restores the model, Search, and Think from its last turn', async ({
  page,
}) => {
  const quiet = models[0]
  const loud = models.at(-1)!
  await setKeysThroughSettings(page, { [quiet.provider]: 'a', [loud.provider]: 'b' })
  await seedChats(page, [
    savedChat('quiet chat', [
      { ...answer(quiet.id), search: false },
      { role: 'user', content: 'retry', think: true },
      // Error messages record no search setting, so the one before counts.
      { ...answer(quiet.id), stop_reason: 'error' },
    ]),
    savedChat('loud chat', [
      { ...answer(loud.id), search: false },
      { role: 'user', content: 'again', think: false },
      { ...answer(loud.id), search: true },
    ]),
  ])
  await page.goto('/')
  const search = page.getByRole('button', { name: 'Search' })
  const think = page.getByRole('button', { name: 'Think' })

  await selectChat(page, 'quiet chat')
  await expect.poll(() => selectedModel(page)).toBe(quiet.id)
  await expect(search).toHaveAttribute('aria-pressed', 'false')
  await expect(think).toHaveAttribute('aria-pressed', 'true')

  await selectChat(page, 'loud chat')
  await expect.poll(() => selectedModel(page)).toBe(loud.id)
  await expect(search).toHaveAttribute('aria-pressed', 'true')
  await expect(think).toHaveAttribute('aria-pressed', 'false')

  // Reselecting the open chat keeps toggles the user just changed.
  await think.click()
  await selectChat(page, 'loud chat')
  await expect(think).toHaveAttribute('aria-pressed', 'true')
})
