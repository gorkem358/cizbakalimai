import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { DrawingCanvas } from './DrawingCanvas'
import { FloatingCloud, FloatingCloudLayer, type CloudTone } from './FloatingCloud'
import { JudgeWaiting } from './JudgeWaiting'
import { ServerAway } from './ServerAway'
import { TypewriterText } from './TypewriterText'
import { pickRandomPrompt } from '../lib/prompts'
import {
  getRoomUsedPrompts,
  getSavedNickname,
  getSessionUsedPrompts,
  rememberRoomPrompt,
  rememberSessionPrompt,
  saveNickname,
} from '../lib/devicePrefs'
import {
  DRAW_DURATION_MS,
  DRAW_DURATION_OPTIONS_MS,
  DUEL_CODE_LENGTH,
  MAX_ROOM_PLAYERS,
  ROUND_WIN_LINES,
  SUBMIT_GRACE_MS,
  type DrawDurationMs,
} from '../lib/constants'
import { exportCanvasPacket } from '../lib/canvasExport'
import { emptyDrawingResult, publishToGallery } from '../lib/api'
import { evaluateGroupWithFallback } from '../lib/judgeRetry'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase'
import {
  buildGroupRecapPng,
  buildInviteText,
  downloadBlob,
  openWhatsAppShare,
  shareDrawingImage,
  type ImageShareTarget,
} from '../lib/storyCard'
import type { EvaluateResponse } from '../lib/types'

type RoomStatus = 'lobby' | 'countdown' | 'drawing' | 'judging' | 'reveal' | 'done' | 'finished'

type PlayerInfo = {
  playerId: string
  nickname: string
  isHost: boolean
}

type RoomBroadcast = {
  status: RoomStatus
  prompt: string
  hostId: string
  durationMs: DrawDurationMs
  countdownAt?: number
  totals?: ScoreTotals
}

type ScoreTotals = Record<string, { nickname: string; total: number }>

type RoomComment = {
  id: string
  targetPlayerId: string
  fromPlayerId: string
  fromNickname: string
  text: string
}

type CloudItem = {
  id: string
  text: string
  subtitle?: string
  tone: CloudTone
  lifetimeMs?: number
}

function isDrawDurationMs(value: unknown): value is DrawDurationMs {
  return DRAW_DURATION_OPTIONS_MS.includes(value as DrawDurationMs)
}

type Submission = {
  playerId: string
  nickname: string
  imageBase64: string
  isEmpty?: boolean
  result?: EvaluateResponse
  error?: string
}

function pickRoundWinLine(): string {
  return ROUND_WIN_LINES[Math.floor(Math.random() * ROUND_WIN_LINES.length)]!
}

function uniqueRoundWinner(rows: Submission[]): Submission | null {
  const scored = rows.filter((s) => s.result && !s.error)
  if (scored.length === 0) return null
  const sorted = [...scored].sort((a, b) => (b.result?.score ?? -1) - (a.result?.score ?? -1))
  const top = sorted[0]!
  const topScore = top.result?.score ?? -1
  if (sorted.filter((s) => (s.result?.score ?? -1) === topScore).length > 1) return null
  return top
}

function mergeRoundIntoTotals(prev: ScoreTotals, rows: Submission[]): ScoreTotals {
  const next: ScoreTotals = { ...prev }
  for (const row of rows) {
    const points = row.result?.score ?? 0
    const existing = next[row.playerId]
    next[row.playerId] = {
      nickname: row.nickname,
      total: (existing?.total ?? 0) + points,
    }
  }
  return next
}

function overallWinner(totals: ScoreTotals): { playerId: string; nickname: string; total: number } | null {
  const list = Object.entries(totals).map(([playerId, row]) => ({ playerId, ...row }))
  if (list.length === 0) return null
  list.sort((a, b) => b.total - a.total || a.nickname.localeCompare(b.nickname, 'tr'))
  const top = list[0]!
  if (list.filter((r) => r.total === top.total).length > 1) return null
  return top
}

function randomCode(length = DUEL_CODE_LENGTH): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return out
}

function randomId(): string {
  return crypto.randomUUID()
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function DuelLobby() {
  const navigate = useNavigate()
  const [nickname, setNickname] = useState(() => getSavedNickname())
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  const createRoom = () => {
    if (!isSupabaseConfigured()) {
      setError('Grup odası için Supabase Realtime gerekir (.env).')
      return
    }
    const nick = nickname.trim()
    if (nick.length < 2) {
      setError('En az 2 karakterlik bir kullanıcı adı yaz.')
      return
    }
    const code = randomCode()
    const hostId = randomId()
    saveNickname(nick)
    sessionStorage.setItem(`duel:${code}:role`, 'host')
    sessionStorage.setItem(`duel:${code}:playerId`, hostId)
    sessionStorage.setItem(`duel:${code}:nickname`, nick)
    navigate(`/duel/${code}`)
  }

  const joinRoom = () => {
    if (!isSupabaseConfigured()) {
      setError('Grup odası için Supabase Realtime gerekir (.env).')
      return
    }
    const nick = nickname.trim()
    const code = joinCode.trim().toUpperCase()
    if (nick.length < 2) {
      setError('En az 2 karakterlik bir kullanıcı adı yaz.')
      return
    }
    if (code.length < 4) {
      setError('Oda kodunu gir.')
      return
    }
    saveNickname(nick)
    sessionStorage.setItem(`duel:${code}:role`, 'guest')
    sessionStorage.setItem(`duel:${code}:playerId`, randomId())
    sessionStorage.setItem(`duel:${code}:nickname`, nick)
    navigate(`/duel/${code}`)
  }

  return (
    <section className="duel-lobby">
      <h2>Grup Meydan Okuması</h2>
      <p>En fazla {MAX_ROOM_PLAYERS} kişi. Kullanıcı adı al, oda oluştur veya koda katıl.</p>

      <div className="lobby-grid">
        <label className="field">
          <span>Kullanıcı Adı</span>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value.slice(0, 16))}
            placeholder="Örn: FırçaCanavarı"
            maxLength={16}
          />
        </label>
        <label className="field">
          <span>Oda kodu (katılmak için)</span>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, DUEL_CODE_LENGTH))}
            placeholder="Örn: X9K2P4"
            maxLength={DUEL_CODE_LENGTH}
          />
        </label>
      </div>

      <div className="lobby-actions">
        <button type="button" className="btn btn--primary btn--xl" onClick={createRoom}>
          Oda Oluştur
        </button>
        <button type="button" className="btn btn--accent btn--xl" onClick={joinRoom}>
          Odaya Katıl
        </button>
      </div>

      {error && <p className="status-msg">{error}</p>}
    </section>
  )
}

export function DuelRoom() {
  const { code = '' } = useParams()
  const navigate = useNavigate()

  const playerId = useMemo(() => {
    const key = `duel:${code}:playerId`
    const existing = sessionStorage.getItem(key)
    if (existing) return existing
    const id = randomId()
    sessionStorage.setItem(key, id)
    return id
  }, [code])

  const isHost = (sessionStorage.getItem(`duel:${code}:role`) ?? 'guest') === 'host'
  const [nickname, setNickname] = useState(
    () => sessionStorage.getItem(`duel:${code}:nickname`) ?? getSavedNickname(),
  )
  // Sadece bu oda için zaten onaylanmışsa atla; hafızadaki isim input’ta dolu gelir, ekran yine çıkar
  const [nickGate, setNickGate] = useState(() => !sessionStorage.getItem(`duel:${code}:nickname`))

  const [players, setPlayers] = useState<PlayerInfo[]>([])
  const [status, setStatus] = useState<RoomStatus>('lobby')
  const [prompt, setPrompt] = useState('')
  const [durationMs, setDurationMs] = useState<DrawDurationMs>(DRAW_DURATION_MS)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [locked, setLocked] = useState(false)
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [revealIndex, setRevealIndex] = useState(0)
  const [copyMsg, setCopyMsg] = useState<string | null>(null)
  const [roomError, setRoomError] = useState<string | null>(null)
  const [shareBusy, setShareBusy] = useState(false)
  const [shareMsg, setShareMsg] = useState<string | null>(null)
  const [galleryMsg, setGalleryMsg] = useState<string | null>(null)
  const [judgeToast, setJudgeToast] = useState<string | null>(null)
  const [showMyDrawing, setShowMyDrawing] = useState(false)
  const [groupCardUrl, setGroupCardUrl] = useState<string | null>(null)
  const [groupCardBlob, setGroupCardBlob] = useState<Blob | null>(null)
  const groupCardBlobRef = useRef<Blob | null>(null)
  const [totals, setTotals] = useState<ScoreTotals>({})
  const totalsRef = useRef<ScoreTotals>({})
  const totalsAppliedRoundRef = useRef(false)
  const finishedAnnouncedRef = useRef(false)
  const [clouds, setClouds] = useState<CloudItem[]>([])
  const [commentOpen, setCommentOpen] = useState(false)
  const [commentDraft, setCommentDraft] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)

  const shareUrl = useMemo(() => `${window.location.origin}/duel/${code}`, [code])
  const durationSec = durationMs / 1000

  /** Herkes aynı sırayı görsün (rumuz + id ile sabit sıralama) */
  const orderedSubmissions = useMemo(
    () =>
      [...submissions].sort(
        (a, b) => a.nickname.localeCompare(b.nickname, 'tr') || a.playerId.localeCompare(b.playerId),
      ),
    [submissions],
  )

  const channelRef = useRef<RealtimeChannel | null>(null)
  const statusRef = useRef(status)
  const promptRef = useRef(prompt)
  const durationRef = useRef(durationMs)
  const submissionsRef = useRef(submissions)
  const playersRef = useRef(players)
  const submittedRef = useRef(false)
  const groupJudgeStartedRef = useRef(false)
  /** Tur başında odadaki oyuncu id’leri — teslim beklerken ghost/yeni katılanı ayırır */
  const roundPlayerIdsRef = useRef<string[]>([])
  const beginJudgingRef = useRef<(opts?: { force?: boolean }) => void>(() => {})

  useEffect(() => {
    statusRef.current = status
  }, [status])
  useEffect(() => {
    promptRef.current = prompt
  }, [prompt])
  useEffect(() => {
    durationRef.current = durationMs
  }, [durationMs])
  useEffect(() => {
    submissionsRef.current = submissions
  }, [submissions])
  useEffect(() => {
    playersRef.current = players
  }, [players])
  useEffect(() => {
    totalsRef.current = totals
  }, [totals])

  const pushCloud = useCallback((item: Omit<CloudItem, 'id'> & { id?: string }) => {
    const id = item.id ?? randomId()
    setClouds((prev) => [...prev.slice(-4), { ...item, id }])
  }, [])

  const removeCloud = useCallback((id: string) => {
    setClouds((prev) => prev.filter((c) => c.id !== id))
  }, [])

  const setAuthoritativeTotals = useCallback((next: ScoreTotals) => {
    totalsAppliedRoundRef.current = true
    totalsRef.current = next
    setTotals(next)
  }, [])

  /** Sadece totals payload yoksa (eski istemci) — bir kez, üzerine yazmadan. */
  const applyTotalsFromRowsFallback = useCallback((rows: Submission[]) => {
    if (totalsAppliedRoundRef.current) return
    const next = mergeRoundIntoTotals(totalsRef.current, rows)
    setAuthoritativeTotals(next)
  }, [setAuthoritativeTotals])

  const enterWithNickname = () => {
    const nick = nickname.trim()
    if (nick.length < 2) {
      setRoomError('En az 2 karakterlik kullanıcı adı yaz.')
      return
    }
    saveNickname(nick)
    sessionStorage.setItem(`duel:${code}:nickname`, nick)
    if (!sessionStorage.getItem(`duel:${code}:role`)) {
      sessionStorage.setItem(`duel:${code}:role`, 'guest')
    }
    setNickGate(false)
    setRoomError(null)
  }

  const trackRoomPrompt = useCallback(
    (promptText: string) => {
      if (!promptText.trim()) return
      rememberRoomPrompt(code, promptText)
      rememberSessionPrompt(promptText)
    },
    [code],
  )

  const pickFreshPrompt = useCallback(() => {
    const exclude = [...getRoomUsedPrompts(code), ...getSessionUsedPrompts()]
    const next = pickRandomPrompt({ exclude })
    trackRoomPrompt(next.text)
    return next.text
  }, [code, trackRoomPrompt])

  const syncPlayersFromPresence = useCallback((channel: RealtimeChannel) => {
    const state = channel.presenceState<PlayerInfo>()
    const list: PlayerInfo[] = []
    for (const key of Object.keys(state)) {
      const row = state[key]?.[0]
      if (row?.playerId && row.nickname) {
        list.push({
          playerId: row.playerId,
          nickname: row.nickname,
          isHost: Boolean(row.isHost),
        })
      }
    }
    list.sort((a, b) => Number(b.isHost) - Number(a.isHost) || a.nickname.localeCompare(b.nickname, 'tr'))
    setPlayers(list)
  }, [])

  useEffect(() => {
    if (nickGate || !isSupabaseConfigured() || !code) return
    const supabase = getSupabase()
    if (!supabase) return

    const channel = supabase.channel(`duel:${code}`, {
      config: { presence: { key: playerId } },
    })
    channelRef.current = channel

    channel
      .on('broadcast', { event: 'room' }, ({ payload }) => {
        const room = payload as RoomBroadcast
        if (room.prompt) {
          setPrompt(room.prompt)
          promptRef.current = room.prompt
          trackRoomPrompt(room.prompt)
        }
        if (isDrawDurationMs(room.durationMs)) {
          setDurationMs(room.durationMs)
          durationRef.current = room.durationMs
        }
        setStatus(room.status)
        if (room.totals !== undefined) {
          setTotals(room.totals)
        }
        if (room.status === 'lobby' || room.status === 'countdown') {
          setSubmissions([])
          setRevealIndex(0)
          setGroupCardUrl(null)
          setGroupCardBlob(null)
          groupCardBlobRef.current = null
          setShareMsg(null)
          setGalleryMsg(null)
          setJudgeToast(null)
          setShowMyDrawing(false)
          setLocked(false)
          submittedRef.current = false
          groupJudgeStartedRef.current = false
          roundPlayerIdsRef.current = []
          totalsAppliedRoundRef.current = false
          finishedAnnouncedRef.current = false
          setCommentOpen(false)
          setCommentDraft('')
        }
        if (room.status === 'finished') {
          setCommentOpen(false)
          if (!isHost && !finishedAnnouncedRef.current) {
            finishedAnnouncedRef.current = true
            const w = overallWinner(room.totals ?? totalsRef.current)
            if (w) {
              pushCloud({
                text: `${w.nickname} oyunu kazandı!`,
                subtitle: `${w.total} puan`,
                tone: 'game',
                lifetimeMs: 5600,
              })
            }
          }
        }
        if (room.status === 'countdown' && room.countdownAt) {
          setCountdown(Math.max(1, Math.ceil((room.countdownAt - Date.now()) / 1000)))
        }
        if (room.status === 'drawing') {
          setLocked(false)
          submittedRef.current = false
          groupJudgeStartedRef.current = false
          if (roundPlayerIdsRef.current.length === 0) {
            roundPlayerIdsRef.current = playersRef.current.map((p) => p.playerId)
          }
        }
        if (room.status === 'judging') {
          setJudgeToast('Jüri tüm çizimleri yan yana inceliyor…')
          setShowMyDrawing(false)
        }
        if (room.status === 'reveal') {
          setRevealIndex(0)
          setJudgeToast(null)
        }
      })
      .on('broadcast', { event: 'submission' }, ({ payload }) => {
        const sub = payload as Submission
        setSubmissions((prev) => {
          if (prev.some((p) => p.playerId === sub.playerId)) {
            return prev.map((p) => (p.playerId === sub.playerId ? { ...p, ...sub } : p))
          }
          return [...prev, sub]
        })
      })
      .on('broadcast', { event: 'judgements' }, ({ payload }) => {
        const data = payload as {
          results: Array<EvaluateResponse & { id: string; error?: string }>
          totals?: ScoreTotals
        }
        setSubmissions((prev) => {
          const next = prev.map((s) => {
            const row = data.results.find((r) => r.id === s.playerId)
            if (!row) return s
            if (row.error) {
              return { ...s, error: row.error, result: undefined }
            }
            return {
              ...s,
              error: undefined,
              result: {
                score: row.score,
                ai_guess: row.ai_guess,
                roast: row.roast,
                is_safe: row.is_safe,
                evaluation_token: row.evaluation_token,
              },
            }
          })
          // totals payload yoksa tek seferlik fallback; varsa aşağıdaki authoritative set kullanılır
          if (!data.totals) {
            applyTotalsFromRowsFallback(next)
          }
          return next
        })
        // Host’un hesapladığı toplam tek kaynak — üzerine tekrar merge etme (çift sayım bug’ı)
        if (data.totals) {
          setAuthoritativeTotals(data.totals)
        }
        setJudgeToast(null)
        setStatus('reveal')
        setRevealIndex(0)
      })
      .on('broadcast', { event: 'comment' }, ({ payload }) => {
        const comment = payload as RoomComment
        if (comment.fromPlayerId === playerId) return
        const text = comment.text?.trim().slice(0, 80)
        if (!text || !comment.fromNickname) return
        pushCloud({
          text,
          subtitle: comment.fromNickname,
          tone: 'comment',
          lifetimeMs: 4500,
        })
      })
      .on('broadcast', { event: 'reveal' }, ({ payload }) => {
        const data = payload as { index: number; done?: boolean; roundWinner?: { nickname: string; line: string } }
        if (data.done) {
          setStatus('done')
          if (!isHost && data.roundWinner?.nickname) {
            pushCloud({
              text: `${data.roundWinner.nickname} ${data.roundWinner.line}`,
              tone: 'win',
              lifetimeMs: 4800,
            })
          }
          return
        }
        setRevealIndex(Math.max(0, data.index))
        setStatus('reveal')
        setCommentOpen(false)
        setCommentDraft('')
      })
      .on('presence', { event: 'sync' }, () => {
        syncPlayersFromPresence(channel)
      })

    void channel.subscribe(async (subStatus) => {
      if (subStatus !== 'SUBSCRIBED') return
      const current = channel.presenceState()
      if (Object.keys(current).length >= MAX_ROOM_PLAYERS && !current[playerId]) {
        setRoomError(`Oda dolu (max ${MAX_ROOM_PLAYERS}).`)
        return
      }
      await channel.track({
        playerId,
        nickname,
        isHost,
      } satisfies PlayerInfo)
      syncPlayersFromPresence(channel)
    })

    return () => {
      channelRef.current = null
      void supabase.removeChannel(channel)
    }
  }, [
    code,
    playerId,
    nickname,
    isHost,
    nickGate,
    syncPlayersFromPresence,
    trackRoomPrompt,
    applyTotalsFromRowsFallback,
    setAuthoritativeTotals,
    pushCloud,
  ])

  useEffect(() => {
    if (status !== 'countdown' || countdown === null) return
    if (countdown <= 0) {
      setStatus('drawing')
      if (isHost && channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'room',
          payload: {
            status: 'drawing',
            prompt: promptRef.current,
            hostId: playerId,
            durationMs: durationRef.current,
          } satisfies RoomBroadcast,
        })
      }
      return
    }
    const t = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000)
    return () => window.clearTimeout(t)
  }, [status, countdown, isHost, playerId])

  const beginJudging = useCallback(
    (opts?: { force?: boolean }) => {
      if (!isHost || statusRef.current !== 'drawing') return
      if (submissionsRef.current.length === 0) {
        if (!opts?.force) return
        setRoomError('Kimse teslim edemedi — lobide tekrar dene.')
        setStatus('lobby')
        void channelRef.current?.send({
          type: 'broadcast',
          event: 'room',
          payload: {
            status: 'lobby',
            prompt: promptRef.current,
            hostId: playerId,
            durationMs: durationRef.current,
          } satisfies RoomBroadcast,
        })
        return
      }

      void channelRef.current?.send({
        type: 'broadcast',
        event: 'room',
        payload: {
          status: 'judging',
          prompt: promptRef.current,
          hostId: playerId,
          durationMs: durationRef.current,
        } satisfies RoomBroadcast,
      })
      setStatus('judging')
      setJudgeToast('Jüri tüm çizimleri yan yana inceliyor…')
    },
    [isHost, playerId],
  )

  beginJudgingRef.current = beginJudging

  const expectedSubmitCount = useCallback(() => {
    const roundIds = roundPlayerIdsRef.current
    const present = new Set(playersRef.current.map((p) => p.playerId))
    const needed = (roundIds.length > 0 ? roundIds : [...present]).filter((id) => present.has(id))
    return Math.max(needed.length, 1)
  }, [])

  // Host: beklenen herkes teslim → jüri
  useEffect(() => {
    if (!isHost || status !== 'drawing') return
    if (submissions.length < expectedSubmitCount()) return
    beginJudging()
  }, [submissions, isHost, status, beginJudging, expectedSubmitCount])

  // Host: süre + grace dolunca eksik teslimlerle yine de ilerle (donma kilidi)
  useEffect(() => {
    if (!isHost || status !== 'drawing') return
    const waitMs = durationMs + SUBMIT_GRACE_MS
    const timer = window.setTimeout(() => {
      beginJudgingRef.current({ force: true })
    }, waitMs)
    return () => window.clearTimeout(timer)
  }, [isHost, status, durationMs])

  useEffect(() => {
    if (!isHost || status !== 'judging') return
    if (groupJudgeStartedRef.current) return
    if (submissions.length === 0) return
    groupJudgeStartedRef.current = true

    void (async () => {
      const promptText = promptRef.current
      const snapshot = [...submissionsRef.current]

      const empties = snapshot.filter((s) => s.isEmpty)
      const toJudge = snapshot.filter((s) => !s.isEmpty)

      const merged: Array<EvaluateResponse & { id: string; error?: string }> = empties.map((s) => ({
        id: s.playerId,
        ...emptyDrawingResult(promptText),
      }))

      if (toJudge.length > 0) {
        const judged = await evaluateGroupWithFallback(
          promptText,
          toJudge.map((s) => ({
            id: s.playerId,
            nickname: s.nickname,
            imageBase64: s.imageBase64,
          })),
          (msg) => setJudgeToast(msg),
          Math.round(durationRef.current / 1000),
        )
        for (const row of judged) {
          merged.push(row)
        }
      }

      const nextSubs = snapshot.map((s) => {
        const row = merged.find((r) => r.id === s.playerId)
        if (!row) return s
        if (row.error) return { ...s, error: row.error, result: undefined }
        return {
          ...s,
          error: undefined,
          result: {
            score: row.score,
            ai_guess: row.ai_guess,
            roast: row.roast,
            is_safe: row.is_safe,
            evaluation_token: row.evaluation_token,
          },
        }
      })
      setSubmissions(nextSubs)
      const nextTotals = mergeRoundIntoTotals(totalsRef.current, nextSubs)
      setAuthoritativeTotals(nextTotals)

      await channelRef.current?.send({
        type: 'broadcast',
        event: 'judgements',
        payload: { results: merged, totals: nextTotals },
      })

      setJudgeToast(null)
      setStatus('reveal')
      setRevealIndex(0)
      await channelRef.current?.send({
        type: 'broadcast',
        event: 'reveal',
        payload: { index: 0 },
      })
    })()
  }, [isHost, status, submissions.length, playerId, setAuthoritativeTotals])

  const broadcastReveal = useCallback((index: number, done = false) => {
    setRevealIndex(index)
    let roundWinner: { nickname: string; line: string } | undefined
    if (done) {
      setStatus('done')
      const winner = uniqueRoundWinner(submissionsRef.current)
      if (winner) {
        roundWinner = { nickname: winner.nickname, line: pickRoundWinLine() }
        pushCloud({
          text: `${roundWinner.nickname} ${roundWinner.line}`,
          tone: 'win',
          lifetimeMs: 4800,
        })
      }
    }
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'reveal',
      payload: { index, done, roundWinner },
    })
  }, [pushCloud])

  const goReveal = (next: number) => {
    if (!isHost) return
    const max = orderedSubmissions.length - 1
    if (max < 0) return
    const clamped = Math.max(0, Math.min(next, max))
    broadcastReveal(clamped, false)
  }

  const setRoomDuration = (next: DrawDurationMs) => {
    if (!isHost) return
    if (statusRef.current !== 'lobby' && statusRef.current !== 'done') return
    setDurationMs(next)
    durationRef.current = next
    if (!channelRef.current) return
    void channelRef.current.send({
      type: 'broadcast',
      event: 'room',
      payload: {
        status: statusRef.current,
        prompt: promptRef.current,
        hostId: playerId,
        durationMs: next,
      } satisfies RoomBroadcast,
    })
  }

  const startRoom = () => {
    if (!isHost || !channelRef.current) return
    if (players.length < 2) {
      setRoomError('En az 2 kişi olmalı.')
      return
    }
    if (players.length > MAX_ROOM_PLAYERS) {
      setRoomError(`En fazla ${MAX_ROOM_PLAYERS} kişi.`)
      return
    }
    setRoomError(null)
    setSubmissions([])
    setRevealIndex(0)
    setGroupCardUrl(null)
    setGroupCardBlob(null)
    groupCardBlobRef.current = null
    setShareMsg(null)
    setGalleryMsg(null)
    setJudgeToast(null)
    setShowMyDrawing(false)
    setLocked(false)
    submittedRef.current = false
    groupJudgeStartedRef.current = false
    totalsAppliedRoundRef.current = false
    setCommentOpen(false)
    setCommentDraft('')
    roundPlayerIdsRef.current = playersRef.current.map((p) => p.playerId)
    const nextPrompt = pickFreshPrompt()
    const countdownAt = Date.now() + 3000
    setPrompt(nextPrompt)
    void channelRef.current.send({
      type: 'broadcast',
      event: 'room',
      payload: {
        status: 'countdown',
        prompt: nextPrompt,
        hostId: playerId,
        durationMs: durationRef.current,
        countdownAt,
      } satisfies RoomBroadcast,
    })
    setStatus('countdown')
    setCountdown(3)
  }

  const finishMine = useCallback(
    async (canvas: HTMLCanvasElement) => {
      if (submittedRef.current) return
      submittedRef.current = true
      setLocked(true)

      let submission: Submission
      try {
        const packet = exportCanvasPacket(canvas)
        submission = {
          playerId,
          nickname,
          imageBase64: packet.imageBase64,
          isEmpty: packet.isEmpty,
        }
      } catch {
        // Export patlasa bile teslimi kilitleme — boş tuval gönder
        const blank = document.createElement('canvas')
        blank.width = 8
        blank.height = 8
        const blankCtx = blank.getContext('2d')
        blankCtx?.fillRect(0, 0, 8, 8)
        submission = {
          playerId,
          nickname,
          imageBase64: blank.toDataURL('image/jpeg', 0.5),
          isEmpty: true,
        }
      }

      setSubmissions((prev) => {
        if (prev.some((p) => p.playerId === playerId)) {
          return prev.map((p) => (p.playerId === playerId ? submission : p))
        }
        return [...prev, submission]
      })

      try {
        await channelRef.current?.send({
          type: 'broadcast',
          event: 'submission',
          payload: submission,
        })
      } catch {
        // Realtime gecikse bile lokal submission host tarafında grace ile ilerler
      }
    },
    [nickname, playerId],
  )

  const handleCopyLink = async () => {
    const ok = await copyText(shareUrl)
    setCopyMsg(ok ? 'Link kopyalandı!' : 'Kopyalanamadı, uzun basıp seç.')
  }

  const handleInviteWhatsApp = () => {
    openWhatsAppShare(buildInviteText(code, shareUrl))
    setCopyMsg('WhatsApp açıldı — davet mesajını gönder.')
  }

  const playAgain = () => {
    if (!isHost) return
    startRoom()
  }

  const endGame = () => {
    if (!isHost || !channelRef.current) return
    const winner = overallWinner(totalsRef.current)
    if (winner) {
      pushCloud({
        text: `${winner.nickname} oyunu kazandı!`,
        subtitle: `${winner.total} puan`,
        tone: 'game',
        lifetimeMs: 5600,
      })
    }
    setStatus('finished')
    void channelRef.current.send({
      type: 'broadcast',
      event: 'room',
      payload: {
        status: 'finished',
        prompt: promptRef.current,
        hostId: playerId,
        durationMs: durationRef.current,
        totals: totalsRef.current,
      } satisfies RoomBroadcast,
    })
  }

  const resetToLobby = () => {
    if (!isHost || !channelRef.current) return
    setTotals({})
    totalsRef.current = {}
    totalsAppliedRoundRef.current = false
    setSubmissions([])
    setStatus('lobby')
    void channelRef.current.send({
      type: 'broadcast',
      event: 'room',
      payload: {
        status: 'lobby',
        prompt: '',
        hostId: playerId,
        durationMs: durationRef.current,
        totals: {},
      } satisfies RoomBroadcast,
    })
  }

  const sendComment = async () => {
    const text = commentDraft.trim().slice(0, 80)
    const target = orderedSubmissions[revealIndex]
    if (!text || !target || commentBusy) return
    setCommentBusy(true)
    const payload: RoomComment = {
      id: randomId(),
      targetPlayerId: target.playerId,
      fromPlayerId: playerId,
      fromNickname: nickname,
      text,
    }
    pushCloud({
      text,
      subtitle: nickname,
      tone: 'comment',
      lifetimeMs: 4500,
    })
    try {
      await channelRef.current?.send({
        type: 'broadcast',
        event: 'comment',
        payload,
      })
    } catch {
      // local cloud already shown
    }
    setCommentDraft('')
    setCommentOpen(false)
    setCommentBusy(false)
  }

  useEffect(() => {
    if (status !== 'done' || submissions.length === 0) return
    let revoked: string | null = null
    let cancelled = false
    void (async () => {
      try {
        const blob = await buildGroupRecapPng(
          prompt,
          submissions.map((s) => ({
            nickname: s.nickname,
            score: s.result?.score ?? 0,
            imageDataUrl: s.imageBase64,
            roast: s.result?.roast,
          })),
        )
        if (cancelled) return
        groupCardBlobRef.current = blob
        setGroupCardBlob(blob)
        revoked = URL.createObjectURL(blob)
        setGroupCardUrl(revoked)
      } catch {
        if (!cancelled) setShareMsg('Grup kartı oluşturulamadı.')
      }
    })()
    return () => {
      cancelled = true
      if (revoked) URL.revokeObjectURL(revoked)
      groupCardBlobRef.current = null
    }
  }, [status, submissions, prompt])

  const shareImageCard = async (blob: Blob, target: ImageShareTarget | 'download') => {
    if (target === 'download') {
      downloadBlob(blob, 'cizbakalim.jpg')
      setShareMsg('Kart indirildi.')
      return
    }
    const outcome = await shareDrawingImage(blob)
    if (outcome === 'cancelled') {
      setShareMsg(null)
      return
    }
    if (outcome === 'shared') {
      setShareMsg('Paylaş menüsünden uygulamayı seç — yalnızca görsel gider.')
      return
    }
    setShareMsg('Bu cihazda görsel paylaşım yok. Kart indirildi; WhatsApp’ta + ile ekle.')
  }

  const shareGroupCard = async (target: ImageShareTarget | 'download') => {
    setShareBusy(true)
    setShareMsg(null)
    try {
      const blob =
        groupCardBlobRef.current ??
        groupCardBlob ??
        (groupCardUrl ? await (await fetch(groupCardUrl)).blob() : null)
      if (!blob) {
        setShareMsg('Kart henüz hazır değil, bir saniye sonra tekrar dene.')
        return
      }
      await shareImageCard(blob, target)
    } catch {
      setShareMsg('Paylaşım tamamlanamadı.')
    } finally {
      setShareBusy(false)
    }
  }

  const publishMineToGallery = async () => {
    const mine = submissions.find((s) => s.playerId === playerId)
    if (!mine?.result) {
      setGalleryMsg('Senin çizimin / jüri sonucu yok.')
      return
    }
    if (!mine.result.evaluation_token) {
      setGalleryMsg('Galeri jetonu yok — jüri yanıtı eksik veya JWT ayarı yok.')
      return
    }
    if (!mine.result.is_safe) {
      setGalleryMsg('Jüri bu çizimi galeri için uygun bulmadı.')
      return
    }
    setGalleryMsg('Galeriye gönderiliyor…')
    const res = await publishToGallery({
      evaluation_token: mine.result.evaluation_token,
      imageBase64: mine.imageBase64,
    })
    if ('error' in res) {
      setGalleryMsg(res.error)
      return
    }
    setGalleryMsg('Galeriye düştü — çizimin artık orada.')
  }

  if (!code) {
    return <p className="status-msg">Geçersiz oda.</p>
  }

  if (nickGate) {
    return (
      <section className="duel-room">
        <h2>Odaya gir · {code}</h2>
        <label className="field">
          <span>Kullanıcı Adı</span>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value.slice(0, 16))}
            placeholder="Örn: FırçaCanavarı"
            maxLength={16}
          />
        </label>
        <button type="button" className="btn btn--primary" onClick={enterWithNickname}>
          Katıl
        </button>
        {roomError && <p className="status-msg">{roomError}</p>}
      </section>
    )
  }

  const currentReveal = orderedSubmissions[revealIndex]
  const mySubmission = submissions.find((s) => s.playerId === playerId)
  const isDrawingFocus = status === 'drawing' || status === 'countdown'

  return (
    <section className={`duel-room ${isDrawingFocus ? 'duel-room--drawing' : ''}`}>
      {!isDrawingFocus && (
        <header className="duel-head">
          <div>
            <h2>Oda · {code}</h2>
            <p className="muted">
              Sen: <strong>{nickname}</strong>
              {isHost ? ' (Oyun Sahibi)' : ''}
            </p>
          </div>
        </header>
      )}

      {status === 'lobby' && (
        <>
          <div className="invite-bar">
            <button type="button" className="invite-link" onClick={() => void handleCopyLink()}>
              {shareUrl}
            </button>
            <button type="button" className="btn btn--sky" onClick={() => void handleCopyLink()}>
              Linki kopyala
            </button>
            <button type="button" className="btn btn--wa" onClick={handleInviteWhatsApp}>
              Daveti WhatsApp’ta gönder
            </button>
          </div>
          {copyMsg && <p className="muted">{copyMsg}</p>}
        </>
      )}

      {(status === 'lobby' || status === 'done') && (
        <>
          <h3 className="roster-title">Katılanlar ({players.length}/{MAX_ROOM_PLAYERS})</h3>
          <ul className="roster">
            {players.map((p) => (
              <li key={p.playerId}>
                <span>{p.nickname}</span>
                {p.isHost && <em className="role-badge">Oyun Sahibi</em>}
                {p.playerId === playerId && <em className="role-badge role-badge--you">sen</em>}
              </li>
            ))}
          </ul>
          {players.length === 0 && <p className="muted">Bağlanıyor…</p>}

          <div className="duration-picker">
            <p className="duration-picker__label">
              Çizim süresi{isHost ? '' : ` · ${durationSec} sn`}
            </p>
            {isHost ? (
              <div className="tabs" role="radiogroup" aria-label="Çizim süresi">
                {DRAW_DURATION_OPTIONS_MS.map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    role="radio"
                    aria-checked={durationMs === ms}
                    className={`tab ${durationMs === ms ? 'is-active' : ''}`}
                    onClick={() => setRoomDuration(ms)}
                  >
                    {ms / 1000} sn
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">Oyun Sahibi seçer: 10 / 15 / 20 / 30 / 60 sn</p>
            )}
          </div>

          {isHost && status === 'lobby' && (
            <button type="button" className="btn btn--primary btn--xl" onClick={startRoom}>
              Odayı Başlat · {durationSec} sn
            </button>
          )}
          {!isHost && status === 'lobby' && (
            <p className="thinking">Oyun Sahibi başlatınca 3-2-1 gelecek…</p>
          )}
          {roomError && <p className="status-msg">{roomError}</p>}
        </>
      )}

      {status === 'countdown' && countdown !== null && (
        <div className="countdown-wrap">
          <p className="countdown-big" aria-live="assertive">
            {countdown}
          </p>
          <p className="muted">Çizim süresi: {durationSec} sn</p>
        </div>
      )}

      {status === 'drawing' && !locked && (
        <>
          <DrawingCanvas
            key={`${prompt}-${durationMs}`}
            locked={locked}
            autoStartTimer
            durationMs={durationMs}
            promptText={prompt}
            hint={`Sayaç otomatik · ${durationSec} sn · geri al yok`}
            onTimeUp={(c) => void finishMine(c)}
          />
          <p className="muted draw-submit-meta">
            Teslim: {submissions.length}/{players.length || '?'}
          </p>
        </>
      )}

      {status === 'drawing' && locked && (
        <JudgeWaiting
          title="Teslim edildi"
          toast={null}
          progressLabel={`Diğerleri bekleniyor · ${submissions.length}/${expectedSubmitCount()}`}
          drawingDataUrl={mySubmission?.imageBase64 ?? null}
          showDrawing={showMyDrawing}
          onToggleDrawing={() => setShowMyDrawing((v) => !v)}
        />
      )}

      {status === 'judging' && (
        <JudgeWaiting
          title="Jüri yorumluyor"
          toast={judgeToast}
          progressLabel={`Konu: ${prompt} · ${submissions.length}/${players.length || submissions.length} çizim`}
          drawingDataUrl={mySubmission?.imageBase64 ?? null}
          showDrawing={showMyDrawing}
          onToggleDrawing={() => setShowMyDrawing((v) => !v)}
        />
      )}

      {status === 'reveal' && currentReveal && (
        <div className="reveal-card">
          <div className="reveal-nav">
            {isHost ? (
              <>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={revealIndex <= 0}
                  onClick={() => goReveal(revealIndex - 1)}
                >
                  ← Önceki
                </button>
                <p className="reveal-step">
                  {revealIndex + 1} / {orderedSubmissions.length}
                </p>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={revealIndex >= orderedSubmissions.length - 1}
                  onClick={() => goReveal(revealIndex + 1)}
                >
                  Sonraki →
                </button>
              </>
            ) : (
              <p className="reveal-step">
                {revealIndex + 1} / {orderedSubmissions.length} · Oyun Sahibi ilerletiyor
              </p>
            )}
          </div>
          <h3>{currentReveal.nickname}</h3>
          <div className="result-preview result-preview--lg">
            <img src={currentReveal.imageBase64} alt={`${currentReveal.nickname} çizimi`} />
          </div>
          {currentReveal.error && <ServerAway message={currentReveal.error} />}
          {currentReveal.result && !currentReveal.error && (
            <>
              <p className="guess-line">
                Jüri: <strong>{currentReveal.result.ai_guess}</strong>
              </p>
              <p className="score-line">
                <span className="score-num">{currentReveal.result.score}</span>
                <span className="score-den"> / 100</span>
              </p>
              <TypewriterText
                key={`${currentReveal.playerId}:${currentReveal.result.roast}`}
                text={currentReveal.result.roast}
                className="roast-line"
              />
            </>
          )}
          <div className="reveal-comment-row">
            <button type="button" className="btn btn--ghost" onClick={() => setCommentOpen(true)}>
              Yorum yap
            </button>
          </div>
          {isHost && revealIndex >= orderedSubmissions.length - 1 && (
            <div className="reveal-end-actions">
              <button type="button" className="btn btn--primary" onClick={() => broadcastReveal(revealIndex, true)}>
                Özet & Paylaş
              </button>
              <button type="button" className="btn btn--accent" onClick={playAgain}>
                Tekrar Oyna · {durationSec} sn
              </button>
            </div>
          )}
        </div>
      )}

      {status === 'done' && submissions.length > 0 && (
        <div className="final-board">
          <h3>Tur özeti</h3>
          <ol>
            {[...submissions]
              .sort((a, b) => (b.result?.score ?? -1) - (a.result?.score ?? -1))
              .map((s) => {
                const round = s.result?.score ?? 0
                const total = totals[s.playerId]?.total ?? round
                return (
                  <li key={s.playerId}>
                    <strong>{s.nickname}</strong>
                    {s.error ? ' — jüri yok' : ` — ${round} / ${total}`}
                    <span className="score-split muted"> el / toplam</span>
                  </li>
                )
              })}
          </ol>

          {groupCardUrl && (
            <div className="story-card-preview group-card-preview">
              <p className="story-card-label">Grup paylaşım kartı</p>
              <div className="story-card-scroll">
                <img src={groupCardUrl} alt="Grup özet kartı" />
              </div>
            </div>
          )}

          <p className="muted share-hint">Grup kartını paylaş (cihaz menüsünden IG / WA / X)</p>
          <div className="share-grid" role="group" aria-label="Grup kartı paylaşımı">
            <button
              type="button"
              className="btn btn--primary"
              disabled={shareBusy}
              onClick={() => void shareGroupCard('native')}
            >
              Paylaş
            </button>
            <button type="button" className="btn btn--sky" disabled={shareBusy} onClick={() => void shareGroupCard('download')}>
              Kartı İndir
            </button>
          </div>

          {submissions.some((s) => s.playerId === playerId && s.result) && (
            <button type="button" className="btn btn--ghost share-grid__full gallery-self-btn" onClick={() => void publishMineToGallery()}>
              Kendi çizimimi galeriye gönder
            </button>
          )}

          {shareMsg && <p className="status-msg">{shareMsg}</p>}
          {galleryMsg && <p className="status-msg">{galleryMsg}</p>}

          <div className="done-actions">
            {isHost ? (
              <>
                <button type="button" className="btn btn--primary btn--xl" onClick={playAgain}>
                  Tekrar Oyna · {durationSec} sn
                </button>
                <button type="button" className="btn btn--accent btn--xl" onClick={endGame}>
                  Oyunu Bitir
                </button>
              </>
            ) : (
              <p className="thinking">
                Oyun Sahibi “Tekrar Oyna” veya “Oyunu Bitir” deyince devam…
              </p>
            )}
            <button type="button" className="btn btn--ghost" onClick={() => navigate('/')}>
              Ana sayfa
            </button>
          </div>
        </div>
      )}

      {status === 'finished' && (
        <div className="final-board final-board--finished">
          <h3>Oyun bitti</h3>
          {(() => {
            const champ = overallWinner(totals)
            return champ ? (
              <p className="game-winner-line">
                <strong>{champ.nickname}</strong> oyunu kazandı!
              </p>
            ) : (
              <p className="game-winner-line">Berabere — fırçalar eşit yandı.</p>
            )
          })()}
          <ol>
            {Object.entries(totals)
              .map(([id, row]) => ({ id, ...row }))
              .sort((a, b) => b.total - a.total || a.nickname.localeCompare(b.nickname, 'tr'))
              .map((row) => (
                <li key={row.id}>
                  <strong>{row.nickname}</strong> — {row.total} puan
                </li>
              ))}
          </ol>
          <div className="done-actions">
            {isHost ? (
              <button type="button" className="btn btn--primary btn--xl" onClick={resetToLobby}>
                Lobiye dön
              </button>
            ) : (
              <p className="muted">Oyun Sahibi lobiye alınca yeni maç kurulur…</p>
            )}
            <button type="button" className="btn btn--ghost" onClick={() => navigate('/')}>
              Ana sayfa
            </button>
          </div>
        </div>
      )}

      {commentOpen && (
        <div className="comment-modal" role="dialog" aria-modal="true" aria-label="Yorum yaz">
          <div className="comment-modal__card">
            <h3>Yorum yaz</h3>
            <p className="muted">
              {orderedSubmissions[revealIndex]?.nickname ?? 'Oyuncu'} çizimine kısa bir not
            </p>
            <textarea
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value.slice(0, 80))}
              maxLength={80}
              rows={3}
              placeholder="Bu ne böyle ama aşk olsun…"
              autoFocus
            />
            <p className="muted comment-modal__count">{commentDraft.length}/80</p>
            <div className="comment-modal__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setCommentOpen(false)}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn--primary"
                disabled={commentBusy || commentDraft.trim().length < 1}
                onClick={() => void sendComment()}
              >
                Gönder
              </button>
            </div>
          </div>
        </div>
      )}

      <FloatingCloudLayer>
        {clouds.map((c) => (
          <FloatingCloud
            key={c.id}
            id={c.id}
            text={c.text}
            subtitle={c.subtitle}
            tone={c.tone}
            lifetimeMs={c.lifetimeMs}
            onDone={removeCloud}
          />
        ))}
      </FloatingCloudLayer>
    </section>
  )
}
