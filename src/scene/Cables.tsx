import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Board } from '../engine/types';
import { front, live, seen, useGame } from '../store/game';
import { split } from '../engine/parts';
import { COLOR, CORES, curve, isWide, lift, route, SOCKET, socketAt, type V3 } from './layout';

const tube = (l: V3[], r: number, seg = Math.max(28, l.length * 2), round = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map((p) => new THREE.Vector3(...p))), seg, r, round);
/** Is hit by the pointer but never drawn. */
const clear = new THREE.MeshBasicMaterial({ visible: false }), halo = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });
const flat = new THREE.MeshStandardMaterial({ color: COLOR.off, roughness: 0.6 });
type Path = [number, number][];
interface Strand { from: string; bit: number; line: V3[]; r: number }

const ROUND = 6;
/** All cores of all cables as a single shape. `at` holds how far along its cable a corner lies, and the number of its core. */
function weave(all: Strand[]) {
  const rings = all.reduce((n, s) => n + s.line.length, 0), pos = new Float32Array(rings * ROUND * 3), nor = new Float32Array(rings * ROUND * 3), at = new Float32Array(rings * ROUND * 2), index = new Uint32Array((rings - all.length) * ROUND * 6);
  let v = 0, k = 0; const t = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  all.forEach(({ line: l, r }, core) => {
    const far = [0]; for (let i = 1; i < l.length; i++) far.push(far[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2]));
    l.forEach((p, i) => {
      const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)]; t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); side.crossVectors(t, UP).normalize(); top.crossVectors(side, t);
      for (let q = 0; q < ROUND; q++, v++) {
        const w = (q / ROUND) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), n = [side.x * c + top.x * s, side.y * c + top.y * s, side.z * c + top.z * s]; for (let e = 0; e < 3; e++) { nor[v * 3 + e] = n[e]; pos[v * 3 + e] = p[e] + n[e] * r; } at[v * 2] = far[i] / far[l.length - 1]; at[v * 2 + 1] = core;
        if (i) { const o = v - q, h = (q + 1) % ROUND; index.set([v - ROUND, v, o + h - ROUND, v, o + h, o + h - ROUND], k); k += 6; }
      }
    });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('at', new THREE.BufferAttribute(at, 2)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}
/** A cable shows where its signal is: behind the front the new value, before it still the old one. `now` has one point for each core: old value, new value, front. */
const paint = (now: THREE.DataTexture) => new THREE.ShaderMaterial({
  uniforms: { now: { value: now }, on: { value: new THREE.Color(COLOR.on) }, off: { value: new THREE.Color(COLOR.off) } },
  vertexShader: 'uniform sampler2D now; attribute vec2 at; varying float u; varying vec3 n, e; flat varying vec3 s; void main() { u = at.x; s = texelFetch(now, ivec2(int(at.y + 0.5), 0), 0).xyz; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform vec3 on, off; varying float u; varying vec3 n, e; flat varying vec3 s; void main() { float v = mix(s.x, s.y, step(u, s.z)), k = clamp(dot(normalize(n), normalize(e)), 0.0, 1.0); vec3 c = mix(off * (0.28 + 0.78 * k * k), on * (0.6 + 0.55 * k), v); c += abs(s.x - s.y) * step(s.z, 0.999) * smoothstep(0.07, 0.0, abs(u - s.z)) * vec3(0.7, 0.45, 0.25) * k; gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n }',
});
function Cores({ all }: { all: Strand[] }) {
  const { g, m, now, data } = useMemo(() => { const data = new Float32Array(all.length * 4), now = new THREE.DataTexture(data, all.length, 1, THREE.RGBAFormat, THREE.FloatType); return { g: weave(all), m: paint(now), now, data }; }, [all]);
  useEffect(() => () => { g.dispose(); m.dispose(); now.dispose(); }, [g, m, now]);
  useFrame(() => {
    const { sim } = live; if (!sim) return; let moved = false;
    all.forEach(({ from, bit }, i) => { const b = sim.val.get(from) ?? 0, a = sim.when.has(from) ? (sim.old.get(from) ?? 0) : b, next = [(a >> bit) & 1, (b >> bit) & 1, front(from)]; for (let e = 0; e < 3; e++) { const x = Math.fround(next[e]); if (data[i * 4 + e] !== x) { data[i * 4 + e] = x; moved = true; } } });
    if (moved) now.needsUpdate = true;
  });
  return <mesh geometry={g} material={m} castShadow raycast={() => null} />;
}
/** The area around a cable that can be clicked. */
function Grip({ path, wide, picked, onPick }: { path: Path; wide: boolean; picked: boolean; onPick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const key = JSON.stringify(path), hit = useMemo(() => tube(lift(JSON.parse(key) as Path, 0), wide ? 0.36 : 0.26, 24, 5), [key, wide]); useEffect(() => () => hit.dispose(), [hit]);
  return <>{picked && <mesh geometry={hit} material={halo} raycast={() => null} />}{onPick && <mesh geometry={hit} material={clear} onClick={onPick} onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }} />}</>;
}
/** `rest` is the board before a part was picked up. Finding new ways for all cables takes too long to do it at every step of a drag. */
export function Cables({ board, rest, moving, onPick }: { board: Board; rest: Board; moving?: string; onPick?: (to: string, e: ThreeEvent<MouseEvent>) => void }) {
  const sel = useGame((s) => s.sel);
  const list = useMemo(() => board.wires.flatMap((w) => { const path = !moving ? route(board, w) : split(w.from)[0] === moving || split(w.to)[0] === moving ? curve(board, w) : route(rest, w); return path ? [{ w, path, wide: isWide(board, w.from) }] : []; }), [board, rest, moving]);
  const all = useMemo(() => list.flatMap(({ w, path, wide }) => (wide ? CORES : [0]).map((d, i): Strand => ({ from: w.from, bit: wide ? 3 - i : 0, line: lift(path, d), r: wide ? 0.052 : 0.082 }))), [list]);
  return <>{all.length > 0 && <Cores all={all} />}{onPick && list.map(({ w, path, wide }) => <Grip key={`${w.from}>${w.to}`} path={path} wide={wide} picked={sel === w.to} onPick={(e) => onPick(w.to, e)} />)}</>;
}
/** The cable that is being pulled. Its loose end follows the pointer. */
export function Loose({ board }: { board: Board }) {
  const pull = useGame((s) => s.pull), ref = useRef<THREE.Mesh>(null), raycaster = useThree((s) => s.raycaster), at = pull ? socketAt(board, pull) : null;
  const tmp = useMemo(() => ({ plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -SOCKET), v: new THREE.Vector3() }), []);
  useFrame(({ pointer, camera }) => {
    const m = ref.current; if (!m || !at) return; raycaster.setFromCamera(pointer, camera); if (!raycaster.ray.intersectPlane(tmp.plane, tmp.v)) return; const to = m.parent!.worldToLocal(tmp.v), out = pull!.split('.')[1] && at[0] > to.x ? -1 : 1;
    m.geometry.dispose(); m.geometry = tube([[at[0], SOCKET + 0.05, at[1]], [at[0] + (to.x - at[0]) * 0.3 + out * 0.2, 1.1, at[1] + (to.z - at[1]) * 0.25], [to.x - out * 0.2, 1.1, to.z], [to.x, SOCKET + 0.05, to.z]], isWide(board, pull!) ? 0.2 : 0.09, 20);
  });
  return pull && at ? <mesh ref={ref} material={seen(pull) ? on1 : flat} raycast={() => null}><bufferGeometry /></mesh> : null;
}
const on1 = new THREE.MeshBasicMaterial({ color: COLOR.on, toneMapped: false });
