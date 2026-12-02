import type { Entity, EntityKind, Id } from "@/lib/types";
import { PointerActivationConstraints, PointerSensor } from "@dnd-kit/dom";
import { DragDropProvider, useDraggable, useDroppable } from "@dnd-kit/react";
import { useEffect, useRef, useState, type RefObject } from "react";

const sensors = [
  PointerSensor.configure({
    activationConstraints: (event) => [
      event.pointerType === "touch"
        ? new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })
        : new PointerActivationConstraints.Distance({ value: 5 }),
    ],
  }),
];

interface PendingMerge {
  sourceId: Id;
  targetId: Id | null;
}

interface RelatedEntriesProps {
  entries: readonly Entity[];
  kind: EntityKind;
  onNavigate(id: Id): void;
  onRemove(id: Id): void;
  onMerge?(sourceId: Id, targetId: Id): boolean;
}

export function RelatedEntries({
  entries,
  kind,
  onNavigate,
  onRemove,
  onMerge,
}: RelatedEntriesProps) {
  const [pending, setPending] = useState<PendingMerge | null>(null);
  const mergeButton = useRef<HTMLButtonElement>(null);
  const targetButton = useRef<HTMLButtonElement>(null);
  const sourceEntity = entries.find(({ id }) => id === pending?.sourceId);
  const targetEntity = entries.find(({ id }) => id === pending?.targetId);
  const canMerge = Boolean(onMerge && entries.length > 1);

  useEffect(() => {
    if (pending?.targetId) mergeButton.current?.focus();
  }, [pending?.targetId]);

  return (
    <DragDropProvider
      sensors={sensors}
      onDragStart={() => setPending(null)}
      onDragEnd={(event) => {
        const { source, target } = event.operation;
        if (
          !canMerge ||
          event.canceled ||
          typeof source?.id !== "string" ||
          typeof target?.id !== "string" ||
          source.id === target.id
        ) {
          return;
        }
        setPending({ sourceId: source.id, targetId: target.id });
      }}
    >
      {sourceEntity && (
        <div className="related__merge" role="status">
          <p>
            {targetEntity
              ? `Merge ${sourceEntity.name} into ${targetEntity.name}? Their appearances and ${kind === "movie" ? "diary entries" : "notes"} will be combined; ${sourceEntity.name} will be removed.`
              : `Choose an entry to merge ${sourceEntity.name} into.`}
          </p>
          {targetEntity && (
            <button
              type="button"
              className="btn btn--small"
              ref={mergeButton}
              onClick={() => {
                if (onMerge?.(sourceEntity.id, targetEntity.id)) {
                  targetButton.current?.focus();
                  setPending(null);
                }
              }}
            >
              Merge into {targetEntity.name}
            </button>
          )}
          <button
            type="button"
            className="btn btn--small"
            onClick={() => setPending(null)}
          >
            Cancel
          </button>
        </div>
      )}

      {entries.length > 0 ? (
        <ul className="chips">
          {entries.map((entry) => (
            <RelatedChip
              key={entry.id}
              entry={entry}
              kind={kind}
              canMerge={canMerge}
              pending={sourceEntity ? pending : null}
              targetButton={targetButton}
              onOpen={() => {
                if (sourceEntity) {
                  setPending({ sourceId: sourceEntity.id, targetId: entry.id });
                } else {
                  onNavigate(entry.id);
                }
              }}
              onRemove={() => onRemove(entry.id)}
              onChooseSource={() =>
                setPending({ sourceId: entry.id, targetId: null })
              }
            />
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing here yet.</p>
      )}
    </DragDropProvider>
  );
}

interface RelatedChipProps {
  entry: Entity;
  kind: EntityKind;
  canMerge: boolean;
  pending: PendingMerge | null;
  targetButton: RefObject<HTMLButtonElement | null>;
  onOpen(): void;
  onRemove(): void;
  onChooseSource(): void;
}

function RelatedChip({
  entry,
  kind,
  canMerge,
  pending,
  targetButton,
  onOpen,
  onRemove,
  onChooseSource,
}: RelatedChipProps) {
  const element = useRef<HTMLLIElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const handle = pending?.targetId === entry.id ? targetButton : button;
  const isMergeSource = pending?.sourceId === entry.id;
  const { isDragging } = useDraggable({
    id: entry.id,
    type: kind,
    element,
    handle,
    disabled: !canMerge,
  });
  const { isDropTarget } = useDroppable({
    id: entry.id,
    element,
    disabled: !canMerge,
    accept: (source) => source.type === kind && source.id !== entry.id,
  });

  return (
    <li
      ref={element}
      className={`chip${isDropTarget ? " chip--drop-target" : ""}${isMergeSource ? " chip--merge-source" : ""}`}
    >
      <button
        type="button"
        className="chip__label"
        ref={handle}
        aria-label={pending ? `Merge into ${entry.name}` : undefined}
        aria-keyshortcuts={canMerge ? "Space Shift+F10" : undefined}
        disabled={isMergeSource}
        onContextMenu={(event) => {
          if (!canMerge) return;
          event.preventDefault();
          if (!isDragging) onChooseSource();
        }}
        onClick={onOpen}
      >
        {entry.name}
      </button>
      <button
        type="button"
        className="chip__remove"
        aria-label={`Remove ${entry.name}`}
        disabled={Boolean(pending)}
        onClick={onRemove}
      >
        ×
      </button>
    </li>
  );
}
