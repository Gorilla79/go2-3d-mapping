// 변환 작업자와 대화하는 창구. 같은 종류의 요청이 밀리면 마지막 것만 계산한다.
import { FORMAT, T } from './util.js';
const say = m => { const k = /^wide (\d+)$/.exec(m); return k ? T`가로 ${k[1]} m로 읽혔습니다. 단위가 미터인지 확인해 주세요.` : T(m); };
export class Planner {
  constructor() { this.w = new Worker(new URL('./plan.worker.js', import.meta.url), { type: 'module' }); this.n = 0; this.wait = new Map(); this.w.onmessage = ({ data }) => { const p = this.wait.get(data.id); this.wait.delete(data.id); data.error ? p?.[1](Error(say(data.error))) : p?.[0](data); }; this.w.onerror = () => { for (const p of this.wait.values()) p[1](Error('변환 계산을 시작하지 못했습니다')); this.wait.clear(); }; }
  ask(m, tr = []) { const id = ++this.n; return new Promise((a, b) => { this.wait.set(id, [a, b]); this.w.postMessage({ id, ...m }, tr); }); }
  load(map) { return this.ask({ type: 'load', url: new URL(`maps/${map.id}.col.${FORMAT}`, document.baseURI).href, meta: map.col }); }
  async plan(opts) { this.next = opts; if (this.busy) return this.busy; return this.busy = (async () => { let r; while (this.next) { const o = this.next; this.next = null; r = await this.ask({ type: 'plan', opts: o }); } this.busy = null; return r; })().catch(e => { this.busy = null; throw e; }); }
}
