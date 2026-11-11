import { Link, Redirect, useSearch } from "wouter";
import { useGraph } from "../lib/store";
import type { Graph } from "../lib/graph";

export function movieLinkDestination(graph: Graph, search: string): string | null {
  const title = new URLSearchParams(search).get("title")?.trim();
  if (!title) return null;
  const id = graph.findByName("movie", title);
  return id
    ? `/movie/${encodeURIComponent(id)}`
    : `/movie/new?${new URLSearchParams({ title })}`;
}

export function OpenMovie() {
  const graph = useGraph();
  const search = useSearch();
  const destination = movieLinkDestination(graph, search);

  if (!destination) {
    return (
      <div>
        <p role="alert">This movie link is missing a title.</p>
        <Link href="/" className="appbar__action">Go to movies</Link>
      </div>
    );
  }

  return <Redirect to={destination} replace state={{ movieLink: true }} />;
}
