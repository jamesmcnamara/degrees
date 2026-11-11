import { useEffect, useMemo, useRef } from "react";
import cytoscape, { type Core, type ElementDefinition } from "cytoscape";
import type { Graph, PathResult } from "@/lib/graph";
import { entityKey, type Id } from "@/lib/types";

interface EntityGraphProps {
  graph: Graph;
  path: PathResult | null;
  endpoints?: Id[];
  onSelectMovie?: (id: Id) => void;
  onSelectActor?: (id: Id) => void;
}

const edgeKey = (movieId: Id, actorId: Id) =>
  JSON.stringify([movieId, actorId]);

export const graphElements = (graph: Graph): ElementDefinition[] => [
  ...(["movie", "actor"] as const).flatMap((kind) =>
    Object.values(kind === "movie" ? graph.movies : graph.actors).map(
      (entity) => ({
        data: {
          id: entityKey({ kind, id: entity.id }),
          entityId: entity.id,
          kind,
          label: entity.name,
        },
      }),
    ),
  ),
  ...graph.appearances.map(({ movieId, actorId }) => ({
    data: {
      id: edgeKey(movieId, actorId),
      source: entityKey({ kind: "movie", id: movieId }),
      target: entityKey({ kind: "actor", id: actorId }),
    },
  })),
];

export const pathElementIds = (path: PathResult): string[] => [
  ...path.movies.map((id) => entityKey({ kind: "movie", id })),
  ...path.actors.flatMap((id, i) => [
    entityKey({ kind: "actor", id }),
    edgeKey(path.movies[i]!, id),
    edgeKey(path.movies[i + 1]!, id),
  ]),
];

export function EntityGraph({
  graph,
  path,
  endpoints = [],
  onSelectMovie,
  onSelectActor,
}: EntityGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const callbacks = useRef({ onSelectMovie, onSelectActor });
  callbacks.current = { onSelectMovie, onSelectActor };
  const elements = useMemo(() => graphElements(graph), [graph]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const theme = getComputedStyle(container);
    const color = (name: string) => theme.getPropertyValue(`--${name}`).trim();
    const cy = cytoscape({
      container,
      minZoom: 0.15,
      maxZoom: 3,
      wheelSensitivity: 0.25,
      layout: { name: "preset" },
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            shape: "round-rectangle",
            width: "label",
            height: "label",
            padding: "14px",
            "text-wrap": "wrap",
            "text-max-width": "150px",
            "text-valign": "center",
            "text-halign": "center",
            "font-family": theme.fontFamily,
            "font-size": 13,
            "background-color": color("surface-2"),
            color: color("text"),
            "border-width": 1,
            "border-color": color("border"),
          },
        },
        {
          selector: 'node[kind = "actor"]',
          style: {
            shape: "ellipse",
            padding: "12px",
            "font-size": 11,
            "background-color": color("surface"),
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.5,
            "line-color": color("muted"),
            "curve-style": "straight",
          },
        },
        {
          selector: "node.route",
          style: {
            "background-color": color("accent"),
            color: color("bg"),
            "border-color": color("accent"),
            "font-weight": "bold",
          },
        },
        {
          selector: "edge.route",
          style: { width: 4, "line-color": color("accent") },
        },
        {
          selector: "node.endpoint",
          style: { "border-width": 3, "border-color": color("accent-2") },
        },
      ],
    });
    cyRef.current = cy;
    cy.on("tap", "node", (event) => {
      const { kind, entityId } = event.target.data();
      if (kind === "movie") callbacks.current.onSelectMovie?.(entityId);
      if (kind === "actor") callbacks.current.onSelectActor?.(entityId);
    });
    const observer = new ResizeObserver(() => cy.resize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.json({ elements });
    const layout = cy.layout({
      name: "cose",
      animate: false,
      numIter: 250,
      padding: 36,
      idealEdgeLength: 100,
      nodeRepulsion: 7000,
      componentSpacing: 80,
    });
    layout.run();
    return () => {
      layout.stop();
    };
  }, [elements]);

  const endpointKey = endpoints.join(",");
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements().removeClass("route endpoint");
    endpoints.forEach((id) =>
      cy.getElementById(entityKey({ kind: "movie", id })).addClass("endpoint"),
    );
    if (path) {
      pathElementIds(path).forEach((id) =>
        cy.getElementById(id).addClass("route"),
      );
      cy.fit(cy.elements(".route"), 40);
    }
  }, [elements, path, endpointKey]);

  return (
    <div className="entity-graph">
      <div className="graph-tools">
        <span className="muted">Rectangles: movies · Ovals: actors</span>
        <div className="graph-tools__actions">
          <button
            type="button"
            className="btn btn--small"
            onClick={() => cyRef.current?.fit(undefined, 36)}
          >
            Fit all
          </button>
          <button
            type="button"
            className="btn btn--small"
            disabled={!path}
            onClick={() => {
              const cy = cyRef.current;
              if (cy) cy.fit(cy.elements(".route"), 40);
            }}
          >
            Fit route
          </button>
        </div>
      </div>
      <div
        className="graph-canvas"
        ref={containerRef}
        role="img"
        aria-label="Movie and actor connections. Use the list below to browse entries."
      />
      <details className="graph-node-list">
        <summary>
          Browse entries (
          {Object.keys(graph.movies).length + Object.keys(graph.actors).length})
        </summary>
        {(["movie", "actor"] as const).map((kind) => (
          <section key={kind}>
            <h3>{kind === "movie" ? "Movies" : "Actors"}</h3>
            <ul className="chips">
              {Object.values(kind === "movie" ? graph.movies : graph.actors)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((entity) => {
                  const select =
                    kind === "movie" ? onSelectMovie : onSelectActor;
                  return (
                    <li key={entity.id} className="chip">
                      {select ? (
                        <button
                          className="chip__label"
                          type="button"
                          onClick={() => select(entity.id)}
                        >
                          {entity.name}
                        </button>
                      ) : (
                        <span className="chip__label">{entity.name}</span>
                      )}
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </details>
    </div>
  );
}
