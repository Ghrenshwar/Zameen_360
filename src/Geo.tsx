import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed } from "lucide-react";
import { Action, useApp, type Data } from "./ui";
import type { Point } from "../shared/land";
const key = import.meta.env.VITE_MAPBOX_TOKEN;
export default function Geo({
  points = [],
  change,
  items = [],
  select,
  polygon = false,
}: {
  points?: Point[];
  change?: (p: Point[]) => void;
  items?: Data[];
  select?: (p: Data) => void;
  polygon?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const [sat, set] = useState(false),
    { toast } = useApp();
  useEffect(() => {
    const m = (map.current = L.map(host.current!, {
      scrollWheelZoom: false,
    }).setView([28.96, 77.7], 9));
    if (points.length) m.setView(points[0], 17);
    const pins = items
      .filter((r) => r.latitude != null)
      .map((r) => [r.latitude, r.longitude] as Point);
    if (pins.length) m.fitBounds(pins, { padding: [30, 30], maxZoom: 16 });
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(host.current!);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    const tile = L.tileLayer(
      sat
        ? "https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/256/{z}/{x}/{y}?access_token=" +
            key
        : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: sat ? 21 : 19,
        attribution:
          (sat ? "© Mapbox · " : "") + "© OpenStreetMap contributors",
      },
    ).addTo(map.current!);
    return () => {
      tile.remove();
    };
  }, [sat]);
  useEffect(() => {
    const m = map.current!,
      group = L.layerGroup().addTo(m);
    const dot = (p: Point) =>
      L.circleMarker(p, {
        radius: 7,
        color: "#fff",
        weight: 2,
        fillColor: "#174c3c",
        fillOpacity: 1,
      }).addTo(group);
    items
      .filter((r) => r.latitude != null)
      .forEach((r) => {
        const tip = document.createElement("span");
        tip.textContent = r.title;
        dot([r.latitude, r.longitude])
          .bindTooltip(tip)
          .on("click", () => select?.(r));
      });
    if (polygon && points.length > 1)
      L.polygon(points, { color: "#c49a56" }).addTo(group);
    points.forEach((p, i) => {
      if (!change) {
        dot(p);
        return;
      }
      L.marker(p, {
        draggable: true,
        icon: L.divIcon({ className: "pin", iconSize: [16, 16] }),
      })
        .addTo(group)
        .on("dragend", (e) => {
          const { lat, lng } = e.target.getLatLng();
          change(points.map((pt, j) => (j === i ? [lat, lng] : pt)));
        });
    });
    function add(e: L.LeafletMouseEvent) {
      change?.([...(polygon ? points : []), [e.latlng.lat, e.latlng.lng]]);
    }
    m.on("click", add);
    return () => {
      m.off("click", add);
      group.remove();
    };
  }, [points, items, change, select, polygon]);
  return (
    <div className="stack">
      <div className="row">
        {key && (
          <button type="button" className="outline" onClick={() => set(!sat)}>
            {sat ? "Street map" : "Satellite"}
          </button>
        )}
        <button
          type="button"
          className="outline"
          onClick={() =>
            navigator.geolocation?.getCurrentPosition(
              (r) =>
                map.current?.setView(
                  [r.coords.latitude, r.coords.longitude],
                  18,
                ),
              (e) => toast(e.message),
            )
          }
        >
          <LocateFixed size={17} />
          Use GPS
        </button>
        {key && (
          <Action
            run={async () => {
              const name = prompt("Search location");
              if (!name) return;
              const d = await (
                await fetch(
                  "https://api.mapbox.com/search/geocode/v6/forward?country=in&q=" +
                    encodeURIComponent(name) +
                    "&access_token=" +
                    key,
                )
              ).json();
              const c = d.features?.[0]?.geometry?.coordinates;
              if (!c) throw Error("No location found");
              map.current?.setView([c[1], c[0]], 16);
            }}
          >
            Find place
          </Action>
        )}
        {change && points.length > 0 && (
          <button type="button" onClick={() => change(points.slice(0, -1))}>
            Undo point
          </button>
        )}
      </div>
      <div ref={host} className="geo" />
      {change && (
        <small>
          Tap to mark {polygon ? "vertices in order" : "a point"}. Drag to
          adjust. Measurements are approximate.
        </small>
      )}
    </div>
  );
}
