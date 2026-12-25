import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Board, Kind, Part } from '../engine/types';
import { isGate, pinAt, SPEC, wireTo } from '../engine/parts';
import { live, seen, useGame } from '../store/game';
import { pinName, type Lang } from '../i18n';
import { FRAME, SYMBOL } from '../ui/symbols';
import { B, C, FONT, geo, M, Many, mat, R, tex } from './kitlib';
import { COLOR, CORES, LED, SOCKET, TOP, type Dot, type V3 } from './layout';

/* ---------- what is printed on the faces ---------- */
type Pen = CanvasRenderingContext2D;
const word = (c: Pen, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', weight = 600) => { c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y); };
function symbol(c: Pen, k: Kind, x: number, y: number, w: number, color: string, line = 1.5) { const s = w / FRAME[0]; c.save(); c.translate(x - w / 2, y - (FRAME[1] * s) / 2); c.scale(s, s); c.strokeStyle = color; c.lineWidth = line; c.lineJoin = c.lineCap = 'round'; c.stroke(new Path2D(SYMBOL[k])); c.restore(); }
/** The small triangle that marks a clock input in circuit diagrams. */
const beat = (c: Pen, y: number) => { c.strokeStyle = COLOR.ink; c.lineWidth = 0.09; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0.3, y - 0.24); c.lineTo(0.68, y); c.lineTo(0.3, y + 0.24); c.stroke(); };
const shape = (c: Pen, l: [number, number][], line = 0.1) => { c.strokeStyle = COLOR.ink; c.lineWidth = line; c.lineJoin = 'round'; c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.stroke(); };
const places = (c: Pen) => ['8', '4', '2', '1'].forEach((t, i) => word(c, t, LED.row(i)[0], 1.78, 0.42, COLOR.ink));
function paint(c: Pen, p: Part, lang: Lang) {
  const { ink, pale } = COLOR, k = p.kind;
  if (isGate(k)) return symbol(c, k, 1.5, 1, 2.35, ink);
  switch (k) {
    case 'clock': return symbol(c, k, 1.35, 1, 2, pale, 2);
    case 'lamp': return word(c, p.name ?? '', 1.56, 1.02, (p.name?.length ?? 0) > 1 ? 0.5 : 0.78, pale);
    case 'dial': { word(c, p.name ?? '', 0.34, 0.38, 0.54, pale); c.strokeStyle = pale; c.lineWidth = 0.05; for (let i = 0; i < 16; i++) { const a = turn(i), r = i % 5 ? 1.12 : 1.05; c.beginPath(); c.moveTo(1.5 + Math.sin(a) * r, 1.5 - Math.cos(a) * r); c.lineTo(1.5 + Math.sin(a) * 1.24, 1.5 - Math.cos(a) * 1.24); c.stroke(); } return; }
    case 'split': case 'join': { const s = k === 'split' ? 1 : -1, x = (v: number) => 1 + s * v; c.strokeStyle = ink; c.lineWidth = 0.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(x(-0.6), 2); c.lineTo(x(-0.25), 2); for (let i = 0; i < 4; i++) { c.moveTo(x(-0.25), 2); c.lineTo(x(0.1), i + 0.5); } c.stroke(); return ['8', '4', '2', '1'].forEach((t, i) => word(c, t, x(0.42), i + 0.52, 0.5, ink)); }
    case 'full': word(c, '+', 1.5, 1.45, 1.7, ink, 'center', 500); return;
    case 'adder': return shape(c, [[0.75, 0.4], [3.25, 1.05], [3.25, 2.95], [0.75, 3.6], [0.75, 2.45], [1.2, 2], [0.75, 1.55]]);
    case 'pick': return shape(c, [[0.7, 0.35], [2.3, 1], [2.3, 3], [0.7, 3.65]]);
    case 'reg': places(c); beat(c, 3.33); return word(c, p.name ?? '', 2.05, 2.95, 1.15, ink);
    case 'count': places(c); beat(c, 3.5); return word(c, '+1', 2.1, 2.95, 0.95, ink);
    case 'ram': beat(c, 4.375); for (let n = 0; n < 16; n++) { const [x, y] = LED.cell(n, 0); word(c, String(n), x - 0.3, y + 0.01, 0.32, ink, 'right'); } return;
    case 'prog': for (let n = 0; n < 16; n++) { const [x, y] = LED.line(n, 0); word(c, String(n), x - 0.35, y + 0.01, 0.31, ink, 'right'); } return;
    case 'dec': SPEC.dec.out.forEach((o, i) => { const t = pinName(lang, 'dec', o.n); let s = 0.46; c.font = `600 ${s}px ${FONT}`; const w = c.measureText(t).width; if (w > 3) s *= 3 / w; word(c, t, 3.7, ((i + 0.5) * 9) / 8, s, ink, 'right'); }); return;
  }
}
const turn = (v: number) => ((v / 15) * 280 - 140) * (Math.PI / 180);
const face = (p: Part, lang: Lang) => { const [w, h] = SPEC[p.kind].size, u = 88; return mat('#ffffff', { map: tex(`face|${p.kind}|${p.name ?? ''}|${p.kind === 'dec' ? lang : ''}`, w * u, h * u, (c) => { c.scale(u, u); paint(c, p, lang); }), opacity: 1, rough: 0.6 }); };
const isDark = (k: Kind) => ['switch', 'button', 'dial', 'clock', 'lamp', 'digit'].includes(k);
const bodies: Partial<Record<Kind, string>> = { reg: COLOR.memory, count: COLOR.memory, ram: COLOR.memory, prog: COLOR.memory, full: COLOR.number, adder: COLOR.number, pick: COLOR.number, split: COLOR.number, join: COLOR.number };
const body = (k: Kind) => mat(isDark(k) ? COLOR.dark : (bodies[k] ?? COLOR.gate), { rough: 0.42 });

/* ---------- moving and shining pieces ---------- */
const glow = new THREE.MeshBasicMaterial({ color: COLOR.on, toneMapped: false }), segOff = mat('#0d2226', { rough: 0.5 }), glass = mat('#7c4a35', { rough: 0.25 }), glassOn = new THREE.MeshStandardMaterial({ color: '#ff8a45', emissive: '#ff6a1c', emissiveIntensity: 1.5, roughness: 0.3 });
const keyOff = mat('#dfe8e7', { rough: 0.4 }), keyOn = new THREE.MeshStandardMaterial({ color: '#ff7a2f', emissive: '#ff5a10', emissiveIntensity: 0.35, roughness: 0.4 }), bar = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false });
let haloTex: THREE.CanvasTexture | null = null;
const haloMat = () => new THREE.MeshBasicMaterial({ map: (haloTex ??= tex('halo', 128, 128, (c) => { const g = c.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, 'rgba(255,140,70,0.85)'); g.addColorStop(0.4, 'rgba(255,110,40,0.28)'); g.addColorStop(1, 'rgba(255,100,30,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); })), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
const letter = (t: string, dark = true) => mat('#ffffff', { map: tex(`key|${t}|${dark}`, 128, 128, (c) => word(c, t, 64, 68, t.length > 1 ? 66 : 92, dark ? COLOR.ink : COLOR.pale)), opacity: 1 });
/** The value that arrives at an input at this moment. */
const arrives = (b: Board, p: Part, n: string) => { const w = wireTo(b, `${p.id}.${n}`); return w ? seen(w.from, true) : (live.sim?.read(p, n) ?? 0); };

function Key({ p }: { p: Part }) {
  const ref = useRef<THREE.Group>(null), cap = useRef<THREE.Mesh>(null), round = p.kind === 'button';
  useFrame((_, dt) => { const g = ref.current, m = cap.current; if (!g || !m) return; const v = seen(`${p.id}.q`), k = Math.min(1, dt * 22); m.material = v ? keyOn : keyOff; if (round) g.position.y += ((v ? 0.6 : 0.78) - g.position.y) * k; else g.rotation.x += ((v ? -0.3 : 0.3) - g.rotation.x) * k; });
  return <group ref={ref} position={[0.92, round ? 0.78 : 0.62, 1]}>{round ? <mesh ref={cap} material={keyOff} geometry={geo('cap', () => new THREE.CylinderGeometry(0.6, 0.64, 0.36, 36))} castShadow /> : <mesh ref={cap} material={keyOff} geometry={geo('paddle', () => new THREE.BoxGeometry(1.2, 0.3, 1.45))} castShadow />}
    <mesh material={letter(p.name ?? '')} position={[0, round ? 0.185 : 0.156, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} scale={[0.95, 0.95, 1]} /></group>;
}
function Knob({ p }: { p: Part }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { const g = ref.current; if (g) g.rotation.y += (-turn(p.v ?? 0) - g.rotation.y) * Math.min(1, dt * 16); });
  return <group ref={ref} position={[1.5, TOP, 1.5]}><mesh position={[0, 0.2, 0]} material={keyOff} geometry={geo('knob', () => new THREE.CylinderGeometry(0.76, 0.86, 0.42, 20))} castShadow /><B s={[0.12, 0.05, 0.6]} p={[0, 0.43, -0.4]} m={glow} noShadow /></group>;
}
function Bulb({ b, p }: { b: Board; p: Part }) {
  const ref = useRef<THREE.Mesh>(null), halo = useRef<THREE.Mesh>(null), hm = useMemo(haloMat, []);
  useFrame((_, dt) => { const v = arrives(b, p, 'a'); if (ref.current) ref.current.material = v ? glassOn : glass; hm.opacity += ((v ? 1 : 0) - hm.opacity) * Math.min(1, dt * 14); if (halo.current) halo.current.visible = hm.opacity > 0.02; });
  return <><mesh ref={ref} position={[0.82, TOP, 1]} material={glass} geometry={geo('bulb', () => new THREE.SphereGeometry(0.46, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2))} castShadow /><mesh ref={halo} position={[0.82, 1.15, 1]} rotation={[-Math.PI / 2, 0, 0]} scale={[3.4, 3.4, 1]} material={hm} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} raycast={() => null} renderOrder={4} /></>;
}
/** Seven bars: top, the two upper ones, middle, the two lower ones, bottom. */
const BARS: [number, number, boolean][] = [[0, -0.8, true], [-0.4, -0.4, false], [0.4, -0.4, false], [0, 0, true], [-0.4, 0.4, false], [0.4, 0.4, false], [0, 0.8, true]], LIT = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
function Digits({ b, p }: { b: Board; p: Part }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { const v = arrives(b, p, 'a'); ref.current?.children.forEach((m, i) => { const d = i < 7 ? Math.floor(v / 10) : v % 10; (m as THREE.Mesh).material = (i >= 7 || d) && LIT[d][i % 7] === '1' ? glow : segOff; }); });
  return <><R s={[2.9, 0.1, 2.4]} p={[2.15, TOP, 1.5]} m={mat('#08181b', { rough: 0.3 })} q={0.04} /><group ref={ref} position={[2.15, TOP + 0.07, 1.5]}>{[-0.68, 0.68].flatMap((x) => BARS.map(([dx, dz, flat]) => <mesh key={`${x}${dx}${dz}`} position={[x + dx, 0, dz]} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} scale={flat ? [0.6, 0.05, 0.17] : [0.17, 0.05, 0.6]} material={segOff} />))}</group></>;
}
/** The adder shows whether it adds or takes away. */
function Sign({ b, p }: { b: Board; p: Part }) { const ref = useRef<THREE.Mesh>(null); useFrame(() => { if (ref.current) ref.current.visible = !arrives(b, p, 'sub'); }); const m = mat(COLOR.ink, { rough: 0.5 }); return <group position={[2.15, TOP + 0.02, 2]}><B s={[0.95, 0.05, 0.17]} m={m} noShadow /><mesh ref={ref} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} scale={[0.17, 0.05, 0.95]} material={m} /></group>; }
/** An arm that points to the input which is passed on. */
function Arm({ b, p }: { b: Board; p: Part }) { const ref = useRef<THREE.Group>(null); useFrame((_, dt) => { const g = ref.current; if (g) g.rotation.y += ((arrives(b, p, 's') ? 0.72 : -0.72) * 0.85 - g.rotation.y) * Math.min(1, dt * 14); }); return <group ref={ref} position={[2.1, TOP + 0.08, 2]}><B s={[1.35, 0.09, 0.15]} p={[-0.65, 0, 0]} m={glow} /><C a={0.15} h={0.16} r={[0, 0, 0]} m={M.darkSteel} /></group>; }
/** A light bar behind the cell or the line that is being read. */
function Mark({ b, p }: { b: Board; p: Part }) {
  const ref = useRef<THREE.Mesh>(null), prog = p.kind === 'prog';
  useFrame(() => { const m = ref.current; if (!m) return; const n = arrives(b, p, 'at') & 15, [x, y] = prog ? LED.line(n, 0) : LED.cell(n, 0); m.position.set(prog ? 2.7 : x + 0.2, TOP + 0.004, y); });
  return <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} scale={prog ? [4.3, 0.37, 1] : [1.75, 0.5, 1]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} material={bar} raycast={() => null} />;
}

export interface Hands { down: (id: string, e: ThreeEvent<PointerEvent>) => void; over: (id: string | null) => void }
/** One part without its lights and sockets. */
const Brick = memo(function Brick({ p, b, lang, hands }: { p: Part; b: Board; lang: Lang; hands?: Hands }) {
  const [w, h] = SPEC[p.kind].size;
  return <group position={[p.x, 0, p.y]} {...(hands ? { onPointerDown: (e: ThreeEvent<PointerEvent>) => hands.down(p.id, e), onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); hands.over(p.id); }, onPointerOut: () => hands.over(null) } : {})}>
    <R s={[w - 0.1, 0.5, h - 0.16]} p={[w / 2, 0.32, h / 2]} m={body(p.kind)} q={0.09} />
    {!['switch', 'button', 'digit'].includes(p.kind) && <mesh position={[w / 2, TOP - 0.002, h / 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[w, h, 1]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} material={face(p, lang)} receiveShadow />}
    {(p.kind === 'switch' || p.kind === 'button') && <Key p={p} />}{p.kind === 'dial' && <Knob p={p} />}{p.kind === 'lamp' && <Bulb b={b} p={p} />}{p.kind === 'digit' && <Digits b={b} p={p} />}{p.kind === 'adder' && <Sign b={b} p={p} />}{p.kind === 'pick' && <Arm b={b} p={p} />}{(p.kind === 'ram' || p.kind === 'prog') && <Mark b={b} p={p} />}
  </group>;
});

/* ---------- lights: all small lamps of the board in one draw call ---------- */
interface Lit extends Dot { get: () => number }
const NONE = 2, shades = [COLOR.off, COLOR.on, COLOR.none].map((c) => new THREE.Color(c)), dim = new THREE.Color('#b98a86');
function Lights({ board }: { board: Board }) {
  const ref = useRef<THREE.InstancedMesh>(null), old = useRef<number[]>([]);
  const list = useMemo(() => board.parts.flatMap((p): Lit[] => {
    const l: Lit[] = [], at = (x: number, y: number, r: number, get: () => number) => l.push({ p: [p.x + x, TOP + 0.03, p.y + y], r, get }), bit = (v: number, i: number) => (v >> i) & 1;
    for (const out of [false, true]) SPEC[p.kind][out ? 'out' : 'in'].forEach((pin, i) => {
      const [x, y] = pinAt(p, i, out), ref = `${p.id}.${pin.n}`, src = out ? ref : wireTo(board, ref)?.from, get = (k: number) => () => (src ? bit(seen(src, !out), k) : NONE);
      if (pin.w === 1) l.push({ p: [x, SOCKET + 0.14, y], r: 0.12, get: get(0) }); else CORES.forEach((d, k) => l.push({ p: [x, SOCKET + 0.14, y + d], r: 0.062, get: get(3 - k) }));
    });
    if (p.kind === 'reg' || p.kind === 'count') for (let i = 0; i < 4; i++) { const [x, y] = LED.row(i); at(x, y, 0.23, () => (bit(seen(`${p.id}.q`), 3 - i) ? 1 : 3)); }
    if (p.kind === 'ram') for (let n = 0; n < 16; n++) for (let i = 0; i < 4; i++) { const [x, y] = LED.cell(n, i); at(x, y, 0.11, () => (bit(live.sim?.cells(p.id)[n] ?? 0, 3 - i) ? 1 : 3)); }
    if (p.kind === 'prog') for (let n = 0; n < 16; n++) for (let i = 0; i < 8; i++) { const [x, y] = LED.line(n, i); at(x, y, 0.125, () => (bit(p.code?.[n] ?? 0, 7 - i) ? 1 : 3)); }
    if (p.kind === 'clock') at(2.45, 0.5, 0.17, () => seen(`${p.id}.q`));
    return l;
  }), [board]);
  useLayoutEffect(() => { const m = ref.current, o = new THREE.Object3D(); if (!m) return; list.forEach((d, i) => { o.position.set(...d.p); o.scale.set(d.r, d.r * 0.45, d.r); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); old.current = []; }, [list]);
  useFrame(() => { const m = ref.current; if (!m) return; let dirty = false; list.forEach((d, i) => { const v = d.get(); if (old.current[i] === v) return; old.current[i] = v; m.setColorAt(i, v === 3 ? dim : shades[v]); dirty = true; }); if (dirty && m.instanceColor) m.instanceColor.needsUpdate = true; });
  return list.length ? <instancedMesh key={list.length} ref={ref} args={[geo('dot', () => new THREE.SphereGeometry(1, 14, 10)), lightMat, list.length]} raycast={() => null} /> : null;
}
const lightMat = new THREE.MeshBasicMaterial({ toneMapped: false });
/** Metal rims of the sockets. */
function Sockets({ board }: { board: Board }) {
  const [one, four] = useMemo(() => { const a: V3[] = [], b: V3[] = []; for (const p of board.parts) for (const out of [false, true]) SPEC[p.kind][out ? 'out' : 'in'].forEach((pin, i) => { const [x, y] = pinAt(p, i, out); (pin.w === 4 ? b : a).push([x, SOCKET, y]); }); return [a, b]; }, [board.parts]);
  return <>{one.length > 0 && <Pegs at={one} />}{four.length > 0 && <Many at={four} s={[0.32, 0.24, 0.66]} m={M.blackMetal} shadow />}</>;
}
function Pegs({ at }: { at: V3[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => { const o = new THREE.Object3D(); at.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix); }); ref.current!.instanceMatrix.needsUpdate = true; ref.current!.computeBoundingSphere(); }, [at]);
  return <instancedMesh key={at.length} ref={ref} args={[geo('peg', () => new THREE.CylinderGeometry(0.2, 0.22, 0.24, 20)), M.blackMetal, at.length]} castShadow raycast={() => null} />;
}
export function Parts({ board, hands }: { board: Board; hands?: Hands }) { const lang = useGame((s) => s.lang); return <>{board.parts.map((p) => <Brick key={p.id} p={p} b={board} lang={lang} hands={hands} />)}<Sockets board={board} /><Lights board={board} /></>; }
