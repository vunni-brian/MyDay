/**
 * App navigation model. The wireframe screens are the primary destinations
 * (Today / Plan / Money / Journal / More); the remaining keys are the
 * existing screens kept reachable under "More".
 */
export type PageKey =
  | 'today'
  | 'plan'
  | 'money'
  | 'journal'
  | 'more'
  | 'myday'
  | 'growth'
  | 'calendar'
  | 'goals'
  | 'habits'
  | 'reports'
  | 'settings';
