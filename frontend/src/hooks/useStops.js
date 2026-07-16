import { useEffect, useState } from "react";
import { getStops } from "../api/mbta";

export function useStops(routes) {
  const [stops, setStops] = useState([]);

  useEffect(() => {
    async function load() {
      try {
        const data = await getStops(routes);
        const validStops = data.filter(
          (stop) =>
            stop.attributes.latitude !== null &&
            stop.attributes.longitude !== null &&
            stop.attributes.location_type === 1
        );
        setStops(validStops);
      } catch (error) {
        console.error("Could not fetch stops:", error);
      }
    }
    load();
  }, [routes.join(",")]);

  return stops;
}