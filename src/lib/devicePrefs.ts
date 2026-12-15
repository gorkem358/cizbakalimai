const NICKNAME_KEY = 'cizbakalim:nickname'
const USED_PROMPTS_KEY = 'cizbakalim:usedPrompts'
const ROOM_USED_PREFIX = 'cizbakalim:roomUsed:'

function readJsonArray(storage: Storage, key: string): string[] {
  try {
    const raw = storage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
  } catch {
    return []
  }
}

function writeJsonArray(storage: Storage, key: string, values: string[]): void {
  storage.setItem(key, JSON.stringify(values))
}

export function getSavedNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function saveNickname(nickname: string): void {
  const nick = nickname.trim()
  if (nick.length < 2) return
  try {
    localStorage.setItem(NICKNAME_KEY, nick.slice(0, 16))
  } catch {
    // ignore quota / private mode
  }
}

export function normalizePromptKey(text: string): string {
  return text.trim().toLocaleLowerCase('tr-TR')
}

export function getSessionUsedPrompts(): string[] {
  try {
    return readJsonArray(sessionStorage, USED_PROMPTS_KEY)
  } catch {
    return []
  }
}

export function rememberSessionPrompt(text: string): void {
  const key = normalizePromptKey(text)
  if (!key) return
  try {
    const current = getSessionUsedPrompts()
    if (current.some((item) => normalizePromptKey(item) === key)) return
    writeJsonArray(sessionStorage, USED_PROMPTS_KEY, [...current, text.trim()])
  } catch {
    // ignore
  }
}

export function getRoomUsedPrompts(roomCode: string): string[] {
  if (!roomCode) return []
  try {
    return readJsonArray(sessionStorage, `${ROOM_USED_PREFIX}${roomCode}`)
  } catch {
    return []
  }
}

export function rememberRoomPrompt(roomCode: string, text: string): void {
  if (!roomCode) return
  const key = normalizePromptKey(text)
  if (!key) return
  try {
    const storageKey = `${ROOM_USED_PREFIX}${roomCode}`
    const current = getRoomUsedPrompts(roomCode)
    if (current.some((item) => normalizePromptKey(item) === key)) return
    writeJsonArray(sessionStorage, storageKey, [...current, text.trim()])
  } catch {
    // ignore
  }
}
