import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INDIAN_STATES_CATALOG } from "../src/lib/statesCatalog";

describe("India 36-state TopoJSON and SQL seed alignment", () => {
  it("matches every TopoJSON state code and name against 003_seed_states.sql and INDIAN_STATES_CATALOG", () => {
    const topoPath = path.resolve(
      __dirname,
      "../public/data/india-states.topo.json"
    );
    const seedPath = path.resolve(
      __dirname,
      "../supabase/migrations/003_seed_states.sql"
    );

    const topo = JSON.parse(fs.readFileSync(topoPath, "utf8")) as {
      objects: {
        states: {
          geometries: Array<{
            id: string;
            properties: { code: string; name: string; kind: string };
          }>;
        };
      };
    };

    const seedSql = fs.readFileSync(seedPath, "utf8");
    const rowRe = /\('([A-Z]{2})',\s*'([^']+)',\s*'(state|ut)',\s*\d+\)/g;
    const seeded = new Map<string, { name: string; kind: string }>();

    let match: RegExpExecArray | null;
    while ((match = rowRe.exec(seedSql)) !== null) {
      seeded.set(match[1], { name: match[2], kind: match[3] });
    }

    expect(seeded.size).toBe(36);
    expect(INDIAN_STATES_CATALOG.length).toBe(36);
    expect(topo.objects.states.geometries.length).toBe(36);

    for (const item of INDIAN_STATES_CATALOG) {
      const expected = seeded.get(item.code);
      expect(expected).toEqual({ name: item.name, kind: item.kind });
    }

    for (const geom of topo.objects.states.geometries) {
      const code = geom.id;
      const expected = seeded.get(code);
      expect(expected).toBeDefined();
      expect(geom.properties.code).toBe(code);
      expect(geom.properties.name).toBe(expected?.name);
      expect(geom.properties.kind).toBe(expected?.kind);
    }
  });
});
