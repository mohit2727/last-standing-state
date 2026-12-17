import * as topojson from "topojson-client";
import type { Feature, FeatureCollection, Geometry } from "geojson";

export interface IndiaStateFeatureProps {
  code: string;
  name: string;
  kind: "state" | "ut";
}

export type IndiaStateFeature = Feature<Geometry, IndiaStateFeatureProps>;
export type IndiaStateCollection = FeatureCollection<
  Geometry,
  IndiaStateFeatureProps
>;

let cachedPromise: Promise<IndiaStateCollection> | null = null;

export function loadIndiaMapGeoJson(): Promise<IndiaStateCollection> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = fetch("/data/india-states.topo.json")
    .then((res) => {
      if (!res.ok) {
        throw new Error("Failed to load India map geometry");
      }
      return res.json();
    })
    .then((topo) => {
      const fc = topojson.feature(
        topo,
        topo.objects.states
      ) as unknown as IndiaStateCollection;
      return fc;
    })
    .catch((err) => {
      cachedPromise = null;
      throw err;
    });

  return cachedPromise;
}
