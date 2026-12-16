// Contenu personnel du couple, rangé dans le Google Sheets (onglet settings)
// plutôt que dans le code, qui est public sur GitHub.
//   perso_jepense    : [["Catégorie", "idée"], …]  pour « Je pense à… »
//   perso_tupreferes : [["option A", "option B"], …]
import { getSharedSetting } from './settings';

export const persoJePense = (): [string, string][] =>
  (getSharedSetting<[string, string][]>('perso_jepense', []) || []).filter((p) => Array.isArray(p) && p[0] && p[1]);

export const persoTuPreferes = (): [string, string][] =>
  (getSharedSetting<[string, string][]>('perso_tupreferes', []) || []).filter((p) => Array.isArray(p) && p[0] && p[1]);

/** Questions perso visibles comme questions (ni mots de Chrono-mots, ni autre contenu technique). */
export const isQuestionTheme = (theme: string) => !theme.startsWith('__');
