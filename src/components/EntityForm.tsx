/**
 * Shared form for editing a movie or an actor. Both forms are the same shape:
 * a name field plus a list of related (opposite-kind) entities managed via
 * autocomplete. Adding a related entity auto-creates its node and links it;
 * tapping one navigates to its form.
 */

import { useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Autocomplete } from "./Autocomplete";
import { MovieDiaryEditor } from "./MovieDiaryEditor";
import type { EntityKind, Id } from "@/lib/types";
import { otherKind } from "@/lib/types";
import { ENTITY_CONFIG } from "@/lib/entityConfig";
import { localSource, type Suggestion } from "@/lib/suggestions";
import * as store from "@/lib/store";
import { useGraph } from "@/lib/store";
import type { Graph } from "@/lib/graph";

interface EntityFormProps {
  kind: EntityKind;
  /** Existing entity id, or "new" to create one. */
  id: Id | "new";
  initialName?: string;
}

export function EntityForm({ kind, id, initialName = "" }: EntityFormProps) {
  const graph = useGraph();
  const [, navigate] = useLocation();
  const config = ENTITY_CONFIG[kind];
  const related = otherKind(kind);
  const relatedConfig = ENTITY_CONFIG[related];

  const collection = kind === "movie" ? graph.movies : graph.actors;
  const entity = id === "new" ? undefined : collection[id];

  // The entity is created lazily on first link / first save.
  const [entityId, setEntityId] = useState<Id | null>(id === "new" ? null : id);
  const [name, setName] = useState(entity?.name ?? initialName);

  // Get or create this entities Id
  const ensureEntity = (): Id | null => {
    const trimmed = name.trim();
    if (entityId) {
      if (entity && entity.name !== trimmed && trimmed) {
        store.renameEntity(kind, entityId, trimmed);
      }
      return entityId;
    }
    if (!trimmed) return null;
    const created = store.upsertEntity(kind, trimmed);
    setEntityId(created);
    navigate(config.path(created), { replace: true, state: history.state });
    return created;
  };

  const onNameBlur = () => {
    if (name.trim() && (entityId || name.trim() !== initialName.trim())) {
      ensureEntity();
    }
  };

  const addRelated = (suggestion: Suggestion) => {
    const owner = ensureEntity();
    if (!owner) return;
    const relatedId =
      suggestion.id ?? store.upsertEntity(related, suggestion.label);
    if (kind === "movie") store.linkAppearance(owner, relatedId);
    else store.linkAppearance(relatedId, owner);
  };

  const removeRelated = (relatedId: Id) => {
    if (!entityId) return;
    if (kind === "movie") store.unlinkAppearance(entityId, relatedId);
    else store.unlinkAppearance(relatedId, entityId);
  };

  return (
    <EntityFields
      graph={graph}
      kind={kind}
      id={entityId}
      name={name}
      onNameChange={setName}
      onNameBlur={onNameBlur}
      onAdd={addRelated}
      onRemove={removeRelated}
      onNavigate={(id) => navigate(relatedConfig.path(id))}
      autoFocus={id === "new"}
    >
      {kind === "actor" && (
        <label className="field actor-notes">
          <span className="field__label">Notes</span>
          <textarea
            className="field__input actor-notes__input"
            rows={5}
            value={entityId ? (graph.actors[entityId]?.notes ?? "") : ""}
            onChange={(event) => {
              const actorId = ensureEntity();
              if (actorId) store.setActorNotes(actorId, event.target.value);
            }}
            disabled={!name.trim()}
          />
        </label>
      )}

      {kind === "movie" && (
        <MovieDiaryEditor
          movieId={entityId}
          movieName={name}
          ensureMovie={ensureEntity}
        />
      )}
    </EntityFields>
  );
}

interface EntityFieldsProps {
  graph: Graph;
  kind: EntityKind;
  id: Id | null;
  name: string;
  onNameChange(name: string): void;
  onNameBlur(): void;
  onAdd(suggestion: Suggestion): void | boolean;
  onRemove(id: Id): void;
  onNavigate(id: Id): void;
  autoFocus?: boolean;
  searchNotes?: boolean;
  children?: ReactNode;
}

export function EntityFields({
  graph,
  kind,
  id,
  name,
  onNameChange,
  onNameBlur,
  onAdd,
  onRemove,
  onNavigate,
  autoFocus,
  searchNotes = true,
  children,
}: EntityFieldsProps) {
  const config = ENTITY_CONFIG[kind];
  const related = otherKind(kind);
  const featured = id ? graph.relatedIds(kind, id) : [];
  const excluded = useMemo(() => new Set(featured), [featured.join(",")]);
  const source = useMemo(
    () =>
      localSource(
        graph,
        related,
        excluded,
        searchNotes ? undefined : { actor: [], movie: [] },
      ),
    [graph, related, excluded, searchNotes],
  );

  return (
    <div className="form">
      <label className="field">
        <span className="field__label">{config.nameLabel}</span>
        <input
          className="field__input"
          value={name}
          placeholder={config.nameLabel}
          aria-label={config.nameLabel}
          onChange={(e) => onNameChange(e.target.value)}
          onBlur={onNameBlur}
          autoCapitalize="words"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
        />
      </label>

      <section className="related">
        <h2 className="related__heading">{config.relatedHeading}</h2>

        {featured.length > 0 ? (
          <ul className="chips">
            {featured.map((relatedId) => {
              const relatedEntity =
                related === "movie"
                  ? graph.movies[relatedId]
                  : graph.actors[relatedId];
              if (!relatedEntity) return null;
              return (
                <li key={relatedId} className="chip">
                  <button
                    type="button"
                    className="chip__label"
                    onClick={() => onNavigate(relatedId)}
                  >
                    {relatedEntity.name}
                  </button>
                  <button
                    type="button"
                    className="chip__remove"
                    aria-label={`Remove ${relatedEntity.name}`}
                    onClick={() => onRemove(relatedId)}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted">Nothing here yet.</p>
        )}

        <Autocomplete
          source={source}
          onPick={onAdd}
          placeholder={config.addRelatedPlaceholder}
        />
      </section>

      {children}
    </div>
  );
}
