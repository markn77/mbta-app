import { useEffect, useState } from "react";
import polyline from "@mapbox/polyline";
import { getCanonicalShapes } from "../api/mbta";

export function useRoutePatterns(routes) {
  const [shapes, setShapes] = useState([]);

  useEffect(() => {
    async function load() {
      try {
        const patterns = await getCanonicalShapes(routes);
        const decodedShapes = patterns
          .filter((p) => p.shape.attributes.polyline)
          .map((p) => ({
            id: p.shape.id,
            routeId: p.routeId,
            coordinates: polyline.decode(p.shape.attributes.polyline),
          }));
        setShapes(decodedShapes);
      } catch (error) {
        console.error(error);
      }
    }
    load();
  }, [routes.join(",")]);

  return shapes;
}