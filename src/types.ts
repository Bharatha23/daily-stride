export type Kind = 'positive' | 'negative';
export interface Item {
  id: string; name: string; group: 'goal' | 'habit'; kind: Kind; type: 'check' | 'measure';
  unit: string; target: number; /** positive: min = at least, max = at most */ direction: 'min' | 'max';
  weight: number; days: number[]; weeklyTimes?: number; category: string; icon: string; color: string;
  penaltyMode: 'fixed' | 'per'; penalty: number; penaltyStep: number; maxPenalty: number; warnAt: number;
  from: string; archived?: string; order: number; sheet?: SheetKey; auto?: 'runkm'; reminder?: string;
}
export type SheetKey = 'study' | 'work' | 'chess' | 'reading' | 'gym' | 'sleep' | 'hydration' | 'phone' | 'review';
export interface Scoring {
  min: number; max: number; partial: boolean; success: number;
  /** weights of the three scores in the overall score */ wDaily: number; wHabit: number; wRun: number;
  successOn: 'daily' | 'overall';
}
export interface Day {
  date: string; values: Record<string, number>; win?: string; problem?: string; priority?: string;
  /** rules that applied on this date */ items?: Item[]; scoring?: Scoring;
}
export type RunType = 'Easy' | 'Long' | 'Interval' | 'Tempo' | 'Race' | 'Recovery' | 'Custom';
export interface Run {
  id: string; date: string; km: number; sec: number; type: RunType; effort?: number; feel?: number;
  pain?: boolean; note: string; source: 'manual' | 'gps'; route?: [number, number, number][]; gaps?: number;
}
export interface Session {
  id: string; date: string; kind: 'Easy' | 'Recovery' | 'Long' | 'Interval' | 'Tempo' | 'Race';
  km: number; pace?: number; purpose: string; status: 'planned' | 'done' | 'skipped'; manual?: boolean;
}
export interface Goal {
  id: string; name: string; type: 'time' | 'distance' | 'weekly' | 'monthly'; km: number; sec?: number;
  start: string; deadline: string; baselineSec?: number; priority: 'High' | 'Medium' | 'Low';
  status: 'Not started' | 'In progress' | 'Achieved' | 'Paused'; days: number[]; plan: Session[]; achieved?: string;
}
export interface Settings extends Scoring {
  unit: 'km' | 'mi'; theme: 'system' | 'light' | 'dark'; lastBackup?: string; tiles: boolean; notify: boolean;
}
export interface Data { items: Item[]; days: Record<string, Day>; runs: Run[]; goals: Goal[]; settings: Settings }
