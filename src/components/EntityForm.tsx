/**
 * Shared form for editing a movie or an actor. Both forms are the same shape:
 * a name field plus a list of related (opposite-kind) entities managed via
 * autocomplete. Adding a related entity auto-creates its node and links it;
 * tapping one navigates to its form.
 */

import { useId, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Autocomplete } from "./Autocomplete";
import { MovieDiaryEditor } from "./MovieDiaryEditor";
import { RelatedEntries } from "./RelatedEntries";
import type { EntityKind, Id } from "@/lib/types";
import { otherKind } from "@/lib/types";
import { ENTITY_CONFIG } from "@/lib/entityConfig";
import { localSource, type Suggestion } from "@/lib/suggestions";
import * as store from "@/lib/store";
import { useGraph } from "@/lib/store";
import type { Graph } from "@/lib/graph";
import { useAttempt } from "@/lib/useAttempt";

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
  const [mergeError, attemptMerge] = useAttempt();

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
      onMerge={(sourceId, targetId) =>
        attemptMerge(() => store.mergeEntities(related, sourceId, targetId))
      }
      autoFocus={id === "new"}
      nameAccessory={
        kind === "movie" && (
          <label
            className="movie-tv"
            onPointerDown={(event) => {
              if (id !== "new" || event.button !== 0 || !name.trim()) return;
              // Keep focus in the row so the title doesn't save before the checkbox toggles.
              event.preventDefault();
              event.currentTarget.control?.focus();
            }}
          >
            <span>TV</span>
            <input
              type="checkbox"
              checked={entityId ? graph.movies[entityId]?.tv === true : false}
              disabled={!name.trim()}
              onChange={(event) => {
                const tv = event.target.checked;
                const movieId = ensureEntity();
                if (movieId) store.setMovieTv(movieId, tv);
              }}
            />
          </label>
        )
      }
    >
      {mergeError && (
        <p className="field__error" role="alert">
          {mergeError}
        </p>
      )}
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
  onMerge?(sourceId: Id, targetId: Id): boolean;
  autoFocus?: boolean;
  searchNotes?: boolean;
  nameAccessory?: ReactNode;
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
  onMerge,
  autoFocus,
  searchNotes = true,
  nameAccessory,
  children,
}: EntityFieldsProps) {
  const nameId = useId();
  const config = ENTITY_CONFIG[kind];
  const related = otherKind(kind);
  const featured = id ? graph.relatedIds(kind, id) : [];
  const relatedEntities = related === "movie" ? graph.movies : graph.actors;
  const entries = featured
    .map((id) => relatedEntities[id])
    .filter((entity) => entity !== undefined);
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
      <div
        className={nameAccessory ? "field field--with-accessory" : "field"}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) onNameBlur();
        }}
      >
        <label className="field__label" htmlFor={nameId}>
          {config.nameLabel}
        </label>
        <input
          id={nameId}
          className="field__input"
          value={name}
          placeholder={config.nameLabel}
          onChange={(e) => onNameChange(e.target.value)}
          autoCapitalize="words"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
        />
        {nameAccessory}
      </div>

      <section className="related">
        <h2 className="related__heading">{config.relatedHeading}</h2>
        <RelatedEntries
          entries={entries}
          kind={related}
          onNavigate={onNavigate}
          onRemove={onRemove}
          onMerge={onMerge}
        />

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
