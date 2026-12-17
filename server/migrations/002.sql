-- 原有存档从升级时的快照建立期初余额，不伪造此前流水。
CREATE TABLE inventory (
    version INTEGER NOT NULL CHECK(version >= 0),
    store INTEGER NOT NULL,
    resource TEXT NOT NULL,
    delta INTEGER NOT NULL CHECK(delta != 0),
    PRIMARY KEY (version, store, resource)
) STRICT;
INSERT INTO inventory
  SELECT version, s.key, r.key, r.value
  FROM world, json_each(snapshot, '$.stores') s, json_each(s.value, '$.stock') r
  WHERE r.value != 0;
PRAGMA user_version = 2;
