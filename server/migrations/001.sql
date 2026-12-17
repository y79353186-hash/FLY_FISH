PRAGMA application_id = 1129137986;
CREATE TABLE world (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    version INTEGER NOT NULL CHECK(version >= 0),
    nonce TEXT NOT NULL,
    snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
    digest TEXT NOT NULL CHECK(length(digest) = 64)
) STRICT;

CREATE TABLE players (
    store INTEGER PRIMARY KEY CHECK(store >= 0),
    token_hash TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE receipts (
    version INTEGER PRIMARY KEY CHECK(version > 0),
    store INTEGER NOT NULL REFERENCES players(store),
    kind TEXT NOT NULL CHECK(kind IN ('join', 'act')),
    operation TEXT NOT NULL,
    key_hash TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    created_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(store, kind, key_hash)
) STRICT;
CREATE UNIQUE INDEX one_join ON receipts(store) WHERE kind = 'join';
PRAGMA user_version = 1;
