import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, Link } from 'react-router-dom'
import { SoloGame } from './components/SoloGame'
import { GalleryGrid } from './components/GalleryGrid'
import { DuelLobby, DuelRoom } from './components/DuelRoom'
import './App.css'

function HomePage() {
  return (
    <main className="page page--home">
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
          <Route
            path="/play"
            element={
              <SubPage>
                <SoloGame />
              </SubPage>
            }
          />
          <Route
            path="/duel"
            element={
              <SubPage>
                <DuelLobby />
              </SubPage>
            }
          />
          <Route
            path="/duel/:code"
            element={
              <SubPage>
                <DuelRoom />
              </SubPage>
            }
          />
          <Route
            path="/gallery"
            element={
              <SubPage>
                <GalleryGrid />
              </SubPage>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
