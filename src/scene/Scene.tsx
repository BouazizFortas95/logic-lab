import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { Board } from '../engine/types';
import { partOf, pinAt, pinOf, SPEC, split } from '../engine/parts';
import { fits, freeSpot } from '../engine/board';
import { Sim } from '../engine/sim';
import { guided } from '../engine/tiers';
import { live, seen, useGame, wanted } from '../store/game';
import { dicts, partName, pinName, refName } from '../i18n';
import { geo, M, mat, R, tex } from './kitlib';
import { Cables, Loose } from './Cables';
import { Parts, type Hands } from './Parts';
import { COLOR, isWide, route, SOCKET, socketAt, TOP, type V3 } from './layout';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const point = (v: string) => { document.body.style.cursor = v; };
/** Bench and board fill most of the picture. A plain matte material draws them in much less time; brighter colours make up for the missing gloss. */
const sheen = [new THREE.Color(1.35, 1.18, 1.24), new THREE.Color(0.031, 0.029, 0.021)];
/** Bench, board and light. */
function Table({ board }: { board: Board }) {
  const { w, h } = board, holes = useMemo(() => tex(`holes${w}x${h}`, 64, 64, (c) => { c.fillStyle = COLOR.board; c.fillRect(0, 0, 64, 64); c.fillStyle = COLOR.hole; c.beginPath(); c.arc(32, 32, 7, 0, 7); c.fill(); }, [w, h]), [w, h]), far = Math.max(w, h) * 0.75;
  return <><mesh rotation={[-Math.PI / 2, 0, 0]} position={[w / 2, -0.7, h / 2]} receiveShadow><planeGeometry args={[400, 400]} /><meshLambertMaterial color={COLOR.bench} /></mesh>
    <R s={[w + 1, 0.5, h + 1]} p={[w / 2, -0.27, h / 2]} m={mat('#c9d4d4', { metal: 0.35, rough: 0.45 })} q={0.16} /><mesh rotation={[-Math.PI / 2, 0, 0]} position={[w / 2, 0.002, h / 2]} scale={[w, h, 1]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} receiveShadow><meshLambertMaterial map={holes} color={sheen[0]} emissive={sheen[1]} /></mesh>
    {[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => <mesh key={`${x},${y}`} position={[x, 0, y]} material={M.darkSteel} geometry={geo('screw', () => new THREE.CylinderGeometry(0.17, 0.17, 0.12, 16))} />)}
    <hemisphereLight args={['#f4fbfa', '#7d979b', 1.1]} /><directionalLight position={[w / 2 - far * 0.5, far * 1.5, h / 2 - far * 0.75]} target-position={[w / 2, 0, h / 2]} intensity={1.9} color="#fff6ec" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.03}><orthographicCamera attach="shadow-camera" args={[-far, far, far, -far, 1, far * 4]} /></directionalLight>
    <Environment resolution={64} frames={1}><color attach="background" args={['#8fa5a8']} /><Lightformer intensity={2} position={[0, 8, -3]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 5, 1]} /></Environment></>;
}

/** The lamp stands still, so the shadows are drawn anew only while something on the board moves. A switch needs a few pictures to tip over. */
function Shade({ board }: { board: Board }) {
  const gl = useThree((s) => s.gl), left = useRef(0); useLayoutEffect(() => { gl.shadowMap.autoUpdate = false; left.current = 24; }, [gl, board]);
  useFrame(() => { if (left.current > 0) { left.current--; gl.shadowMap.needsUpdate = true; } }); return null;
}

/* ---------- sockets: hit areas and hints ---------- */
const ringM = new THREE.MeshBasicMaterial({ color: '#ffd9b0', transparent: true, depthWrite: false, depthTest: false, toneMapped: false }), hotM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, toneMapped: false }), clear = new THREE.MeshBasicMaterial({ visible: false });
const Ring = ({ board, at, m, grow = 1 }: { board: Board; at: string; m: THREE.Material; grow?: number }) => { const p = socketAt(board, at), wide = isWide(board, at); return p && <mesh position={[p[0], SOCKET + 0.25, p[1]]} rotation={[-Math.PI / 2, 0, 0]} scale={[wide ? 1.05 * grow : grow, wide ? 1.4 * grow : grow, 1]} geometry={geo('ring', () => new THREE.RingGeometry(0.34, 0.46, 36))} material={m} raycast={() => null} renderOrder={8} />; };
interface Pins { down: (ref: string, e: ThreeEvent<PointerEvent>) => void; up: (ref: string, e: ThreeEvent<PointerEvent>) => void; over: (ref: string | null) => void }
function Hits({ board, pins }: { board: Board; pins: Pins }) {
  return <>{board.parts.flatMap((p) => [false, true].flatMap((out) => SPEC[p.kind][out ? 'out' : 'in'].map((pin, i, l) => { const [x, y] = pinAt(p, i, out), ref = `${p.id}.${pin.n}`; return <mesh key={ref} position={[x + (out ? 0.25 : -0.25), SOCKET, y]} scale={[1.15, 0.7, Math.min(1.3, (SPEC[p.kind].size[1] / l.length) * 0.96)]} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} material={clear} onPointerDown={(e) => pins.down(ref, e)} onPointerUp={(e) => pins.up(ref, e)} onPointerOver={(e) => { e.stopPropagation(); pins.over(ref); }} onPointerOut={() => pins.over(null)} />; })))}</>;
}
function Hints({ board }: { board: Board }) {
  const pull = useGame((g) => g.pull), s = useGame((g) => g.s), ends = wanted(s).ends, from = pull ? pinOf(board, pull) : null;
  useFrame(() => { ringM.opacity = calm ? 0.95 : 0.7 + 0.3 * Math.sin(performance.now() / 230); });
  const free = from ? board.parts.flatMap((p) => SPEC[p.kind][from.out ? 'in' : 'out'].filter((x) => x.w === from.pin.w).map((x) => `${p.id}.${x.n}`)) : [];
  return <>{free.map((r) => !ends.includes(r) && <Ring key={r} board={board} at={r} m={hotM} grow={0.9} />)}{ends.filter((r) => !pull || r === pull || ends.includes(pull)).map((r) => <Ring key={`w${r}`} board={board} at={r} m={ringM} grow={1.15} />)}{pull && !ends.includes(pull) && <Ring board={board} at={pull} m={ringM} />}</>;
}
const edge = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
function Picked({ board }: { board: Board }) { const sel = useGame((s) => s.sel), p = sel && !sel.includes('.') ? partOf(board, sel) : undefined; if (!p) return null; const [w, h] = SPEC[p.kind].size, t = 0.09, g = geo('box', () => new THREE.BoxGeometry(1, 1, 1)); return <group position={[p.x + w / 2, 0.1, p.y + h / 2]}>{([[0, -h / 2, w + t, t], [0, h / 2, w + t, t], [-w / 2, 0, t, h], [w / 2, 0, t, h]] as const).map(([x, z, a, c]) => <mesh key={`${x},${z}`} position={[x, 0, z]} scale={[a, 0.14, c]} geometry={g} material={edge} raycast={() => null} />)}</group>; }

/* ---------- camera ---------- */
const FOV = 24;
/** Pixels above and below the board that the task card and the controls cover. The card is as tall as its text, so it is measured. */
const cardHeight = () => document.querySelector<HTMLElement>('[data-task]')?.offsetHeight ?? 0;
const covered = (tall: number, most = 0.42): [number, number] => { const card = cardHeight(); return [Math.min(tall * most, card ? card + 14 : 8), tall < 560 ? 60 : 74]; };
function Rig({ demo, board }: { demo: boolean; board: Board }) {
  const ref = useRef<CameraControls>(null), view = useGame((s) => s.view), zoom = useGame((s) => s.zoom), size = useThree((s) => s.size), step = useGame((s) => `${s.s?.ref}${s.hintsShown}${!!s.s?.failed}${s.s?.clue}`), last = useRef(zoom), shown = useRef(-1), { w, h } = board;
  // In the guided tiers the card grows with the reason and the advice, so the view follows it, until the player moves the view.
  const lead = useGame((s) => guided(s.s?.tier ?? null)), [card, setCard] = useState(0), own = useRef(false), beat = useRef(0);
  useEffect(() => { own.current = false; }, [view, step]);
  useFrame(() => { if (demo || !lead || own.current || ++beat.current % 12) return; const now = cardHeight(); if (Math.abs(now - card) > 16) setCard(now); });
  useEffect(() => {
    const c = ref.current; if (!c) return; const ratio = size.width / size.height, tall = size.height, [top, foot] = demo ? [0, 0] : covered(tall, lead ? 0.56 : undefined), glide = shown.current === view && !demo && !calm; shown.current = view;
    /** Places the camera so that the board just fits between the task card above and the controls below. */
    const fit = (high: number, tilt: number, turn: number, room: number) => {
      const half = Math.tan((FOV * Math.PI) / 360), free = Math.max(0.35, (tall - top - foot) / tall), W = w + room, D = h + room, wide = W * Math.cos(turn) + D * Math.sin(Math.abs(turn)), deep = D * Math.cos(turn) + W * Math.sin(Math.abs(turn));
      const dist = Math.max((deep * Math.sin(tilt) + high * Math.cos(tilt)) / 2 / half / free, wide / 2 / half / ratio) + (deep / 2) * Math.cos(tilt), up = ((top - foot) / 2 / tall) * 2 * half * dist, n = -up * Math.sin(tilt), tx = n * Math.sin(turn), tz = n * Math.cos(turn), y = up * Math.cos(tilt);
      void c.setLookAt(tx + dist * Math.cos(tilt) * Math.sin(turn), y + dist * Math.sin(tilt), tz + dist * Math.cos(tilt) * Math.cos(turn), tx, y, tz, glide);
    };
    if (demo) fit(1, ratio < 1.3 ? 0.95 : 0.72, -0.3, ratio < 1.3 ? -11 : -9); else fit(1, 1.12, 0, 1.4);
  }, [view, size.width, size.height, demo, w, h, step, lead, card]);
  useEffect(() => { const d = zoom - last.current; last.current = zoom; if (d) own.current = true; if (d) void ref.current?.dolly(d * ref.current.distance * 0.22, !calm); }, [zoom]);
  return <CameraControls ref={ref} onStart={() => { own.current = true; }} makeDefault minDistance={8} maxDistance={170} maxPolarAngle={1.35} smoothTime={0.28} draggingSmoothTime={0.08} dollyToCursor mouseButtons={demo ? { left: 0, middle: 0, right: 0, wheel: 0 } : { left: 2, middle: 8, right: 1, wheel: 8 }} touches={demo ? { one: 0, two: 0, three: 0 } : { one: 64, two: 1024, three: 0 }} />;
}
function Ready() { const n = useRef(0); useFrame(() => { if (++n.current === 3) useGame.setState({ ready: true }); }); return null; }
/** Draws fewer points when the graphics card cannot keep up. The first pictures do not count, because everything is being loaded then, and neither do long gaps: that is a browser which holds back a covered window. */
let sharpest = 1.75;
function Spare({ less }: { less: (v: number) => void }) {
  const dpr = useThree((s) => s.viewport.dpr), n = useRef(0), sum = useRef(0);
  useFrame((_, dt) => { if (dpr <= 1) return; if (dt > 0.25) { n.current = 20; sum.current = 0; return; } if (++n.current <= 40) return; sum.current += dt; if (n.current < 100) return; if (sum.current / 60 > 0.03) less((sharpest = Math.max(1, dpr * 0.75))); n.current = 20; sum.current = 0; });
  return null;
}
const Clock = ({ still }: { still: boolean }) => { const frame = useGame((s) => s.frame); useFrame((_, dt) => { if (!still) frame(dt); }); return null; };

/* ---------- names and numbers: plain HTML above the canvas ---------- */
interface Tag { el: HTMLElement; at: THREE.Vector3; side: number; ref?: string; show?: string }
const tags = new Map<string, Tag>();
const hang = (id: string, p: V3, side = 0, ref?: string) => (el: HTMLElement | null) => { if (el) tags.set(id, { el, at: new THREE.Vector3(...p), side, ref }); else tags.delete(id); };
function Track({ board }: { board: Board }) {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => { for (const t of tags.values()) {
    const q = v.current.copy(t.at); q.x -= board.w / 2; q.z -= board.h / 2; q.project(camera); const x = ((q.x + 1) / 2) * size.width; t.el.style.visibility = q.z < 1 ? 'visible' : 'hidden'; t.el.style.transform = `translate(${x}px, ${((1 - q.y) / 2) * size.height}px) translate(${t.side < 0 ? '-100%' : t.side ? '0' : '-50%'}, ${t.side ? '-50%' : '-100%'})`;
    if (t.ref) { const n = String(seen(t.ref)); if (t.show !== n) { t.show = n; t.el.textContent = n; } }
  } });
  return null;
}
function Names({ board, hover }: { board: Board; hover: string | null }) {
  const { lang, sel, pull, nums, act, set } = useGame(), T = dicts[lang], id = hover ?? sel, part = id && !id.includes('.') ? partOf(board, id) : undefined, pin = hover?.includes('.') ? pinOf(board, hover) : null, cable = sel?.includes('.') ? board.wires.find((w) => w.to === sel) : undefined, path = cable && route(board, cable), mid = path?.[Math.floor(path.length / 2)];
  const names = part && !pull ? [false, true].flatMap((out) => (part.kind === 'dec' && out ? [] : SPEC[part.kind][out ? 'out' : 'in'].map((x, i) => ({ k: `${part.id}.${x.n}`, at: pinAt(part, i, out), side: out ? 1 : -1, t: pinName(lang, part.kind, x.n) })))) : [];
  return <div className="pointer-events-none absolute inset-0 overflow-hidden" dir="ltr">
    {nums && board.parts.flatMap((p) => SPEC[p.kind].out.map((x, i) => x.w === 4 && p.kind !== 'dial' && !names.some((n) => n.k === `${p.id}.${x.n}`) && (() => { const [a, b] = pinAt(p, i, true); return <span key={`${p.id}.${x.n}`} className="num" ref={hang(`n${p.id}.${x.n}`, [a + 0.35, 0.8, b - 0.62], 1, `${p.id}.${x.n}`)} aria-hidden />; })()))}
    {nums && board.parts.map((p) => p.kind === 'dial' && <span key={p.id} className="num" ref={hang(`n${p.id}`, [p.x + 3.3, 0.8, p.y + 0.8], 1, `${p.id}.q`)} aria-hidden />)}
    {names.map((n) => <div key={n.k} className="tag-at" ref={hang(n.k, [n.at[0] + n.side * 0.42, 0.7, n.at[1]], n.side)} aria-hidden><span dir="auto" className="tag tag-small">{n.t}</span></div>)}
    {part && !pull && <div className="tag-at" ref={hang('part', [part.x + SPEC[part.kind].size[0] / 2, 0.8, part.y - 0.1])} aria-hidden><span dir="auto" className="tag" data-on>{partName(lang, board, part.id)}</span></div>}
    {pin && <div className="tag-at" ref={hang('pin', [socketAt(board, hover!)![0], 0.9, socketAt(board, hover!)![1] - 0.5])} aria-hidden><span dir="auto" className="tag">{refName(lang, board, hover!)}</span></div>}
    {cable && mid && <div className="tag-at" ref={hang('cable', [mid[0], 1.6, mid[1]])}><button dir="auto" className="tag pointer-events-auto" data-want onClick={() => { act({ t: 'cut', to: cable.to }); set({ sel: null }); }}>{T.ui.unplug}</button></div>}
  </div>;
}

/** The main menu shows the example computer at work. */
function useDemo(board: Board, on: boolean) {
  useEffect(() => { if (!on) return; const sim = (live.sim = new Sim(board)); live.change = sim.change; live.since = 9; useGame.setState({ speed: 'play', slow: false }); if (calm) sim.tick(9); return () => { if (live.sim === sim) live.sim = null; }; }, [board, on]);
}
interface Grip { id: string; dx: number; dy: number; x0: number; y0: number; cx: number; cy: number; moved: boolean; button: boolean }
function World({ board, demo, setHover, ghost, setGhost }: { board: Board; demo: boolean; setHover: (id: string | null) => void; ghost: { id: string; x: number; y: number } | null; setGhost: (g: { id: string; x: number; y: number } | null) => void }) {
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null, gl = useThree((s) => s.gl), camera = useThree((s) => s.camera), grip = useRef<Grip | null>(null), pulling = useRef<{ x: number; y: number } | null>(null), over = useRef<string | null>(null), used = useRef(0), now = useRef(ghost); now.current = ghost;
  const cell = useCallback((x: number, y: number): [number, number] => { const r = gl.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera); const v = new THREE.Vector3(); ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP), v); return [v.x + board.w / 2, v.z + board.h / 2]; }, [gl, camera, board.w, board.h]);
  useEffect(() => {
    if (demo) return;
    const move = (e: PointerEvent) => {
      const g = grip.current; if (!g) return; if (!g.moved && Math.hypot(e.clientX - g.cx, e.clientY - g.cy) < 8) return; if (g.button) return; g.moved = true; const [x, y] = cell(e.clientX, e.clientY), nx = Math.round(x - g.dx), ny = Math.round(y - g.dy);
      if (now.current?.x !== nx || now.current.y !== ny || now.current.id !== g.id) setGhost({ id: g.id, x: nx, y: ny }); point('grabbing');
    };
    const up = (e: PointerEvent) => {
      if (controls) controls.enabled = true; const g = grip.current, c = pulling.current; grip.current = null; pulling.current = null; const G = useGame.getState();
      // A cable that was pulled into empty space is let go. After a mere click it stays on the pointer.
      if (c && Math.hypot(e.clientX - c.x, e.clientY - c.y) > 12 && !over.current && G.pull) G.set({ pull: null });
      if (!g) return; used.current = performance.now(); point(''); const p = G.s && partOf(G.s.board, g.id); if (!p || !G.s) return;
      if (g.button) { G.press(g.id, false); G.set({ sel: g.id }); return; }
      if (g.moved) { const to = now.current; setGhost(null); if (!to || (to.x === p.x && to.y === p.y)) return; const spot = fits(G.s.board, p.kind, to.x, to.y, p.id) ? [to.x, to.y] : freeSpot(G.s.board, p.kind, to.x, to.y, p.id); if (spot && (spot[0] !== p.x || spot[1] !== p.y)) G.act({ t: 'move', id: p.id, x: spot[0], y: spot[1] }); return; }
      if (G.pull) { G.set({ pull: null }); return; }
      if (p.kind === 'switch') G.edit({ t: 'set', id: p.id, v: p.v ? 0 : 1 }); if (p.kind === 'dial') G.edit({ t: 'set', id: p.id, v: ((p.v ?? 0) + 1) % 16 }); G.set({ sel: p.id, tab: G.tab === 'table' && p.kind === 'switch' ? 'table' : 'parts' });
    };
    const stop = () => { if (controls) controls.enabled = true; const g = grip.current; if (g?.button) useGame.getState().press(g.id, false); grip.current = null; pulling.current = null; setGhost(null); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); };
  }, [demo, cell, controls, setGhost]);
  const hands = useMemo<Hands>(() => ({
    down: (id, e) => { if (e.button) return; e.stopPropagation(); const G = useGame.getState(), p = G.s && partOf(G.s.board, id); if (!p || G.s!.status !== 'play') return; setHover(id); if (controls) controls.enabled = false; const [x, y] = cell(e.nativeEvent.clientX, e.nativeEvent.clientY), button = p.kind === 'button'; grip.current = { id, dx: x - p.x, dy: y - p.y, x0: p.x, y0: p.y, cx: e.nativeEvent.clientX, cy: e.nativeEvent.clientY, moved: false, button }; if (button) G.press(id, true); },
    over: (id) => { if (!grip.current) { setHover(id); point(id ? 'pointer' : ''); } },
  }), [cell, controls, setHover]);
  const pins = useMemo<Pins>(() => ({
    down: (ref, e) => { if (e.button) return; e.stopPropagation(); setHover(ref); if (controls) controls.enabled = false; used.current = performance.now(); const G = useGame.getState(); if (!G.pull) pulling.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }; over.current = ref; G.pin(ref); },
    up: (ref, e) => { e.stopPropagation(); used.current = performance.now(); over.current = ref; const G = useGame.getState(); if (pulling.current && G.pull && G.pull !== ref) G.pin(ref); },
    over: (ref) => { over.current = ref; if (!grip.current) { setHover(ref); point(ref ? 'pointer' : ''); } },
  }), [controls, setHover]);
  const pick = useCallback((to: string, e: ThreeEvent<MouseEvent>) => { if (e.delta > 6 || performance.now() - used.current < 80 || useGame.getState().pull) return; e.stopPropagation(); used.current = performance.now(); useGame.getState().set({ sel: to, tab: 'parts' }); }, []);
  const show = useMemo(() => (ghost ? { ...board, parts: board.parts.map((p) => (p.id === ghost.id ? { ...p, x: ghost.x, y: ghost.y } : p)) } : board), [board, ghost]);
  return <group position={[-board.w / 2, 0, -board.h / 2]}><Table board={board} /><Shade board={show} /><Parts board={show} hands={demo ? undefined : hands} /><Cables board={show} rest={board} moving={ghost?.id} onPick={demo ? undefined : pick} />{!demo && <><Hits board={show} pins={pins} /><Hints board={show} /><Picked board={show} /><Loose board={show} /></>}</group>;
}
export default function Scene({ board, demo = false }: { board: Board; demo?: boolean }) {
  const [hover, setHover] = useState<string | null>(null), [ghost, setGhost] = useState<{ id: string; x: number; y: number } | null>(null), down = useRef(0), [sharp, setSharp] = useState(sharpest); useDemo(board, demo);
  useEffect(() => () => point(''), []);
  const shown = hover && pinOrPart(board, hover) ? hover : null;
  return <><Canvas shadows="percentage" dpr={[1, sharp]} gl={{ toneMapping: THREE.NeutralToneMapping }} camera={{ fov: FOV, near: 1, far: 400, position: [0, 40, 20] }} style={{ touchAction: demo ? 'auto' : 'none' }} onPointerDown={() => { down.current = performance.now(); }} onPointerMissed={() => { if (!demo && performance.now() - down.current < 400) useGame.setState({ sel: null, pull: null }); }}>
    <color attach="background" args={[COLOR.bench]} /><World board={board} demo={demo} setHover={setHover} ghost={ghost} setGhost={setGhost} />
    <Rig demo={demo} board={board} /><Clock still={demo && calm} /><Ready /><Spare less={setSharp} /><Track board={board} />
  </Canvas>{!demo && !ghost && <Names board={board} hover={shown} />}</>;
}
const pinOrPart = (b: Board, id: string) => (id.includes('.') ? !!pinOf(b, id) : !!partOf(b, split(id)[0]));
