export type ChoiceLetter = 'A' | 'B' | 'C' | 'D'

export interface PendingAnswerEntry {
  questionId: string
  selectedOption: ChoiceLetter | null
  baseRevision: number
  queuedAt: string
}

export type PendingAnswerMap = Record<string, PendingAnswerEntry>

export interface AttemptChannelHandle {
  announceActive: () => void
  announceTakeover: () => void
  close: () => void
}

interface ChannelSignal {
  type: 'CLAIM_ACTIVE' | 'TAKEOVER'
  tabId: string
}

function queueStorageKey(attemptId: string): string {
  return `oes_pending_answers_${attemptId}`
}

export function createTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function readPendingQueue(attemptId: string | undefined): PendingAnswerMap {
  if (!attemptId || typeof window === 'undefined') return {}
  try {
    const raw = window.sessionStorage.getItem(queueStorageKey(attemptId))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    return parsed as PendingAnswerMap
  } catch {
    return {}
  }
}

function writePendingQueue(attemptId: string, queue: PendingAnswerMap): void {
  if (typeof window === 'undefined') return
  try {
    if (Object.keys(queue).length === 0) {
      window.sessionStorage.removeItem(queueStorageKey(attemptId))
    } else {
      window.sessionStorage.setItem(queueStorageKey(attemptId), JSON.stringify(queue))
    }
  } catch {
    // Ignore storage quota errors in restricted contexts.
  }
}

export function upsertPendingAnswer(attemptId: string, entry: PendingAnswerEntry): PendingAnswerMap {
  const current = readPendingQueue(attemptId)
  const existing = current[entry.questionId]
  const next: PendingAnswerMap = {
    ...current,
    [entry.questionId]: {
      questionId: entry.questionId,
      selectedOption: entry.selectedOption,
      // Preserve the earliest unsynced server revision so multiple offline edits stay valid against DB state.
      baseRevision: existing ? existing.baseRevision : entry.baseRevision,
      queuedAt: entry.queuedAt,
    },
  }
  writePendingQueue(attemptId, next)
  return next
}

export function removePendingAnswer(attemptId: string, questionId: string): PendingAnswerMap {
  const current = readPendingQueue(attemptId)
  if (!(questionId in current)) return current
  const next = { ...current }
  delete next[questionId]
  writePendingQueue(attemptId, next)
  return next
}

export function clearPendingQueue(attemptId: string | undefined): void {
  if (!attemptId || typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(queueStorageKey(attemptId))
  } catch {
    // Ignore storage cleanup errors.
  }
}

export function openAttemptChannel(
  attemptId: string,
  tabId: string,
  onPeerTookControl: () => void,
): AttemptChannelHandle {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel !== 'function') {
    return {
      announceActive: () => {},
      announceTakeover: () => {},
      close: () => {},
    }
  }

  const channel = new window.BroadcastChannel(`oes_attempt_${attemptId}`)

  channel.onmessage = (event: MessageEvent<unknown>) => {
    const payload = event.data as Partial<ChannelSignal> | null
    if (!payload || typeof payload.tabId !== 'string' || payload.tabId === tabId) return
    if (payload.type === 'TAKEOVER' || payload.type === 'CLAIM_ACTIVE') {
      onPeerTookControl()
    }
  }

  const post = (type: ChannelSignal['type']) => {
    try {
      channel.postMessage({ type, tabId } satisfies ChannelSignal)
    } catch {
      // Channel might already be closed.
    }
  }

  return {
    announceActive: () => post('CLAIM_ACTIVE'),
    announceTakeover: () => post('TAKEOVER'),
    close: () => {
      try {
        channel.close()
      } catch {
        // Ignore close errors.
      }
    },
  }
}
