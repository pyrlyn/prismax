/** Removes views from an IR, for output targets that do not generate them. */
import type { AdapterDiagnostic } from './adapter.js';
import type { IrModel, IrSchema } from './ir.js';

/**
 * Returns the IR without the views that `skip` selects (all by default), and a
 * `SKIPPED_VIEW` warning for each. Relation fields that point to a skipped
 * view go with it; the columns they use stay.
 */
export function skipViews(
  ir: IrSchema,
  reason: string,
  skip: (view: IrModel) => boolean = () => true,
): { readonly ir: IrSchema; readonly diagnostics: readonly AdapterDiagnostic[] } {
  const views = ir.models.filter((m) => m.isView && skip(m));
  if (views.length === 0) return { ir, diagnostics: [] };
  const names = new Set(views.map((m) => m.name));
  const relations = ir.relations.filter((r) => {
    const [x, y] = r.kind === 'many-to-many' ? [r.a, r.b] : [r.from, r.to];
    return !names.has(x.model) && !names.has(y.model);
  });
  const isForeignKey = (model: string, field: string) =>
    relations.some((r) => r.kind !== 'many-to-many' && r.from.model === model && r.fields.includes(field));
  const models = ir.models
    .filter((m) => !names.has(m.name))
    .map((m) => {
      if (!m.fields.some((f) => f.kind === 'relation' && names.has(f.type))) return m;
      const fields = m.fields
        .filter((f) => f.kind !== 'relation' || !names.has(f.type))
        .map((f) => (f.kind === 'scalar' || f.kind === 'enum' ? { ...f, isForeignKey: f.isForeignKey && isForeignKey(m.name, f.name) } : f));
      return { ...m, fields };
    });
  return {
    ir: { ...ir, models, relations },
    diagnostics: views.map((view) => ({ severity: 'warning', code: 'SKIPPED_VIEW', message: reason, model: view.name })),
  };
}
