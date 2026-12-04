import * as THREE from 'three';

/** Clips Mixamo utilisés (noms du FBX) ; voir tools/import-character.mjs. */
export const CLIPS = {
  walk: 'Walking',
  run: 'Running',
  idle: 'Idle_7',
  /** Idles plus vivants, joués de temps en temps une fois à l'arrêt (on se dégourdit). */
  fidgets: ['Idle_6', 'Idle_3', 'Idle_4'],
  /** Saut à l'arrêt ou en marchant. */
  jump: 'Regular_Jump',
  /** Saut en courant (Run_and_Leap mis sur place à l'import ; Jump_Run n'est qu'une réception). */
  jumpRun: 'Run_and_Leap',
} as const;

/** Mesures faites à l'import : vitesse native (hauteurs/s), appuis (temps normalisés), appui gauche. */
export interface ClipMeta { speed: number; strikes: number[]; left: number }

/** Premier idle animé après FIRST_FIDGET s d'arrêt, puis toutes les FIDGET_GAP s environ. */
const FIRST_FIDGET = 5;
const FIDGET_GAP = [7, 12] as const;
/** Vitesse des fondus (1/s). */
const FADE = 6;
/** Durée maximale pour finir le pas à l'arrêt (s). */
const MAX_SETTLE = 0.5;
/**
 * Repères des sauts (s). Regular_Jump : accroupi 0-0.5, en l'air 0.54-1.07, réception jusqu'à 1.8.
 * Run_and_Leap : départ arrêté puis élan, appel 1.67, en l'air 1.74-2.14, réception 2.3 : on joue la fin.
 * landed : fin du saut si on continue d'avancer (la marche/course reprend) ; end : fin à l'arrêt.
 */
const JUMPS = {
  stand: { clip: CLIPS.jump, start: 0.1, rate: 1.1, landed: 1.2, end: 1.62 },
  run: { clip: CLIPS.jumpRun, start: 1.45, rate: 1.15, landed: 2.3, end: 2.3 },
} as const;

const frac = (x: number) => x - Math.floor(x);

/**
 * Machine d'états du corps : marche/course synchronisées sur le pas, arrêt qui finit le pas en cours
 * (le pied se pose avant le fondu vers le repos), idles animés de temps en temps, saut.
 * Les poids sont lissés puis normalisés (somme 1 : jamais de pose de liaison qui transparaît).
 */
export class Animator {
  private readonly a: Record<string, THREE.AnimationAction> = {};
  private readonly w = new Map<THREE.AnimationAction, number>();
  private loco = 0;
  private stopAt: number | null = null;
  /** Temps passé à finir le pas (plafonné par MAX_SETTLE : jamais de cycle qui continue tout seul). */
  private settle = 0;
  private still = 0;
  private nextFidget = FIRST_FIDGET;
  private fidget: THREE.AnimationAction | null = null;
  private fidgetIndex = 0;
  private jump: THREE.AnimationAction | null = null;
  private jumpCfg: (typeof JUMPS)[keyof typeof JUMPS] = JUMPS.stand;
  /** Part du saut dans la pose actuelle (0 à 1) : la caméra suit alors entièrement la tête. */
  jumpWeight = 0;

  constructor(
    readonly mixer: THREE.AnimationMixer,
    clips: THREE.AnimationClip[],
    private readonly meta: Record<string, ClipMeta>,
    /** Taille du modèle en mètres (convertit les vitesses natives). */
    private readonly height: number,
  ) {
    for (const c of clips) {
      const act = mixer.clipAction(c);
      act.play();
      act.setEffectiveWeight(0);
      this.a[c.name] = act;
      this.w.set(act, 0);
    }
    for (const n of [CLIPS.walk, CLIPS.run, CLIPS.idle]) if (!this.a[n]) throw new Error(`Animation manquante : ${n}`);
    this.w.set(this.get(CLIPS.idle), 1);
    for (const n of [...CLIPS.fidgets, CLIPS.jump, CLIPS.jumpRun]) this.a[n]?.setLoop(THREE.LoopOnce, 1);
  }

  private get(name: string): THREE.AnimationAction {
    const act = this.a[name];
    if (!act) throw new Error(`Animation manquante : ${name}`);
    return act;
  }

  /** Cadence pour avancer à `speed` m/s sans glisser, plafonnée pour garder un pas crédible. */
  rate(name: string, speed: number, cap: number) {
    return Math.min(speed / ((this.meta[name]?.speed ?? 1) * this.height), cap);
  }

  startJump(running: boolean) {
    if (this.jump) return;
    const cfg = running && this.a[CLIPS.jumpRun] ? JUMPS.run : JUMPS.stand;
    const act = this.a[cfg.clip];
    if (!act) return;
    act.reset().play();
    act.time = cfg.start;
    act.setEffectiveTimeScale(cfg.rate);
    this.jump = act;
    this.jumpCfg = cfg;
  }

  /**
   * gait : 0 arrêt, 1 marche, 1.6 course (lissé) ; moving : touche de déplacement enfoncée ;
   * dir : -1 en reculant ; walkRate/runRate : cadences voulues.
   */
  update(dt: number, gait: number, moving: boolean, dir: number, walkRate: number, runRate: number) {
    const walk = this.get(CLIPS.walk);
    const run = this.get(CLIPS.run);
    const idle = this.get(CLIPS.idle);
    const wm = this.meta[CLIPS.walk];
    const rm = this.meta[CLIPS.run];
    const wRun = Math.min(1, Math.max(0, gait - 1) / 0.6);

    // Arrêt : on finit le pas jusqu'au prochain appui, puis fondu vers le repos.
    const phase = frac(walk.time / walk.getClip().duration);
    if (moving) {
      this.stopAt = null;
      this.settle = 0;
    } else if (this.loco > 0.01 && this.stopAt === null) {
      // Prochain appui dans le sens de lecture (le cycle est joué à l'envers en reculant).
      const next = wm?.strikes.map((s) => frac(dir < 0 ? phase - s : s - phase)).sort((x, y) => x - y)[0] ?? 0;
      this.stopAt = next > 0.6 ? 0 : next; // appui trop loin : on s'arrête tout de suite
    }
    let locoTarget = moving ? 1 : 0;
    if (!moving && this.stopAt !== null && this.stopAt > 0 && this.settle < MAX_SETTLE) {
      // Valeur absolue : en reculant la cadence est négative, le compte à rebours doit quand même baisser.
      this.stopAt -= (dt * Math.abs(walk.getEffectiveTimeScale())) / walk.getClip().duration;
      this.settle += dt;
      locoTarget = 1;
    }
    this.loco += (locoTarget - this.loco) * Math.min(1, dt * FADE);
    const settling = !moving && locoTarget === 1;
    const k = settling || moving ? 1 : Math.max(0.5, gait);
    walk.setEffectiveTimeScale(walkRate * dir * (moving ? 1 : k));
    run.setEffectiveTimeScale(runRate * dir);
    // Course calée sur la phase de la marche (même pied en appui) : fondu sans pied qui glisse.
    run.time = frac(phase - (wm?.left ?? 0) + (rm?.left ?? 0)) * run.getClip().duration;

    // Repos : idle de base, idles animés de temps en temps.
    const idleWeight = 1 - this.loco;
    if (this.loco < 0.05) this.still += dt;
    else {
      this.still = 0;
      this.nextFidget = FIRST_FIDGET;
      this.fidget = null;
    }
    if (!this.fidget && this.still > this.nextFidget) {
      const name = CLIPS.fidgets[this.fidgetIndex++ % CLIPS.fidgets.length] ?? CLIPS.idle;
      const act = this.a[name];
      if (act) {
        act.reset().play();
        this.fidget = act;
      }
      this.nextFidget = this.still + FIDGET_GAP[0] + Math.random() * (FIDGET_GAP[1] - FIDGET_GAP[0]);
    }
    if (this.fidget) {
      const left = this.fidget.getClip().duration - this.fidget.time;
      if (left < 0.6 || !this.fidget.isRunning()) {
        this.nextFidget = this.still + FIDGET_GAP[0] + Math.random() * (FIDGET_GAP[1] - FIDGET_GAP[0]);
        this.fidget = null;
      }
    }
    // Fin du saut : juste après la réception si on se déplace (la course reprend), sinon à la fin du clip.
    if (this.jump) {
      const end = moving ? this.jumpCfg.landed : this.jumpCfg.end;
      if (!this.jump.isRunning() || this.jump.time > end) this.jump = null;
    }

    const targets = new Map<THREE.AnimationAction, number>();
    targets.set(walk, this.loco * (1 - wRun));
    targets.set(run, this.loco * wRun);
    targets.set(idle, this.fidget ? 0 : idleWeight);
    for (const n of CLIPS.fidgets) {
      const act = this.a[n];
      if (act) targets.set(act, act === this.fidget ? idleWeight : 0);
    }
    for (const n of [CLIPS.jump, CLIPS.jumpRun]) {
      const act = this.a[n];
      if (act) targets.set(act, act === this.jump ? 3 : 0);
    }

    let sum = 0;
    for (const [act, t] of targets) {
      const fast = act === walk || act === run ? 1 : 0.6; // fondus des idles plus doux
      const v = (this.w.get(act) ?? 0) + (t - (this.w.get(act) ?? 0)) * Math.min(1, dt * FADE * fast);
      this.w.set(act, v);
      sum += v;
    }
    for (const [act, v] of this.w) act.setEffectiveWeight(sum > 0 ? v / sum : act === idle ? 1 : 0);
    this.jumpWeight = 0;
    for (const n of [CLIPS.jump, CLIPS.jumpRun]) {
      const act = this.a[n];
      if (act && sum > 0) this.jumpWeight += (this.w.get(act) ?? 0) / sum;
    }
    this.mixer.update(dt);
  }
}
