import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { DrawingCanvas } from './DrawingCanvas'
import { ServerAway } from './ServerAway'
import { pickRandomPrompt } from '../lib/prompts'
import {
  DRAW_DURATION_MS,
  DRAW_DURATION_OPTIONS_MS,
  DUEL_CODE_LENGTH,
  MAX_ROOM_PLAYERS,
  type DrawDurationMs,
} from '../lib/constants'
import { exportCanvasToJpegBase64, isEffectivelyEmpty } from '../lib/canvasExport'
import { emptyDrawingResult, evaluateDrawing, publishToGallery } from '../lib/api'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase'
import {
  buildGroupRecapPng,
  buildInviteText,
  buildStoryCardPng,
  downloadBlob,
  openWhatsAppShare,
  shareDrawingImage,
  type ImageShareTarget,
} from '../lib/storyCard'
import type { EvaluateResponse } from '../lib/types'

type RoomStatus = 'lobby' | 'countdown' | 'drawing' | 'reveal' | 'done'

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
}

function isDrawDurationMs(value: unknown): value is DrawDurationMs {
  return DRAW_DURATION_OPTIONS_MS.includes(value as DrawDurationMs)
}

type Submission = {
  playerId: string
  nickname: string
  imageBase64: string
  result?: EvaluateResponse
  error?: string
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
  const [nickname, setNickname] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  const createRoom = () => {
    if (!isSupabaseConfigured()) {
      setError('Grup odası için Supabase Realtime gerekir (.env).')
      return
    }
    const nick = nickname.trim()
    if (nick.length < 2) {
      setError('En az 2 karakterlik bir rumuz yaz.')
      return
    }
    const code = randomCode()
    const hostId = randomId()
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
      setError('En az 2 karakterlik bir rumuz yaz.')
      return
    }
    if (code.length < 4) {
      setError('Oda kodunu gir.')
      return
    }
    sessionStorage.setItem(`duel:${code}:role`, 'guest')
    sessionStorage.setItem(`duel:${code}:playerId`, randomId())
    sessionStorage.setItem(`duel:${code}:nickname`, nick)
    navigate(`/duel/${code}`)
  }

  return (
    <section className="duel-lobby">
      <h2>Grup Meydan Okuması</h2>
      <p>En fazla {MAX_ROOM_PLAYERS} kişi. Rumuz al, oda oluştur veya koda katıl.</p>

      <div className="lobby-grid">
        <label className="field">
          <span>Rumuzun</span>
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
  const [nickname, setNickname] = useState(sessionStorage.getItem(`duel:${code}:nickname`) ?? '')
  const [nickGate, setNickGate] = useState(!sessionStorage.getItem(`duel:${code}:nickname`))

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
  const [groupCardUrl, setGroupCardUrl] = useState<string | null>(null)
  const [groupCardBlob, setGroupCardBlob] = useState<Blob | null>(null)
  const [myCardBlob, setMyCardBlob] = useState<Blob | null>(null)
  const groupCardBlobRef = useRef<Blob | null>(null)
  const myCardBlobRef = useRef<Blob | null>(null)

  const shareUrl = useMemo(() => `${window.location.origin}/duel/${code}`, [code])
  const durationSec = durationMs / 1000

  const channelRef = useRef<RealtimeChannel | null>(null)
  const statusRef = useRef(status)
  const promptRef = useRef(prompt)
  const durationRef = useRef(durationMs)
  const submissionsRef = useRef(submissions)
  const playersRef = useRef(players)
  const evaluatingRef = useRef(false)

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

  const enterWithNickname = () => {
    const nick = nickname.trim()
    if (nick.length < 2) {
      setRoomError('En az 2 karakterlik rumuz yaz.')
      return
    }
    sessionStorage.setItem(`duel:${code}:nickname`, nick)
    if (!sessionStorage.getItem(`duel:${code}:role`)) {
      sessionStorage.setItem(`duel:${code}:role`, 'guest')
    }
    setNickGate(false)
    setRoomError(null)
  }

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
        }
        if (isDrawDurationMs(room.durationMs)) {
          setDurationMs(room.durationMs)
          durationRef.current = room.durationMs
        }
        setStatus(room.status)
        if (room.status === 'lobby' || room.status === 'countdown') {
          setSubmissions([])
          setRevealIndex(0)
          setGroupCardUrl(null)
          setGroupCardBlob(null)
          setMyCardBlob(null)
          groupCardBlobRef.current = null
          myCardBlobRef.current = null
          setShareMsg(null)
          setGalleryMsg(null)
          setLocked(false)
          evaluatingRef.current = false
        }
        if (room.status === 'countdown' && room.countdownAt) {
          setCountdown(Math.max(1, Math.ceil((room.countdownAt - Date.now()) / 1000)))
        }
        if (room.status === 'drawing') {
          setLocked(false)
        }
        if (room.status === 'reveal') {
          setRevealIndex(0)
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
      .on('broadcast', { event: 'reveal' }, ({ payload }) => {
        const data = payload as { index: number; done?: boolean }
        if (data.done) {
          setStatus('done')
          return
        }
        setRevealIndex(Math.max(0, data.index))
        setStatus('reveal')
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
  }, [code, playerId, nickname, isHost, nickGate, syncPlayersFromPresence])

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

  // Host: everyone submitted → reveal
  useEffect(() => {
    if (!isHost || status !== 'drawing') return
    const expected = playersRef.current.length
    if (expected < 2) return
    if (submissions.length < expected) return
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'room',
      payload: {
        status: 'reveal',
        prompt: promptRef.current,
        hostId: playerId,
        durationMs: durationRef.current,
      } satisfies RoomBroadcast,
    })
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'reveal',
      payload: { index: 0 },
    })
    setStatus('reveal')
    setRevealIndex(0)
  }, [submissions, isHost, status, playerId])

  const broadcastReveal = useCallback((index: number, done = false) => {
    setRevealIndex(index)
    if (done) setStatus('done')
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'reveal',
      payload: { index, done },
    })
  }, [])

  const goReveal = (next: number) => {
    const max = submissions.length - 1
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
    setMyCardBlob(null)
    groupCardBlobRef.current = null
    myCardBlobRef.current = null
    setShareMsg(null)
    setGalleryMsg(null)
    setLocked(false)
    evaluatingRef.current = false
    const nextPrompt = pickRandomPrompt().text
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
      if (evaluatingRef.current) return
      evaluatingRef.current = true
      setLocked(true)

      const nick = nickname
      const imageBase64 = exportCanvasToJpegBase64(canvas)
      let result: EvaluateResponse | undefined
      let error: string | undefined

      if (isEffectivelyEmpty(canvas)) {
        result = emptyDrawingResult(promptRef.current)
      } else {
        const outcome = await evaluateDrawing({
          imageBase64,
          prompt: promptRef.current,
          mode: 'duel',
        })
        if (outcome.ok) {
          result = outcome.data
        } else {
          error = outcome.message
        }
      }

      const submission: Submission = {
        playerId,
        nickname: nick,
        imageBase64,
        result,
        error,
      }

      setSubmissions((prev) => {
        if (prev.some((p) => p.playerId === playerId)) {
          return prev.map((p) => (p.playerId === playerId ? submission : p))
        }
        return [...prev, submission]
      })

      await channelRef.current?.send({
        type: 'broadcast',
        event: 'submission',
        payload: submission,
      })

      evaluatingRef.current = false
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

  // Host otomatik ilerletir; herkes aynı ekranı broadcast ile görür
  useEffect(() => {
    if (!isHost || status !== 'reveal') return
    if (submissions.length === 0) return
    const t = window.setTimeout(() => {
      if (revealIndex >= submissions.length - 1) {
        broadcastReveal(revealIndex, true)
        return
      }
      broadcastReveal(revealIndex + 1, false)
    }, 5500)
    return () => window.clearTimeout(t)
  }, [isHost, status, revealIndex, submissions.length, broadcastReveal])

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

        const mine = submissions.find((s) => s.playerId === playerId)
        if (mine?.result) {
          const mineBlob = await buildStoryCardPng({
            prompt,
            score: mine.result.score,
            aiGuess: mine.result.ai_guess,
            roast: mine.result.roast,
            drawingDataUrl: mine.imageBase64,
          })
          if (cancelled) return
          myCardBlobRef.current = mineBlob
          setMyCardBlob(mineBlob)
        }
      } catch {
        if (!cancelled) setShareMsg('Grup kartı oluşturulamadı.')
      }
    })()
    return () => {
      cancelled = true
      if (revoked) URL.revokeObjectURL(revoked)
      groupCardBlobRef.current = null
      myCardBlobRef.current = null
    }
  }, [status, submissions, prompt, playerId])

  const shareImageCard = async (blob: Blob, target: ImageShareTarget | 'download') => {
    if (target === 'download') {
      downloadBlob(blob, 'cizbakalim.jpg')
      setShareMsg('Kart indirildi.')
      return
    }
    // Blob hazır olmalı — uzun await user-gesture’ı bozmasın
    const outcome = await shareDrawingImage(blob, '', target)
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

  const shareMyDrawing = async (target: ImageShareTarget | 'download') => {
    setShareBusy(true)
    setShareMsg(null)
    try {
      let blob = myCardBlobRef.current ?? myCardBlob
      if (!blob) {
        const mine = submissions.find((s) => s.playerId === playerId)
        if (!mine?.result) {
          setShareMsg('Senin çizimin / jüri sonucu yok.')
          return
        }
        blob = await buildStoryCardPng({
          prompt,
          score: mine.result.score,
          aiGuess: mine.result.ai_guess,
          roast: mine.result.roast,
          drawingDataUrl: mine.imageBase64,
        })
        myCardBlobRef.current = blob
        setMyCardBlob(blob)
      }
      await shareImageCard(blob, target)
    } catch {
      setShareMsg('Çizimin paylaşılamadı.')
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
          <span>Rumuzun</span>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value.slice(0, 16))}
            placeholder="Rumuz"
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

  const currentReveal = submissions[revealIndex]

  return (
    <section className="duel-room">
      <header className="duel-head">
        <div>
          <h2>Oda · {code}</h2>
          <p className="muted">
            Sen: <strong>{nickname}</strong>
            {isHost ? ' (Oyun Sahibi)' : ''}
          </p>
        </div>
      </header>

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
              <p className="muted">Oyun Sahibi seçer: 10 / 30 / 60 sn</p>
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

      {status === 'drawing' && (
        <>
          <DrawingCanvas
            key={`${prompt}-${durationMs}`}
            locked={locked}
            autoStartTimer
            durationMs={durationMs}
            promptText={prompt}
            hint={`Sayaç otomatik başlar · ${durationSec} sn · geri al yok`}
            onTimeUp={(c) => void finishMine(c)}
          />
          <p className="muted">
            Teslim: {submissions.length}/{players.length || '?'}
          </p>
        </>
      )}

      {status === 'reveal' && currentReveal && (
        <div className="reveal-card">
          <div className="reveal-nav">
            <button
              type="button"
              className="btn btn--ghost"
              disabled={revealIndex <= 0}
              onClick={() => goReveal(revealIndex - 1)}
            >
              ← Önceki
            </button>
            <p className="reveal-step">
              {revealIndex + 1} / {submissions.length}
            </p>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={revealIndex >= submissions.length - 1}
              onClick={() => goReveal(revealIndex + 1)}
            >
              Sonraki →
            </button>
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
              <p className="roast-line">{currentReveal.result.roast}</p>
            </>
          )}
          {revealIndex >= submissions.length - 1 && (
            <button type="button" className="btn btn--primary" onClick={() => broadcastReveal(revealIndex, true)}>
              Özet & Paylaş
            </button>
          )}
        </div>
      )}

      {status === 'done' && submissions.length > 0 && (
        <div className="final-board">
          <h3>Tur özeti</h3>
          <ol>
            {[...submissions]
              .sort((a, b) => (b.result?.score ?? -1) - (a.result?.score ?? -1))
              .map((s) => (
                <li key={s.playerId}>
                  <strong>{s.nickname}</strong>
                  {s.error ? ' — jüri yok' : ` — ${s.result?.score ?? 0}/100`}
                </li>
              ))}
          </ol>

          {groupCardUrl && (
            <div className="story-card-preview group-card-preview">
              <p className="story-card-label">Grup paylaşım kartı</p>
              <div className="story-card-scroll">
                <img src={groupCardUrl} alt="Grup özet kartı" />
              </div>
            </div>
          )}

          <p className="muted share-hint">Grup kartını görsel olarak paylaş</p>
          <div className="share-grid" role="group" aria-label="Grup kartı paylaşımı">
            <button type="button" className="btn btn--ig" disabled={shareBusy} onClick={() => void shareGroupCard('ig')}>
              Instagram
            </button>
            <button type="button" className="btn btn--wa" disabled={shareBusy} onClick={() => void shareGroupCard('wa')}>
              WhatsApp
            </button>
            <button type="button" className="btn btn--x" disabled={shareBusy} onClick={() => void shareGroupCard('x')}>
              X
            </button>
            <button type="button" className="btn btn--sky" disabled={shareBusy} onClick={() => void shareGroupCard('download')}>
              Kartı İndir
            </button>
          </div>

          {submissions.some((s) => s.playerId === playerId && s.result) && (
            <>
              <p className="muted share-hint">Kendi çizimini paylaş</p>
              <div className="share-grid" role="group" aria-label="Kendi çizimimi paylaş">
                <button type="button" className="btn btn--wa" disabled={shareBusy} onClick={() => void shareMyDrawing('wa')}>
                  WhatsApp
                </button>
                <button type="button" className="btn btn--x" disabled={shareBusy} onClick={() => void shareMyDrawing('x')}>
                  X
                </button>
                <button type="button" className="btn btn--ig" disabled={shareBusy} onClick={() => void shareMyDrawing('ig')}>
                  Instagram
                </button>
                <button
                  type="button"
                  className="btn btn--sky"
                  disabled={shareBusy}
                  onClick={() => void shareMyDrawing('download')}
                >
                  İndir
                </button>
                <button
                  type="button"
                  className="btn btn--ghost share-grid__full"
                  onClick={() => void publishMineToGallery()}
                >
                  Bu rezaleti galeriye gönder
                </button>
              </div>
            </>
          )}

          {shareMsg && <p className="status-msg">{shareMsg}</p>}
          {galleryMsg && <p className="status-msg">{galleryMsg}</p>}

          <div className="done-actions">
            {isHost ? (
              <button type="button" className="btn btn--primary btn--xl" onClick={playAgain}>
                Tekrar Oyna · {durationSec} sn
              </button>
            ) : (
              <p className="thinking">
                Oyun Sahibi “Tekrar Oyna” deyince yeni tur başlar ({durationSec} sn)…
              </p>
            )}
            <button type="button" className="btn btn--accent" onClick={() => navigate('/')}>
              Ana sayfa
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
