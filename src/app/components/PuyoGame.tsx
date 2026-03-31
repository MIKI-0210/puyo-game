'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

// ─────────────────────────────────────────────
// CONSTANTS & TYPES
// ─────────────────────────────────────────────

const COLS = 6
const ROWS = 13
const VISIBLE_ROWS = 12
const CELL = 46

type Color = 'red' | 'yellow' | 'green' | 'blue' | 'purple'
type Cell = Color | null

const COLORS: Color[] = ['red', 'yellow', 'green', 'blue', 'purple']

const COLOR_CFG: Record<Color, { grad: string; glow: string; border: string; dark: string }> = {
  red:    { grad: 'radial-gradient(circle at 35% 28%, #ff9090, #dd2200 55%, #880000)', glow: 'rgba(255,60,0,0.65)',    border: '#ff5533', dark: '#880000' },
  yellow: { grad: 'radial-gradient(circle at 35% 28%, #fff7a0, #ffd700 55%, #cc8800)', glow: 'rgba(255,210,0,0.65)',   border: '#ffee00', dark: '#886600' },
  green:  { grad: 'radial-gradient(circle at 35% 28%, #aaff88, #22cc44 55%, #0a6620)', glow: 'rgba(34,200,80,0.65)',   border: '#44ee44', dark: '#0a6620' },
  blue:   { grad: 'radial-gradient(circle at 35% 28%, #99ccff, #3399ff 55%, #0033bb)', glow: 'rgba(50,140,255,0.65)',  border: '#55aaff', dark: '#0033bb' },
  purple: { grad: 'radial-gradient(circle at 35% 28%, #ee99ff, #bb44ff 55%, #6600bb)', glow: 'rgba(180,80,255,0.65)', border: '#cc66ff', dark: '#6600bb' },
}

interface Pair {
  mainColor: Color
  subColor: Color
  x: number
  y: number
  rotation: number
}

type Phase = 'idle' | 'playing' | 'chain' | 'gameover'

interface GameState {
  board: Cell[][]
  pair: Pair | null
  nextColors: { main: Color; sub: Color }
  score: number
  level: number
  chain: number
  maxChain: number
  phase: Phase
  poppingCells: Set<string>
}

interface Connections { top: boolean; bottom: boolean; left: boolean; right: boolean }

// ─────────────────────────────────────────────
// PURE GAME LOGIC
// ─────────────────────────────────────────────

function emptyBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null))
}

function randColor(): Color {
  return COLORS[Math.floor(Math.random() * COLORS.length)]
}

function subPos(pair: Pair): { x: number; y: number } {
  const off = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]
  return { x: pair.x + off[pair.rotation].x, y: pair.y + off[pair.rotation].y }
}

function isValid(pair: Pair, board: Cell[][]): boolean {
  return [{ x: pair.x, y: pair.y }, subPos(pair)].every(
    (p) => p.x >= 0 && p.x < COLS && p.y >= 0 && p.y < ROWS && board[p.y]?.[p.x] === null
  )
}

function placePair(pair: Pair, board: Cell[][]): Cell[][] {
  const nb = board.map((r) => [...r])
  const sp = subPos(pair)
  nb[pair.y][pair.x] = pair.mainColor
  if (sp.y >= 0 && sp.y < ROWS && sp.x >= 0 && sp.x < COLS) nb[sp.y][sp.x] = pair.subColor
  return applyGravity(nb)
}

function applyGravity(board: Cell[][]): Cell[][] {
  const nb = emptyBoard()
  for (let c = 0; c < COLS; c++) {
    let w = ROWS - 1
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r][c] !== null) { nb[w][c] = board[r][c]; w-- }
    }
  }
  return nb
}

function floodFill(board: Cell[][], vis: boolean[][], r: number, c: number, color: Color): Array<[number, number]> {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS || vis[r][c] || board[r][c] !== color) return []
  vis[r][c] = true
  const cells: Array<[number, number]> = [[r, c]]
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    cells.push(...floodFill(board, vis, r + dr, c + dc, color))
  }
  return cells
}

function findGroups(board: Cell[][]): { newBoard: Cell[][]; popped: number; poppingCells: Set<string> } {
  const vis = Array.from({ length: ROWS }, () => Array(COLS).fill(false))
  const toPop: Array<[number, number]> = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const color = board[r][c]
      if (color && !vis[r][c]) {
        const g = floodFill(board, vis, r, c, color)
        if (g.length >= 4) toPop.push(...g)
      }
    }
  }
  if (toPop.length === 0) return { newBoard: board, popped: 0, poppingCells: new Set() }
  const nb = board.map((r) => [...r])
  const pc = new Set(toPop.map(([r, c]) => `${r},${c}`))
  for (const [r, c] of toPop) nb[r][c] = null
  return { newBoard: nb, popped: toPop.length, poppingCells: pc }
}

function calcScore(popped: number, chainNum: number): number {
  return popped * 10 * Math.max(1, (chainNum <= 1 ? 1 : (chainNum - 1) * 8))
}

function getConnections(board: Cell[][], visRow: number, col: number): Connections {
  const color = board[visRow + 1]?.[col]
  if (!color) return { top: false, bottom: false, left: false, right: false }
  return {
    top:    board[visRow]?.[col] === color,
    bottom: board[visRow + 2]?.[col] === color,
    left:   board[visRow + 1]?.[col - 1] === color,
    right:  board[visRow + 1]?.[col + 1] === color,
  }
}

// ─────────────────────────────────────────────
// ACCESSORY COMPONENTS
// ─────────────────────────────────────────────

function Accessory({ color, size }: { color: Color; size: number }) {
  const s = size

  if (color === 'red') {
    // Baseball cap
    return (
      <div style={{ position: 'absolute', top: -s * 0.28, left: '50%', transform: 'translateX(-52%)', width: s * 0.82, pointerEvents: 'none' }}>
        <div style={{ position: 'relative', width: '100%', height: s * 0.38 }}>
          {/* dome */}
          <div style={{ position: 'absolute', top: 0, left: '8%', width: '84%', height: '75%', background: 'linear-gradient(160deg, #ff5533, #cc1100)', borderRadius: '60% 60% 0 0' }} />
          {/* white stripe */}
          <div style={{ position: 'absolute', top: '22%', left: '10%', width: '80%', height: '14%', background: 'rgba(255,255,255,0.5)', borderRadius: 2 }} />
          {/* brim band */}
          <div style={{ position: 'absolute', bottom: '12%', left: 0, right: 0, height: 5, background: '#aa0000', borderRadius: 2 }} />
          {/* bill */}
          <div style={{ position: 'absolute', bottom: 0, right: -s * 0.12, width: '42%', height: 5, background: '#880000', borderRadius: '0 3px 3px 0', transform: 'perspective(30px) rotateX(10deg)' }} />
        </div>
      </div>
    )
  }

  if (color === 'yellow') {
    // Star sunglasses
    return (
      <div style={{ position: 'absolute', top: s * 0.51, left: '50%', transform: 'translateX(-50%)', width: s * 0.9, pointerEvents: 'none' }}>
        <div style={{ position: 'relative', width: '100%', height: s * 0.3 }}>
          {/* left lens (star shape via clip) */}
          <div style={{ position: 'absolute', left: 0, top: 0, width: '43%', height: '100%', background: 'rgba(255,220,0,0.75)', border: '2px solid #bb7700', borderRadius: '4px 10px 4px 10px', transform: 'rotate(-6deg)' }} />
          {/* star decoration */}
          <div style={{ position: 'absolute', left: '8%', top: '10%', fontSize: s * 0.14, lineHeight: 1, color: '#ffdd00' }}>★</div>
          {/* bridge */}
          <div style={{ position: 'absolute', left: '45%', top: '38%', width: '10%', height: 3, background: '#bb7700' }} />
          {/* right lens */}
          <div style={{ position: 'absolute', right: 0, top: 0, width: '43%', height: '100%', background: 'rgba(255,220,0,0.75)', border: '2px solid #bb7700', borderRadius: '10px 4px 10px 4px', transform: 'rotate(6deg)' }} />
          <div style={{ position: 'absolute', right: '8%', top: '10%', fontSize: s * 0.14, lineHeight: 1, color: '#ffdd00' }}>★</div>
        </div>
      </div>
    )
  }

  if (color === 'green') {
    // Rasta tam
    return (
      <div style={{ position: 'absolute', top: -s * 0.35, left: '50%', transform: 'translateX(-50%)', width: s * 0.8, pointerEvents: 'none' }}>
        <div style={{ position: 'relative', width: '100%', height: s * 0.44, overflow: 'hidden', borderRadius: '50% 50% 20% 20%' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '34%', background: 'linear-gradient(180deg, #ee1100, #cc0000)' }} />
          <div style={{ position: 'absolute', top: '34%', left: 0, right: 0, height: '33%', background: '#ffd700' }} />
          <div style={{ position: 'absolute', top: '67%', left: 0, right: 0, height: '33%', background: '#009900' }} />
          {/* shine */}
          <div style={{ position: 'absolute', top: '8%', left: '20%', width: '30%', height: '25%', background: 'rgba(255,255,255,0.25)', borderRadius: '50%', filter: 'blur(2px)' }} />
        </div>
        {/* brim */}
        <div style={{ position: 'absolute', bottom: -2, left: -3, right: -3, height: 5, background: '#333', borderRadius: 3 }} />
        {/* pom top */}
        <div style={{ position: 'absolute', top: -5, left: '50%', transform: 'translateX(-50%)', width: 7, height: 7, background: '#ffcc00', borderRadius: '50%' }} />
      </div>
    )
  }

  if (color === 'blue') {
    // Round professor glasses — centered on eyes (eyes are at ~66% from top)
    // glasses height = s*0.30, so top = s*0.66 - s*0.15 = s*0.51
    return (
      <div style={{ position: 'absolute', top: s * 0.51, left: '50%', transform: 'translateX(-50%)', width: s * 0.9, pointerEvents: 'none' }}>
        <div style={{ position: 'relative', width: '100%', height: s * 0.30 }}>
          {/* left ear piece */}
          <div style={{ position: 'absolute', left: -7, top: '30%', width: 7, height: 2.5, background: '#1155dd', borderRadius: 1 }} />
          {/* left frame */}
          <div style={{ position: 'absolute', left: 0, top: 0, width: '43%', height: '100%', border: '2.5px solid #1155dd', borderRadius: '50%', background: 'rgba(80,140,255,0.22)' }} />
          {/* bridge */}
          <div style={{ position: 'absolute', left: '45%', top: '38%', width: '10%', height: 2.5, background: '#1155dd' }} />
          {/* right frame */}
          <div style={{ position: 'absolute', right: 0, top: 0, width: '43%', height: '100%', border: '2.5px solid #1155dd', borderRadius: '50%', background: 'rgba(80,140,255,0.22)' }} />
          {/* right ear piece */}
          <div style={{ position: 'absolute', right: -7, top: '30%', width: 7, height: 2.5, background: '#1155dd', borderRadius: 1 }} />
        </div>
      </div>
    )
  }

  if (color === 'purple') {
    // Beret
    return (
      <div style={{ position: 'absolute', top: -s * 0.24, left: '50%', transform: 'translateX(-46%) rotate(-10deg)', width: s * 0.75, pointerEvents: 'none' }}>
        <div style={{ position: 'relative', width: '100%', height: s * 0.28 }}>
          {/* beret body */}
          <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #cc55ff, #880acc)', borderRadius: '50% 60% 40% 50% / 60% 50% 60% 40%', boxShadow: 'inset 0 2px 5px rgba(255,255,255,0.25)' }} />
          {/* stem */}
          <div style={{ position: 'absolute', top: -3, right: '22%', width: 4, height: 5, background: '#ddaaff', borderRadius: '50% 50% 0 0' }} />
          {/* band */}
          <div style={{ position: 'absolute', bottom: -1, left: -2, right: -2, height: 4, background: '#550088', borderRadius: 4 }} />
        </div>
      </div>
    )
  }

  return null
}

// ─────────────────────────────────────────────
// PUYO CELL
// ─────────────────────────────────────────────

function PuyoCell({
  color,
  isPopping,
  size,
  conn,
}: {
  color: Cell
  isPopping: boolean
  size: number
  conn?: Connections
}) {
  if (!color) return <div style={{ width: size, height: size }} />

  const cfg = COLOR_CFG[color]
  const c = conn ?? { top: false, bottom: false, left: false, right: false }

  // Adjust border-radius based on connections to create blob shape
  const tl = c.top || c.left   ? '22%' : '50%'
  const tr = c.top || c.right  ? '22%' : '50%'
  const br = c.bottom || c.right ? '22%' : '50%'
  const bl = c.bottom || c.left  ? '22%' : '50%'

  return (
    <div style={{ width: size, height: size, position: 'relative', overflow: 'visible' }}>
      {/* Connection bridges (rendered behind puyo) */}
      {c.right && (
        <div style={{
          position: 'absolute', right: -4, top: '18%', width: 6, height: '64%',
          background: cfg.grad, zIndex: 0, borderRadius: 2,
        }} />
      )}
      {c.bottom && (
        <div style={{
          position: 'absolute', bottom: -4, left: '18%', width: '64%', height: 6,
          background: cfg.grad, zIndex: 0, borderRadius: 2,
        }} />
      )}

      {/* Puyo body */}
      <div
        style={{
          position: 'absolute', inset: 0, zIndex: 1,
          borderRadius: `${tl} ${tr} ${br} ${bl}`,
          background: cfg.grad,
          boxShadow: isPopping
            ? `0 0 ${size * 0.9}px ${cfg.glow}, 0 0 ${size * 1.8}px ${cfg.glow}`
            : `0 0 ${size * 0.25}px ${cfg.glow}, inset 0 -${size * 0.1}px ${size * 0.15}px rgba(0,0,0,0.35)`,
          border: `2px solid ${cfg.border}`,
          transform: isPopping ? 'scale(1.35)' : 'scale(1)',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-radius 0.1s ease',
          overflow: 'hidden',
        }}
      >
        {/* Shine */}
        <div style={{
          position: 'absolute', top: '14%', left: '18%', width: '28%', height: '22%',
          borderRadius: '50%', background: 'rgba(255,255,255,0.55)', transform: 'rotate(-25deg)', filter: 'blur(1px)',
        }} />

        {/* Eyes */}
        <div style={{
          position: 'absolute', bottom: '26%', left: '50%', transform: 'translateX(-50%)',
          display: 'flex', gap: size * 0.11,
        }}>
          {[0, 1].map((i) => (
            <div key={i} style={{
              width: size * 0.13, height: size * 0.16,
              borderRadius: '50%', background: '#1a0800',
              boxShadow: `0 0 2px rgba(0,0,0,0.8)`,
            }} />
          ))}
        </div>
      </div>

      {/* Accessory (above puyo, z-index 2) */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none' }}>
        <Accessory color={color} size={size} />
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
// MAIN GAME COMPONENT
// ─────────────────────────────────────────────

// Deterministic initial state (avoids SSR/client hydration mismatch)
const INIT_STATE: GameState = {
  board: emptyBoard(),
  pair: null,
  nextColors: { main: 'red', sub: 'green' },
  score: 0,
  level: 1,
  chain: 0,
  maxChain: 0,
  phase: 'idle',
  poppingCells: new Set(),
}

export default function PuyoGame() {
  const [state, setState] = useState<GameState>(INIT_STATE)
  const stateRef = useRef(state)
  stateRef.current = state

  // ── Chain processing ──────────────────────────────────────
  const processChains = useCallback(async (board: Cell[][], chainNum: number) => {
    const { newBoard, popped, poppingCells } = findGroups(board)

    if (popped === 0) {
      const { nextColors } = stateRef.current
      const pair: Pair = { mainColor: nextColors.main, subColor: nextColors.sub, x: 2, y: 1, rotation: 0 }
      if (!isValid(pair, board)) {
        setState((p) => ({ ...p, board, pair: null, phase: 'gameover', poppingCells: new Set() }))
        return
      }
      setState((p) => ({
        ...p, board, pair, nextColors: { main: randColor(), sub: randColor() },
        chain: 0, phase: 'playing', poppingCells: new Set(),
        level: Math.floor(p.score / 500) + 1,
      }))
      return
    }

    setState((p) => ({
      ...p, board, poppingCells, phase: 'chain',
      chain: chainNum + 1,
      maxChain: Math.max(p.maxChain, chainNum + 1),
      score: p.score + calcScore(popped, chainNum + 1),
    }))
    await new Promise((r) => setTimeout(r, 400))

    const afterGravity = applyGravity(newBoard)
    setState((p) => ({ ...p, board: afterGravity, poppingCells: new Set() }))
    await new Promise((r) => setTimeout(r, 200))

    await processChains(afterGravity, chainNum + 1)
  }, [])

  // ── Drop step ─────────────────────────────────────────────
  const dropStep = useCallback(() => {
    const { pair, board, phase } = stateRef.current
    if (!pair || phase !== 'playing') return
    const moved = { ...pair, y: pair.y + 1 }
    if (isValid(moved, board)) {
      setState((p) => ({ ...p, pair: moved }))
    } else {
      const newBoard = placePair(pair, board)
      setState((p) => ({ ...p, board: newBoard, pair: null, phase: 'chain' }))
      processChains(newBoard, 0)
    }
  }, [processChains])

  // ── Game loop ─────────────────────────────────────────────
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    if (state.phase !== 'playing') {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
      return
    }
    const speed = Math.max(120, 850 - (state.level - 1) * 80)
    timerRef.current = setInterval(dropStep, speed)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [state.phase, state.level, dropStep])

  // ── Keyboard ──────────────────────────────────────────────
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const { pair, board, phase } = stateRef.current
      if (phase !== 'playing' || !pair) return
      const tryMove = (np: Pair) => { if (isValid(np, board)) setState((p) => ({ ...p, pair: np })) }
      const tryRotate = (np: Pair) => {
        if (isValid(np, board)) { setState((p) => ({ ...p, pair: np })); return }
        for (const dx of [-1, 1]) {
          const k = { ...np, x: np.x + dx }
          if (isValid(k, board)) { setState((p) => ({ ...p, pair: k })); return }
        }
      }
      switch (e.key) {
        case 'ArrowLeft':  e.preventDefault(); tryMove({ ...pair, x: pair.x - 1 }); break
        case 'ArrowRight': e.preventDefault(); tryMove({ ...pair, x: pair.x + 1 }); break
        case 'ArrowDown':  e.preventDefault(); dropStep(); break
        case 'ArrowUp': case 'z': case 'Z': tryRotate({ ...pair, rotation: (pair.rotation + 1) % 4 as 0|1|2|3 }); break
        case 'x': case 'X': tryRotate({ ...pair, rotation: (pair.rotation + 3) % 4 as 0|1|2|3 }); break
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [dropStep])

  // ── Start game ────────────────────────────────────────────
  const startGame = useCallback(() => {
    const board = emptyBoard()
    const mainC = randColor(); const subC = randColor()
    const pair: Pair = { mainColor: mainC, subColor: subC, x: 2, y: 1, rotation: 0 }
    setState({
      board, pair,
      nextColors: { main: randColor(), sub: randColor() },
      score: 0, level: 1, chain: 0, maxChain: 0,
      phase: 'playing', poppingCells: new Set(),
    })
  }, [])

  // ── Build display board ───────────────────────────────────
  const displayBoard = state.board.map((r) => [...r])
  if (state.pair) {
    const p = state.pair; const sp = subPos(p)
    if (p.y >= 0 && p.y < ROWS) displayBoard[p.y][p.x] = p.mainColor
    if (sp.y >= 0 && sp.y < ROWS && sp.x >= 0 && sp.x < COLS) displayBoard[sp.y][sp.x] = p.subColor
  }
  const visibleBoard = displayBoard.slice(1)

  const chainLabel = state.chain >= 5 ? '🔥 INFERNO!' : state.chain >= 4 ? '⚡ MASSIVE!' : state.chain >= 3 ? '🌊 TRIPLE!' : state.chain >= 2 ? '💥 DOUBLE!' : ''

  // ── Render ────────────────────────────────────────────────
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0a0a0a',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      padding: '16px', position: 'relative', overflow: 'hidden',
    }}>
      {/* Reggae stripe bands */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '25%', background: 'linear-gradient(180deg, #cc0000cc 0%, #88000066 100%)' }} />
        <div style={{ position: 'absolute', top: '25%', left: 0, right: 0, height: '25%', background: 'linear-gradient(180deg, #ccaa0066 0%, #88770033 100%)' }} />
        <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: '25%', background: 'linear-gradient(180deg, #00aa3366 0%, #00661a33 100%)' }} />
        <div style={{ position: 'absolute', top: '75%', left: 0, right: 0, height: '25%', background: 'linear-gradient(180deg, #11111166 0%, #00000099 100%)' }} />
      </div>

      {/* Cannabis leaves scattered in background */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        {[
          { top: '5%',  left: '3%',  size: 52, rot: -15, color: '#00aa33', op: 0.18 },
          { top: '12%', left: '88%', size: 44, rot: 20,  color: '#ffd700', op: 0.15 },
          { top: '35%', left: '92%', size: 38, rot: -30, color: '#cc0000', op: 0.15 },
          { top: '60%', left: '5%',  size: 48, rot: 10,  color: '#00aa33', op: 0.18 },
          { top: '78%', left: '85%', size: 42, rot: 25,  color: '#ffd700', op: 0.14 },
          { top: '88%', left: '15%', size: 36, rot: -20, color: '#cc0000', op: 0.14 },
          { top: '45%', left: '1%',  size: 30, rot: 5,   color: '#ffd700', op: 0.12 },
          { top: '22%', left: '50%', size: 28, rot: -40, color: '#00aa33', op: 0.08 },
        ].map((l, i) => (
          <div key={i} style={{
            position: 'absolute', top: l.top, left: l.left,
            fontSize: l.size, opacity: l.op, color: l.color,
            transform: `rotate(${l.rot}deg)`,
            filter: `drop-shadow(0 0 6px ${l.color})`,
            userSelect: 'none',
          }}>🍃</div>
        ))}
      </div>

      {/* Concentric circles */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.07 }}>
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} style={{
            position: 'absolute', borderRadius: '50%',
            border: `1.5px solid ${['#cc0000', '#ffd700', '#00aa33'][i % 3]}`,
            width: 80 + i * 90, height: 80 + i * 90,
            top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          }} />
        ))}
      </div>

      {/* Title */}
      <div style={{ marginBottom: 14, textAlign: 'center' }}>
        <h1 style={{
          fontSize: 30, fontWeight: 900, letterSpacing: '0.06em', margin: 0,
          background: 'linear-gradient(90deg, #ff4422 0%, #ffd700 33%, #44ee44 66%, #ff4422 100%)',
          backgroundSize: '200% auto', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          animation: 'reggaeShift 3s linear infinite',
          filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.9))',
        }}>
          🎵 REGGAE PUYO 🎵
        </h1>
        <p style={{
          color: '#ffffff', fontSize: 11, margin: '3px 0 0', letterSpacing: '0.16em',
          textShadow: '0 1px 6px #000, 0 0 12px rgba(255,215,0,0.6)',
        }}>
          ONE LOVE · ONE DROP · ONE CHAIN
        </p>
      </div>

      {/* Game layout */}
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>

        {/* Left panel */}
        <div style={{ width: 118, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Panel label="SCORE" value={state.score.toLocaleString()} color="#ffd700" />
          <Panel label="LEVEL" value={String(state.level)} color="#44ee44" />
          <Panel label="CHAIN" value={state.chain > 0 ? `${state.chain}x` : '-'} color="#ff6644" />
          <Panel label="BEST" value={state.maxChain > 0 ? `${state.maxChain}x` : '-'} color="#bb66ff" />
          <div style={{
            marginTop: 6, padding: '8px 10px',
            background: 'rgba(5,18,5,0.8)', border: '1px solid rgba(255,215,0,0.3)',
            borderRadius: 9, color: '#ffffffcc', fontSize: 10, lineHeight: 1.9,
            textShadow: '0 1px 3px #000',
          }}>
            <div style={{ color: '#ffd700', marginBottom: 3, fontWeight: 700, letterSpacing: '0.08em', textShadow: '0 0 6px rgba(255,215,0,0.6)' }}>CONTROLS</div>
            ←→ Move<br />↓ Drop<br />Z/↑ Rotate ↻<br />X Rotate ↺
          </div>
        </div>

        {/* Board */}
        <div style={{ position: 'relative' }}>
          <div style={{
            background: 'rgba(5, 18, 5, 0.88)',
            border: '3px solid #ffd700',
            borderRadius: 12,
            boxShadow: '0 0 32px rgba(255,215,0,0.4), 0 0 8px rgba(0,180,60,0.3), 0 4px 24px rgba(0,0,0,0.7)',
            padding: 5, position: 'relative', overflow: 'hidden',
          }}>
            <div style={{
              display: 'grid',
              gridTemplateRows: `repeat(${VISIBLE_ROWS}, ${CELL}px)`,
              gridTemplateColumns: `repeat(${COLS}, ${CELL}px)`,
              gap: 2,
            }}>
              {visibleBoard.map((row, ri) =>
                row.map((cell, ci) => {
                  const boardRow = ri + 1
                  const key = `${boardRow},${ci}`
                  const isPopping = state.poppingCells.has(key)
                  const conn = getConnections(displayBoard, ri, ci)
                  return (
                    <div key={key} style={{
                      width: CELL, height: CELL,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: isPopping
                        ? 'rgba(255,220,50,0.22)'
                        : (ri + ci) % 2 === 0
                          ? 'rgba(255,255,255,0.03)'
                          : 'rgba(0,0,0,0.15)',
                      borderRadius: 4,
                      overflow: 'visible',
                    }}>
                      <PuyoCell color={cell} isPopping={isPopping} size={CELL - 4} conn={conn} />
                    </div>
                  )
                })
              )}
            </div>

            {/* Chain flash */}
            {state.phase === 'chain' && chainLabel && (
              <div style={{
                position: 'absolute', inset: 0, display: 'flex',
                alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
                animation: 'chainFlash 0.4s ease-out',
              }}>
                <div style={{
                  fontSize: state.chain >= 4 ? 48 : 36, fontWeight: 900,
                  color: state.chain >= 4 ? '#ffd700' : state.chain >= 3 ? '#ff4400' : '#00ee44',
                  textShadow: '0 0 24px currentColor, 0 0 50px currentColor, 0 2px 4px #000',
                  animation: 'chainPop 0.4s ease-out',
                }}>{chainLabel}</div>
              </div>
            )}
          </div>

          {/* Game over */}
          {state.phase === 'gameover' && (
            <Overlay>
              <div style={{ fontSize: 26, fontWeight: 900, color: '#ff3311', textShadow: '0 0 24px #ff3311, 0 2px 4px #000' }}>GAME OVER</div>
              <div style={{ color: '#ffd700', fontSize: 13, textShadow: '0 1px 4px #000' }}>Score: {state.score.toLocaleString()}</div>
              {state.maxChain > 0 && <div style={{ color: '#44ff88', fontSize: 12, textShadow: '0 1px 4px #000' }}>Best Chain: {state.maxChain}x</div>}
              <button onClick={startGame} style={btnStyle('#ffd700', '#1a0a00')}>🎵 PLAY AGAIN</button>
            </Overlay>
          )}

          {/* Start screen */}
          {state.phase === 'idle' && (
            <Overlay>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#ffd700', textAlign: 'center', lineHeight: 1.5, textShadow: '0 2px 8px #000, 0 0 20px rgba(255,215,0,0.5)' }}>
                🌿 Connect 4+<br />same-color Puyos<br />to pop them! 🌿
              </div>
              <div style={{ fontSize: 12, color: '#ffffff', textAlign: 'center', lineHeight: 1.6, textShadow: '0 1px 4px #000' }}>
                Chains multiply<br />your score ✨
              </div>
              <button onClick={startGame} style={btnStyle('#44ee44', '#001a00')}>🎵 START GAME</button>
            </Overlay>
          )}
        </div>

        {/* Right panel: next */}
        <div style={{ width: 88 }}>
          <div style={{
            background: 'rgba(5,18,5,0.85)', border: '2px solid rgba(255,215,0,0.5)',
            borderRadius: 10, padding: '10px 8px', textAlign: 'center',
            boxShadow: '0 0 12px rgba(255,215,0,0.2)',
          }}>
            <div style={{ color: '#ffd700', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', marginBottom: 12, textShadow: '0 0 8px rgba(255,215,0,0.8)' }}>NEXT</div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <PuyoCell color={state.nextColors.sub} isPopping={false} size={38} />
              <PuyoCell color={state.nextColors.main} isPopping={false} size={38} />
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes reggaeShift {
          0%   { background-position: 0% center; }
          100% { background-position: 200% center; }
        }
        @keyframes leafFloat {
          0%, 100% { transform: translateY(0px) rotate(var(--r, 0deg)); }
          50%       { transform: translateY(-8px) rotate(var(--r, 0deg)); }
        }
        @keyframes chainPop {
          0%   { transform: scale(0.4); opacity: 0; }
          55%  { transform: scale(1.25); opacity: 1; }
          100% { transform: scale(1);    opacity: 0.85; }
        }
        @keyframes chainFlash {
          0%   { background: rgba(255,200,50,0.1); }
          100% { background: transparent; }
        }
      `}</style>
    </div>
  )
}

// ─────────────────────────────────────────────
// UI HELPERS
// ─────────────────────────────────────────────

function Panel({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{
      background: 'rgba(5,18,5,0.85)', border: `2px solid ${color}66`,
      borderRadius: 9, padding: '7px 10px', textAlign: 'center',
      boxShadow: `0 0 10px ${color}22`,
    }}>
      <div style={{ color, fontSize: 9, fontWeight: 700, letterSpacing: '0.12em', textShadow: `0 0 6px ${color}` }}>{label}</div>
      <div style={{ color, fontSize: 19, fontWeight: 800, lineHeight: 1.2, marginTop: 1, textShadow: `0 0 10px ${color}99, 0 1px 3px #000` }}>{value}</div>
    </div>
  )
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      position: 'absolute', inset: 0,
      background: 'linear-gradient(180deg, rgba(10,0,0,0.92) 0%, rgba(0,15,5,0.92) 50%, rgba(0,0,0,0.92) 100%)',
      borderRadius: 12, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      gap: 14, backdropFilter: 'blur(6px)',
      border: '1px solid rgba(255,215,0,0.2)',
    }}>
      {children}
    </div>
  )
}

function btnStyle(color: string, bg: string): React.CSSProperties {
  return {
    background: bg, color, border: `2px solid ${color}`,
    borderRadius: 8, padding: '9px 22px', fontSize: 13,
    fontWeight: 800, letterSpacing: '0.1em', cursor: 'pointer',
    boxShadow: `0 0 16px ${color}55`,
    marginTop: 4,
  }
}
