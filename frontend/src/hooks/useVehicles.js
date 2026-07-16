import { useEffect, useState } from "react";
import { getVehicles } from "../api/mbta";

export function useVehicles(routes, intervalMs = 15000) {
  const [vehicles, setVehicles] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await getVehicles(routes);
        const validVehicles = data.filter(
          (vehicle) =>
            vehicle.attributes.latitude !== null &&
            vehicle.attributes.longitude !== null
        );
        setVehicles(validVehicles);
        setLastUpdated(new Date());
      } catch (error) {
        console.error("Could not fetch vehicles:", error);
      }
    }

    load();
    const intervalId = setInterval(load, intervalMs);
    return () => clearInterval(intervalId);
  }, [routes.join(",")]);

  return {vehicles, lastUpdated };
}