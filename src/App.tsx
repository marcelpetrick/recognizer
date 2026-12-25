import { useEffect, useMemo, useRef, useState } from 'react'
import { playFeedbackTone } from './feedback'
import { createChallenge } from './domain/challenge'
import {
  completedDecisionCount,
  createGameRun,
  currentMatch,
  finishTransition,
  selectSymbol,
  type GameRun,
} from './domain/game'
import {
  elapsedMilliseconds,
  finishTimer,
  startTimer,
  type RunTimer,
} from './domain/timer'
import { insertResult, isPersonalBest } from './domain/rankings'
import {
  browserStorage,
  clearGameData,
  defaultGameData,
  loadGameData,
  saveGameData,
  type StoredGameData,
} from './domain/storage'
import { matchingDecisionCount, type SymbolId } from './domain/types'
import { translations } from './i18n'
import { AboutView } from './views/AboutView'
import { GameView } from './views/GameView'
import { HelpView } from './views/HelpView'
import { MenuView } from './views/MenuView'
import { RankingsView } from './views/RankingsView'
import { ResultsView } from './views/ResultsView'
import { SettingsView } from './views/SettingsView'

type View =
  'menu' | 'help' | 'game' | 'results' | 'rankings' | 'settings' | 'about'

export function App() {
  const [view, setView] = useState<View>('menu')
  const [gameData, setGameData] = useState<StoredGameData>(() =>
    loadGameData(browserStorage()),
  )
  const [run, setRun] = useState<GameRun | null>(null)
  const [timer, setTimer] = useState<RunTimer | null>(null)
  const [now, setNow] = useState(0)
  const [selectedSymbolId, setSelectedSymbolId] = useState<SymbolId>()
  const [warning, setWarning] = useState('')
  const sessionId = useRef(0)
  const transitionTimeoutId = useRef<number | null>(null)
  const skipNextSave = useRef(false)
  const [resultSummary, setResultSummary] = useState<{
    rank?: number
    personalBest: boolean
    retained: boolean
  }>()

  const { playerName, challengeSize, soundEnabled, reducedMotion, language } =
    gameData.preferences
  const t = translations[language]

  const elapsed = timer ? elapsedMilliseconds(timer, now) : 0
  const decisionCount = matchingDecisionCount(challengeSize)

  useEffect(() => {
    if (skipNextSave.current) {
      skipNextSave.current = false
      return
    }
    saveGameData(browserStorage(), gameData)
  }, [gameData])

  useEffect(() => {
    document.documentElement.dataset.motion = reducedMotion ? 'reduced' : 'full'
  }, [reducedMotion])

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    if (view !== 'game' || !timer || run?.phase === 'completed') {
      return undefined
    }

    const intervalId = window.setInterval(() => setNow(performance.now()), 100)
    return () => window.clearInterval(intervalId)
  }, [run?.phase, timer, view])

  useEffect(
    () => () => {
      if (transitionTimeoutId.current !== null) {
        window.clearTimeout(transitionTimeoutId.current)
      }
    },
    [],
  )

  const sharedSymbol = useMemo(
    () => (run && run.phase !== 'completed' ? currentMatch(run) : undefined),
    [run],
  )

  function startGame() {
    sessionId.current += 1
    /* v8 ignore if -- defensive: a game starts only from the menu or the results screen, where no card change is pending */
    if (transitionTimeoutId.current !== null) {
      window.clearTimeout(transitionTimeoutId.current)
      transitionTimeoutId.current = null
    }
    const newRun = createGameRun(
      createChallenge(challengeSize),
      Math.floor(Math.random() * 2_147_483_647),
    )
    // performance.now() is monotonic: a wall-clock adjustment (NTP sync,
    // manual change) mid-run cannot corrupt or rewind the elapsed time.
    const startedAt = performance.now()
    setRun(newRun)
    setTimer(startTimer(startedAt))
    setNow(startedAt)
    setSelectedSymbolId(undefined)
    setWarning('')
    setResultSummary(undefined)
    setView('game')
  }

  function updatePreferences(changes: Partial<StoredGameData['preferences']>) {
    setGameData((data) => ({
      ...data,
      preferences: { ...data.preferences, ...changes },
    }))
  }

  function leaveGame() {
    sessionId.current += 1
    if (transitionTimeoutId.current !== null) {
      window.clearTimeout(transitionTimeoutId.current)
      transitionTimeoutId.current = null
    }
    setView('menu')
    setRun(null)
    setTimer(null)
  }

  function clearData() {
    clearGameData(browserStorage())
    skipNextSave.current = true
    setGameData(defaultGameData())
  }

  function handleSelection(symbolId: SymbolId) {
    /* v8 ignore if -- defensive: the game view, the only caller, renders only with a run and a timer */
    if (!run || !timer) {
      return
    }

    const selection = selectSymbol(run, symbolId)
    setRun(selection.run)

    if (selection.result === 'incorrect') {
      if (soundEnabled) {
        playFeedbackTone('incorrect')
      }
      setWarning(t.warningNotShared)
      return
    }

    /* v8 ignore if -- defensive: the card buttons are disabled while a card change is pending */
    if (selection.result !== 'correct') {
      return
    }

    setWarning('')
    if (soundEnabled) {
      playFeedbackTone('correct')
    }
    setSelectedSymbolId(symbolId)
    // The run ends with the final correct selection, not with the card
    // transition after it, so the time freezes here.
    const isFinalSelection = completedDecisionCount(run) + 1 === decisionCount
    const activeTimer = isFinalSelection
      ? finishTimer(timer, performance.now())
      : timer
    setTimer(activeTimer)
    const activeSessionId = sessionId.current
    transitionTimeoutId.current = window.setTimeout(() => {
      /* v8 ignore if -- defensive: every session change also clears this timeout */
      if (activeSessionId !== sessionId.current) {
        return
      }

      const nextRun = finishTransition(selection.run)
      setRun(nextRun)
      setSelectedSymbolId(undefined)

      if (nextRun.phase === 'completed') {
        const result = {
          id: crypto.randomUUID(),
          // Store the raw name, not a localized placeholder: this is
          // persisted and rendered later, potentially under a different
          // language than the one active when the run finished.
          playerName: playerName.trim(),
          challengeSize,
          elapsedMs: elapsedMilliseconds(activeTimer, performance.now()),
          // completedAt is a real-world timestamp for the stored ranking
          // record, unlike the monotonic clock used for run timing.
          completedAt: Date.now(),
        }
        const personalBest = isPersonalBest(gameData.rankings, result)
        const inserted = insertResult(
          gameData.rankings,
          result,
          gameData.nextInsertionOrder,
        )
        setGameData({
          ...gameData,
          rankings: inserted.rankings,
          nextInsertionOrder: gameData.nextInsertionOrder + 1,
        })
        setResultSummary({
          rank: inserted.rank,
          personalBest,
          retained: inserted.retained,
        })
        setView('results')
      }
      transitionTimeoutId.current = null
    }, 240)
  }

  if (view === 'help') {
    return <HelpView t={t} onBack={() => setView('menu')} />
  }

  if (view === 'about') {
    return <AboutView t={t} onBack={() => setView('menu')} />
  }

  if (view === 'results' && run && timer && resultSummary) {
    return (
      <ResultsView
        t={t}
        playerName={playerName}
        challengeSize={challengeSize}
        elapsedMs={elapsedMilliseconds(timer, now)}
        incorrectSelections={run.incorrectSelections}
        personalBest={resultSummary.personalBest}
        retained={resultSummary.retained}
        rank={resultSummary.rank}
        onPlayAgain={startGame}
        onMainMenu={() => setView('menu')}
        onViewRankings={() => setView('rankings')}
      />
    )
  }

  if (view === 'rankings') {
    return (
      <RankingsView
        t={t}
        challengeSize={challengeSize}
        entries={gameData.rankings[challengeSize]}
        onBack={() => setView('menu')}
      />
    )
  }

  if (view === 'settings') {
    return (
      <SettingsView
        t={t}
        soundEnabled={soundEnabled}
        reducedMotion={reducedMotion}
        onUpdatePreferences={updatePreferences}
        onClearData={clearData}
        onBack={() => setView('menu')}
      />
    )
  }

  if (view === 'game' && run && timer && sharedSymbol !== undefined) {
    return (
      <GameView
        t={t}
        run={run}
        completed={completedDecisionCount(run)}
        decisionCount={decisionCount}
        elapsedMs={elapsed}
        warning={warning}
        selectedSymbolId={selectedSymbolId}
        onSelect={handleSelection}
        onLeaveGame={leaveGame}
      />
    )
  }

  return (
    <MenuView
      t={t}
      language={language}
      playerName={playerName}
      challengeSize={challengeSize}
      onUpdatePreferences={updatePreferences}
      onStartGame={startGame}
      onShowHelp={() => setView('help')}
      onShowRankings={() => setView('rankings')}
      onShowSettings={() => setView('settings')}
      onShowAbout={() => setView('about')}
    />
  )
}
