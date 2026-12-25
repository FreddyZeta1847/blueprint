/*
 * Shared example of decisions by stage (3.8.0): the reader page (reader-pages.test.js) and the panel
 * (panel/tests/decisions-tree.test.tsx) must find the same groups in these files.
 */
export default {
  "about": "3.8.0: the decisions of each stage, grouped by topic, as the reader (reader/plan-pages.js) and the panel (hooks/panel/plan-extras.ts) must both find them. Used by hooks/tests/reader-pages.test.js and hooks/panel/tests/decisions-tree.test.tsx.",
  "stages": [
    { "id": "basi", "name": "Fondamenta e contratti" },
    { "id": "migrazione", "name": "Migrazione a container" }
  ],
  "files": [
    {
      "path": "decisions.md",
      "text": "# Decisioni\n\n## Fondamenta e contratti\n\n### Dati\n\n- **PostgreSQL gestito** — i dati sono relazionali. Difficile da cambiare. Federico; 2026-11-04\n- **Backup ogni notte, tenuti 7 giorni** — basta per una palestra. Facile da cambiare. Claude; 2026-11-04\n\n### Hosting\n\n- **App Service** — il più semplice. Difficile da cambiare. Federico; 2026-11-04 · cambiata in «Migrazione a container» (2026-11-20)\n\n## Migrazione a container\n\n- **Container Apps** — App Service non si spegne di notte (dalla tappa «Fondamenta e contratti»). Difficile da cambiare. Federico; 2026-11-20\n"
    },
    {
      "path": "decisions/foundations/CLOUD/CLOUD.md",
      "text": "---\ntags: [foundation]\n---\n# Dove gira l'app\n\n### hosting — Dove gira l'app?\n- **Choice:** Container Apps\n- **Reversibility:** one-way\n- **Decided by:** user (2026-11-04)\n- **Rejected:** VM — da gestire a mano\n- **Why:** si spegne di notte\n- **Stage:** basi\n- **Topic:** Hosting e rilascio\n- **Changed:** migrazione (2026-11-20) — before App Service\n\n### release — Come si rilascia?\n- **Titolo:** Pubblicazione automatica\n- **In breve:** Ogni modifica approvata va online da sola.\n- **In più:** Nessuno deve ricordarsi di farlo a mano.\n- **Importante:** sì\n- **Scelta:** GitHub Actions a ogni merge\n- **Reversibilità:** two-way\n- **Deciso da:** claude (2026-11-04)\n- **Perché:** già usato\n- **Tappa:** basi\n"
    }
  ],
  "expected": {
    "basi": [
      { "topic": "Dati", "path": "decisions.md", "items": [
        { "title": "PostgreSQL gestito", "hard": true },
        { "title": "Backup ogni notte, tenuti 7 giorni", "hard": false }
      ] },
      { "topic": "Hosting", "path": "decisions.md", "items": [
        { "title": "App Service", "hard": true, "changedIn": "Migrazione a container" }
      ] },
      { "topic": "Hosting e rilascio", "path": "decisions/foundations/CLOUD/CLOUD.md", "items": [
        { "title": "Dove gira l'app?", "choice": "Container Apps", "hard": true, "before": "App Service", "changedIn": "Migrazione a container" }
      ] },
      { "topic": "Dove gira l'app", "path": "decisions/foundations/CLOUD/CLOUD.md", "items": [
        { "title": "Pubblicazione automatica", "choice": "Ogni modifica approvata va online da sola.", "titled": true, "hard": false }
      ] }
    ],
    "migrazione": [
      { "topic": "", "path": "decisions.md", "items": [
        { "title": "Container Apps", "hard": true, "from": "Fondamenta e contratti" }
      ] },
      { "topic": "Hosting e rilascio", "path": "decisions/foundations/CLOUD/CLOUD.md", "items": [
        { "title": "Dove gira l'app?", "choice": "Container Apps", "hard": true, "before": "App Service", "from": "Fondamenta e contratti" }
      ] }
    ]
  }
}

