import { useState } from "react";
import { useMapEvents } from "react-leaflet";

export function useMapZoom(initialZoom = 12) {
  const [zoom, setZoom] = useState(initialZoom);

  function ZoomWatcher() {
    useMapEvents({
      zoomend: (e) => setZoom(e.target.getZoom()),
    });
    return null;
  }

  return [zoom, ZoomWatcher];
}