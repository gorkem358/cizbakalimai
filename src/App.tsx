import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, Link, useParams } from 'react-router-dom'
import { SoloGame } from './components/SoloGame'
import { GalleryGrid } from './components/GalleryGrid'
import { DuelLobby, DuelRoom } from './components/DuelRoom'
import { Seo } from './components/Seo'
import './App.css'

function HomePage() {
  return (
    <main className="page page--home">
      <Seo
        title="ÇizBakalım AI"
        description="10 saniyede çiz, acımasız jüri puanlasın. Solo çiz, grup meydan okuması yap, felaketleri ve ressamları galeride izle."
        path="/"
      />
      <header className="hero hero--landing">
        <div className="hero-doodles" aria-hidden="true">
          <span className="doodle doodle--star">✦</span>
          <span className="doodle doodle--squiggle">～</span>
          <span className="doodle doodle--blob" />
          <span className="doodle doodle--spark">*</span>
        </div>
        <p className="brand">
          ÇizBakalım
          <span className="brand-ai"> AI</span>
        </p>
        <h1>10 saniyede çiz, yapay zeka mahvetsin</h1>
        <p className="lede">Panik. Fırça. Acımasız jüri.</p>
        <div className="hero-actions hero-actions--stack">
          <Link className="btn btn--primary btn--xl btn--wiggle" to="/play">
            Hemen Çiz
          </Link>
          <Link className="btn btn--accent btn--xl" to="/duel">
            Grup Meydan Okuması
          </Link>
          <Link className="btn btn--sky btn--xl" to="/gallery">
            Felaketler
          </Link>
        </div>
      </header>
    </main>
  )
}

function SubPage({ children }: { children: ReactNode }) {
  return (
    <main className="page">
      <Link to="/" className="back-home">
        ← Ana sayfa
      </Link>
      {children}
    </main>
  )
}

function PlayPage() {
  return (
    <SubPage>
      <Seo
        title="Hemen Çiz"
        description="10 saniyelik solo tur: konu gelince çiz, jüri tahmin etsin ve puanlasın. Geri al yok."
        path="/play"
      />
      <SoloGame />
    </SubPage>
  )
}

function DuelLobbyPage() {
  return (
    <SubPage>
      <Seo
        title="Grup Meydan Okuması"
        description="Arkadaşlarınla aynı konuda 10 saniyede çiz. Lobide buluş, birlikte mahvol."
        path="/duel"
      />
      <DuelLobby />
    </SubPage>
  )
}

function DuelRoomPage() {
  const { code = '' } = useParams()
  return (
    <SubPage>
      <Seo
        title={code ? `Oda ${code}` : 'Grup odası'}
        description="Grup çizim odası: herkes aynı konuda çiziyor, jüri sırayla açıklıyor."
        path={code ? `/duel/${code}` : '/duel'}
        noIndex
      />
      <DuelRoom />
    </SubPage>
  )
}

function GalleryPage() {
  return (
    <SubPage>
      <Seo
        title="Felaketler & Ressamlar"
        description="Galeri: düşük puanlı felaketler, yüksek puanlı ressamlar ve en çok gülünen çizimler."
        path="/gallery"
      />
      <GalleryGrid />
    </SubPage>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="app-shell">
        <nav className="topnav">
          <Link to="/" className="brand-link">
            ÇizBakalım <span>AI</span>
          </Link>
        </nav>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/play" element={<PlayPage />} />
          <Route path="/duel" element={<DuelLobbyPage />} />
          <Route path="/duel/:code" element={<DuelRoomPage />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
