CREATE TABLE IF NOT EXISTS research_paper_edge_sources (
  edge_id TEXT PRIMARY KEY NOT NULL REFERENCES research_paper_edges(id) ON DELETE CASCADE,
  shared_count INTEGER NOT NULL,
  works_json TEXT NOT NULL CHECK(json_valid(works_json) AND json_type(works_json)='array')
);
