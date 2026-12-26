/*
 * The decisions of a stage: the ones taken in it (with where they changed later) and the ones taken
 * before and changed in it (with where they were born), grouped by what they are about — an area of
 * the product, an element of the architecture, a contract. The reader's page shows the same ones.
 */
import type { Project, StoredDecision } from './project'
import type { StageModel } from './types'

export type DecisionKind = 'behaviour' | 'architecture' | 'contract'
/** `changedIn`, `from`: the names of the stage it changed in and of the one it was born in. */
export type Decision = StoredDecision & { before?: string; changedIn?: string; from?: string }
export type DecisionGroup = { kind?: DecisionKind; about: string; name: string; items: Decision[] }

function placesOf(data: Project): Record<string, Map<string, string>> {
  const names = (list: { id: string; name?: string; title?: string }[] = []) => new Map(list.map(p => [p.id, p.name ?? p.title ?? p.id]))
  return { behaviour: names(data.decisions.areas), architecture: names(data.architecture.elements), contract: names(data.contracts.contracts) }
}

export function stageDecisions(data: Project, stage: StageModel): DecisionGroup[] {
  const places = placesOf(data)
  const nameOf = (id: string | undefined) => data.plan?.stages.find(s => s.id === id)?.name ?? id ?? ''
  const groups = new Map<string, DecisionGroup>()
  for (const d of data.decisions.decisions ?? []) {
    const changes = d.changes ?? []
    const last = changes[changes.length - 1]
    const here = changes.filter(c => c.stage === stage.id).pop()
    if (d.stage !== stage.id && !here) continue
    const item: Decision = d.stage === stage.id
      ? { ...d, ...(last ? { before: changes[0]!.before, changedIn: nameOf(last.stage) } : {}) }
      : { ...d, before: here!.before, ...(d.stage ? { from: nameOf(d.stage) } : {}) }
    const key = `${d.type ?? ''}/${d.about ?? ''}`
    if (!groups.has(key)) groups.set(key, { kind: d.type as DecisionKind | undefined, about: d.about ?? '', name: places[d.type ?? '']?.get(d.about ?? '') ?? d.about ?? '', items: [] })
    groups.get(key)!.items.push(item)
  }
  return [...groups.values()]
}
