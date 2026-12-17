"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import type { IndiaStateCollection, IndiaStateFeature } from "@/lib/mapData";
import type { StateInfo, VoterOriginDetail } from "@/lib/types";

interface StateMapProps {
  geoJson: IndiaStateCollection | null;
  statesByCode: Map<string, StateInfo>;
  voterOriginsByCode: Record<string, VoterOriginDetail>;
  selectedCode: string | null;
  myVote: string | null;
  myGuess: string | null;
  onSelectState: (code: string) => void;
}

interface TooltipState {
  code: string;
  x: number;
  y: number;
}

export function StateMap({
  geoJson,
  statesByCode,
  voterOriginsByCode,
  selectedCode,
  myVote,
  myGuess,
  onSelectState,
}: StateMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(
    null
  );
  const currentZoomKRef = useRef(1);

  const [size, setSize] = useState({ width: 900, height: 700 });
  const [isZoomed, setIsZoomed] = useState(false);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { pathGenerator, computedFeatures } = useMemo(() => {
    if (!geoJson) {
      return {
        pathGenerator: null,
        computedFeatures: [] as Array<{
          feature: IndiaStateFeature;
          code: string;
          d: string;
          centroid: [number, number];
          needsDot: boolean;
        }>,
      };
    }

    const projection = d3.geoMercator().fitExtent(
      [
        [28, 72],
        [Math.max(200, size.width - 28), Math.max(220, size.height - 42)],
      ],
      geoJson
    );
    const generator = d3.geoPath().projection(projection);

    const items = geoJson.features.map((feature) => {
      const code = String(feature.id || feature.properties.code);
      const d = generator(feature) || "";
      const area = generator.area(feature);
      const centroid = generator.centroid(feature);
      return {
        feature,
        code,
        d,
        centroid,
        needsDot: !Number.isFinite(area) || area < 40,
      };
    });

    return { pathGenerator: generator, computedFeatures: items };
  }, [geoJson, size.width, size.height]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 12])
      .extent([
        [0, 0],
        [size.width, size.height],
      ])
      .translateExtent([
        [0, 0],
        [size.width, size.height],
      ])
      .filter((event: Event) => {
        // Allow wheel & mouse drag always; on touch, allow pinch or 1-finger pan only when zoomed
        if (event.type === "touchstart" || event.type === "touchmove") {
          const te = event as TouchEvent;
          if (te.touches && te.touches.length < 2 && currentZoomKRef.current <= 1.01) {
            return false;
          }
        }
        if (event.type === "dblclick") return false;
        return !(event as MouseEvent).button;
      })
      .wheelDelta((event: WheelEvent) => {
        return (
          -event.deltaY *
          (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002)
        );
      })
      .on("zoom", (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        const t = event.transform;
        currentZoomKRef.current = t.k;
        setIsZoomed(t.k > 1.01);

        if (gRef.current) {
          gRef.current.setAttribute("transform", t.toString());
          const dots = gRef.current.querySelectorAll<SVGCircleElement>(".ut-dot");
          const r = String(Math.max(1.4, 4.5 / t.k));
          dots.forEach((dot) => dot.setAttribute("r", r));
        }
      });

    zoomBehaviorRef.current = zoom;
    const sel = d3.select(svgEl);
    sel.call(zoom);

    return () => {
      sel.on(".zoom", null);
    };
  }, [size.width, size.height]);

  // Keep UT dot radii crisp after feature re-renders while zoomed
  useEffect(() => {
    if (!gRef.current) return;
    const r = String(Math.max(1.4, 4.5 / currentZoomKRef.current));
    gRef.current
      .querySelectorAll<SVGCircleElement>(".ut-dot")
      .forEach((dot) => dot.setAttribute("r", r));
  }, [computedFeatures, selectedCode, myVote, myGuess]);

  // Auto-pan and zoom gently to newly selected state
  useEffect(() => {
    if (
      !selectedCode ||
      !pathGenerator ||
      !geoJson ||
      !svgRef.current ||
      !zoomBehaviorRef.current
    ) {
      return;
    }
    const targetFeature = geoJson.features.find(
      (f) => String(f.id || f.properties.code) === selectedCode
    );
    if (!targetFeature) return;

    const bounds = pathGenerator.bounds(targetFeature);
    const dx = Math.max(18, bounds[1][0] - bounds[0][0]);
    const dy = Math.max(18, bounds[1][1] - bounds[0][1]);
    const cx = (bounds[0][0] + bounds[1][0]) / 2;
    const cy = (bounds[0][1] + bounds[1][1]) / 2;

    const k = Math.max(
      1.6,
      Math.min(7, 0.42 / Math.max(dx / size.width, dy / size.height))
    );
    const tx = size.width / 2 - k * cx;
    const ty = size.height / 2 - k * cy;

    d3.select(svgRef.current)
      .transition()
      .duration(420)
      .call(
        zoomBehaviorRef.current.transform,
        d3.zoomIdentity.translate(tx, ty).scale(k)
      );
  }, [selectedCode, pathGenerator, geoJson, size.width, size.height]);

  const handleZoomBy = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(220)
      .call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(300)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
  };

  const handlePointerMove = (
    e: React.MouseEvent<SVGElement>,
    code: string
  ) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rawX = e.clientX - rect.left + 14;
    const rawY = e.clientY - rect.top + 14;
    setTooltip({
      code,
      x: Math.min(rawX, Math.max(12, rect.width - 240)),
      y: Math.min(rawY, Math.max(12, rect.height - 120)),
    });
  };

  const hoveredState = tooltip ? statesByCode.get(tooltip.code) : null;
  const hoveredOrigin = tooltip ? voterOriginsByCode[tooltip.code] : undefined;

  return (
    <div ref={containerRef} className="mapbox">
      <div className="zoom-controls" aria-label="Map zoom controls">
        <button
          type="button"
          className="zoom-btn"
          aria-label="Zoom in"
          onClick={() => handleZoomBy(1.5)}
        >
          +
        </button>
        <button
          type="button"
          className="zoom-btn"
          aria-label="Zoom out"
          onClick={() => handleZoomBy(0.67)}
        >
          −
        </button>
        <button
          type="button"
          className="zoom-btn"
          aria-label="Reset map"
          onClick={handleResetZoom}
        >
          ↺
        </button>
      </div>

      <svg
        ref={svgRef}
        className={`map-svg ${isZoomed ? "zoomed" : ""}`}
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label="Interactive map of Indian states and union territories"
      >
        <g ref={gRef}>
          {computedFeatures.map(({ code, d }) => {
            const info = statesByCode.get(code);
            const isDead = info ? !info.isActive : false;
            const classes = [
              "state-shape",
              isDead ? "dead" : "",
              myVote === code ? "voted" : "",
              myGuess === code ? "guessed" : "",
              selectedCode === code ? "selected" : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <path
                key={code}
                d={d}
                className={classes}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectState(code);
                }}
                onMouseMove={(e) => handlePointerMove(e, code)}
                onMouseLeave={() => setTooltip(null)}
              />
            );
          })}

          {computedFeatures
            .filter((item) => item.needsDot && Number.isFinite(item.centroid[0]))
            .map(({ code, centroid }) => {
              const info = statesByCode.get(code);
              const isDead = info ? !info.isActive : false;
              const classes = [
                "ut-dot",
                isDead ? "dead" : "",
                myVote === code ? "voted" : "",
                myGuess === code ? "guessed" : "",
                selectedCode === code ? "selected" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <circle
                  key={`${code}-dot`}
                  cx={centroid[0]}
                  cy={centroid[1]}
                  r={4.5}
                  className={classes}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectState(code);
                  }}
                  onMouseMove={(e) => handlePointerMove(e, code)}
                  onMouseLeave={() => setTooltip(null)}
                />
              );
            })}
        </g>
      </svg>

      {!selectedCode && (
        <div className="map-hint">Tap a state or UT to vote and guess</div>
      )}

      {tooltip && hoveredState && (
        <div
          className="map-tooltip"
          style={{ left: tooltip.x, top: tooltip.y }}
          role="tooltip"
        >
          <div className="tip-title">{hoveredState.name}</div>
          <div className="tip-sub">
            {hoveredState.isActive
              ? hoveredState.kind === "ut"
                ? "Union Territory · active"
                : "State · active"
              : `Eliminated on day ${hoveredState.eliminatedDay}`}
          </div>
          {hoveredOrigin && (
            <div className="tip-sub" style={{ marginTop: 6 }}>
              Day {hoveredOrigin.day}:{" "}
              <strong>{hoveredOrigin.votes.toLocaleString("en-IN")}</strong>{" "}
              votes
            </div>
          )}
        </div>
      )}
    </div>
  );
}
